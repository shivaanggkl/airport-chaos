// One supervised run at a time, outside Render, after staging release and safety checks.
// node scripts/staging-capacity.mjs --staging <live merge SHA> baseline
// ... --staging <SHA> public|mixed <pilots> [stability]  (15 minutes per stability half)
// AIRPORT_CHAOS_STAGING_PILOTS points outside Git to private JSON {origin,pilots:[{pilotId,cookie}]}.
// Reuse only authorized, onboarded test sessions. Put funded Duel pilots first.
// Verify recovery, logs and time-aligned Render metrics before advancing to another level.
import { spawn } from 'node:child_process';
import { constants, open, realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { STAGING_BACKEND_ORIGIN } from '../shared/native-transport.mjs';
import { fly, motionWindowMs, plan, PilotError } from './staging-pilots.mjs';

const origin = 'https://airport-chaos-staging.onrender.com';
const rungs = [5, 6, 8, 10, 15, 20, 25, 30, 32, 35, 50];
class Stop extends Error {}
function check(ok, reason) { if (!ok) throw new Stop(reason); }

export function options(argv) {
  const [flag, revision, scenario, size, kind] = argv;
  const count = Number(size ?? 0);
  const stability = kind === 'stability';
  check(flag === '--staging' && /^[a-f0-9]{40}$/.test(revision) &&
    (scenario === 'baseline' ? argv.length === 3 :
      ['public','mixed'].includes(scenario) && String(count) === size &&
      (argv.length === 4 ? rungs.includes(count) :
        argv.length === 5 && stability && Number.isInteger(count) && count >= 4 && count <= 40)),
    'Expected --staging, verified live SHA and a single permitted level');
  return { revision, scenario, count, stability, windows: stability ? 90 : 18 };
}

async function readPilots(file, count) {
  if (!count) return [];
  check(file && isAbsolute(file), 'Missing private staging pilot pool');
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await handle.stat();
    const root = fileURLToPath(new URL('../', import.meta.url));
    const path = await realpath(file);
    check(info.isFile() && info.uid === process.getuid() && !(info.mode & 0o077) && info.nlink === 1 &&
      info.size <= 65536 && !path.startsWith(root), 'Unsafe pilot pool');
    const pool = JSON.parse(await handle.readFile('utf8'));
    check(pool.origin === origin && Array.isArray(pool.pilots) && pool.pilots.length >= count, 'Insufficient staging fixtures');
    return pool.pilots.slice(0, count);
  } finally { await handle.close(); }
}

// Pin the relay's measured quota for the entire run, including ramp and reset.
function verifiedLimits(row, previous) {
  const { cores, memoryBytes } = row.limits ?? {};
  check((cores === 0.5 && memoryBytes === 512 * 1024 ** 2) ||
    (cores === 1 && memoryBytes === 2048 * 1024 ** 2), 'Missing or unsupported staging allocation');
  check(!previous || (cores === previous.cores && memoryBytes === previous.memoryBytes), 'Staging allocation changed');
  return row.limits;
}

// Both CPU fields are percentages of the measured quota. RAM peaks include cache.
export function safety() {
  let highCpu = 0, highDelay = 0, limits;
  return row => {
    limits = verifiedLimits(row, limits);
    for (const field of ['cpu', 'containerCpu', 'periods', 'throttledPeriods', 'throttledMs', 'peakContainerMemory',
      'p95', 'peakRss', 'meanRss', 'elapsedMs', 'lost', 'errors', 'locks', 'rejected',
      'accepted', 'overruns', 'bytes', 'sent', 'players', 'active', 'free', 'db', 'wal', 'dropped', 'buffered',
      'joins', 'totalResults']) {
      check(Number.isFinite(row[field]) && row[field] >= 0, 'Missing telemetry');
    }
    check(row.elapsedMs >= 9900 && row.elapsedMs < 12000, 'Incomplete observation window');
    check(row.db > 0 && row.free > 0 && !row.lost && !row.errors && !row.locks, 'Storage, server or delivery error');
    check(!row.rejected, 'Rejected pilot movement');
    const ram = row.memory?.container;
    check(Number.isSafeInteger(ram?.working) && ram.working >= 0 && ram.working <= ram.current &&
      ram.current > 0 && ram.current <= row.peakContainerMemory, 'Incomplete container memory');
    check(Math.max(row.peakRss, row.peakContainerMemory) < limits.memoryBytes * .9, 'RAM safety stop');
    highCpu = Math.max(row.cpu, row.containerCpu) >= 90 ? highCpu + 1 : 0;
    highDelay = row.p95 > 35 ? highDelay + 1 : 0;
    check(highCpu < 3 && highDelay < 3, 'Sustained safety limit');
  };
}

