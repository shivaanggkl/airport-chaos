// npm run build, then node scripts/performance-local.mjs mixed 10 [seconds=180] [warmup=60]
// Append --combat-passes for the 07B public/mixed flight pattern, still on loopback.
// One load level per process. Inspect CPU, memory, lag and disconnects before increasing it.
// 'soak' includes a live SQLite snapshot and waits for the pause windows after departure.
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as wait } from 'node:timers/promises';

const scenario = process.argv[2] ?? 'mixed';
const count = Number(process.argv[3] ?? 10);
const soaking = scenario === 'soak';
const seconds = Number(process.argv[4] ?? (soaking ? 1800 : 180));
const warmup = Number(process.argv[5] ?? 60);
const passes = process.argv[6] === '--combat-passes';
if (!['idle','mixed','public','combat','churn','portal','soak'].includes(scenario) ||
    (process.argv.length > 6 && (!passes || !['public','mixed'].includes(scenario) || process.argv.length !== 7)) ||
    !Number.isInteger(count) || count < 0 || count > 200 || (count === 0) !== (scenario === 'idle') ||
    !Number.isInteger(seconds) || seconds < 5 || seconds > 3600 ||
    !Number.isInteger(warmup) || warmup < 0 || warmup > 120) throw Error('Invalid local test arguments');

const dir = mkdtempSync(join(tmpdir(), 'airport-performance-'));
const db = join(dir, 'synthetic.sqlite');
const controller = new AbortController();
const signal = controller.signal;
const lag = monitorEventLoopDelay({ resolution: 10 });
const output = data => console.log(JSON.stringify(data));
let traffic, events = Object.create(null);
const frame = direction => (type, bytes) => {
  if (!traffic) return;
  const row = (traffic[direction][type] ??= { messages: 0, bytes: 0, peak: 0 });
  row.messages++;
  row.bytes += bytes;
  row.peak = Math.max(row.peak, bytes);
};
const stats = {
  event(name, amount = 1) { events[name] = (events[name] ?? 0) + amount; },
  sent: frame('inbound'), received: frame('outbound'),
};

let child, reader, stop, journal;
const size = path => statSync(path, { throwIfNoEntry: false })?.size ?? 0;
function storage() {
  const bytes = size(db);
  // In rollback-journal mode avoid competing with a commit just to sample size.
  const logical = journal === 'wal'
    ? reader.prepare('PRAGMA page_count').get().page_count * reader.prepare('PRAGMA page_size').get().page_size
    : bytes;
  return { logical, db: bytes, wal: size(db + '-wal') };
}
async function snapshot(command) {
  const response = once(child, 'message', { signal: AbortSignal.timeout(15000) });
  if (command) child.send(command);
  const [data] = await response;
  return data;
}
for (const name of ['SIGINT','SIGTERM']) process.once(name, () => controller.abort());
try {
  const activity = count ? await import('./performance-pilots.mjs') : undefined;
  const pilots = count ? await activity.prepare({ db, count, scenario, passes }) : [];
  child = fork(new URL('./performance-probe.mjs', import.meta.url), [], {
    env: { NODE_ENV: 'test', PORT: '0', AIRPORT_CHAOS_PROFILE_DB: db,
      // Scope the requested admission limit to this synthetic child only.
      AIRPORT_CHAOS_MAX_ACTIVE_PLAYERS: String(count || 6),
      PERF_IPV6: count > 60 ? '1' : '0',
      AIRPORT_CHAOS_SKY_DUEL_STAKES_ENABLED: '1' },
    execArgv: [], silent: true,
  });
  child.stdout.resume();
  child.stderr.on('data', chunk => {
    if (!/ExperimentalWarning|trace-warnings/.test(chunk)) console.error(String(chunk).slice(0, 250));
  });
  child.once('exit', () => controller.abort());
  const { port } = await snapshot();
  reader = new DatabaseSync(db, { readOnly: true });
  reader.exec('PRAGMA busy_timeout = 1000');
  journal = reader.prepare('PRAGMA journal_mode').get().journal_mode;
  const origin = 'http://127.0.0.1:' + port;
  output({ phase: 'start', scenario, count, passes, warmup, seconds, journal,
    baseline: await snapshot('sample'), storage: storage() });
  if (count) stop = await activity.run({ pilots, origin, scenario, passes, stats, signal });
  await wait(warmup * 1000, null, { signal });
  if (events.pilotFailed || events.unexpected) throw Error('A pilot failed during warm-up');
  let previous = await snapshot('reset');
  output({ phase: 'warm', events, sample: previous, storage: storage() });
  traffic = { inbound: Object.create(null), outbound: Object.create(null) };
  events = Object.create(null);
  lag.enable();
  const driver = process.cpuUsage();
  let hot = 0, backup;
  while (previous.elapsed < seconds) {
    await wait(Math.min(10000, Math.ceil(1000 * (seconds - previous.elapsed))), null, { signal });
    const sample = await snapshot('sample');
    const cpu = (sample.cpuMs - previous.cpuMs) / (sample.elapsed - previous.elapsed) / 10;
    const driverLag = lag.percentile(95) / 1e6;
    output({ phase: 'measure', sample, cpu, driverLag, storage: storage(), events });
    lag.reset();
    if (soaking && !backup && sample.elapsed >= seconds / 2) {
      const { createBackup } = await import('../server/dist/database-backup.js');
      const start = performance.now();
      const result = await createBackup(db, 'manual');
      backup = { ms: performance.now() - start, bytes: result.bytes };
      output({ phase: 'backup', backup });
    }
    hot = cpu > 90 || sample.windowP95 > 35 || driverLag > 35 ? hot + 1 : 0;
    if (hot >= 3 || sample.rss > 475 * 1048576 || events.pilotFailed || events.unexpected)
      throw Error('Local safety threshold exceeded. Stop the load ramp.');
    previous = sample;
  }
  const sample = await snapshot('summary');
  const usage = process.cpuUsage(driver);
  output({ phase: 'summary', sample, events, traffic, storage: storage(), backup,
    corePercent: sample.cpuMs / sample.elapsed / 10,
    driverCorePercent: (usage.user + usage.system) / sample.elapsed / 10000 });
  lag.disable();
  controller.abort();
  await stop?.();
  if (soaking) await wait(130_000);
  else await wait(500);
  output({ phase: 'cleanup', sample: await snapshot('sample'), storage: storage(),
    integrity: reader.prepare('PRAGMA quick_check').get().quick_check });
} finally {
  controller.abort();
  reader?.close();
  if (child && child.exitCode === null && child.signalCode === null) {
    const finished = once(child, 'exit');
    child.kill('SIGTERM');
    await finished;
  }
  rmSync(dir, { recursive: true, force: true });
}
