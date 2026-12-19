// Loaded only in the disposable server child of performance-local.mjs (Node 22.15+).
import { createHistogram, monitorEventLoopDelay, PerformanceObserver } from 'node:perf_hooks';
import { CapacityCounters } from '../server/dist/staging-capacity.js';
import { DatabaseSync, StatementSync } from 'node:sqlite';
import { registerHooks } from 'node:module';
import { once } from 'node:events';
import { createServer } from 'node:net';

if (!process.send || process.env.NODE_ENV !== 'test' || !process.env.AIRPORT_CHAOS_PROFILE_DB)
  throw Error('Run through performance-local.mjs');
process.on('disconnect', () => process.exit(1));

const histograms = new Map();
const capacity = new CapacityCounters();
const gc = createHistogram();
new PerformanceObserver(list => {
  for (const entry of list.getEntries()) gc.record(Math.max(1, Math.round(entry.duration * 1e6)));
}).observe({ entryTypes: ['gc'] });
const lag = monitorEventLoopDelay({ resolution: 10 });
const windowLag = monitorEventLoopDelay({ resolution: 10 });
lag.enable();
windowLag.enable();
let dropped = 0, rejected = 0, lockErrors = 0, slowTicks = 0, missed = 0;
function record(name, start) {
  let h = histograms.get(name);
  if (!h) histograms.set(name, h = createHistogram({ figures: 2 }));
  const ms = performance.now() - start;
  h.record(Math.max(1, Math.round(ms * 1e6)));
  return ms;
}
function summary(h) {
  return { count: h.count, avg: h.mean / 1e6, p50: h.percentile(50) / 1e6,
    p95: h.percentile(95) / 1e6, p99: h.percentile(99) / 1e6, max: h.max / 1e6 };
}

// Time callbacks without changing their periods. A missed deadline means a
// whole additional period elapsed, not millisecond-level timer drift.
const interval = globalThis.setInterval;
globalThis.setInterval = (fn, ms, ...args) => {
  const name = fn.toString().match(/updateProjectiles|tickAirAssault|skyDuelTick|updateCityHeat|updateTerritories|tickMissions|expirePausedJourneys|updateReinforcementWaves|updateBots|reconcileBots|updateDynamicEvents|updateFighterTrialExpiries|updateRepairStations|updateFormations|awaitingPong|analyticsStore|portalFlights|expirePvpChallenges/)?.[0];
  if (!name) return interval(fn, ms, ...args);
  const label = name + ':' + ms;
  let last = performance.now();
  return interval(function (...a) {
    const start = performance.now();
    missed += Math.max(0, Math.floor((start - last) / ms) - 1);
    last = start;
    try { return fn.apply(this, a); }
    finally { if (record(label, start) >= ms) slowTicks++; }
  }, ms, ...args);
};

const transactions = new WeakMap();
const categories = new WeakMap();
function instrument(proto, method) {
  const original = proto[method];
  proto[method] = function (...args) {
    const start = performance.now();
    try {
      const result = original.apply(this, args);
      if (method === 'exec') {
        if (/^BEGIN/i.test(args[0])) transactions.set(this, { start });
        if (/^COMMIT/i.test(args[0])) record('db.commit', start);
        if (/^(?:COMMIT|ROLLBACK)/i.test(args[0])) {
          const tx = transactions.get(this);
          if (tx && /^COMMIT/i.test(args[0])) record(tx.wallet ? 'db.walletTransaction' : 'db.transaction', tx.start);
          transactions.delete(this);
        }
      } else if (method === 'prepare') {
        if (/^\s*(?:UPDATE|INSERT|DELETE|REPLACE)/i.test(args[0])) {
          const sql = args[0];
          const kind = /wallet_transactions/i.test(sql) ? 'wallet' : /journey/i.test(sql) ? 'journey'
            : /analytics/i.test(sql) ? 'analytics' : /player_profiles/i.test(sql) ? 'profile' : 'other';
          categories.set(result, { db: this, kind });
        }
      } else {
        const info = categories.get(this);
        if (info) {
          record('write.' + info.kind, start);
          const tx = transactions.get(info.db);
          if (tx && info.kind === 'wallet') tx.wallet = true;
        }
      }
      return result;
    } catch (error) {
      if (/busy|locked/i.test(error.message)) lockErrors++;
      throw error;
    } finally { record('db.' + method, start); }
  };
}
for (const method of ['prepare','exec']) instrument(DatabaseSync.prototype, method);
for (const method of ['get','all','run']) instrument(StatementSync.prototype, method);