// Use elapsed time, including the fraction of the first bucket inside a trailing minute.
export function usage(rows, field) {
  let total = 0, duration = 0, sustained = 0, peak = 0;
  for (const [i, row] of rows.entries()) {
    const value = row[field];
    check(Number.isFinite(value), 'Incomplete resource metrics');
    total += value * row.elapsedMs;
    duration += row.elapsedMs;
    peak = Math.max(peak, value);
    let remaining = 60_000, weighted = 0;
    for (let j = i; j >= 0 && remaining > 0; j--) {
      const ms = Math.min(remaining, rows[j].elapsedMs);
      weighted += rows[j][field] * ms;
      remaining -= ms;
    }
    if (!remaining) sustained = Math.max(sustained, weighted / 60_000);
  }
  check(duration >= 60_000, 'No full minute of measurements');
  return { average: total / duration, peak, sustained };
}

// The public identity selects the operator's agent key. Never load a private key
// or negotiate updates to the trusted host keys during a measurement.
export function stagingSSH() {
  return ['-F', '/dev/null', '-T', '-i', join(homedir(), '.ssh', 'airport_chaos_render.pub'),
    '-oIdentitiesOnly=yes', '-oBatchMode=yes', '-oStrictHostKeyChecking=yes', '-oUpdateHostKeys=no',
    '-oPasswordAuthentication=no', '-oKbdInteractiveAuthentication=no', '-oForwardAgent=no',
    '-oClearAllForwardings=yes', '-oConnectTimeout=10', 'srv-db246fflot8c73dp2p40@ssh.oregon.render.com'];
}

function openMonitor(signal, fail) {
  const child = spawn('ssh', [...stagingSSH(), 'exec /usr/bin/python3 -ISu scripts/staging-relay.py'],
  { signal, stdio: ['pipe', 'pipe', 'ignore'] });
  const disconnected = () => fail('Staging monitor disconnected');
  child.on('error', disconnected);
  child.stdin.on('error', disconnected);
  child.stdout.on('error', disconnected);
  const lines = createInterface({ input: child.stdout });
  const iterator = lines[Symbol.asyncIterator]();
  return {
    async next(command) {
      if (command) child.stdin.write(command + '\n');
      const timer = setTimeout(disconnected, 15_000);
      try {
        const { value, done } = await iterator.next();
        check(!done && value.length <= 8192, 'No private staging metrics');
        const row = JSON.parse(value);
        check(Math.abs(row.at - Date.now()) < 5000, 'Stale or unsynchronized staging metrics');
        return row;
      } finally { clearTimeout(timer); }
    },
    close() { lines.close(); child.stdin.destroy(); child.kill(); },
  };
}

async function health(signal) {
  const start = performance.now();
  const response = await fetch(origin + '/health', {
    redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
  });
  check(response.ok && await response.text() === 'ok', 'Staging health failed');
  return performance.now() - start;
}

