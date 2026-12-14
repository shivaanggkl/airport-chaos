import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { journeyDallas07, journeyDallas08, journeyDallas12 } from '../../shared/journey-mission.mjs';
import { transportCourse, transportPose, transportRouteLength, transportRouteForMission } from '../../shared/giant-incoming.mjs';
import { aircraftFlightEnvelope } from '../../shared/aircraft-flight-envelope.mjs';
import { missionFocusForAttempt } from '../../shared/mission-focus.mjs';
import { JourneyAttemptStore } from './journey-attempts.js';
import { createRearGuardFireState, finalInterceptEscortsCleared, rearGuardShooter, rearGuardShotResolved, rearGuardTakeoff } from './rear-guard-fire.js';

test('Rear Guard uses the compact transport corridor and a true 4:20 escape', () => {
  assert.equal(journeyDallas08.name, 'GIANT PLANE & TWO ESCORTS');
  assert.equal(journeyDallas08.startAirportId, journeyDallas07.startAirportId);
  assert.equal(journeyDallas08.timeLimitMs, 260_000);
  assert.equal(journeyDallas08.bossHealth, 2_000);
  assert.equal(journeyDallas08.escortCount, 2);
  assert.equal(journeyDallas08.escortHealth, 300);
  assert.deepEqual(journeyDallas08.escortAircraft, ['trainer', 'trainer']);
  assert.deepEqual(journeyDallas08.escortLiveries, ['bluejay-royal-sky', 'bluejay-royal-blue-gold']);
  assert.deepEqual({ x: transportPose(0).x, z: transportPose(0).z }, transportCourse.start);
  const end = transportPose(journeyDallas08.timeLimitMs, 900, journeyDallas08.timeLimitMs,journeyDallas08.id);
  assert.ok(Math.abs(end.x - transportCourse.end.x) < 0.001);
  assert.ok(Math.abs(end.z - transportCourse.end.z) < 0.001);
  assert.ok(transportRouteForMission(journeyDallas08.id).length / (journeyDallas08.timeLimitMs / 1000) < aircraftFlightEnvelope.trainer.maxSpeed);
});

test('escort bursts wait for takeoff, alternate, space shots, and never speed up after a kill', () => {
  const fire = createRearGuardFireState();
  assert.equal(rearGuardShooter(fire, 10_000, [true, true]), null);
  rearGuardTakeoff(fire, 10_000);
  assert.equal(rearGuardShooter(fire, 14_999, [true, true]), null);
  assert.equal(rearGuardShooter(fire, 15_000, [true, true]), 1);
  rearGuardShotResolved(fire, 15_000);
  assert.equal(rearGuardShooter(fire, 15_249, [true, true]), null);
  assert.equal(rearGuardShooter(fire, 15_250, [true, true]), 1);
  rearGuardShotResolved(fire, 15_250);
  assert.equal(rearGuardShooter(fire, 20_999, [true, true]), null);
  assert.equal(rearGuardShooter(fire, 21_000, [true, true]), 2);
  rearGuardShotResolved(fire, 21_000);
  rearGuardShotResolved(fire, 21_250);
  assert.equal(rearGuardShooter(fire, 27_000, [false, true]), 2);
  rearGuardShotResolved(fire, 27_000);
  rearGuardShotResolved(fire, 27_250);
  assert.equal(rearGuardShooter(fire, 32_999, [false, true]), null);
  assert.equal(rearGuardShooter(fire, 33_000, [false, true]), 2);
});

test('Final Intercept escorts use the approved airframes, paint, health and shared firing cadence', () => {
  assert.deepEqual(journeyDallas12.escortAircraft, ['privateJet', 'fighter']);
  assert.deepEqual(journeyDallas12.escortLiveries, ['nightowl-sunset-red', 'firehawk-inferno']);
  assert.deepEqual(journeyDallas12.escortHealth, [175, 225]);
  const fire = createRearGuardFireState(journeyDallas12);
  rearGuardTakeoff(fire, 1_000);
  assert.equal(rearGuardShooter(fire, 5_999, [true, true]), null);
  assert.equal(rearGuardShooter(fire, 6_000, [true, true]), 1);
  rearGuardShotResolved(fire, 6_000);
  assert.equal(rearGuardShooter(fire, 6_249, [true, true]), null);
  assert.equal(rearGuardShooter(fire, 6_250, [true, true]), 1);
  rearGuardShotResolved(fire, 6_250);
  assert.equal(rearGuardShooter(fire, 12_000, [true, true]), 2);
});

