import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notifications, probe, queueMail } from './check-service.mjs';
import { runCheck } from './check-service-lambda.mjs';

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
  data.lastWindow = { endedAt: new Date(now).toISOString(), cpuPercentOfQuota: 2, rssPercentOfLimit: 20, loopP95Ms: 10 };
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
  state.pressure = { cpu: 0 };
  assert.deepEqual(notifications(state, ['API FAILED'], now + 120_000), []);
  assert.deepEqual(notifications(state, ['API FAILED'], now + 30 * 60_000), ['API FAILED', 'VERIFY RECOVERY OF HIGH CPU']);
  assert.deepEqual(notifications(state, [], now + 31 * 60_000), []);
  assert.deepEqual(notifications(state, [], now + 32 * 60_000), ['CHECKS CLEAR - VERIFY RECOVERY']);
  assert.deepEqual(notifications(state, [], now + 33 * 60_000), []);
  assert.deepEqual(notifications(state, ['API FAILED'], now + 34 * 60_000), ['API FAILED']);
});

test('one unresolved warning cannot hide a recovery or suppress the next outage', () => {
  const state = {}, backup = 'DAILY BACKUP DISABLED';
  const tick = (seconds, ...other) => notifications(state, [backup, ...other], now + seconds * 1000);
  assert.deepEqual(tick(0, 'API FAILED'), [backup, 'API FAILED']);
  assert.deepEqual(tick(60), []);
  assert.deepEqual(tick(89), []);
  assert.deepEqual(tick(90), ['VERIFY RECOVERY OF API FAILED']);
  assert.deepEqual(tick(120), []);
  assert.deepEqual(tick(180, 'API FAILED'), ['API FAILED']);
  assert.deepEqual(tick(240, 'API FAILED'), []);
});

test('unavailable probes cannot clear unresolved private checks or include arbitrary saved keys in mail', () => {
  const state = { open: { 'private detail': now } };
  const tick = (minutes, ...other) => notifications(state, ['DISK WARNING', ...other], now + minutes * 60_000);
  assert.deepEqual(tick(0, 'BACKUP FAILED'), ['DISK WARNING', 'BACKUP FAILED']);
  assert.deepEqual(tick(1), []);
  assert.deepEqual(tick(2, 'REPORT UNAVAILABLE'), ['REPORT UNAVAILABLE']);
  assert.deepEqual(tick(3, 'HEALTH FAILED'), ['HEALTH FAILED']);
  assert.deepEqual(tick(4, 'HEALTH FAILED'), []);
  assert.deepEqual(tick(5, 'BACKUP UNKNOWN'), ['BACKUP UNKNOWN']);
  assert.deepEqual(tick(6, 'BACKUP UNKNOWN'), ['VERIFY RECOVERY OF HEALTH FAILED, REPORT UNAVAILABLE']);
  assert.deepEqual(tick(7), []);
  assert.deepEqual(tick(8), ['VERIFY RECOVERY OF BACKUP FAILED, BACKUP UNKNOWN']);
});

test('a missing resource limit or an in-progress backup cannot prove recovery', async () => {
  const state = {}, data = sample();
  const tick = async (minutes, memory, result) => {
    const time = now + minutes * 60_000;
    data.uptimeSeconds = 90 + minutes * 60;
    data.lastWindow = { endedAt: new Date(time).toISOString(), cpuPercentOfQuota: 2, rssPercentOfLimit: memory, loopP95Ms: 10 };
    Object.assign(data.storage.backup, { result, lastAttempt: data.lastWindow.endedAt });
    return notifications(state, await check(data, state, time), time);
  };
  assert.deepEqual(await tick(0, 76, 'verified'), []);
  assert.deepEqual(await tick(1, 76, 'verified'), []);
  assert.deepEqual(await tick(2, 76, 'failed'), ['HIGH MEMORY', 'BACKUP FAILED']);
  assert.deepEqual(await tick(3, null, 'running'), ['MISSING RESOURCE SAMPLE']);
  assert.deepEqual(await tick(4, null, 'running'), []);
  assert.deepEqual(await tick(5, 40, 'verified'), []);
  assert.deepEqual(await tick(6, 40, 'verified'), ['CHECKS CLEAR - VERIFY RECOVERY']);
  assert.deepEqual(await tick(7, 40, 'failed'), ['BACKUP FAILED']);
});