export function review(rows, summary, expected, pilots) {
  const seconds = summary.elapsedMs / 1000;
  check([summary.p50, summary.p95, summary.p99, seconds].every(Number.isFinite) &&
    seconds >= rows.length * 10 && seconds < rows.length * 10 + 8, 'Incomplete run');
  check(!summary.lost && !summary.locks && !summary.errors && !summary.rejected, 'Server or delivery error');
  const cpu = usage(rows, 'cpu');
  const rss = usage(rows, 'meanRss');
  rss.peak = Math.max(...rows.map(row => row.peakRss));
  const limits = verifiedLimits(summary);
  for (const row of rows) verifiedLimits(row, limits);
  const containerWorking = usage(rows.map(row => ({ elapsedMs: row.elapsedMs, working: row.memory?.container?.working })), 'working');
  const containerCpu = usage(rows, 'containerCpu');
  const sustainedCpu = Math.max(cpu.sustained, containerCpu.sustained);
  const sustainedMemory = Math.max(rss.sustained, containerWorking.sustained);
  check(summary.joins === (pilots?.joins ?? 0), 'Unexpected staging traffic');
  if (pilots) {
    check(Number.isInteger(summary.totalResults) && pilots.totalResults === summary.totalResults, 'Result delivery mismatch');
    for (const mode of Object.keys(expected)) {
      check(summary.activeSeconds[mode] > 0 && pilots.activeSeconds[mode] > 0, 'Missing active mode');
    }
    check(!pilots.unexpected && pilots.bytes && pilots.messages && pilots.boosts && pilots.shots &&
      [pilots.rttP95Ms, pilots.jitterMs, pilots.driverLagP95Ms].every(Number.isFinite) &&
      pilots.driverLagP95Ms < 35, 'Missing workload or saturated driver');
  }
  const exceeded = sustainedCpu > 70 || sustainedMemory > limits.memoryBytes * .75 || summary.p95 > 20;
  return { limits, cpu, rss, containerCpu, containerWorking, exceeded, repeat: !exceeded &&
    (sustainedCpu >= 65 || sustainedMemory >= limits.memoryBytes * .70 || summary.p95 > 18),
    deliveredBytesPerSecond: (pilots?.bytes ?? 0) / seconds,
    deliveredMessagesPerSecond: (pilots?.messages ?? 0) / seconds,
    // A passing process sample alone cannot authorize escalation or a launch cap.
    requiresReview: ['Render CPU, RAM, bandwidth and logs', 'active time, overruns and driver', 'post-run recovery'] };
}

