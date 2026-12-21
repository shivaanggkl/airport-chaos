import assert from 'node:assert/strict';
import test from 'node:test';
import { measure, options, review, safety, stagingSSH, usage } from './staging-capacity.mjs';

const revision = 'a'.repeat(40);
const args = ['--staging', revision, 'public', '10'];
const MiB = 1024 ** 2;
const starter = { cores: 0.5, memoryBytes: 512 * MiB };
const standard = { cores: 1, memoryBytes: 2048 * MiB };
const window = {
  revision, type: 'window', elapsedMs: 10000, players: 10, active: 10, joins: 10,
  limits: starter, containerCpu: 42, periods: 100, throttledPeriods: 1, throttledMs: 15,
  peakContainerMemory: 340 * MiB, memory: { container: { current: 320 * MiB, working: 300 * MiB } },
  modes: { 'free-fly': 10 }, matches: 0, db: 1, wal: 0, free: 1000, accepted: 1000, sent: 1,
  bytes: 10, buffered: 0, lost: 0, errors: 0, locks: 0, rejected: 0, overruns: 0, dropped: 0,
  peakRss: 250e6, meanRss: 200e6, cpu: 40, p95: 12, totalResults: 0,
};

test('private relay pins the staging host and uses only the selected agent identity', () => {
  const ssh = stagingSSH();
  assert.equal(ssh.at(-1), 'srv-db246fflot8c73dp2p40@ssh.oregon.render.com');
  assert.match(ssh[ssh.indexOf('-i') + 1], /\/airport_chaos_render\.pub$/);
  for (const option of ['StrictHostKeyChecking=yes', 'UpdateHostKeys=no', 'BatchMode=yes', 'IdentitiesOnly=yes',
    'ForwardAgent=no', 'ClearAllForwardings=yes', 'PasswordAuthentication=no', 'KbdInteractiveAuthentication=no'])
    assert.ok(ssh.includes('-o' + option));
});

test('only explicit staging, a specific revision and bounded durations and levels', () => {
  for (const invalid of [['--other', ...args.slice(1)], ['--staging', 'qa', 'baseline'],
    [...args, 'https://example.invalid'], ...['0', '7', '21', '31', '33', '51', 'NaN', '10.5'].map(n => [...args.slice(0,3), n])])
    assert.throws(() => options(invalid));
  assert.equal(options(args).windows, 18);
  for (const level of [6, 10, 15, 20, 25, 30, 32, 35, 50]) {
    for (const scenario of ['public', 'mixed']) {
      const parsed = options(['--staging', revision, scenario, String(level)]);
      assert.equal(parsed.count, level);
      assert.equal(parsed.windows, 18);
    }
  }
  assert.equal(options(['--staging', revision, 'baseline']).count, 0);
  assert.equal(options([...args, 'stability']).windows, 90);
});

test('trailing minute and peak differ, and safety stops use consecutive independent windows', () => {
  const rows = [0, 40, 50, 60, 70, 80, 90].map(cpu => ({ ...window, cpu }));
  assert.deepEqual(usage(rows, 'cpu'), { average: 390 / 7, sustained: 65, peak: 90 });
  for (const invalid of [{ peakContainerMemory: 484e6 }, { peakRss: 484e6 }, { lost: 1 }, { locks: 1 },
    { rejected: 1 }, { cpu: null }, { elapsedMs: 4000 }]) assert.throws(() => safety()({ ...window, ...invalid }));
  for (const readings of [{ cpu: 90 }, { containerCpu: 90 }, { p95: 35.1 }]) {
    const observe = safety(), hot = { ...window, ...readings };
    observe(hot); observe(hot); observe(window); observe(hot); observe(hot);
    assert.throws(() => observe(hot));
  }
});

test('low process RSS and CPU cannot clear a sustained container failure', () => {
  const rows = Array.from({ length: 6 }, () => ({ ...window, containerCpu: 50,
    memory: { container: { working: 384 * 1024 ** 2 } } }));
  const result = () => review(rows, { limits: starter, elapsedMs: 60000, joins: 0, p50: 10, p95: 12, p99: 16 }, {});
  assert.equal(result().exceeded, false);
  for (const row of rows) row.memory.container.working = 396.3125 * 1024 ** 2;
  assert.equal(result().exceeded, true);
  assert.equal(result().containerWorking.sustained, 396.3125 * 1024 ** 2);
  for (const row of rows) {
    row.memory.container.working = 300 * 1024 ** 2;
    row.containerCpu = 71;
  }
  assert.equal(result().exceeded, true);
  rows[0].memory.container.working = null;
  assert.throws(result, /Incomplete resource metrics/);
});

