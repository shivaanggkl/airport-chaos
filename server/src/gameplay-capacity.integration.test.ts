import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { on, once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import WebSocket from 'ws';
import { PROTOCOL_VERSION } from '../../shared/protocol.mjs';
import { realtimeClose } from '../../shared/realtime-connection.mjs';
import { initializeDatabase } from './database-migration.js';
import { JourneyAttemptStore } from './journey-attempts.js';
import { PlayerProfileStore } from './player-profiles.js';
import { PilotSessionStore } from './session-auth.js';

type Pilot = { pilotId: string; cookie: string; flightTab: string };

test('six shared gameplay slots protect launches, sessions and player data', { timeout: 45_000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'airport-admission-'));
  const path = join(dir, 'profiles.sqlite');
  initializeDatabase(path);
  const profiles = new PlayerProfileStore(path);
  const db = profiles.purchaseDatabase;
  const sessions = new PilotSessionStore(path, db);
  const journeys = new JourneyAttemptStore(path, false, false, db);
  const cookie = (token: string) => 'airport_chaos_session=' + token;
  function guest(): Pilot {
    const g = sessions.issue(undefined, false);
    profiles.createFreshGuest(g.pilotId);
    return { pilotId: g.pilotId, cookie: g.cookie, flightTab: randomUUID() };
  }
  const account = 'capacity@example.invalid', password = randomUUID();
  const identity = () => sessions.resolveSession(cookie(guest().cookie))!;
  const registered = await sessions.signUp(identity(), account, password);
  const signedIn = await sessions.signIn(identity(), account, password);
  assert.ok(registered.identity && signedIn.identity && registered.cookie && signedIn.cookie);
  assert.equal(registered.identity.pilotId, signedIn.identity.pilotId);
  const desktop = { pilotId: registered.identity.pilotId, cookie: registered.cookie, flightTab: randomUUID() };
  const phone = { pilotId: signedIn.identity.pilotId, cookie: signedIn.cookie, flightTab: randomUUID() };
  const training = guest(), mission = guest(), assault = guest(), duel = guest(), waiting = guest(), trial = guest();
  for (const pilot of [mission, duel, waiting, trial]) {
    db.prepare(`INSERT OR REPLACE INTO pilot_tutorial_state(pilot_id,version,status,updated_at,completed_at,required)
      VALUES(?,'tutorial_v1','completed',?,?,0)`).run(pilot.pilotId, Date.now(), Date.now());
    db.prepare('UPDATE player_profiles SET credits=1500,sky_tokens=200 WHERE pilot_id=?').run(pilot.pilotId);
  }
  const existing = journeys.launch(waiting.pilotId, 'trainer');
  assert.equal(profiles.requestFighterTrial(trial.pilotId).profile?.fighterTrial.status, 'pending');

  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address() as { port: number };
  await new Promise<void>(resolve => probe.close(() => resolve()));
  const origin = 'http://127.0.0.1:' + port;
  const adminPassword = randomUUID();
  const status = async () => {
    const response = await fetch(origin + '/admin/monitoring', {
      headers: { Authorization: 'Basic ' + Buffer.from('admin:' + adminPassword).toString('base64') },
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  const child = spawn(process.execPath, ['--import', 'tsx', 'server/src/index.ts'], {
    cwd: new URL('../../', import.meta.url),
    env: { NODE_ENV: 'test', PORT: String(port), AIRPORT_CHAOS_PROFILE_DB: path,
      AIRPORT_CHAOS_ADMIN_PASSWORD_HASH: createHash('sha256').update(adminPassword).digest('hex'),
      AIRPORT_CHAOS_SKY_DUEL_STAKES_ENABLED: '1', AIRPORT_CHAOS_TRIAL_IP_SECRET: randomUUID() },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const sockets = new Set<WebSocket>();
  t.after(async () => {
    for (const socket of sockets) socket.terminate();
    if (child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit');
      child.kill('SIGTERM');
      await exit;
    }
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  child.stderr.resume();
  let ready = false;
  for await (const [chunk] of on(child.stdout, 'data', { close: ['end'], signal: AbortSignal.timeout(20_000) })) {
    if (String(chunk).includes('healthy and listening')) { ready = true; break; }
  }
  child.stdout.resume();
  assert.ok(ready, 'isolated server started');

  const post = (p: Pilot, url: string, body: object, requestOrigin = origin) => fetch(origin + url, {
    method: 'POST', headers: { Cookie: cookie(p.cookie), Origin: requestOrigin, 'Content-Type': 'application/json',
      ...(url.startsWith('/api/profile') ? { 'X-Expected-Pilot': p.pilotId } : {}) },
    body: JSON.stringify(body),
  });
  const admission = (p: Pilot, action = 'reserve') =>
    post(p, '/api/gameplay/admission', { action, flightTab: p.flightTab });
  const launch = (p: Pilot, n = '01') => post(p, `/api/journey/dallas/mission-${n}/launch?flightTab=${p.flightTab}`, {});
  const tutorial = (p: Pilot) => post(p, '/api/profile?flightTab=' + p.flightTab,
    { tutorialState: { version: 'tutorial_v1', status: 'started', freshRun: true } });
  async function full(response: Response) {
    assert.equal(response.status, 503, new URL(response.url).pathname);
    assert.equal(response.headers.get('retry-after'), '5');
    assert.equal((await response.json()).code, 'SERVER_FULL');
  }
  function open(p: Pilot, mode: string, extra = '', city = 'dallas') {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/?city=${city}&launchMode=${mode}&protocol=${PROTOCOL_VERSION}&flightTab=${p.flightTab}${extra}`,
      { origin, headers: { Cookie: cookie(p.cookie) } });
    sockets.add(socket);
    const closed = once(socket, 'close').then(([code]) => { sockets.delete(socket); return code; });
    let welcomed = false;
    const beforeWelcome: unknown[] = [];
    socket.on('message', raw => {
      if (welcomed) return;
      const packet = JSON.parse(String(raw));
      if (packet.type === 'welcome') welcomed = true;
      else beforeWelcome.push(packet);
    });
    async function next(type: string) {
      for await (const [raw] of on(socket, 'message', { close: ['close'], signal: AbortSignal.timeout(5000) })) {
        const packet = JSON.parse(String(raw));
        if (packet.type === type) return packet;
      }
      assert.fail('Missing ' + type + ' for ' + mode + ', closed ' + await closed);
    }
    return { socket, next, closed, async rejected() {
      assert.equal(await closed, 4013);
      assert.equal(welcomed, false);
      assert.deepEqual(beforeWelcome, [{ type: 'serverFull', code: 'SERVER_FULL', retryAfterMs: 5000 }]);
    } };
  }

  // Separate sign-ins to the same account play independently. Retries in one tab reuse a reservation.
  assert.deepEqual(await Promise.all([admission(desktop), admission(desktop)]).then(rs => rs.map(r => r.status)), [200, 200]);
  const first = open(desktop, 'free-fly');
  assert.equal((await first.next('welcome')).pilotId, desktop.pilotId);
  const other = open(phone, 'solo-free-fly');
  assert.equal((await other.next('welcome')).soloExploreSupported, true);
  assert.equal((await tutorial(training)).status, 200);
  const firstTraining = open(training, 'training', '&training=1', 'milwaukee');
  assert.equal((await firstTraining.next('welcome')).tutorialMode, true);
  const started = await launch(mission);
  assert.equal(started.status, 201);
  const attempt = (await started.json()).attempt;
  assert.equal((await (await launch(mission)).json()).attempt.attemptId, attempt.attemptId);
  await open(mission, 'missions', '&journeyAttempt=' + attempt.attemptId).next('welcome');
  assert.equal((await open(assault, 'air-assault').next('welcome')).airAssaultSupported, true);

  // Only one contender can reserve the sixth spot, even before a socket joins.
  const contenders = [duel, waiting, trial];
  const race = await Promise.all(contenders.map(p => admission(p)));
  assert.deepEqual(race.map(r => r.status).sort(), [200, 503, 503]);
  const winner = contenders[race.findIndex(r => r.ok)]!;
  const rival = contenders.find(p => p !== winner)!;
  await admission({ ...rival, flightTab: winner.flightTab }, 'cancel');
  await open({ ...rival, flightTab: winner.flightTab }, 'free-fly').rejected();
  assert.equal((await admission(winner, 'cancel')).status, 200);
  assert.equal((await admission(duel)).status, 200);
  assert.equal((await launch(duel, '02')).status, 403);
  assert.equal((await launch(trial)).status, 201);
  assert.equal((await admission(trial, 'cancel')).status, 200);
  assert.equal((await admission(trial)).status, 200);
  assert.equal(await open(trial, 'invalid').closed, realtimeClose.unsupportedMode);
  const queued = open(duel, 'sky-duel');
  assert.equal((await queued.next('welcome')).skyDuelStakesEnabled, true);
  queued.socket.send(JSON.stringify({ type: 'skyDuelQueue' }));
  await queued.next('skyDuelWaiting');
  assert.equal(sockets.size, 6);

  const launches = db.prepare(`SELECT environment,json_extract(metadata,'$.mode') mode FROM analytics_events
    WHERE event_name='session_started' ORDER BY mode`).all();
  assert.deepEqual(launches.map(row => row.mode),
    ['air-assault', 'journey', 'public-free-fly', 'sky-duel', 'solo-free-fly', 'training']);
  assert.ok(launches.every(row => row.environment === 'synthetic'));

  // Restarting training retires its current socket without giving up the reserved seat.
  assert.equal((await tutorial(training)).status, 200);
  assert.equal(await firstTraining.closed, realtimeClose.replaced);
  await full(await admission(waiting));
  await open(training, 'training', '&training=1', 'milwaukee').next('welcome');
  assert.equal(sockets.size, 6);

  const protectedData = () => ({
    pilots: contenders.map(p => db.prepare('SELECT credits,credit_revision,sky_tokens,fighter_trial FROM player_profiles WHERE pilot_id=?').get(p.pilotId)),
    tutorial: db.prepare('SELECT * FROM pilot_tutorial_state WHERE pilot_id=?').get(waiting.pilotId),
    attempts: db.prepare('SELECT * FROM journey_attempts WHERE pilot_id=?').all(waiting.pilotId),
    network: db.prepare('SELECT count(*) AS n FROM firehawk_trial_network_usage').get(),
    transactions: db.prepare('SELECT count(*) AS n FROM wallet_transactions').get(),
    matches: db.prepare('SELECT count(*) AS n FROM sky_duel_matches').get(),
  });
  const before = protectedData();
  assert.equal(before.attempts[0]?.attempt_id, existing.attemptId);
  for (const url of ['/api/auth/status', '/api/profile', '/api/store/catalog', '/api/journey/dallas'])
    assert.equal((await fetch(origin + url, { headers: { Cookie: cookie(waiting.cookie) } })).status, 200, url);
  assert.equal(db.prepare(`SELECT COUNT(*) n FROM analytics_events
    WHERE event_name='session_started' AND json_extract(metadata,'$.mode')='training'`).get()?.n, 2);
  const fullStatus = await status();
  assert.equal(fullStatus.ready, true);
  assert.equal(fullStatus.admission.active, 6);
  assert.equal(fullStatus.admission.utilization, 1);
  await full(await admission(waiting));
  await full(await launch(waiting));
  await full(await tutorial(waiting));
  await full(await post(waiting, '/api/profile', { startFighterTrial: true }));
  await full(await post(waiting, '/api/realtime-ticket?flightTab=' + waiting.flightTab, {}, 'capacitor://localhost'));
  await open(waiting, 'sky-duel').rejected();
  await open(trial, 'free-fly').rejected();
  const afterRejections = await status();
  assert.equal(afterRejections.admission.rejectedLaunches - fullStatus.admission.rejectedLaunches, 7);
  assert.equal(afterRejections.counts.unavailable, fullStatus.counts.unavailable);
  assert.deepEqual(protectedData(), before);

  // An old tab's delayed close must not release the replacement or its reconnect hold.
  const newer = { ...desktop, flightTab: randomUUID() };
  const replacement = open(newer, 'free-fly', '', 'milwaukee');
  assert.equal((await replacement.next('welcome')).cityId, 'milwaukee');
  assert.equal(await first.closed, realtimeClose.replaced);
  await full(await admission(waiting));
  replacement.socket.terminate();
  await replacement.closed;
  await open({ ...waiting, flightTab: newer.flightTab }, 'free-fly', '&resume=1').rejected();
  const resumed = open(newer, 'free-fly', '&resume=1', 'milwaukee');
  await resumed.next('welcome');
  assert.equal(other.socket.readyState, WebSocket.OPEN);
  await full(await admission(waiting));
  resumed.socket.close(1000, 'Exit flight');
  assert.equal(await resumed.closed, 1000);
  assert.equal((await admission(waiting)).status, 200);
  const last = open(waiting, 'free-fly');
  await last.next('welcome');
  assert.equal(sockets.size, 6);
  last.socket.terminate();
  await last.closed;
  await full(await admission(trial));
  assert.equal((await admission(waiting, 'exit')).status, 200);
  assert.equal((await admission(trial)).status, 200);
});
