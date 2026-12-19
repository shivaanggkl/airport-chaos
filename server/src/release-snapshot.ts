import { chmodSync, lstatSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer as httpServer } from 'node:http';
import { createServer } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { createBackup } from './database-backup.js';
import type { BackupEntry } from './backup-retention.js';
import { serverConfiguration } from './release-config.js';

const sha = /^[a-f0-9]{40}$/;
export const pausePath = (database: string, runtime: string) => database + '.paused-' + runtime;

// The drained service itself owns the transaction. Losing SSH never resumes
// writers. Only a normal stop with a live lock can authorize the successor.
export async function holdSnapshot(database: string,
  held: (id: string, entry: BackupEntry, guard: DatabaseSync) => Promise<void>): Promise<void> {
  const guard = new DatabaseSync(database);
  try {
    guard.exec('PRAGMA busy_timeout=0; BEGIN IMMEDIATE');
    const entry = await createBackup(database, 'predeploy');
    if (!entry || !guard.isTransaction) throw new Error('Snapshot unavailable.');
    await held(entry.id, entry, guard);
  } finally {
    if (guard.isTransaction) guard.exec('ROLLBACK');
    guard.close();
  }
}

export function releaseControl(database: string, scope: string, runtime: string,
  idle: () => boolean, drain: () => Promise<void>) {
  if (!sha.test(runtime) || !['staging','production'].includes(scope)) throw new Error('Unknown release.');
  const dir = mkdtempSync('/tmp/ac-release-');
  const path = dir + '/control.sock';
  const marker = pausePath(database, runtime);
  let phase = lstatSync(marker, { throwIfNoEntry: false }) ? 'interrupted' : 'ready';
  let snapshot: { id: string; candidate: string; expires: number } | undefined;
  let onStop: (() => void) | undefined;
  async function pause(candidate: string) {
    writeFileSync(marker, candidate, { flag: 'wx', mode: 0o600, flush: true });
    phase = 'draining';
    await drain();
    if (!idle()) throw new Error('New work during drain.');
    await holdSnapshot(database, (id, entry, guard) => new Promise<void>(resolve => {
      const expires = Date.parse(entry.createdAt) + 25 * 60_000;
      snapshot = { id, candidate, expires };
      phase = 'held';
      const proof = database + '.cutover-' + candidate;
      onStop = () => {
        if (!guard.isTransaction || Date.now() >= expires || entry.revision !== runtime) return;
        // The operator installs evidence only after off-server restore and rehearsal.
        const evidence = JSON.parse(readFileSync(proof + '.json', 'utf8'));
        if (evidence.scope !== scope || evidence.candidate !== candidate ||
            evidence.holder !== runtime || evidence.createdAt !== Date.parse(entry.createdAt) ||
            evidence.backupSha256 !== entry.sha256) throw new Error('Unexpected proof.');
        writeFileSync(proof + '.sealed', JSON.stringify(evidence), { flag: 'wx', mode: 0o600, flush: true });
      };
      setTimeout(() => {
        onStop = undefined;
        phase = 'expired';
        resolve();
      }, Math.max(0, expires - Date.now())).unref();
    }));
  }
  const seal = () => {
    try { onStop?.(); }
    catch { console.error('[database] No valid guarded handoff. Keep maintenance enabled.'); }
  };
  process.prependOnceListener('SIGTERM', seal);
  // SSH-only IPC in a private, unique process directory. No public admin route.
  const control = createServer(socket => {
    socket.on('error', () => socket.destroy());
    socket.setTimeout(5000, () => socket.destroy());
    let data = '';
    socket.on('data', part => {
      data += part;
      if (data.length > 128) return socket.destroy();
      if (!data.endsWith('\n')) return;
      socket.pause();
      const [command, expected, candidate, extra] = data.trim().split(' ');
      if (expected !== runtime || extra || command !== 'status' && command !== 'pause') return socket.destroy();
      if (command === 'pause') {
        if (phase !== 'ready' || !candidate || !sha.test(candidate) || candidate === runtime || !idle())
          return socket.end('refused\n');
        void pause(candidate).catch(() => {
          phase = 'failed';
          console.error('[database] Release drain or snapshot failed. Keep maintenance enabled.');
        });
      }
      socket.end(JSON.stringify({ scope, runtime, phase, ...snapshot }) + '\n');
    });
  });
  control.listen(path, () => chmodSync(path, 0o600));
  control.unref();
  return { path, close() { process.off('SIGTERM', seal); control.close(); } };
}

// This entry never imports the game or opens a database before an operator
// requests a snapshot. A restarted interrupted holder stays closed to traffic.
export function standby(database: string, scope: string, runtime: string, port: number): never | Promise<never> {
  releaseControl(database, scope, runtime, () => true, async () => {});
  const web = httpServer((req, res) => {
    const health = req.method === 'GET' && req.url === '/health';
    res.writeHead(health ? 200 : 503, { 'Cache-Control': 'no-store', Connection: 'close' });
    res.end(health ? 'ok' : 'Maintenance');
  });
  web.listen(port, '0.0.0.0');
  process.once('SIGTERM', () => process.exit(0));
  return new Promise<never>(() => {});
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const { environment, database } = serverConfiguration();
  if (process.argv.slice(2).join(' ') !== '--staging-standby' || environment !== 'staging' ||
      process.env.RENDER !== 'true') throw new Error('Staging standby only.');
  await standby(database, environment, process.env.RENDER_GIT_COMMIT!, Number(process.env.PORT));
}
