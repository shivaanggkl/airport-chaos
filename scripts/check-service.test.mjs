import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notifications, probe } from './check-service.mjs';

const now = Date.parse('2026-10-18T12:00:00Z');
const sample = () => ({
  environment: 'production', ready: true, uptimeSeconds: 90, analyticsFailures: 0,
  counts: {
    databaseErrors: 0, webhookProcessingErrors: 0, rewardFailures: 0, disputes: 0, httpErrors: 0,
    unavailable: 0, wsErrors: 0, wsHandlerErrors: 0, unexpectedDisconnects: 0, purchaseFailures: 0,
    paymentFailedEvents: 0, authenticationFailures: 0, wsHandshakeRejected: 0, wsInvalidMessages: 0,
    wsRateLimited: 0, rateLimited: 0, rejectedRewardClaims: 0, webhookRejected: 0,
  },
  admission: { limit: 6, occupied: 2, rejectedLaunches: 0 },
  reservationToJoin: { overFiveSeconds: 0 },
  storage: { disk: { level: 'normal' }, backup: {
    result: 'verified', scheduled: true, stale: false, lastDaily: new Date(now).toISOString(),
  } },
});

function publicResponse(path) {
  if (path === '/') return new Response('<main id="brand-loading">');
  if (path === '/api/store/catalog') return Response.json({ items: [{ kind: 'aircraft' }] });
  if (path === '/health') return new Response('ok');
  assert.fail('Unexpected public route');
}

function check(report, state = {}, time = now) {
  const request = async (url, options) => {
    assert.equal(options.redirect, 'error');
    assert.equal(new URL(url).origin, 'https://fly.vadensoftware.com');
    if (!url.endsWith('/admin/monitoring')) {
      assert.equal(options.headers, undefined);
      return publicResponse(new URL(url).pathname);
    }
    assert.equal(url, 'https://fly.vadensoftware.com/admin/monitoring');
    assert.equal(options.headers.authorization, 'Basic ' + Buffer.from('admin:fixture').toString('base64'));
    return Response.json(report);
  };
  return probe(state, 'fixture', request, assert.fail, time);
}

test('alerts once per counter increase, handles restart and retains only known fields', async () => {
  const data = sample(), state = {};
  data.counts.private = 'never emit';
  assert.deepEqual(await check(data, state), []);
  data.counts.webhookProcessingErrors++;
  assert.deepEqual(await check(data, state), ['webhookProcessingErrors']);
  assert.deepEqual(await check(data, state), []);
  data.uptimeSeconds = 10;
  assert.deepEqual(await check(data, state, now + 60_000), ['RESTART - CHECK RELEASE AND LOGS', 'webhookProcessingErrors']);
  assert.doesNotMatch(JSON.stringify(state), /fixture|never emit|private/);
  data.environment = 'staging';
  assert.deepEqual(await check(data), ['INVALID REPORT']);
});

test('a verified manual copy cannot mask a stale daily archive', async () => {
  const data = sample();
  data.storage.disk.level = 'critical';
  assert.deepEqual(await check(data, {}, now + 26 * 3600_000 + 1), ['DISK CRITICAL', 'DAILY BACKUP STALE']);
  data.storage.backup = { result: 'failed', scheduled: false };
  assert.deepEqual(await check(data), ['DISK CRITICAL', 'DAILY BACKUP DISABLED', 'BACKUP FAILED']);
  data.storage = null;
  assert.deepEqual(await check(data), ['DISK UNKNOWN', 'BACKUP UNKNOWN']);
});

test('two failed probes 30 seconds apart skip privileged requests', async () => {
  const attempts = [];
  const alerts = await probe({}, 'fixture', async url => {
    const path = new URL(url).pathname;
    attempts.push(path);
    return path === '/health' ? new Response('maintenance') : publicResponse(path);
  }, delay => attempts.push(delay), now);
  assert.deepEqual(attempts, ['/', '/api/store/catalog', '/health', 30_000, '/health']);
  assert.deepEqual(alerts, ['HEALTH FAILED']);
});

