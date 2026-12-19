import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { setPriority } from 'node:os';
import { fileURLToPath } from 'node:url';
import type { ReleaseEnvironment } from './release-config.js';

const MiB = 1024 * 1024;

// Keep both limits. A snapshot is charged as file cache even when it can be
// reclaimed. Budget for a full copy before the SDK, then for upload buffers.
export function hasBackupHeadroom(root = '/sys/fs/cgroup', bytes = 0, running = false): boolean {
  try {
    const read = (file: string) => readFileSync(root + '/' + file, 'utf8').trim();
    const max = read('memory.max');
    if (max === 'max') return process.env.RENDER !== 'true';
    const limit = Number(max);
    const used = Number(read('memory.current'));
    const cache = Number(/^inactive_file (\d+)$/m.exec(read('memory.stat'))?.[1] ?? 0);
    if (![limit, used].every(n => Number.isSafeInteger(n) && n > 0)) return false;
    // Do not assume the source is already cached. A cold read can charge both
    // source and destination pages before the completed copy can be released.
    const reserve = running ? 8 * MiB : Math.max(72 * MiB, bytes + 36 * MiB, 2 * bytes);
    return used + reserve < limit * 459 / 512 &&
      limit - used + Math.min(used, cache) >= (running ? 110 : 128) * MiB;
  } catch (error) {
    // No cgroup on local development hosts. Missing Render telemetry is unsafe.
    return process.env.RENDER !== 'true' && (error as NodeJS.ErrnoException).code === 'ENOENT' &&
      !existsSync(root + '/memory.max');
  }
}

async function dailyWorker(): Promise<boolean> {
  const db = process.env.AIRPORT_CHAOS_PROFILE_DB;
  const size = db ? statSync(db).size + (statSync(db + '-wal', { throwIfNoEntry: false })?.size ?? 0) : 0;
  if (!hasBackupHeadroom(undefined, size)) return false;
  const source = import.meta.url.endsWith('.ts');
  const entry = fileURLToPath(new URL(source ? './database-ops.ts' : './database-ops.js', import.meta.url));
  const allowed = [
    'PATH', 'NODE_ENV', 'IS_PULL_REQUEST', 'RENDER', 'RENDER_SERVICE_ID', 'RENDER_SERVICE_NAME',
    'RENDER_GIT_BRANCH', 'RENDER_EXTERNAL_URL', 'RENDER_GIT_COMMIT', 'AIRPORT_CHAOS_PROFILE_DB',
    'AIRPORT_CHAOS_WEB_ORIGIN', 'AIRPORT_CHAOS_APP_REVISION', 'AIRPORT_CHAOS_BACKUP_DAILY',
    'AIRPORT_CHAOS_BACKUP_BUCKET', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN',
    'AWS_REGION', 'AWS_EXPECTED_BUCKET_OWNER',
  ];
  if (Object.keys(process.env).some(name => name.startsWith('AWS_ENDPOINT_URL'))) return false;
  const env = Object.fromEntries(allowed.map(name => [name, process.env[name]]));
  return new Promise(resolve => {
    // Bound stalled transfers. The lock is released on exit and the next run
    // resumes any sealed local copy before taking another snapshot.
    const child = spawn(process.execPath, [...(source ? ['--import', 'tsx'] : ['--max-old-space-size=48', '--max-semi-space-size=2']), entry, 'daily'],
      { env, stdio: 'ignore', timeout: 15 * 60_000, killSignal: 'SIGKILL' });
    if (child.pid) {
      try { setPriority(child.pid, 10); } catch { /* Best effort on restricted hosts. */ }
    }
    // Only while a worker runs. Capacity can change after admission (a cold
    // source file, new flights). The next run resumes sealed daily copies.
    const guard = setInterval(() => {
      if (!hasBackupHeadroom(undefined, 0, true)) child.kill('SIGKILL');
    }, 50).unref();
    const finish = (code: number | null) => {
      clearInterval(guard);
      resolve(code === 0);
    };
    child.once('error', () => finish(null));
    child.once('close', finish);
  });
}

// Only the timer runs in the game process. Use a single deadline so startup,
// retries and 03:00 UTC never start overlapping workers. SQLite also guards
// against manual jobs. Shutdown drains the worker before the deployment seal.
export function scheduleDatabaseBackup(environment: ReleaseEnvironment,
    report: (failed: boolean) => void, worker = dailyWorker, busy = () => false): () => Promise<void> {
  const idle = async () => {};
  if (process.env.AIRPORT_CHAOS_BACKUP_DAILY !== 'true') return idle;
  if (!process.env.AIRPORT_CHAOS_BACKUP_BUCKET || environment === 'unknown') {
    report(true);
    console.error('[database] Daily backup unavailable. Verify release and private archive settings.');
    return idle;
  }
  let draining = false;
  let active: Promise<void> | undefined;
  let timer: NodeJS.Timeout;
  function schedule(maxDelay: number, quietUntil = 0) {
    const now = Date.now();
    const next = new Date(now);
    next.setUTCHours(3, 0, 0, 0);
    if (next.getTime() <= now) next.setUTCDate(next.getUTCDate() + 1);
    const due = next.getTime();
    timer = setTimeout(() => {
      // Prefer a quiet minute at the normal cutoff. Never delay startup
      // catch-up, a failed backup retry, or wait indefinitely for an empty game.
      const deadline = maxDelay === Infinity ? due + 15 * 60_000 : quietUntil;
      if (Date.now() < deadline && busy()) {
        schedule(60_000, deadline);
        return;
      }
      active = worker().catch(() => false).then(ok => {
        report(!ok);
        if (!ok) console.error('[database] Daily backup failed. Check private backup status.');
        // A catch-up can span the next cutoff. Recheck the durable period once.
        const crossedCutoff = now + maxDelay < due && Date.now() >= due;
        if (!draining) schedule(crossedCutoff ? 0 : ok ? Infinity : 15 * 60_000);
      });
    }, Math.min(maxDelay, due - now)).unref();
  }
  schedule(60_000);
  return async () => {
    draining = true;
    clearTimeout(timer);
    await active;
  };
}
