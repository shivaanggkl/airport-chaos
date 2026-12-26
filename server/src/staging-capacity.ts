import { chmodSync, mkdirSync, readFileSync, rmdirSync, statfsSync, statSync } from 'node:fs';
import { createServer, type Socket } from 'node:net';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { getHeapStatistics } from 'node:v8';
import { releaseEnvironment, stagingWebOrigin } from './release-config.js';

type Peer = { readyState: number; bufferedAmount: number };
const modesAtZero = () => ({ 'free-fly': 0, missions: 0, 'air-assault': 0, 'sky-duel': 0 });
type Mode = keyof ReturnType<typeof modesAtZero>;
type Source = {
  clients: ReadonlySet<Peer>;
  matches(): number;
  admission?(): { active: number; reservations: number; reconnectHolds: number; rejectedLaunches: number };
  observe(stats?: CapacityCounters): void;
};

const counts = () => ({ accepted: 0, rejected: 0, overruns: 0, sent: 0, bytes: 0, results: 0,
  dropped: 0, lost: 0, errors: 0, locks: 0 });

export class CapacityCounters {
  private motion = new WeakMap<Peer, { mode: Mode; at: number }>();
  counters = counts();
  joins = 0;
  totalResults = 0;
  buffered = 0;

  moved(peer: Peer, mode: Mode, at: number) {
    const previous = this.motion.get(peer);
    if (previous?.mode === mode) previous.at = at;
    else this.motion.set(peer, { mode, at });
    this.counters.accepted++;
  }

  activity(clients: Source['clients'], now: number, modes = modesAtZero()) {
    let active = 0;
    for (const peer of clients) {
      const motion = this.motion.get(peer);
      if (peer.readyState !== 1 || !motion || now - motion.at > 1500) continue;
      modes[motion.mode]++;
      active++;
    }
    return { players: clients.size, active, modes };
  }

  // Count actual recipient sends, including fan-out. Reconcile against client receipts.
  frame(peer: Peer, encoded: string, message: object, sent: boolean) {
    const m = message as { type?: string; attempt?: { status?: string }; phase?: string };
    this.buffered = Math.max(this.buffered, peer.bufferedAmount);
    if (!sent) {
      if (m.type === 'state') this.counters.dropped++;
      else this.counters.lost++;
      return;
    }
    this.counters.sent++;
    this.counters.bytes += Buffer.byteLength(encoded);
    if (m.type === 'skyDuelResult' || (m.type === 'airAssault' && m.phase === 'finished') ||
        (m.type === 'journeyAttempt' && (m.attempt?.status === 'COMPLETED' || m.attempt?.status === 'FAILED'))) {
      this.counters.results++;
      this.totalResults++;
    }
  }

  error(error: unknown) {
    this.counters.errors++;
    if (error instanceof Error && /SQLITE_(BUSY|LOCKED)|database (?:table )?is (?:locked|busy)/i.test(error.message))
      this.counters.locks++;
  }
}

// Validate the two authorized Render allocations from cgroup v2, never host RAM or CPU count.
export function capacityLimits(cpuMax: string, memoryMax: string) {
  const match = /^([1-9]\d*)[ \t]+([1-9]\d*)$/.exec(cpuMax);
  const quota = Number(match?.[1]), period = Number(match?.[2]);
  if (!Number.isSafeInteger(quota) || !Number.isSafeInteger(period) || !/^\d+$/.test(memoryMax)) return null;
  const cores = quota / period, memoryBytes = Number(memoryMax);
  if ((cores === 0.5 && memoryBytes === 512 * 1024 ** 2) ||
      (cores === 1 && memoryBytes === 2048 * 1024 ** 2)) return { cores, memoryBytes };
  return null;
}

function groupValue(name: string) {
  try { return readFileSync('/sys/fs/cgroup/' + name, 'utf8').trim(); }
  catch { return ''; }
}

