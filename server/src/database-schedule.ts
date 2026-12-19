import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { ReleaseEnvironment } from './release-config.js';

// The game process only sets a timer. SQLite reads, hashing, integrity checks
// and transfers all run in a separate, short-lived operator process.
export function scheduleDatabaseBackup(environment: ReleaseEnvironment): () => Promise<void> {
  const idle = async () => {};
  if (process.env.AIRPORT_CHAOS_BACKUP_DAILY !== 'true') return idle;
  if (!process.env.AIRPORT_CHAOS_BACKUP_BUCKET || environment === 'unknown') {
    console.error('[database] Daily backup unavailable. Verify release and private archive settings.');
    return idle;
  }
  const source = import.meta.url.endsWith('.ts');
  const entry = fileURLToPath(new URL(source ? './database-ops.ts' : './database-ops.js', import.meta.url));
  let draining = false;
  let active: Promise<void> | undefined;
  function run() {
    if (draining || active) return;
    const child = spawn(process.execPath, [...(source ? ['--import', 'tsx'] : []), entry, 'daily'],
      { stdio: ['ignore', 'ignore', 'inherit'] });
    child.on('error', () => console.error('[database] Cannot start backup worker.'));
    active = new Promise<void>(resolve => child.once('close', code => {
      if (code !== 0) console.error('[database] Daily backup failed. Check private backup status.');
      else console.info('[database] Daily archive verified.');
      active = undefined;
      resolve();
    }));
  }
  // Catch up after downtime. The durable UTC date check prevents duplicate runs.
  const catchup = setTimeout(run, 60_000).unref();
  const next = new Date();
  next.setUTCHours(3, 0, 0, 0);
  if (next.getTime() <= Date.now()) next.setUTCDate(next.getUTCDate() + 1);
  let repeat: NodeJS.Timeout | undefined;
  const first = setTimeout(() => {
    run();
    repeat = setInterval(run, 86_400_000).unref();
  }, next.getTime() - Date.now()).unref();
  return async () => {
    draining = true;
    clearTimeout(catchup);
    clearTimeout(first);
    clearInterval(repeat);
    await active;
  };
}
