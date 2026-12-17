import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';
import { PROTOCOL_VERSION } from '../../shared/protocol.mjs';
import { journeyDallasCoinHunt01 } from '../../shared/journey-mission.mjs';
import { launchAircraft, ownsFirehawk, trialExpired, trialMissionGrace } from './firehawk-trial-flight.js';
import { JourneyAttemptStore } from './journey-attempts.js';
import { PlayerProfileStore } from './player-profiles.js';
import { PilotSessionStore } from './session-auth.js';

test('buying during pending or active access immediately supersedes the clock without changing selection', t => {
  const dir = mkdtempSync(join(tmpdir(), 'firehawk-owner-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'profiles.sqlite'), profiles = new PlayerProfileStore(path);
  const db = new DatabaseSync(path);
  for (const status of ['pending', 'active']) {
    const pilotId = 'pilot-' + status;
    profiles.createFreshGuest(pilotId);
    db.prepare('UPDATE player_profiles SET sky_tokens = 2400 WHERE pilot_id = ?').run(pilotId);
    const pending = profiles.requestFighterTrial(pilotId).profile!;
    assert.equal(launchAircraft(pending, true), 'fighter');
    assert.equal(launchAircraft(pending, false), 'trainer');
    const before = status === 'pending' ? pending : profiles.activateFighterTrial(pilotId, 10_000)!;
    const purchase = profiles.purchaseAircraftWithSkyTokens(pilotId, 'fighter');
    assert.ok(purchase.ok, purchase.reason);
    assert.equal(purchase.profile?.fighterTrial.status, 'consumed');
    assert.equal(purchase.profile?.selectedAircraft, before.selectedAircraft);
    assert.ok(ownsFirehawk(purchase.profile!));
    assert.equal(trialExpired(purchase.profile!, 800_000), false);
    assert.equal(profiles.activateFighterTrial(pilotId, 500_000)?.fighterTrial.status, 'consumed');
    assert.equal(profiles.consumeExpiredFighterTrial(pilotId, 800_000)?.selectedAircraft, before.selectedAircraft);
    assert.equal(profiles.purchaseAircraftWithSkyTokens(pilotId, 'fighter').ok, false);
    assert.equal(profiles.getOrCreate(pilotId, 'Pilot').skyTokens, 0);
  }
  db.close();
});

test('grace is bound to a timed attempt and a pause cannot extend its deadline', t => {
  const dir = mkdtempSync(join(tmpdir(), 'firehawk-grace-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'profiles.sqlite'), pilotId = 'timed-trial';
  new PlayerProfileStore(path).createFreshGuest(pilotId);
  const journeys = new JourneyAttemptStore(path);
  const { attemptId } = journeys.launch(pilotId, 'fighter', 1_000);
  const intro = journeys.approach(pilotId, attemptId, 1_001)!;
  assert.equal(trialMissionGrace(intro, attemptId, 5_000, 5_001), false);
  const race = journeys.startRookieRush(pilotId, attemptId, 4_000)!;
  assert.equal(trialMissionGrace(race, attemptId, 5_000, 5_001), true);
  assert.equal(trialMissionGrace(race, 'other-attempt', 5_000, 5_001), false);
  assert.equal(trialMissionGrace(race, attemptId, 4_000, 5_001), false);
  assert.equal(trialMissionGrace(race, attemptId, 5_000, race.deadlineAt!), false);
  journeys.pause(pilotId, attemptId, 4_500);
  const resumed = journeys.resume(pilotId, attemptId, 6_000, true)!;
  assert.equal(resumed.attempt.deadlineAt, race.deadlineAt);
  assert.equal(resumed.pausedMs, 0);
  journeys.pause(pilotId, attemptId, race.deadlineAt! - 1);
  assert.equal(journeys.resume(pilotId, attemptId, race.deadlineAt!, true), undefined);
});

test('a reservation can replace an unstarted bonus aircraft but never restart a timed bonus', t => {
  const dir = mkdtempSync(join(tmpdir(), 'firehawk-bonus-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'profiles.sqlite'), pilotId = 'bonus-trial';
  new PlayerProfileStore(path).createFreshGuest(pilotId);
  const journeys = new JourneyAttemptStore(path, true);
  const launch = (aircraft: string, now: number) => journeys.launch(pilotId, aircraft, now, journeyDallasCoinHunt01.id, undefined, true);
  const initial = launch('trainer', 1_000);
  const reserved = launch('fighter', 1_100);
  assert.equal(reserved.aircraftType, 'fighter');
  assert.equal(journeys.get(pilotId, initial.attemptId)?.status, 'ABANDONED');
  journeys.approach(pilotId, reserved.attemptId, 1_150);
  const fallback = launch('trainer', 1_200);
  assert.equal(fallback.aircraftType, 'trainer');
  assert.equal(journeys.get(pilotId, reserved.attemptId)?.status, 'ABANDONED');
  assert.equal(journeys.progress(pilotId, journeyDallasCoinHunt01.id).completed, false);
  journeys.approach(pilotId, fallback.attemptId, 1_250);
  journeys.prepareCoinHunt(pilotId, fallback.attemptId, 1_500);
  const started = journeys.startCoinHunt(pilotId, fallback.attemptId, 2_000)!;
  assert.equal(launch('fighter', 2_001).attemptId, started.attemptId);
  assert.equal(launch('fighter', 2_002).deadlineAt, started.deadlineAt);
});

test('real reservation, rejected join, competitive session, Journey GO and reconnect share a single trial', { timeout: 30_000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'firehawk-flight-'));
  const path = join(dir, 'profiles.sqlite'), profiles = new PlayerProfileStore(path);
  const sessions = new PilotSessionStore(path), pilot = sessions.issue(undefined, false), other = sessions.issue(undefined, false);
  const db = new DatabaseSync(path);
  for (const { pilotId } of [pilot, other]) {
    profiles.createFreshGuest(pilotId);
    db.prepare("INSERT OR REPLACE INTO pilot_tutorial_state(pilot_id,version,status,updated_at,completed_at,required) VALUES(?,'tutorial_v1','completed',?,?,0)")
      .run(pilotId, Date.now(), Date.now());
  }
  const port = await new Promise<number>(resolve => {
    const probe = createServer();
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
  const server = spawn(process.execPath, ['--import', 'tsx', 'server/src/index.ts'], {
    cwd: new URL('../../', import.meta.url),
    env: { ...process.env, NODE_ENV: 'test', PORT: String(port), AIRPORT_CHAOS_PROFILE_DB: path,
      AIRPORT_CHAOS_TRIAL_IP_SECRET: 'x'.repeat(32), AIRPORT_CHAOS_LOCAL_QA_UNLOCK_ALL: 'false' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const sockets: WebSocket[] = [];
  t.after(async () => {
    for (const socket of sockets) socket.terminate();
    if (server.exitCode === null && server.signalCode === null) {
      const stopped = new Promise(resolve => server.once('exit', resolve));
      server.kill('SIGTERM');
      await stopped;
    }
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  let logs = '';
  server.stdout.on('data', data => logs += data);
  server.stderr.on('data', data => logs += data);
  const base = 'http://127.0.0.1:' + port;
  const headers = (cookie: string) => ({ Cookie: 'airport_chaos_session=' + cookie, Origin: base, 'Content-Type': 'application/json' });
  const post = (path: string, data: object, cookie = pilot.cookie) =>
    fetch(base + path, { method: 'POST', headers: headers(cookie), body: JSON.stringify(data) });
  const wait = async (condition: () => boolean) => {
    for (let i = 0; i < 400 && !condition() && server.exitCode === null; i++) await sleep(25);
    assert.ok(condition(), logs);
  };
  const connect = (query: string, city = 'dallas') => {
    const socket = new WebSocket(base.replace('http:', 'ws:') + '/?city=' + city + '&protocol=' + PROTOCOL_VERSION + '&' + query,
      { origin: base, headers: headers(pilot.cookie) });
    sockets.push(socket);
    const packets: Record<string, any>[] = [];
    socket.on('message', data => packets.push(JSON.parse(String(data))));
    return { socket, packets, send: (packet: object) => socket.send(JSON.stringify(packet)) };
  };
  const trial = () => profiles.getOrCreate(pilot.pilotId, 'Pilot').fighterTrial;
  await wait(() => logs.includes('healthy and listening'));
  const reserve = { startFighterTrial: true };
  assert.equal((await post('/api/profile', reserve)).status, 200);
  assert.equal((await post('/api/profile', reserve)).status, 200);
  assert.equal((await post('/api/profile', reserve, other.cookie)).status, 400);
  const bad = connect('launchMode=missions&journeyAttempt=invalid');
  await wait(() => bad.socket.readyState === WebSocket.CLOSED);
  assert.equal(trial().status, 'pending');
  db.prepare("UPDATE pilot_tutorial_state SET status = 'started' WHERE pilot_id = ?").run(pilot.pilotId);
  const training = connect('launchMode=training', 'milwaukee');
  await wait(() => training.packets.some(p => p.type === 'welcome'));
  assert.equal(training.packets.find(p => p.type === 'welcome')?.tutorialMode, true);
  training.socket.close();
  await wait(() => training.socket.readyState === WebSocket.CLOSED);
  assert.equal(trial().status, 'pending');
  db.prepare("UPDATE pilot_tutorial_state SET status = 'completed' WHERE pilot_id = ?").run(pilot.pilotId);
  for (const mode of ['sky-duel', 'free-fly']) {
    const flight = connect('launchMode=' + mode);
    await wait(() => flight.packets.some(p => p.type === 'welcome'));
    assert.equal(flight.packets.find(p => p.type === 'welcome')?.activeAircraftType, 'trainer');
    flight.socket.close();
    await wait(() => flight.socket.readyState === WebSocket.CLOSED);
    assert.equal(trial().status, 'pending');
  }
  const response = await post('/api/journey/dallas/mission-01/launch', {});
  assert.equal(response.status, 201, await response.clone().text());
  const { attempt } = await response.json() as { attempt: { aircraftType: string; attemptId: string } };
  assert.equal(attempt.aircraftType, 'fighter');
  const query = 'launchMode=missions&journeyAttempt=' + attempt.attemptId;
  const flight = connect(query);
  await wait(() => flight.packets.some(p => p.type === 'welcome'));
  assert.equal(flight.packets.find(p => p.type === 'welcome')?.activeAircraftType, 'fighter');
  flight.send({ type: 'journeyCountdownComplete', attemptId: 'wrong' });
  flight.send({ type: 'profileProgress' });
  await wait(() => flight.packets.some(p => p.type === 'profile'));
  assert.equal(trial().status, 'pending');
  flight.send({ type: 'journeyCountdownComplete', attemptId: attempt.attemptId });
  await wait(() => trial().status === 'active');
  const active = trial();
  assert.equal(active.expiresAt! - active.startedAt!, 300_000);
  flight.send({ type: 'journeyPause', attemptId: attempt.attemptId });
  await wait(() => flight.packets.some(p => p.type === 'journeyPauseState' && p.paused));
  flight.socket.close();
  await wait(() => flight.socket.readyState === WebSocket.CLOSED);
  const restored = connect(query);
  await wait(() => restored.packets.some(p => p.type === 'welcome'));
  assert.equal(restored.packets.find(p => p.type === 'welcome')?.profile.fighterTrial.expiresAt, active.expiresAt);
  assert.equal(trial().expiresAt, active.expiresAt);
  restored.socket.close();
  await wait(() => restored.socket.readyState === WebSocket.CLOSED);
  // Advance the fixture's trial only. No network field can set this clock.
  const expiresAt = Date.now() - 1;
  db.prepare('UPDATE player_profiles SET fighter_trial = ? WHERE pilot_id = ?')
    .run(JSON.stringify({ status: 'active', startedAt: expiresAt - 300_000, expiresAt }), pilot.pilotId);
  const journeys = new JourneyAttemptStore(path);
  const paused = journeys.get(pilot.pilotId, attempt.attemptId)!;
  const grace = connect(query);
  await wait(() => grace.packets.some(p => p.type === 'welcome'));
  assert.equal(grace.packets.find(p => p.type === 'welcome')?.activeAircraftType, 'fighter');
  assert.equal(trial().status, 'consumed');
  grace.send({ type: 'journeyResume', attemptId: attempt.attemptId });
  await wait(() => grace.packets.some(p => p.type === 'journeyPauseState' && !p.paused));
  assert.equal(journeys.get(pilot.pilotId, attempt.attemptId)?.deadlineAt, paused.deadlineAt);
  assert.equal(grace.packets.some(p => p.type === 'respawn'), false);
  const retry = await post('/api/journey/dallas/mission-01/launch', {});
  assert.equal(retry.status, 201);
  assert.equal((await retry.json() as { attempt: { aircraftType: string } }).attempt.aircraftType, 'trainer');
});
