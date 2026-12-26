import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, statSync } from 'node:fs';
import { createConnection } from 'node:net';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { CapacityCounters, capacityLimits, containerMemory, cpuWindow, startStagingCapacity } from './staging-capacity.js';

const MiB = 1024 ** 2;
const standard = { cores: 1, memoryBytes: 2048 * MiB };
const group: Record<string, string> = {
  'cpu.max': '100000 100000',
  'memory.max': String(standard.memoryBytes),
  'cpu.stat': 'usage_usec 20000\nnr_periods 5\nnr_throttled 1\nthrottled_usec 500',
  'memory.current': String(600 * MiB),
  'memory.stat': 'anon 226\nfile 195\nkernel 13\nactive_file 157\ninactive_file 38',
};

test('derive approved CPU and RAM pairs from cgroup v2 only', () => {
  const small = String(512 * MiB), large = String(2048 * MiB);
  assert.deepEqual(capacityLimits('10000 20000', small), { cores: 0.5, memoryBytes: 512 * MiB });
  assert.deepEqual(capacityLimits('100000 100000', large), standard);
  for (const [cpu, ram] of [['10000 20000', large], ['10000 10000', small], ['max 100000', large],
      ['10000 10000', 'max'], ['10000 10000', ''], ['10000 10000 10000', large], ['', large], ['0 0', large]]) {
    assert.equal(capacityLimits(cpu, ram), null);
  }
});

test('working memory excludes only inactive file cache, with unknowns when counters are unavailable', () => {
  const stat = 'anon 226\nfile 195\nkernel 13\nactive_file 157\ninactive_file 38\n';
  assert.deepEqual(containerMemory('434', stat),
    { current: 434, anon: 226, file: 195, inactiveFile: 38, working: 396 });
  assert.equal(containerMemory('434', 'inactive_file 0').working, 434);
  assert.equal(containerMemory('434', 'active_file 157').working, null);
  assert.equal(containerMemory('30', stat).working, null);
  assert.deepEqual(containerMemory('', ''), { current: null, anon: null, file: null, inactiveFile: null, working: null });
});

test('quota counters distinguish short throttling from absent or reset samples', () => {
  const first = 'usage_usec 20000\nnr_periods 5\nnr_throttled 1\nthrottled_usec 500';
  const last = 'usage_usec 1020000\nnr_periods 105\nnr_throttled 4\nthrottled_usec 42000';
  const allocation = 100 / 5_000_000;
  assert.deepEqual(cpuWindow(first, last, allocation),
    { containerCpu: 20, periods: 100, throttledPeriods: 3, throttledMs: 41.5 });
  assert.equal(cpuWindow(first, first, allocation).throttledMs, 0);
  for (const previous of ['', last]) assert.deepEqual(cpuWindow(previous, first, allocation),
    { containerCpu: null, periods: null, throttledPeriods: null, throttledMs: null });
});

const origin = 'https://airport-chaos-staging.onrender.com';
const env = {
  RENDER: 'true', NODE_ENV: 'production', RENDER_SERVICE_ID: 'srv-db246fflot8c73dp2p40',
  RENDER_GIT_BRANCH: 'staging', RENDER_GIT_COMMIT: '1'.repeat(40), RENDER_EXTERNAL_URL: origin,
  AIRPORT_CHAOS_WEB_ORIGIN: origin, AIRPORT_CHAOS_PROFILE_DB: import.meta.filename,
};
const directory = '/tmp/airport-chaos-07b-' + process.pid;
const path = directory + '/metrics.sock';
const peer = { readyState: 1, bufferedAmount: 100 };

test('only the exact staging release can start telemetry', () => {
  const source = { clients: new Set([peer]), matches: () => 0, observe: () => assert.fail() };
  for (const change of [{ RENDER_GIT_BRANCH: 'qa' }, { RENDER_SERVICE_ID: 'other' }, { NODE_ENV: 'test' },
      { IS_PULL_REQUEST: 'true' }, { RENDER_EXTERNAL_URL: origin + '.invalid' }, { AIRPORT_CHAOS_WEB_ORIGIN: '' },
      { RENDER_GIT_COMMIT: '' }]) {
    assert.equal(startStagingCapacity(source, { ...env, ...change }), undefined);
  }
  assert.equal(existsSync(directory), false);
});

test('active pilots require recent motion in a mode and a connected socket', () => {
  const stats = new CapacityCounters();
  const idle = { ...peer }, gone = { ...peer, readyState: 3 };
  const clients = new Set([peer, idle, gone]);
  stats.moved(peer, 'missions', 100);
  stats.moved(peer, 'missions', 200);
  stats.moved(gone, 'free-fly', 200);
  assert.deepEqual(stats.activity(clients, 1700), {
    players: 3, active: 1, modes: { 'free-fly': 0, missions: 1, 'air-assault': 0, 'sky-duel': 0 },
  });
  assert.equal(stats.activity(clients, 1701).active, 0);
});