test('Final Intercept advances after either escort kill order, including a removed first escort', () => {
  const alive = new Set(['nightowl', 'firehawk']);
  const cleared = () => finalInterceptEscortsCleared('nightowl', 'firehawk', id => alive.has(id));
  assert.equal(finalInterceptEscortsCleared(null, 'firehawk', id => alive.has(id)), false);
  assert.equal(cleared(), false);
  alive.delete('nightowl');
  assert.equal(cleared(), false);
  alive.delete('firehawk');
  assert.equal(cleared(), true);
  alive.add('nightowl');
  assert.equal(cleared(), false);
  alive.delete('nightowl');
  assert.equal(cleared(), true);
});

test('a locked Mission 8 escort uses the shared hit and confirmed tracer paths', () => {
  const server = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
  const assistedShot = server.slice(server.indexOf('function createAssistedShot('), server.indexOf('function applyEventAircraftHit('));
  assert.doesNotMatch(assistedShot, /journeyRearGuardEscort[^\n]*return false/);
  assert.match(assistedShot, /applyCombatHit\(playerId, targetId,/);
  const projectile = server.slice(server.indexOf('function createProjectile('), server.indexOf('function broadcastProjectileStates('));
  assert.match(projectile, /const direction = normalize\(rotateLocalYxz\(\{ x: aim\.x, y: aim\.y, z: -1 \}, transform\.rotation\)\)/);
  assert.doesNotMatch(projectile, /ballisticInterceptDirection/);

  const client = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const muzzleFeedback = client.slice(client.indexOf('function spawnMuzzleFeedback('), client.indexOf('function createAssistedShotMesh('));
  assert.match(muzzleFeedback, /predicted\.mesh\.visible = !predicted\.predictedTargetId/);
  assert.doesNotMatch(muzzleFeedback, /ballisticInterceptDirection/);
  const confirmedVisual = client.slice(client.indexOf('function addAssistedShot('), client.indexOf('function spawnImpactFeedback('));
  assert.match(confirmedVisual, /visibleCombatTargetPosition\(message\.targetId\)/);
});

test('Mission 8 unlock, two assigned escorts, transport defeat, timeout and first reward are authoritative', () => {
  const directory = mkdtempSync(join(tmpdir(), 'airport-rear-guard-test-'));
  const path = join(directory, 'profiles.sqlite');
  const setup = new DatabaseSync(path);
  setup.exec("CREATE TABLE player_profiles (pilot_id TEXT PRIMARY KEY, credits INTEGER NOT NULL, sky_tokens INTEGER NOT NULL); INSERT INTO player_profiles VALUES ('pilot', 0, 0), ('capped', 999950, 0)");
  setup.close();
  try {
    const store = new JourneyAttemptStore(path);
    assert.throws(() => store.launch('pilot', 'trainer', 1_000, journeyDallas08.id), /locked/);
    const fixture = new DatabaseSync(path);
    for (const id of ['pilot', 'capped']) fixture.prepare('INSERT INTO journey_completions(pilot_id,mission_id,first_attempt_id,completed_at,best_time_ms) VALUES (?,?,?,?,?)')
      .run(id, journeyDallas07.id, 'mission-07-clear', 500, 60_000);
    fixture.close();
    const first = store.launch('pilot', 'trainer', 1_000, journeyDallas08.id);
    assert.equal(first.monsterHealth, 2_000);
    assert.equal(missionFocusForAttempt(first), null);
    assert.equal(store.approach('pilot', first.attemptId)?.status, 'APPROACH');
    assert.ok(missionFocusForAttempt(store.get('pilot', first.attemptId)));
    assert.equal(store.hitTransport('pilot', first.attemptId, 1_500, 25), undefined);
    assert.equal(store.startGiantIncoming('pilot', first.attemptId, 2_000)?.deadlineAt, 262_000);
    assert.equal(store.assignRearGuardEscort('other', first.attemptId, 'escort-1', 1), undefined);
    assert.equal(store.assignRearGuardEscort('pilot', first.attemptId, 'escort-1', 1)?.targetId, 'escort-1');
    assert.equal(store.assignRearGuardEscort('pilot', first.attemptId, 'replacement', 1), undefined);
    assert.equal(store.assignRearGuardEscort('pilot', first.attemptId, 'escort-2', 2)?.secondaryTargetId, 'escort-2');
    let result;
    for (let index = 0; index < 80; index += 1) result = store.hitTransport('pilot', first.attemptId, 3_000 + index * 100, 25);
    assert.equal(result?.status, 'RACING','transport alone cannot complete M14');
    assert.equal(store.recordRearGuardKill('pilot',first.attemptId,'unknown',11_000),undefined);
    assert.equal(store.recordRearGuardKill('pilot',first.attemptId,'escort-1',11_000)?.status,'RACING');
    assert.equal(store.recordRearGuardKill('pilot',first.attemptId,'escort-1',11_001),undefined);
    result=new JourneyAttemptStore(path).recordRearGuardKill('pilot',first.attemptId,'escort-2',11_002);
    assert.equal(result?.status, 'COMPLETED');
    assert.equal(result?.monsterHealth, 0);
    assert.equal(result?.firstClearCredits, 950);
    assert.equal(store.hitTransport('pilot', first.attemptId, 12_000, 25), undefined);
    assert.equal(missionFocusForAttempt(result), null);
    const replay = store.launch('pilot', 'trainer', 20_000, journeyDallas08.id);
    store.approach('pilot', replay.attemptId);
    store.startGiantIncoming('pilot', replay.attemptId, 21_000);
    store.assignRearGuardEscort('pilot',replay.attemptId,'replay-escort-1',1);
    store.assignRearGuardEscort('pilot',replay.attemptId,'replay-escort-2',2);
    store.recordRearGuardKill('pilot',replay.attemptId,'replay-escort-1',21_100);
    store.recordRearGuardKill('pilot',replay.attemptId,'replay-escort-2',21_100);
    assert.equal(store.hitTransport('pilot', replay.attemptId, 411_000, 2_000), undefined);
    for (let index = 0; index < 80; index += 1) result = store.hitTransport('pilot', replay.attemptId, 22_000 + index * 100, 25);
    assert.equal(result?.status, 'COMPLETED');
    assert.equal(result?.firstClearCredits, 0);
    const capped = store.launch('capped', 'trainer', 40_000, journeyDallas08.id);
    store.approach('capped', capped.attemptId);
    store.startGiantIncoming('capped', capped.attemptId, 41_000);
    store.assignRearGuardEscort('capped',capped.attemptId,'capped-escort-1',1);
    store.assignRearGuardEscort('capped',capped.attemptId,'capped-escort-2',2);
    store.recordRearGuardKill('capped',capped.attemptId,'capped-escort-1',41_010);
    store.recordRearGuardKill('capped',capped.attemptId,'capped-escort-2',41_010);
    assert.equal(store.hitTransport('capped', capped.attemptId, 41_100, 2_000)?.firstClearCredits, 50);
    const check = new DatabaseSync(path);
    assert.equal((check.prepare("SELECT credits FROM player_profiles WHERE pilot_id = 'pilot'").get() as { credits: number }).credits, 950);
    assert.equal((check.prepare("SELECT COUNT(*) AS count FROM wallet_transactions WHERE pilot_id = 'pilot' AND reference_id = ?").get(journeyDallas08.id) as { count: number }).count, 1);
    check.close();
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