// A low average over ten seconds can hide short quota stalls. Missing or reset
// kernel counters mean unknown, even when the process CPU sample is valid.
export function cpuWindow(before: string, after: string, allocation: number) {
  function delta(field: string, scale = 1) {
    const pattern = new RegExp('^' + field + ' (\\d+)$', 'm');
    const from = Number(pattern.exec(before)?.[1]);
    const to = Number(pattern.exec(after)?.[1]);
    return Number.isSafeInteger(from) && Number.isSafeInteger(to) && to >= from ? (to - from) * scale : null;
  }
  return { containerCpu: delta('usage_usec', allocation), periods: delta('nr_periods'),
    throttledPeriods: delta('nr_throttled'), throttledMs: delta('throttled_usec', 0.001) };
}

// Instantaneous cgroup v2 bytes. Only exclude inactive file pages, as in
// backup admission. This never replaces the cache-inclusive peak or abort.
export function containerMemory(current: string, stat: string) {
  const bytes = (value?: string) => {
    const n = Number(value);
    return value && /^\d+$/.test(value) && Number.isSafeInteger(n) ? n : null;
  };
  const total = bytes(current);
  const inactiveFile = bytes(/^inactive_file (\d+)$/m.exec(stat)?.[1]);
  return {
    current: total,
    anon: bytes(/^anon (\d+)$/m.exec(stat)?.[1]),
    file: bytes(/^file (\d+)$/m.exec(stat)?.[1]),
    inactiveFile,
    working: total !== null && inactiveFile !== null && inactiveFile <= total ? total - inactiveFile : null,
  };
}

function measure(socket: Socket, source: Source, database: string, revision: string, readGroup: typeof groupValue) {
  socket.on('error', () => socket.destroy());
  const readLimits = () => capacityLimits(readGroup('cpu.max'), readGroup('memory.max'));
  const limits = readLimits();
  if (!limits) {
    socket.end(JSON.stringify({ type: 'abort', at: Date.now() }) + '\n', () => socket.destroy());
    return;
  }
  const { cores, memoryBytes } = limits;
  const sameLimits = () => {
    const current = readLimits();
    return current?.cores === cores && current.memoryBytes === memoryBytes;
  };
  const stats = new CapacityCounters();
  const run = monitorEventLoopDelay({ resolution: 10 });
  const window = monitorEventLoopDelay({ resolution: 10 });
  let start = performance.now(), last = start, cpu = process.cpuUsage(), container = '';
  let prior = counts(), peakRss = 0, peakContainerMemory = 0, samples = 0, sumRss = 0;
  let activeSeconds = modesAtZero(), activeSamples = 0;
  let reporting: NodeJS.Timeout;
  let closed = false;
  function stop() {
    if (closed) return;
    closed = true;
    clearTimeout(expiry);
    clearInterval(sampling);
    clearInterval(reporting);
    window.disable();
    run.disable();
    source.observe(undefined);
  }
  const expiry = setTimeout(() => socket.destroy(), 20 * 60_000);
  const sampling = setInterval(() => {
    stats.activity(source.clients, Date.now(), activeSeconds);
    activeSamples++;
    const rss = process.memoryUsage.rss();
    sumRss += rss;
    samples++;
    peakRss = Math.max(peakRss, rss);
    const current = Number(readGroup('memory.current'));
    if (!Number.isSafeInteger(current) || current <= 0) return end({ type: 'abort' });
    peakContainerMemory = Math.max(peakContainerMemory, current);
    if (Math.max(peakRss, peakContainerMemory) >= memoryBytes * 0.9) end({ type: 'abort' });
  }, 1000);
  function end(event: object) {
    stop();
    socket.end(JSON.stringify({ ...event, limits, at: Date.now(), joins: stats.joins }) + '\n');
  }
  function report(type: 'ready' | 'reset' | 'window') {
    try {
      const at = Date.now(), now = performance.now(), elapsedMs = now - last;
      const next = process.cpuUsage(), usage = readGroup('cpu.stat');
      const allocation = type === 'window' ? 100 / (elapsedMs * 1000 * cores) : 0;
      const quota = cpuWindow(type === 'ready' ? usage : container, usage, allocation);
      const ram = containerMemory(readGroup('memory.current'), readGroup('memory.stat'));
      if (!sameLimits() || !Object.values(quota).every(Number.isFinite) || !Object.values(ram).every(Number.isFinite) ||
          !ram.current || ram.current >= memoryBytes * 0.9) return end({ type: 'abort' });
      const { bsize, bavail } = statfsSync(database);
      const delta = counts();
      for (const key of Object.keys(delta) as (keyof typeof delta)[]) delta[key] = stats.counters[key] - prior[key];
      // Only at the private reporting cadence. Array buffers are included in
      // external. V8 malloc excludes other native allocators such as SQLite.
      const { rss, heapUsed, heapTotal, external, arrayBuffers } = process.memoryUsage();
      const { total_physical_size, malloced_memory } = getHeapStatistics();
      const event = { type, at, revision, limits, rss, joins: stats.joins, totalResults: stats.totalResults,
        memory: { heapUsed, heapTotal, v8Physical: total_physical_size, v8Malloced: malloced_memory,
          external, arrayBuffers, container: ram },
        ...stats.activity(source.clients, at), matches: source.matches(), admission: source.admission?.(),
        db: statSync(database).size, wal: statSync(database + '-wal', { throwIfNoEntry: false })?.size ?? 0, free: bsize * bavail,
        ...(type === 'window' && { ...delta, elapsedMs, buffered: stats.buffered,
          p95: window.count ? window.percentile(95) / 1e6 : null,
          cpu: (next.user - cpu.user + next.system - cpu.system) * allocation,
          ...quota, peakContainerMemory: Math.max(peakContainerMemory, ram.current),
          meanRss: samples ? sumRss / samples : rss, peakRss: Math.max(peakRss, rss) }) };
      prior = { ...stats.counters };
      cpu = next;
      last = now;
      container = usage;
      stats.buffered = peakRss = peakContainerMemory = sumRss = samples = 0;
      window.reset();
      if (!socket.write(JSON.stringify(event) + '\n')) socket.destroy();
    } catch { socket.destroy(); }
  }
  function reset(type: 'ready' | 'reset') {
    clearInterval(reporting);
    stats.counters = counts();
    activeSeconds = modesAtZero();
    activeSamples = 0;
    start = performance.now();
    run.reset();
    report(type);
    if (!closed) reporting = setInterval(() => report('window'), 10_000);
  }

  socket.once('close', stop);
  socket.setEncoding('utf8');
  let input = '';
  socket.on('data', chunk => {
    input += chunk;
    if (closed || input.length > 8) return socket.destroy();
    if (!input.includes('\n')) return;
    if (input === 'reset\n') reset('reset');
    else if (input === 'finish\n' && run.count && sameLimits()) end({ type: 'summary', elapsedMs: performance.now() - start,
      ...stats.counters, totalResults: stats.totalResults, activeSeconds, activeSamples,
      p50: run.percentile(50) / 1e6, p95: run.percentile(95) / 1e6, p99: run.percentile(99) / 1e6 });
    else socket.destroy();
    input = '';
  });
  source.observe(stats);
  run.enable();
  window.enable();
  reset('ready');
}