test('private telemetry has one reader, separate windows, clean reset and no persistent data', { timeout: 4000 }, async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let stats: CapacityCounters | undefined;
  const counters = { ...group };
  const close = startStagingCapacity({ clients: new Set([peer]), matches: () => 0, observe: s => { stats = s; } },
    env, name => counters[name]);
  assert.ok(close);
  t.after(close);
  const socket = createConnection(path);
  t.after(() => socket.destroy());
  const lines = createInterface({ input: socket })[Symbol.asyncIterator]();
  async function read(type: string) {
    const { value } = await lines.next();
    assert.ok(value && !value.includes('private'));
    const event = JSON.parse(value);
    assert.equal(event.type, type);
    assert.deepEqual(event.limits, standard);
    if (type !== 'summary') {
      assert.ok(event.rss > 0 && event.memory.heapUsed > 0 && event.memory.heapTotal >= event.memory.heapUsed);
      assert.ok(event.memory.v8Physical > 0 && event.memory.v8Malloced >= 0);
      assert.ok(event.memory.external > 0 && event.memory.arrayBuffers >= 0);
      assert.ok(value.length < 8192);
    }
    return event;
  }
  const ready = await read('ready');
  assert.equal(ready.joins, 0);
  assert.equal(ready.revision, env.RENDER_GIT_COMMIT);
  assert.equal(ready.db, statSync(import.meta.filename).size);
  assert.equal(ready.wal, 0);
  assert.ok(ready.free > 0);
  assert.equal(statSync(directory).mode & 0o777, 0o700);
  assert.equal(statSync(path).mode & 0o777, 0o600);
  await once(createConnection(path), 'close');
  assert.ok(stats);
  stats.joins++;
  stats.frame(peer, 'private', { type: 'skyDuelResult' }, true);
  stats.error(Error('private'));
  socket.write('reset\n');
  assert.equal((await read('reset')).joins, 1);
  stats.moved(peer, 'free-fly', Date.now());
  stats.frame(peer, 'a', { type: 'state' }, false);
  stats.frame(peer, 'b', { type: 'airAssault', phase: 'finished' }, true);
  stats.frame(peer, 'é', { type: 'journeyAttempt', attempt: { status: 'COMPLETED' } }, true);
  stats.frame(peer, 'c', { type: 'skyDuelResult' }, false);
  stats.error(Error('database is locked private'));
  counters['cpu.stat'] = group['cpu.stat'].replace('20000', '21000');
  await wait(70); // real 10 ms event-loop histogram, synthetic reporting interval
  t.mock.timers.tick(10_000);
  const first = await read('window');
  assert.ok(Math.abs(first.containerCpu * first.elapsedMs - 100) < 1e-6);
  assert.equal(first.peakContainerMemory, 600 * MiB);
  assert.equal(first.sent, 2);
  assert.equal(first.joins, 1);
  assert.equal(first.bytes, 3);
  assert.equal(first.errors, 1);
  assert.equal(first.locks, 1);
  assert.equal(first.dropped, 1);
  assert.equal(first.lost, 1);
  assert.equal(first.buffered, 100);
  assert.ok(first.p95 > 0 && first.peakRss > 0);
  t.mock.timers.tick(10_000);
  assert.equal((await read('window')).sent, 0);
  socket.write('finish\n');
  const summary = await read('summary');
  assert.equal(summary.results, 2);
  assert.equal(summary.joins, 1);
  assert.ok(summary.activeSamples > 0);
  assert.equal(summary.activeSeconds['free-fly'], summary.activeSamples);
  assert.equal(summary.totalResults, 3);
  assert.ok(summary.p99 >= summary.p95 && summary.p95 >= summary.p50 && summary.p50 > 0);
  assert.equal(stats, undefined);
  await once(socket, 'close');
});

test('relay aborts on unsupported, changing or incomplete allocations and cache-inclusive pressure', { timeout: 4000 }, async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  for (const change of [null, { 'memory.current': '' }, { 'memory.current': String(1844 * MiB) },
      { 'cpu.max': '50000 100000', 'memory.max': String(512 * MiB), 'memory.current': String(128 * MiB) },
      { 'memory.stat': '' }, { 'cpu.stat': '' }]) {
    const counters: Record<string, string> = change ? { ...group } : { ...group, 'cpu.max': 'max 100000' };
    const close = startStagingCapacity({ clients: new Set(), matches: () => 0, observe() {} }, env, name => counters[name]);
    assert.ok(close);
    try {
      const socket = createConnection(path);
      const closed = once(socket, 'close');
      const lines = createInterface({ input: socket })[Symbol.asyncIterator]();
      if (change) {
        assert.equal(JSON.parse((await lines.next()).value).type, 'ready');
        Object.assign(counters, change);
        t.mock.timers.tick(10_000);
      }
      assert.equal(JSON.parse((await lines.next()).value).type, 'abort');
      await closed;
    } finally { close(); }
  }
});