test('failed authentication respects backoff while health checks continue', async () => {
  const state = {};
  let publicCalls = 0, privateCalls = 0;
  async function request(url) {
    if (!url.endsWith('/admin/monitoring')) {
      publicCalls++;
      return publicResponse(new URL(url).pathname);
    }
    privateCalls++;
    return new Response('private', { status: 429, headers: { 'Retry-After': '1200' } });
  }
  for (const minutes of [0, 16, 21]) {
    assert.deepEqual(await probe(state, 'fixture', request, assert.fail, now + minutes * 60_000), ['CHECK ADMIN ACCESS']);
  }
  assert.equal(publicCalls, 9);
  assert.equal(privateCalls, 2);
});

test('a healthy readiness endpoint does not mask an invalid website or API response', async () => {
  const report = sample();
  report.ready = false;
  const alerts = await probe({}, 'fixture', async url => {
    if (url.endsWith('/admin/monitoring')) return Response.json(report);
    if (url.endsWith('/health')) return new Response('ok');
    return new Response('<h1>Maintenance</h1>');
  }, async () => {}, now);
  assert.deepEqual(alerts, ['WEBSITE FAILED', 'API FAILED', 'NOT READY']);
});

test('three distinct pressure samples and full occupancy warn, then clear without reusing stale samples', async () => {
  const data = sample(), state = {};
  data.admission.occupied = 6;
  const tick = minute => {
    const time = now + minute * 60_000;
    data.uptimeSeconds = 90 + minute * 60;
    data.lastWindow = {
      endedAt: new Date(time).toISOString(), cpuPercentOfQuota: 71, rssPercentOfLimit: 76, loopP95Ms: 21,
    };
    return check(data, state, time);
  };
  assert.deepEqual(await tick(0), []);
  assert.deepEqual(await tick(1), []);
  assert.deepEqual(await tick(2), ['CAPACITY FULL', 'HIGH CPU', 'HIGH MEMORY', 'EVENT LOOP DELAY']);
  data.admission.occupied = 1;
  assert.deepEqual(await tick(5), []);
  assert.deepEqual(await tick(5), []);
  assert.deepEqual(await tick(6), []);
  data.admission.occupied = 7;
  assert.deepEqual(await tick(7), ['CAPACITY EXCEEDED', 'HIGH CPU', 'HIGH MEMORY', 'EVENT LOOP DELAY']);
});

test('five-minute thresholds track payment, reward, transport and admission deltas and expire', async () => {
  const data = sample(), state = {};
  data.uptimeSeconds = 900;
  data.lastWindow = { endedAt: new Date(now).toISOString() };
  data.counts.wsErrors = 12;
  assert.deepEqual(await check(data, state), []);
  Object.assign(data.counts, { unexpectedDisconnects: 3, paymentFailedEvents: 3, purchaseFailures: 3,
    rejectedRewardClaims: 10, wsInvalidMessages: 10, webhookRejected: 10 });
  data.admission.rejectedLaunches = 3;
  data.reservationToJoin.overFiveSeconds = 3;
  data.uptimeSeconds += 60;
  assert.deepEqual(await check(data, state, now + 60_000), ['unexpectedDisconnects', 'purchaseFailures',
    'paymentFailedEvents', 'rejectedLaunches', 'slowJoins', 'wsInvalidMessages', 'rejectedRewardClaims', 'webhookRejected']);
  data.uptimeSeconds += 300;
  data.lastWindow.endedAt = new Date(now + 360_000).toISOString();
  assert.deepEqual(await check(data, state, now + 360_000), []);
});

test('each incident is sent once, repeated after 30 minutes and cleared after two good polls', () => {
  const state = {};
  assert.deepEqual(notifications(state, ['API FAILED'], now), ['API FAILED']);
  assert.deepEqual(notifications(state, ['API FAILED', 'HIGH CPU'], now + 60_000), ['HIGH CPU']);
  assert.deepEqual(notifications(state, ['API FAILED'], now + 120_000), []);
  assert.deepEqual(notifications(state, ['API FAILED'], now + 30 * 60_000), ['API FAILED']);
  assert.deepEqual(notifications(state, [], now + 31 * 60_000), []);
  assert.deepEqual(notifications(state, [], now + 32 * 60_000), ['CHECKS CLEAR - VERIFY RECOVERY']);
  assert.deepEqual(notifications(state, [], now + 33 * 60_000), []);
  assert.deepEqual(notifications(state, ['API FAILED'], now + 34 * 60_000), ['API FAILED']);
});
