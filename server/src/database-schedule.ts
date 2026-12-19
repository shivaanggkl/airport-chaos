import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setPriority } from 'node:os';
import { fileURLToPath } from 'node:url';
import type { ReleaseEnvironment } from './release-config.js';

// Reserve headroom for the worker and native SQLite/stream buffers on small
// Linux instances. Inactive file cache is reclaimable. A deferral uses the
// same alert and retry path as other failures, never a false success.
export function hasBackupHeadroom(root = '/sys/fs/cgroup'): boolean {
  try {
    const read = (file: string) => readFileSync(root + '/' + file, 'utf8');
    const limit = Number(read('memory.max'));
    if (!Number.isFinite(limit)) return true;
    const used = Number(read('memory.current'));
    const cache = Number(/^inactive_file (\d+)$/m.exec(read('memory.stat'))?.[1] ?? 0);
    return limit - used + Math.min(used, cache) >= 128 * 1024 * 1024;
  } catch { return true; } // Hosts without cgroup v2 still have SQLite's disk guard.
}

async function dailyWorker(): Promise<boolean> {
  if (!hasBackupHeadroom()) return false;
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
    child.once('error', () => resolve(false));
    child.once('close', code => resolve(code === 0));
  });
}

// Only the timer runs in the game process. Use a single deadline so startup,
// retries and 03:00 UTC never start overlapping workers. SQLite also guards
// against manual jobs. Shutdown drains the worker before the deployment seal.
export function scheduleDatabaseBackup(environment: ReleaseEnvironment,
    report: (failed: boolean) => void, worker = dailyWorker): () => Promise<void> {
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
  function schedule(maxDelay: number) {
    const now = Date.now();
    const next = new Date(now);
    next.setUTCHours(3, 0, 0, 0);
    if (next.getTime() <= now) next.setUTCDate(next.getUTCDate() + 1);
    const due = next.getTime();
    timer = setTimeout(() => {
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