// Expose counts in this child only. Never create an HTTP diagnostics route,
// write a modified build, change a rate limit or import probes in release code.
const entry = import.meta.resolve('../server/dist/index.js');
globalThis.performanceCapacity = capacity;
globalThis.countReject = () => rejected++;
globalThis.countDrop = () => dropped++;
const hook = registerHooks({ load(url, context, next) {
  const module = next(url, context);
  if (url !== entry) return module;
  let source = module.source.toString();
  for (const [needle, replacement] of [
    ["httpServer.listen(port, '0.0.0.0'", "httpServer.listen(port, '127.0.0.1'"],
    ['function logTransformReject(playerId, player, reason, distance, allowed, now) {', '$& globalThis.countReject();'],
    ['const sent = deliverFrame(socket, encoded, messageType(message));', '$& if (!sent) globalThis.countDrop();'],
  ]) {
    if (!source.includes(needle)) throw Error('Update the local probe for this server build: ' + needle);
    source = source.replace(needle, replacement);
  }
  source += `
    capacity = globalThis.performanceCapacity;
    globalThis.performancePeers = server.clients;
    globalThis.performanceServer = httpServer;
    globalThis.activeCounts = () => ({
      sockets: playerSockets.size, humans: [...players.values()].filter(p => !p.isBot).length,
      bots: [...players.values()].filter(p => p.isBot).length, projectiles: projectiles.size,
      missions: playerJourneyAttempts.size, assault: airAssaultEncounters.size, duels: skyDuelSessions.size,
      queue: skyDuelQueue.size, portals: portalFlights.size, challenges: pvpChallenges.size,
      maxBuffered: Math.max(0, ...[...server.clients].map(client => client.bufferedAmount))
    });
  `;
  return { ...module, source };
}});
await import(entry);
hook.deregister();
if (!performanceServer.listening) await once(performanceServer, 'listening');
// The second loopback family provides another real source IP on machines
// without IPv4 aliases. Use the same HTTP parser, session and connection limits.
if (process.env.PERF_IPV6 === '1') {
  const v6 = createServer(socket => performanceServer.emit('connection', socket));
  v6.listen({ host: '::1', ipv6Only: true, port: performanceServer.address().port });
  await once(v6, 'listening');
  performanceServer.once('close', () => v6.close());
}
let start, cpu, initial;
// Same accepted-movement and recipient counters as 07B, without a listener.
const activeSeconds = { 'free-fly': 0, missions: 0, 'air-assault': 0, 'sky-duel': 0 };
let sampling;
function reset() {
  start = performance.now();
  cpu = process.cpuUsage();
  dropped = rejected = lockErrors = slowTicks = missed = 0;
  histograms.clear();
  gc.reset();
  initial = { ...capacity.counters };
  capacity.buffered = 0;
  for (const mode in activeSeconds) activeSeconds[mode] = 0;
  clearInterval(sampling);
  sampling = interval(() => capacity.activity(globalThis.performancePeers, Date.now(), activeSeconds), 1000);
  sampling.unref();
  lag.reset();
  windowLag.reset();
}
reset();
process.on('message', command => {
  if (command === 'reset') reset();
  const elapsed = (performance.now() - start) / 1000;
  const { user, system } = process.cpuUsage(cpu);
  const data = { elapsed, cpuMs: (user + system) / 1000, ...process.memoryUsage(),
    gc: summary(gc), activeSeconds, bufferedPeak: capacity.buffered,
    counters: Object.fromEntries(Object.entries(capacity.counters).map(([k, v]) => [k, v - initial[k]])),
    ...activeCounts(), lag: summary(lag), windowP95: windowLag.percentile(95) / 1e6, dropped, rejected, lockErrors, slowTicks, missed };
  windowLag.reset();
  if (command === 'summary') data.timing = Object.fromEntries([...histograms].map(([k, v]) => [k, summary(v)]));
  process.send(data);
});
process.send({ port: performanceServer.address().port });