test('quota-relative limits reject gaps and mixed allocations, preserving the 90% peak and 75% sustained stops', async () => {
  for (const limits of [starter, standard]) {
    const peak = limits.memoryBytes * .9;
    const observe = safety();
    observe({ ...window, limits, peakContainerMemory: Math.floor(peak) });
    assert.throws(() => observe({ ...window, limits, peakContainerMemory: Math.ceil(peak) }), /RAM safety stop/);
    const rows = Array.from({ length: 6 }, () => ({ ...window, limits, memory: { container: { working: limits.memoryBytes * .75 } } }));
    const result = () => review(rows, { limits, elapsedMs: 60000, joins: 0, p50: 10, p95: 12, p99: 16 }, {});
    assert.equal(result().exceeded, false);
    for (const row of rows) row.memory.container.working++;
    assert.equal(result().exceeded, true);
  }
  const upgraded = fixture({}, undefined, standard);
  await upgraded.run();
  assert.deepEqual(upgraded.emitted.at(-1).limits, standard);
  for (const change of [{ limits: null }, { limits: { ...starter, cores: 1 } }, { limits: standard },
      { peakContainerMemory: null }, { containerCpu: null }, { memory: {} }, { throttledPeriods: null }]) {
    const invalid = fixture(change);
    await assert.rejects(invalid.run, /allocation|Missing telemetry|Incomplete container memory/);
    assert.ok(invalid.cleaned());
  }
});

function fixture(change = {}, pilotSample = () => ({}), limits = starter) {
  let at = 0, reset, closed = false, cancelled = false;
  const emitted = [];
  const monitor = { async next(command) {
    if (!at) return { ...window, limits, type: 'ready', players: 0, at: ++at };
    if (command === 'reset') return { ...window, limits, type: 'reset', at: reset = at };
    if (command === 'finish') return { type: 'summary', limits, at, elapsedMs: at - reset, p50: 10, p95: 19,
      p99: 26, joins: 10, totalResults: 0, activeSeconds: { 'free-fly': 1800 } };
    return { ...window, limits, at: at += 10000, ...change };
  } };
  const team = { snapshot: () => ({ ...window, transitions: 0, messages: 1, totalResults: 0,
    boosts: 2, shots: 5, rttP95Ms: 40, jitterMs: 7, driverLagP95Ms: 3, activeSeconds: { 'free-fly': 1800 },
    observedAt: at + 10, driverMaxTickGapMs: 108, ...pilotSample(at, reset) }),
    reset() {}, async close() { closed = true; } };
  return { run: () => measure(options(args), monitor, async () => team, async () => 50,
    row => emitted.push(row), () => { cancelled = true; }), emitted, cleaned: () => closed && cancelled };
}

test('a stale relay or a single driver stall invalidates the sample without extending pilot activity', async () => {
  // Replay the measured lower bound: 11.579 seconds on the driver for a ten-second server interval.
  for (const [sample, reason] of [
    [at => ({ observedAt: at + 1589, active: 7 }), /out of sync/],
    [at => ({ observedAt: at + 1500 }), /out of sync/],
    [at => ({ observedAt: at - 1490 }), /out of sync/],
    [() => ({ driverMaxTickGapMs: 1675 }), /pilot timer stalled/],
    [() => ({ active: 7 }), /Idle pilot/],
  ]) {
    const run = fixture({}, (at, reset) => at - reset === 60000 ? sample(at) : {});
    await assert.rejects(run.run, reason);
    const last = run.emitted.at(-1);
    assert.equal(last.phase, 'measure');
    assert.equal(last.row.active, 10);
    assert.equal(last.pilots.active, sample(last.row.at).active ?? 10);
    assert.equal(last.observationSkewMs, last.pilots.observedAt - last.row.at);
    assert.equal(last.pilots.driverLagP95Ms, 3);
    assert.ok(run.cleaned());
  }
});

test('measurement starts after activity and warmup, uses whole-run p95, cleans up on success or interruption', async () => {
  const ok = fixture();
  await ok.run();
  assert.equal(ok.emitted.filter(r => r.phase === 'warm').length, 6);
  assert.equal(ok.emitted.filter(r => r.phase === 'measure').length, 18);
  assert.equal(ok.emitted.at(-1).repeat, true);
  assert.ok(ok.cleaned());
  for (const failure of [{ active: 0 }, { joins: 11 }, { type: 'abort' }, { revision: 'wrong' }, { errors: 1 }, { totalResults: 1 }]) {
    const bad = fixture(failure);
    await assert.rejects(bad.run);
    assert.ok(bad.cleaned());
    assert.equal(bad.emitted.some(r => r.summary), false);
  }
});