// Private operator IPC only. No collection without a connected reader. Never
// reuse a pre-existing path or interrupt gameplay if diagnostics are unavailable.
export function startStagingCapacity(source: Source, env = process.env, readGroup = groupValue) {
  const revision = env.RENDER_GIT_COMMIT, database = env.AIRPORT_CHAOS_PROFILE_DB;
  if (releaseEnvironment(env) !== 'staging' || env.RENDER_EXTERNAL_URL !== stagingWebOrigin ||
      !revision || !/^[0-9a-f]{40}$/.test(revision) || !database) return;
  const directory = '/tmp/airport-chaos-07b-' + process.pid;
  const path = directory + '/metrics.sock';
  try { mkdirSync(directory, { mode: 0o700 }); } catch { return; }
  let reader: Socket | undefined;
  const server = createServer(socket => {
    if (reader) return socket.destroy();
    reader = socket;
    socket.once('close', () => { reader = undefined; });
    measure(socket, source, database, revision, readGroup);
  });
  const close = () => {
    reader?.destroy();
    server.close();
    try { rmdirSync(directory); } catch { /* Never remove unrelated files. */ }
  };
  server.on('error', close);
  server.listen(path, () => {
    try { chmodSync(path, 0o600); } catch { close(); }
  });
  server.unref();
  return close;
}
