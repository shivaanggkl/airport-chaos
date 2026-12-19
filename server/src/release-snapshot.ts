import { realpathSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { createBackup } from './database-backup.js';
import { serverConfiguration } from './release-config.js';

// Maintenance blocks public requests only. Keep a separate, non-writing SQLite
// transaction open across backup and handoff, including for older server builds.
export async function holdSnapshot(database: string, held: (id: string) => Promise<void>): Promise<void> {
  const guard = new DatabaseSync(database);
  try {
    guard.exec('PRAGMA busy_timeout=0; BEGIN IMMEDIATE');
    const entry = await createBackup(database, 'predeploy');
    if (!entry || !guard.isTransaction) throw new Error('Snapshot unavailable.');
    await held(entry.id);
  } finally {
    if (guard.isTransaction) guard.exec('ROLLBACK');
    guard.close();
  }
}

async function run() {
  const [approval, scope, outgoing, ...extra] = process.argv.slice(2);
  const { environment, database } = serverConfiguration();
  if (approval !== '--drained' || extra.length || process.env.RENDER !== 'true' ||
      (scope !== 'production' && scope !== 'staging') || environment !== scope ||
      !outgoing || !/^[0-9a-f]{40}$/.test(outgoing) || process.env.RENDER_GIT_COMMIT !== outgoing)
    throw new Error('Unverified deployment.');
  const stop = () => process.exit(1); // Process exit releases the SQLite lock.
  setTimeout(stop, 25 * 60_000).unref();
  process.stdin.once('end', stop).once('error', stop).once('data', stop).resume();
  await holdSnapshot(database, id => new Promise<never>(() => {
    console.log(JSON.stringify({ id, writerGuard: 'held' }));
    setInterval(() => console.log('held'), 10_000);
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.umask(0o077);
  run().catch(() => {
    console.error('[database] Snapshot guard failed. Abort deployment.');
    process.exit(1);
  });
}