test('escalating disk, backup and admission problems cannot signal recovery', () => {
  const state = {};
  const first = ['DISK WARNING', 'DAILY BACKUP STALE', 'CHECK BACKUP JOB', 'CAPACITY FULL'];
  const next = ['DISK CRITICAL', 'DAILY BACKUP DISABLED', 'BACKUP FAILED', 'CAPACITY EXCEEDED'];
  assert.deepEqual(notifications(state, first, now), first);
  assert.deepEqual(notifications(state, next, now + 60_000), next);
  assert.deepEqual(notifications(state, next, now + 120_000), []);
  assert.deepEqual(notifications(state, [], now + 180_000), []);
  assert.deepEqual(notifications(state, [], now + 240_000), ['CHECKS CLEAR - VERIFY RECOVERY']);
});

test('staging has an isolated fixed origin, privileged route and expected environment', async () => {
  const data = sample();
  const request = async (url, options) => {
    const { origin, pathname } = new URL(url);
    assert.equal(origin, 'https://airport-chaos-staging.onrender.com');
    assert.equal(options.redirect, 'error');
    assert.equal(Boolean(options.headers?.authorization), pathname === '/admin/monitoring');
    return pathname === '/admin/monitoring' ? Response.json(data) : publicResponse(pathname);
  };
  const tick = environment => probe({}, 'fixture', request, assert.fail, now, environment);
  assert.deepEqual(await tick('staging'), ['INVALID REPORT']);
  data.environment = 'staging';
  assert.deepEqual(await tick('staging'), []);
  await assert.rejects(tick('https://example.invalid'), /Unknown environment/);
});

test('service-wide pressure is visible when the main process is idle and short restarts reset windows', async () => {
  const state = {}, data = sample();
  data.startedAt = new Date(now - 90_000).toISOString();
  const tick = async minutes => {
    const time = now + minutes * 60_000;
    data.uptimeSeconds = (time - Date.parse(data.startedAt)) / 1000;
    data.lastWindow = {
      endedAt: new Date(time).toISOString(), cpuPercentOfQuota: 2, rssPercentOfLimit: 20, loopP95Ms: 10,
      serviceCpuPercentOfQuota: 80, serviceMemoryPercentOfLimit: 82,
    };
    return check(data, state, time);
  };
  assert.deepEqual(await tick(0), []);
  data.startedAt = new Date(now - 80_000).toISOString();
  assert.deepEqual(await tick(1), ['RESTART - CHECK RELEASE AND LOGS']);
  assert.deepEqual(await tick(2), []);
  assert.deepEqual(await tick(3), ['HIGH CPU', 'HIGH MEMORY']);
});

test('worker failure, missing daily and stalled upload trigger separately, and require verified recovery', async () => {
  const state = {}, data = sample();
  const tick = async seconds => {
    const time = now + seconds * 1000;
    data.uptimeSeconds = 90 + seconds;
    data.lastWindow = { endedAt: new Date(time).toISOString(), serviceCpuPercentOfQuota: 20,
      serviceMemoryPercentOfLimit: 55, loopP95Ms: 11 };
    return notifications(state, await check(data, state, time), time);
  };
  data.backupWorkerFailed = true;
  assert.deepEqual(await tick(0), ['BACKUP FAILED']);
  assert.deepEqual(await tick(60), []);
  data.backupWorkerFailed = false;
  data.storage.backup = { result: 'running', scheduled: true, lastAttempt: new Date(now - 3600_000).toISOString() };
  assert.deepEqual(await tick(120), ['DAILY BACKUP STALE', 'CHECK BACKUP JOB']);
  assert.deepEqual(await tick(180), []);
  data.storage.backup = sample().storage.backup;
  assert.deepEqual(await tick(240), []);
  assert.deepEqual(await tick(300), ['CHECKS CLEAR - VERIFY RECOVERY']);
});

test('a failed local mail handoff retries even one-shot alerts and recoveries from durable state', () => {
  let saved, state = {};
  const run = (minute, labels) => notifications(state, labels, now + minute * 60_000, () => { saved = JSON.stringify(state); });
  const recipient = 'fixture@example.invalid';
  const first = run(0, ['databaseErrors', 'never emit']);
  assert.deepEqual(first, ['databaseErrors']);
  assert.throws(() => queueMail('staging', recipient, first, () => ({ status: 1 })), /queue failed/);
  state = JSON.parse(saved);
  const retry = run(1, []);
  assert.deepEqual(retry, first);
  queueMail('staging', recipient, retry, (path, args, options) => {
    assert.equal(path, '/usr/sbin/sendmail');
    assert.deepEqual(args, ['-oi', '-t']);
    assert.deepEqual(Object.keys(options.env), ['PATH']);
    assert.equal(options.input, 'To: fixture@example.invalid\nSubject: Airport Chaos staging monitor\n\ndatabaseErrors\n');
    return { status: 0 };
  });
  delete state.pending;
  const recovered = run(2, []);
  assert.deepEqual(recovered, ['CHECKS CLEAR - VERIFY RECOVERY']);
  assert.throws(() => queueMail('staging', recipient + '\nBcc: other@example.invalid', recovered, assert.fail), /Invalid recipient/);
  state = JSON.parse(saved);
  assert.deepEqual(run(3, []), recovered);
  delete state.pending;
  assert.deepEqual(run(4, []), []);
});

