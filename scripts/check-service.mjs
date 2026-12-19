// Run from a trusted operator host. Only fixed alert labels leave this process.
import { lstatSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { PRODUCTION_BACKEND_ORIGIN } from '../shared/native-transport.mjs';

const minute = 60_000;
const critical = ['databaseErrors', 'webhookProcessingErrors', 'rewardFailures', 'disputes'];
const rates = {
  httpErrors: 3, unavailable: 3, wsErrors: 3, wsHandlerErrors: 3, unexpectedDisconnects: 3,
  purchaseFailures: 3, paymentFailedEvents: 3, rejectedLaunches: 3, slowJoins: 3,
  authenticationFailures: 10, wsHandshakeRejected: 10, wsInvalidMessages: 10,
  wsRateLimited: 10, rateLimited: 10, rejectedRewardClaims: 10, webhookRejected: 10,
};

function pressure({ lastWindow: window, uptimeSeconds }, state, now) {
  const at = Date.parse(window?.endedAt);
  if (!Number.isFinite(at) || Math.abs(now - at) > 2 * minute) {
    delete state.pressure;
    return uptimeSeconds > 120 ? ['MISSING RESOURCE SAMPLE'] : [];
  }
  const previous = state.pressure;
  if (!previous || previous.at !== at) {
    const consecutive = previous && at > previous.at && at - previous.at < 90_000;
    const count = (name, above) => above ? 1 + (consecutive ? previous[name] : 0) : 0;
    state.pressure = {
      at,
      cpu: count('cpu', window.cpuPercentOfQuota > 70),
      memory: count('memory', window.rssPercentOfLimit > 75),
      loop: count('loop', window.loopP95Ms > 20),
    };
  }
  const alerts = [];
  if (state.pressure.cpu >= 3) alerts.push('HIGH CPU');
  if (state.pressure.memory >= 3) alerts.push('HIGH MEMORY');
  if (state.pressure.loop >= 3) alerts.push('EVENT LOOP DELAY');
  return alerts;
}

function evaluate(report, state, now) {
  const { environment, ready, uptimeSeconds, counts, analyticsFailures, storage, admission } = report;
  const values = Object.fromEntries([...critical, ...Object.keys(rates)].map(key => [key, counts?.[key]]));
  values.analyticsFailures = analyticsFailures;
  values.slowJoins = report.reservationToJoin?.overFiveSeconds;
  values.rejectedLaunches = admission?.rejectedLaunches;
  if (environment !== 'production' || typeof ready !== 'boolean' || !Number.isFinite(uptimeSeconds) ||
      !Number.isSafeInteger(admission?.limit) || admission.limit < 1 ||
      !Number.isSafeInteger(admission.occupied) || admission.occupied < 0 ||
      uptimeSeconds < 0 || Object.values(values).some(n => !Number.isSafeInteger(n) || n < 0)) {
    return ['INVALID REPORT'];
  }
  const alerts = [];
  if (!ready) alerts.push('NOT READY');
  const boot = now - uptimeSeconds * 1000;
  const restarted = state.boot != null && Math.abs(boot - state.boot) > 15_000;
  if (restarted) {
    alerts.push('RESTART - CHECK RELEASE AND LOGS');
    delete state.pressure;
    delete state.samples;
  }
  state.boot = boot;
  const samples = state.samples ?? [];
  for (const name of [...critical, 'analyticsFailures']) {
    if (values[name] > (samples.at(-1)?.values[name] ?? 0)) alerts.push(name);
  }
  // Compare process totals to the oldest sample still inside the interval.
  // On first contact only use zero if the process itself is under five minutes old.
  state.samples = samples.filter(s => now - s.at <= 5 * minute).slice(-5);
  for (const [name, threshold] of Object.entries(rates)) {
    const before = state.samples[0]?.values[name] ?? (uptimeSeconds <= 300 ? 0 : values[name]);
    if (values[name] - before >= threshold) alerts.push(name);
  }
  state.samples.push({ at: now, values, full: admission.occupied === admission.limit });
  if (admission.occupied > admission.limit) alerts.push('CAPACITY EXCEEDED');
  else if (state.samples.length >= 3 && state.samples.slice(-3).every(s => s.full)) alerts.push('CAPACITY FULL');
  alerts.push(...pressure(report, state, now));

  const level = storage?.disk?.level;
  if (level === 'critical') alerts.push('DISK CRITICAL');
  else if (level === 'warning') alerts.push('DISK WARNING');
  else if (level !== 'normal') alerts.push('DISK UNKNOWN');
  const backup = storage?.backup;
  if (!backup) alerts.push('BACKUP UNKNOWN');
  else {
    if (!backup.scheduled) alerts.push('DAILY BACKUP DISABLED');
    else if (backup.stale || !Number.isFinite(Date.parse(backup.lastDaily)) ||
             now - Date.parse(backup.lastDaily) > 26 * 60 * minute) alerts.push('DAILY BACKUP STALE');
    if (backup.result === 'failed') alerts.push('BACKUP FAILED');
    else if (backup.result === 'running') {
      if (!(now - Date.parse(backup.lastAttempt) <= 60 * minute)) alerts.push('CHECK BACKUP JOB');
    } else if (backup.result !== 'verified') alerts.push('BACKUP UNKNOWN');
  }
  return alerts;
}

export async function probe(state, password, request, pause, now = Date.now()) {
  const get = (path, headers) => request(PRODUCTION_BACKEND_ORIGIN + path, {
    redirect: 'error', signal: AbortSignal.timeout(5_000), headers,
  });
  const publicChecks = [
    ['WEBSITE FAILED', '/', async result => (await result.text()).includes('id="brand-loading"')],
    ['API FAILED', '/api/store/catalog', async result => {
      const { items } = await result.json();
      return Array.isArray(items) && items.some(item => item.kind === 'aircraft');
    }],
    ['HEALTH FAILED', '/health', async result => await result.text() === 'ok'],
  ];
  async function check([label, path, validate]) {
    try {
      const result = await get(path);
      if (result.status === 200 && await validate(result)) return;
    } catch { /* Never log credentials, bodies or network exceptions. */ }
    return label;
  }
  let failures = (await Promise.all(publicChecks.map(check))).filter(Boolean);
  if (failures.length) {
    await pause(30_000);
    now += 30_000;
    failures = (await Promise.all(publicChecks.filter(([label]) => failures.includes(label)).map(check))).filter(Boolean);
    if (failures.includes('HEALTH FAILED')) return failures;
  }
  if (state.retryAfter > now) return [...failures, 'CHECK ADMIN ACCESS'];
  try {
    const authorization = 'Basic ' + Buffer.from('admin:' + password).toString('base64');
    const response = await get('/admin/monitoring', { authorization });
    if ([401, 403, 429].includes(response.status)) {
      const seconds = Number(response.headers.get('Retry-After'));
      state.retryAfter = now + (Number.isFinite(seconds) ? Math.max(900, seconds) : 900) * 1000;
      return [...failures, 'CHECK ADMIN ACCESS'];
    }
    if (response.status === 200) return [...failures, ...evaluate(await response.json(), state, now)];
  } catch { /* Omit private response bodies and transport errors. */ }
  return [...failures, 'REPORT UNAVAILABLE'];
}

export function notifications(state, alerts, now) {
  if (!alerts.length) {
    if (!state.open) return [];
    if (!state.clearAt) state.clearAt = now;
    if (now - state.clearAt < 30_000) return [];
    delete state.open;
    delete state.clearAt;
    return ['CHECKS CLEAR - VERIFY RECOVERY'];
  }
  delete state.clearAt;
  state.open ??= {};
  const due = alerts.filter(name => state.open[name] == null || now - state.open[name] >= 30 * minute);
  for (const name of due) state.open[name] = now;
  return due;
}

function privatePath(path, directory = false) {
  const stat = lstatSync(path);
  if (!(directory ? stat.isDirectory() : stat.isFile()) || stat.uid !== process.getuid() || (stat.mode & 0o077)) {
    throw new Error('Unsafe operator file');
  }
  return path;
}

async function main() {
  if (process.argv[2] === '--test-mail') return console.log('Airport Chaos monitor delivery test');
  if (process.argv[2] !== '--production' || process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    throw new Error('Explicit production mode and TLS required');
  }
  const dir = privatePath(join(homedir(), '.config/airport-chaos-monitor'), true);
  const password = readFileSync(privatePath(join(dir, 'password')), 'utf8').replace(/\r?\n$/, '');
  if (!password || /[\r\n]/.test(password)) throw new Error('Invalid password file');
  const file = join(dir, 'state.json');
  const state = lstatSync(file, { throwIfNoEntry: false }) ? JSON.parse(readFileSync(privatePath(file), 'utf8')) : {};
  const now = Date.now();
  const alerts = await probe(state, password, fetch, wait, now);
  const due = notifications(state, alerts, now);
  if (due.length) console.log('Airport Chaos - ' + due.join(', '));
  if (alerts.length) process.exitCode = 1;
  const temporary = file + '.' + process.pid;
  writeFileSync(temporary, JSON.stringify(state), { mode: 0o600, flag: 'wx' });
  renameSync(temporary, file);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => {
    console.error('Airport Chaos - CHECK OPERATOR CONFIGURATION OR STATE');
    process.exitCode = 2;
  });
}