export async function measure(config, monitor, startPilots, probe, output, cancel) {
  const { revision, scenario, count, windows, stability } = config;
  const target = count ? plan(scenario, count) : [];
  const expected = Object.fromEntries([...new Set(target)].map(m => [m, target.filter(x => x === m).length]));
  const observe = safety();
  let limits;
  async function receive(type, command) {
    const row = await monitor.next(command);
    check(row.type !== 'abort', 'Server safety stop');
    check(row.type === type && (type === 'summary' || row.revision === revision), 'Wrong release or monitor phase');
    limits = verifiedLimits(row, limits);
    if (type === 'ready' || type === 'reset') {
      const current = row.memory?.container?.current;
      check(Number.isSafeInteger(current) && current > 0 && current < limits.memoryBytes * .9, 'Unsafe initial container memory');
    }
    return row;
  }
  const ready = await receive('ready');
  check(ready.players === 0 && ready.matches === 0 && ready.db > 0 && ready.free > 0, 'Staging is not ready or exclusive');
  output({ scenario, count, stability, expected, ready, httpMs: await probe() });
  let team, starting, priorResults = 0, previousSkewMs;
  try {
    if (count) starting = startPilots().then(value => { team = value; });
    const window = async phase => {
      const row = await receive('window');
      const pilots = team?.snapshot();
      const observationSkewMs = pilots && pilots.observedAt - row.at;
      output({ phase, row, pilots, observationSkewMs });
      observe(row);
      // A ten-second server window can arrive after the pilot movement has expired.
      // Keep both observations for diagnosis and reject the run before comparing counts.
      if (pilots) {
        check(pilots.driverMaxTickGapMs >= 0 && pilots.driverMaxTickGapMs < motionWindowMs,
          'Staging pilot timer stalled');
        check(Math.abs(observationSkewMs) < motionWindowMs &&
          (previousSkewMs === undefined || Math.abs(observationSkewMs - previousSkewMs) < motionWindowMs),
          'Staging activity samples out of sync');
        previousSkewMs = observationSkewMs;
      }
      check(row.players <= count && row.joins <= (pilots?.joins ?? 0) && (count || !row.matches),
        'Unrelated traffic or lingering match');
      // SSH and WebSocket frames can arrive out of order. A terminal frame must
      // have reached its recipient by the next sample, and all must match at finish.
      check((pilots?.totalResults ?? 0) >= priorResults, 'Missing terminal result');
      priorResults = row.totalResults;
      if (phase !== 'ramp' && count) {
        check(pilots.active + pilots.transitions === count && row.accepted > 0 &&
          !pilots.unexpected && Number.isFinite(pilots.driverLagP95Ms) && pilots.driverLagP95Ms < 35,
          'Idle pilot or driver problem');
      }
      return { row, pilots };
    };
    if (count) {
      let warm;
      while (!warm) {
        const { row, pilots } = await window('ramp');
        check(row.at - ready.at < 150_000, 'Could not establish active workload');
        if (row.active === count && pilots?.active === count &&
          Object.entries(expected).every(([m, n]) => row.modes[m] === n && pilots.modes[m] === n)) warm = row;
      }
      let last = warm;
      while (last.at - warm.at < 60_000) last = (await window('warm')).row;
    }
    const reset = await receive('reset', 'reset');
    check(reset.joins <= (team?.snapshot().joins ?? 0), 'Unexpected staging traffic');
    team?.reset();
    output({ reset });
    const rows = [];
    for (let i = 0; i < windows; i++) {
      rows.push((await window('measure')).row);
      if (i + 1 < windows) output({ at: Date.now(), httpMs: await probe() });
    }
    const summary = await receive('summary', 'finish');
    const pilots = team?.snapshot();
    output({ summary, pilots });
    if (stability) check(pilots.reconnects && pilots.arrivals, 'Missing stability actions');
    output({ ...review(rows, summary, expected, pilots),
      dbDelta: rows.at(-1).db - reset.db, walDelta: rows.at(-1).wal - reset.wal });
  } finally {
    cancel();
    await starting;
    await team?.close();
  }
}

async function main() {
  const config = options(process.argv.slice(2));
  check(!process.env.RENDER && process.env.NODE_TLS_REJECT_UNAUTHORIZED !== '0' &&
    STAGING_BACKEND_ORIGIN === origin, 'External staging driver only');
  const pilots = await readPilots(process.env.AIRPORT_CHAOS_STAGING_PILOTS, config.count);
  const controller = new AbortController();
  const { signal } = controller;
  const fail = reason => controller.abort(new Stop(reason));
  const timer = setTimeout(() => fail('Staging driver deadline'), 20 * 60_000);
  const cancel = () => fail('Run cancelled');
  process.once('SIGINT', cancel);
  process.once('SIGTERM', cancel);
  let monitor;
  try {
    monitor = openMonitor(signal, fail);
    await measure(config, monitor, () => fly({ staging: true, pilots, scenario: config.scenario,
      stability: config.stability, signal, fail }).catch(error => {
        fail(error instanceof PilotError ? error.message : 'Pilot preflight failed');
      }), () => health(signal), record => console.log(JSON.stringify(record)), () => controller.abort());
  } catch (error) {
    throw signal.reason instanceof Stop ? signal.reason : error;
  } finally {
    clearTimeout(timer);
    controller.abort();
    monitor?.close();
    process.off('SIGINT', cancel);
    process.off('SIGTERM', cancel);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error instanceof Stop ? error.message : 'Staging run unverified. Check private fixtures, SSH and health.');
    process.exitCode = 1;
  });
}