function hostedFixture() {
  const config = {
    MONITOR_ENV: 'staging', MONITOR_TOKEN: 'b'.repeat(64), WATCHDOG_ID: '00000000-0000-0000-0000-000000000000',
    ALERT_TOPIC: 'arn:aws:sns:us-west-2:000000000000:airport-chaos-monitor-staging',
  };
  const data = { ...sample(), environment: 'staging', startedAt: new Date(now - 90_000).toISOString() };
  let item;
  const messages = [], pings = [];
  const adapters = {
    read: async input => {
      assert.equal(input.TableName, 'airport-chaos-monitor-staging');
      assert.equal(input.ConsistentRead, true);
      assert.equal(input.Key.environment.S, 'staging');
      return { Item: item };
    },
    write: async input => {
      assert.equal(input.TableName, 'airport-chaos-monitor-staging');
      assert.equal(input.Item.environment.S, 'staging');
      assert.equal(input.Item.body.S.includes(config.MONITOR_TOKEN), false);
      assert.equal(input.Item.body.S.includes(config.WATCHDOG_ID), false);
      assert.equal(input.ConditionExpression, input.ExpressionAttributeValues ? '#rev = :previous' : 'attribute_not_exists(#rev)');
      if (item?.revision.N !== input.ExpressionAttributeValues?.[':previous'].N) throw new Error('Condition failed');
      item = input.Item;
    },
    publish: async message => {
      assert.equal(message.TopicArn, config.ALERT_TOPIC);
      assert.ok(JSON.parse(item.body.S).pending);
      messages.push(message.Message);
      return { MessageId: 'synthetic' };
    },
    request: async (url, options) => {
      assert.equal(options.redirect, 'error');
      if (url === 'https://hc-ping.com/' + config.WATCHDOG_ID) {
        assert.equal(options.method, 'POST');
        assert.equal(options.body, undefined);
        assert.equal(options.headers, undefined);
        assert.equal(JSON.parse(item.body.S).pending, undefined);
        pings.push(true);
        return new Response('OK');
      }
      const { origin, pathname } = new URL(url);
      assert.equal(origin, 'https://airport-chaos-staging.onrender.com');
      if (pathname === '/admin/monitoring') {
        assert.equal(options.headers.authorization, 'Bearer ' + config.MONITOR_TOKEN);
        return Response.json(data);
      }
      assert.equal(options.headers, undefined);
      return publicResponse(pathname);
    },
    pause: assert.fail,
  };
  const tick = (minute, overrides = {}) => runCheck(config, { ...adapters, ...overrides }, now + minute * 60_000);
  return { config, data, messages, pings, tick };
}

test('hosted monitor detects missed dailies, keeps durable state across polls and sends recovery', async () => {
  const { data, messages, pings, tick } = hostedFixture();
  data.storage.backup.lastDaily = new Date(now - 27 * 3_600_000).toISOString();
  const race = await Promise.allSettled([tick(0), tick(0)]);
  assert.deepEqual(race.map(r => r.status).sort(), ['fulfilled', 'rejected']);
  await tick(0);
  await tick(1);
  assert.deepEqual(messages, ['DAILY BACKUP STALE']);
  data.storage.backup.lastDaily = new Date(now).toISOString();
  await tick(2);
  await tick(3);
  assert.deepEqual(messages, ['DAILY BACKUP STALE', 'CHECKS CLEAR - VERIFY RECOVERY']);
  assert.equal(pings.length, 4);
});

test('monitor withholds heartbeat on mail or state failure and retries one-shot incidents', async () => {
  const { data, config, messages, pings, tick } = hostedFixture();
  data.counts.webhookProcessingErrors++;
  await assert.rejects(tick(0, { publish: async () => ({}) }), /acknowledgment/);
  await assert.rejects(tick(1, { write: async () => { throw new Error('unavailable'); } }), /unavailable/);
  assert.equal(pings.length, 0);
  await tick(2);
  assert.deepEqual(messages, ['webhookProcessingErrors']);
  assert.equal(pings.length, 1);
  config.MONITOR_ENV = 'production';
  await assert.rejects(tick(3, { read: assert.fail }), /Invalid monitor settings/);
  assert.equal(pings.length, 1);
});
