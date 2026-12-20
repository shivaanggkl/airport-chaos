import { createHash, randomUUID } from 'node:crypto';
import { PRODUCTION_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { on, once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import WebSocket from 'ws';
import { PROTOCOL_VERSION } from '../../shared/protocol.mjs';
import { createBackup } from './database-backup.js';
import { cutoverEvidence } from './staging-cutover.js';
import { initializeDatabase } from './database-migration.js';
import { PlayerProfileStore } from './player-profiles.js';
import { maxRealtimePayload, RealtimeBudget, validRealtimeMessage } from './realtime-security.js';

test('flight input limits allow normal traffic and full discovery sync, then recover after bursts', () => {
  const budget = new RealtimeBudget();
  const ids = Array.from({ length: 256 }, () => '\u0001'.repeat(96));
  const sync = { type: 'profileProgress', progress: { discoveries: { dallas: ids, milwaukee: ids } } };
  const bytes = Buffer.byteLength(JSON.stringify(sync));
  assert.ok(bytes <= maxRealtimePayload);
  assert.ok(validRealtimeMessage(sync, bytes));
  assert.ok(budget.accept(bytes, 1000));
  for (let i = 1; i < 180; i++) assert.ok(budget.accept(400, 1100));
  assert.equal(budget.accept(400, 1200), false);
  assert.ok(budget.accept(400, 2000));
  assert.ok(budget.accept(maxRealtimePayload, 2100));
  assert.ok(budget.accept(maxRealtimePayload, 2100));
  assert.equal(budget.accept(maxRealtimePayload, 2100), false);
  assert.equal(validRealtimeMessage({ type: 'state', position: [], rotation: {} }, 80), false);
  assert.equal(validRealtimeMessage({ type: 'fire', targetId: {} }, 55), false);
  assert.equal(validRealtimeMessage({ type: 'fire' }, bytes), false);
  assert.equal(validRealtimeMessage({ type: 'profileReward', credits: 500 }, 100), false);
});

async function receivePacket(socket: WebSocket, type: string) {
  for await (const [data] of on(socket, 'message', { close: ['close'], signal: AbortSignal.timeout(5_000) })) {
    const packet = JSON.parse(data.toString());
    if (packet.type === type) return packet;
  }
  assert.fail(`Socket closed before ${type}`);
}

test('production enforces session, request and QA boundaries even with tester flags set', { timeout: 30_000 }, async t => {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const address = probe.address();
  assert.ok(address && typeof address !== 'string');
  await new Promise<void>(resolve => probe.close(() => resolve()));
  const origin = PRODUCTION_BACKEND_ORIGIN;
  const endpoint = `http://127.0.0.1:${address.port}`;
  const directory = mkdtempSync(join(tmpdir(), 'airport-request-security-'));
  const database = join(directory, 'profiles.sqlite');
  initializeDatabase(database);
  const legacy = new PlayerProfileStore(database).getOrCreate('legacy-pilot-000001', 'Legacy');
  const candidate = 'd'.repeat(40);
  const env = process.env;
  try {
    process.env = { ...env, RENDER_GIT_COMMIT: '045e74959206b8f35f6ca21fc66681c15752f6a7' };
    const entry = await createBackup(database, 'predeploy');
    const evidence = await cutoverEvidence(join(database + '.backups', entry!.id), 'production', candidate);
    writeFileSync(database + '.cutover-' + candidate + '.json', JSON.stringify(evidence), { mode: 0o600 });
  } finally { process.env = env; }
  const testerCode = 'synthetic-isolation-check';
  const adminPassword = randomUUID();
  const server = spawn(process.execPath, ['--import', 'tsx', 'server/src/index.ts'], {
    cwd: new URL('../../', import.meta.url),
    env: {
      NODE_ENV: 'production', AIRPORT_CHAOS_APP_REVISION: candidate, PORT: String(address.port), AIRPORT_CHAOS_PROFILE_DB: database, AIRPORT_CHAOS_WEB_ORIGIN: origin,
      REDSPEAR_TESTER_CODE_HASH: createHash('sha256').update(testerCode).digest('hex'),
      AIRPORT_CHAOS_ADMIN_PASSWORD_HASH: createHash('sha256').update(adminPassword).digest('hex'),
      AIRPORT_CHAOS_DEV_QA: '1', JOURNEY_STAGING_UNLOCK_ALL: 'true', AIRPORT_CHAOS_LOCAL_QA_UNLOCK_ALL: 'true',
      AIRPORT_CHAOS_REWARDED_ADS_ENABLED: 'true', AIRPORT_CHAOS_SKY_DUEL_AI_TEST_ENABLED: '1',
      SPONSORSHIP_PUBLIC_INQUIRIES_ENABLED: 'true', SPONSORSHIP_GLOBAL_PAUSE: 'false',
      SPONSORSHIP_QA_SERVING_ENABLED: 'true', SPONSORSHIP_ESTIMATE_EVENTS_ENABLED: 'true',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let socket: WebSocket | undefined;
  t.after(async () => {
    socket?.terminate();
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit');
      server.kill('SIGTERM');
      await exited;
    }
    rmSync(directory, { recursive: true, force: true });
  });
  let errors = '';
  server.stderr.on('data', data => errors += data);
  for await (const [data] of on(server.stdout, 'data', { close: ['end'], signal: AbortSignal.timeout(15_000) })) {
    if (data.toString().includes('healthy and listening')) break;
  }
  assert.equal(server.exitCode, null, errors);
  server.stdout.resume();

  const url = `${endpoint}/api/profile?pilotId=${legacy.pilotId}`;
  const hinted = await fetch(`${endpoint}/api/profile`, { headers: { 'X-Expected-Pilot': legacy.pilotId } });
  assert.equal(hinted.status, 200);
  const fresh = await hinted.json();
  assert.notEqual(fresh.pilotId, legacy.pilotId, 'a cached ID cannot authenticate a guest');
  assert.match(fresh.pilotName, /^Pilot-\d{3}$/);
  assert.equal(fresh.legacyImportPending, false, 'a known cached pilot cannot seed a new guest');
  const uncached = await fetch(`${endpoint}/api/profile?pilotName=Private+Name`, { headers: { 'X-Expected-Pilot': randomUUID() } });
  const firstVisit = await uncached.json();
  assert.equal(firstVisit.legacyImportPending, true, 'legacy cache import remains possible');
  assert.match(firstVisit.pilotName, /^Pilot-\d{3}$/, 'a link cannot set a public name');
  const guest = await fetch(url);
  assert.equal(guest.status, 200);
  const profile = await guest.json() as { pilotId: string; credits: number; testerCodeEnabled: boolean;
    firehawkTrialEnabled: boolean; skyDuelStakesEnabled: boolean; unlockedAircraft: string[] };
  assert.equal(profile.testerCodeEnabled, false);
  assert.equal(profile.firehawkTrialEnabled, false);
  assert.equal(profile.skyDuelStakesEnabled, false);
  assert.deepEqual(profile.unlockedAircraft, ['trainer']);
  assert.match(guest.headers.get('set-cookie')!, /; Secure/i);
  assert.ok(profile.pilotId);
  assert.notEqual(profile.pilotId, legacy.pilotId);
  const cookie = guest.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie);
  const post = (body: string, session: string, source = origin) => fetch(url, {
    method: 'POST', headers: { Origin: source, Cookie: session, 'Content-Type': 'application/json', 'X-Expected-Pilot': profile.pilotId }, body,
  });
  const get = async <T>(path: string, source = origin): Promise<T> => {
    const response = await fetch(endpoint + path, { headers: { Cookie: cookie, Origin: source } });
    assert.equal(response.status, 200, path);
    return await response.json() as T;
  };
  const auth = await get<{ authProviders: Record<string, boolean>; firehawkRecoveryEnabled: boolean }>('/api/auth/status');
  assert.deepEqual(auth.authProviders, { google: false, apple: false });
  assert.equal(auth.firehawkRecoveryEnabled, true);
  assert.equal((await get<{ firehawkRecoveryEnabled: boolean }>('/api/auth/status', 'capacitor://localhost')).firehawkRecoveryEnabled, false);
  assert.equal((await get<{ checkoutEnabled: boolean }>('/api/sky-tokens/catalog')).checkoutEnabled, false);
  for (const path of ['/api/sponsorship/waitlist', '/api/sponsorship/inquiries']) {
    assert.deepEqual(await get(path), { available: false });
    const denied = await fetch(endpoint + path, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestKind: 'WAITLIST', emailOnly: true, workEmail: 'test@example.com', emailConsent: true }),
    });
    assert.equal(denied.status, 503);
  }
  const catalog = await get<{ measurementEnabled: boolean; hub: unknown; world: unknown[]; sponsors: unknown[] }>('/api/sponsorship/catalog');
  assert.equal(catalog.measurementEnabled, false);
  assert.equal(catalog.hub, null);
  assert.deepEqual(catalog.world, []);
  assert.deepEqual(catalog.sponsors, []);
  assert.equal((await fetch(endpoint + '/api/sponsorship/events', { method: 'POST', headers: { Origin: origin } })).status, 503);
  assert.equal((await get<{ rewardedAds: { supported: boolean } }>('/api/rewarded-ads/status', 'capacitor://localhost')).rewardedAds.supported, false);
  assert.equal((await post(JSON.stringify({ testerCode }), cookie)).status, 400);
  assert.equal((await post('{}', cookie, endpoint)).status, 403);
  assert.equal((await post('{}', '')).status, 401);
  for (const path of ['/api/profile', '/api/auth/pilot-name']) {
    const missing = await fetch(endpoint + path, {
      method: 'POST', headers: { Origin: origin, Cookie: cookie, 'Content-Type': 'application/json' }, body: '{}',
    });
    assert.equal(missing.status, 409, path + ' requires the initiating pilot');
  }
  assert.equal((await post('{"credits":999999}', cookie)).status, 400);
  const synced = await post('{"progress":{"credits":999999}}', cookie);
  assert.equal(synced.status, 200);
  assert.equal((await synced.json() as { credits: number }).credits, profile.credits);
  assert.equal((await post('{}', cookie, 'https://untrusted.invalid')).status, 403);
  assert.equal((await post('{', cookie)).status, 400);
  assert.equal((await post('[]', cookie)).status, 400);
  assert.equal((await post(JSON.stringify({ value: 'x'.repeat(16_384) }), cookie)).status, 413);

  const socketUrl = `ws://127.0.0.1:${address.port}/?city=milwaukee&chaosqa=1&protocol=${PROTOCOL_VERSION}`;
  socket = new WebSocket(socketUrl, { origin });
  assert.equal((await once(socket, 'close', { signal: AbortSignal.timeout(5_000) }))[0], 4003);
  const flightTab = randomUUID();
  const reserved = await fetch(`${endpoint}/api/gameplay/admission`, {
    method: 'POST', headers: { Origin: origin, Cookie: cookie, 'Content-Type': 'application/json', 'X-Expected-Pilot': profile.pilotId },
    body: JSON.stringify({ action: 'reserve', flightTab }),
  });
  assert.equal(reserved.status, 200);
  socket = new WebSocket(`${socketUrl}&flightTab=${flightTab}`, { origin, headers: { Cookie: cookie } });
  const welcome = await receivePacket(socket, 'welcome');
  assert.equal(welcome.profile.pilotId, profile.pilotId);
  assert.equal(welcome.profile.testerCodeEnabled, false);
  socket.send(JSON.stringify({ type: 'redeemTesterCode', testerCode }));
  assert.equal((await receivePacket(socket, 'testerCodeResult')).ok, false);
  assert.deepEqual((await get<{ unlockedAircraft: string[] }>('/api/profile')).unlockedAircraft, ['trainer']);
  socket.send('{');
  socket.send(JSON.stringify({ type: 'unknown', credits: 999_999 }));
  socket.send(JSON.stringify({ type: 'profileProgress', progress: {} }));
  assert.equal((await receivePacket(socket, 'profile')).profile.credits, profile.credits);
  const preflight = await fetch(url, { method: 'OPTIONS', headers: {
    Origin: 'capacitor://localhost', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'X-Expected-Pilot',
  } });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers')!, /X-Expected-Pilot/i);
  const expectedPilot = (path: string, pilotId: string, body = '{}') => fetch(endpoint + path, {
    method: 'POST', headers: { Origin: origin, Cookie: cookie, 'Content-Type': 'application/json', 'X-Expected-Pilot': pilotId }, body,
  });
  assert.equal((await expectedPilot('/api/profile', 'previous-pilot', '{"purchaseAircraft":"privateJet"}')).status, 409);
  assert.equal((await expectedPilot('/api/daily-reward', 'previous-pilot')).status, 409);
  assert.equal((await expectedPilot('/api/sky-tokens/checkout', 'previous-pilot')).status, 409);
  const claim = () => expectedPilot('/api/daily-reward', profile.pilotId);
  const responses = await Promise.all([claim(), claim()]);
  assert.deepEqual(responses.map(item => item.status).sort(), [200, 409]);
  for (const response of responses) {
    const result = await response.json() as { profile: { credits: number }; dailyReward?: { claimCount: number }; credits?: number };
    assert.equal(result.profile.credits, profile.credits + 25);
    if (response.ok) assert.equal(result.credits, 25);
    else assert.equal(result.dailyReward?.claimCount, 1);
  }
  assert.equal(new PlayerProfileStore(database).walletBalances(profile.pilotId)?.credits, profile.credits + 25);
  const requestDeletion = (expectedPilotId: string, source = origin) => fetch(endpoint + '/api/account/deletion-request', {
    method: 'POST', headers: { Origin: source, Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expectedPilotId }),
  });
  assert.equal((await requestDeletion(profile.pilotId, 'https://untrusted.invalid')).status, 403);
  assert.equal((await requestDeletion(legacy.pilotId)).status, 409);
  for (let i = 0; i < 2; i++) {
    const request = await requestDeletion(profile.pilotId);
    assert.equal(request.status, 202);
    assert.deepEqual(await request.json(), { requested: true });
  }
  const closed = once(socket, 'close', { signal: AbortSignal.timeout(5_000) });
  socket.send('x'.repeat(maxRealtimePayload + 1));
  assert.equal((await closed)[0], 1009);
  const health = await fetch(`${endpoint}/health`);
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('cache-control'), 'no-store');
  assert.equal(await health.text(), 'ok');
  const authorization = 'Basic ' + Buffer.from('admin:' + adminPassword).toString('base64');
  for (const page of ['analytics', 'monitoring']) {
    const route = endpoint + '/admin/' + page;
    const denied = await fetch(route, { headers: { Cookie: cookie } });
    assert.equal(denied.status, 401);
    assert.equal(await denied.text(), 'Authentication required');
    const response = await fetch(route, { headers: { Authorization: authorization, Origin: origin } });
    assert.equal(response.status, 200, page);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.has('access-control-allow-origin'), false);
    const body = await response.text();
    for (const privateValue of [adminPassword, cookie, database, profile.pilotId, flightTab]) {
      assert.equal(body.includes(privateValue), false);
    }
    if (page === 'analytics') {
      assert.match(body, /Optional analytics paused/);
      assert.doesNotMatch(body, /DAU \/ WAU \/ MAU/);
      assert.match(body, /Accounts and rewards/);
      const reporting = new DatabaseSync(database, { readOnly: true });
      try {
        assert.equal(reporting.prepare('SELECT COUNT(*) n FROM analytics_sessions').get()?.n, 0);
        assert.equal(reporting.prepare('SELECT COUNT(*) n FROM analytics_events').get()?.n, 0);
        assert.equal(reporting.prepare('SELECT COUNT(*) n FROM sponsorship_inquiries').get()?.n, 0);
        assert.equal(reporting.prepare('SELECT COUNT(*) n FROM sponsor_daily_measurement').get()?.n, 0);
        assert.equal(reporting.prepare('SELECT COUNT(*) n FROM pilot_daily_reward_claims').get()?.n, 1);
      } finally { reporting.close(); }
      assert.match(body, /Deletion requests/);
      assert.doesNotMatch(body, /Business metrics unavailable/);
      assert.match(response.headers.get('content-type')!, /text\/html/);
    } else {
      const report = JSON.parse(body);
      assert.equal(report.ready, true);
      assert.equal(report.admission.limit, 6);
      assert.equal(report.admission.rejectedLaunches, 0);
      assert.equal(report.reservationToJoin.measured, 1);
      assert.ok(report.storage.databaseBytes > 0);
      assert.ok(report.counts.authenticationFailures >= 2);
      assert.ok(report.counts.wsInvalidMessages >= 2);
    }
  }
});
