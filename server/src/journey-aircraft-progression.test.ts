import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { playerFlightEnvelope, type AircraftType } from '../../shared/aircraft-flight-envelope.mjs';
import { airportForCity } from '../../shared/city-airports.mjs';
import { territoriesForCity, territoryContains } from '../../shared/city-territories.mjs';
import { dallasCoinTrail } from '../../shared/collectible-trail.mjs';
import { journeyCategorySlots, type JourneyCategorySlot } from '../../shared/journey-categories.mjs';
import * as journey from '../../shared/journey-mission.mjs';
import { fireIntervalMs, projectileDamageForAircraft } from '../../shared/protocol.mjs';
import { sharpshooterTargetPose } from '../../shared/sharpshooter-target.mjs';
import { advanceCaptureCompetition, newCaptureCompetition } from './capture-competition.js';
import { coinTrailAltitude } from './coin-hunt.js';
import { dallasElevationAt } from './dallas-elevation.js';
import { createFinalWarlordEncounter } from './final-warlord.js';
import { authorizedJourneyAirborneSpawn } from './journey-airborne-spawn.js';
import { JourneyAttemptStore, type JourneyAttempt } from './journey-attempts.js';
import { disposeM19, stepM19 } from './m19-titan.js';
import { PlayerProfileStore } from './player-profiles.js';
import { createPursuitWarlordEncounter } from './pursuit-warlord.js';
import { createSharpshooterTargets, sharpshooterHitFraction } from './sharpshooter-target.js';

// Exercise the real attempt and wallet stores, from a fresh save through the last boss.
// This models objective inputs, not piloting, bot tactics, rendering or network delivery.
const rings = [journey.journeyDallas01, journey.journeyDallas03, journey.journeyDallas04,
  journey.journeyDallas05, journey.journeyDallas06];
const giants = [journey.journeyDallas07, journey.journeyDallas08, journey.journeyDallas10,
  journey.journeyDallas11, journey.journeyDallas12];
const battles = [journey.journeyDallas14, journey.journeyDallasTwinHunters01, journey.journeyDallas16,
  journey.journeyDallas17, journey.journeyDallas18];
const bosses = [journey.journeyDallas23, journey.journeyDallas19];
const bonus = journey.journeyDallasCoinHunt01;
const trailHeight = coinTrailAltitude(dallasElevationAt);
const ordinals = [1, 2, 3, 4] as const;

function simulate(store: JourneyAttemptStore, pilot: string, aircraft: AircraftType, slot: JourneyCategorySlot,
  now: number, failBeforeRetry: boolean) {
  const missionId = slot.missionId;
  const ring = rings.find(m => m.id === missionId);
  const shooting = journey.journeySharpshooterMission(missionId);
  const battle = battles.find(m => m.id === missionId);
  const giant = giants.find(m => m.id === missionId);
  const capture = journey.journeyTerritoryCaptureMission(missionId);
  const boss = bosses.find(m => m.id === missionId);
  const mission = ring ?? shooting ?? battle ?? giant ?? capture ?? boss ?? (missionId === bonus.id ? bonus : undefined);
  assert.ok(mission, slot.title);
  assert.equal(mission.cityId, 'dallas');
  const speed = playerFlightEnvelope[aircraft].maxSpeed;
  const shotMs = Math.ceil(fireIntervalMs(aircraft));
  const damage = projectileDamageForAircraft(aircraft);
  const launch = () => store.launch(pilot, aircraft, now, missionId, slot.kind === 'bonus' ? slot.id : undefined);
  const ready = launch();
  const id = ready.attemptId;
  assert.equal(ready.status, 'READY');
  assert.equal(ready.aircraftType, aircraft);
  assert.equal(ready.deadlineAt, null);
  const approach = store.approach(pilot, id, now += 500)!;
  assert.equal(approach.status, 'APPROACH');

  // Use the real height grid and airborne authorizer. For runway starts the
  // airport centre is the reference point for a direct-distance lower bound.
  const airborne = ring ?? shooting ?? (slot.kind === 'bonus' ? bonus : undefined);
  const airport = 'startAirportId' in mission ? airportForCity('dallas', mission.startAirportId) : undefined;
  const spawn = airborne ? authorizedJourneyAirborneSpawn(approach, airborne, dallasElevationAt) : undefined;
  if (airborne) {
    assert.ok(spawn && spawn.speed > 0 && spawn.speed <= speed && Number.isFinite(spawn.heading));
    assert.ok(spawn.position.y > dallasElevationAt(spawn.position.x, spawn.position.z));
  } else {
    assert.ok(airport && Number.isFinite(airport.heading) && airport.runwayLength > playerFlightEnvelope[aircraft].minimumTakeoffRoll);
  }
  const go = now += 5000;
  let attempt: JourneyAttempt;
  if (ring) attempt = store.startRookieRush(pilot, id, go)!;
  else if (shooting) {
    const targets = createSharpshooterTargets(missionId, spawn!.position, spawn!.heading, dallasElevationAt);
    assert.equal(targets.length, shooting.targetCount);
    store.prepareSharpshooter(pilot, id, targets);
    attempt = store.startSharpshooter(pilot, id, go)!;
  } else if (battle) {
    const crossfire = journey.journeyCrossfireMission(missionId);
    const count = 'enemies' in battle ? battle.enemies.length : 1;
    for (const n of ordinals.slice(0, count)) {
      if (crossfire && (n === 1 || n === 2)) assert.ok(store.assignCrossfireHunter(pilot, id, 'enemy-' + n, n));
      else assert.ok(store.assignFirstContact(pilot, id, 'enemy-' + n, n));
    }
    attempt = crossfire ? store.startDoubleThreat(pilot, id, go)! : store.startFirstContact(pilot, id, go)!;
  } else if (giant) attempt = store.startGiantIncoming(pilot, id, go)!;
  else if (capture) attempt = store.startTerritoryCapture(pilot, id, go)!;
  else if (boss) attempt = store.startMonsterArrival(pilot, id, go)!;
  else {
    assert.equal(ready.bonusSlotId, slot.id);
    store.prepareCoinHunt(pilot, id, trailHeight);
    attempt = store.startCoinHunt(pilot, id, go)!;
  }
  assert.equal(attempt?.status, 'RACING', slot.title);
  assert.equal(attempt.startedAt, go);
  assert.equal(attempt.deadlineAt, go + mission.timeLimitMs, slot.title);
  if (failBeforeRetry) {
    assert.equal(store.fail(pilot, id, 'TIME_UP', attempt.deadlineAt!)?.status, 'FAILED');
    return store.get(pilot, id)!;
  }

  // Advance the simulated clock by distance at the chosen aircraft's rated
  // speed, and by the server firing interval per hit. This is a feasibility
  // bound with perfect aim, not a prediction of a player's completion time.
  let previous = spawn?.position ?? { x: airport!.x, y: dallasElevationAt(airport!.x, airport!.z), z: airport!.z };
  function travel(point: journey.JourneyPoint) {
    now += Math.max(350, Math.ceil(Math.hypot(point.x - previous.x, point.y - previous.y, point.z - previous.z) / speed * 1000));
    previous = point;
  }
  if (ring) {
    for (const [index, gate] of ring.gates.entries()) {
      const floor = dallasElevationAt(gate.x, gate.z);
      const plane = journey.journeyGatePlane(ring, index)!;
      const along = (s: number): journey.JourneyPoint => ({ x: gate.x + plane.normalX * s, y: floor + gate.altitude, z: gate.z + plane.normalZ * s });
      travel(along(0));
      assert.equal(journey.journeyGateCrossing(along(-speed / 20), along(speed / 20), index, floor, ring), 'VALID');
      attempt = store.acceptGate(pilot, id, index, now, speed)!;
      assert.equal(store.acceptGate(pilot, id, index, now, speed), undefined);
    }
  } else if (shooting) {
    for (const target of attempt.sharpshooter!.targets) {
      travel(target);
      now += shotMs;
      const p = sharpshooterTargetPose(target, now - go, { x: 0, y: 0, z: 0 });
      const along = (s: number) => ({ ...p, z: p.z + s });
      assert.notEqual(sharpshooterHitFraction(target, target.stage, along(-60), along(60), now - go, .02, along(-500)), null);
      attempt = store.hitSharpshooter(pilot, id, target.stage, now)!;
      assert.equal(store.hitSharpshooter(pilot, id, target.stage, now), undefined);
    }
    assert.equal(attempt.sharpshooter!.destroyed, shooting.targetCount);
  } else if (capture) {
    const competitive = journey.journeyCompetitiveCaptureMission(missionId);
    const state = newCaptureCompetition([], go, capture.territoryIds);
    for (const territoryId of capture.territoryIds) {
      const territory = territoriesForCity('dallas').find(t => t.id === territoryId)!;
      assert.ok(territoryContains(territory, territory.center));
      travel({ ...territory.center, y: dallasElevationAt(territory.center.x, territory.center.z) + 100 });
      const tick = () => {
        now += 250;
        if (competitive) advanceCaptureCompetition(state, [{ id: 'pilot', alive: true, territoryId }], now, true, true, capture.captureDurationMs);
        return store.advanceTerritoryCapture(pilot, id, true, now, false, competitive ? state : undefined)!;
      };
      for (let ms = 0; ms <= capture.captureDurationMs; ms += 250) attempt = tick();
      if (competitive) assert.equal(state.territories.find(t => t.id === territoryId)?.ownerId, 'pilot');
      else assert.equal(attempt.captureMs, capture.captureDurationMs);
    }
    for (let ms = 0; ms < capture.holdDurationMs; ms += 250)
      attempt = store.advanceTerritoryCapture(pilot, id, true, now += 250, false, state)!;
  } else if (battle) {
    const enemies = [attempt.targetId, attempt.secondaryTargetId, attempt.rearGuardThirdId, attempt.rearGuardFourthId].filter(Boolean);
    assert.equal(enemies.length, 'enemies' in battle ? battle.enemies.length : 1);
    for (const enemy of enemies) {
      now += Math.ceil(battle.enemyHealth / damage) * shotMs;
      attempt = store.completeHunter(pilot, id, enemy!, now)!;
      assert.equal(store.completeHunter(pilot, id, enemy!, now), undefined);
    }
  } else if (giant) {
    if ('escortCount' in giant) {
      for (const n of ordinals.slice(0, giant.escortCount)) {
        const escort = 'escort-' + n;
        assert.ok(store.assignRearGuardEscort(pilot, id, escort, n));
        const hp = typeof giant.escortHealth === 'number' ? giant.escortHealth : giant.escortHealth[n - 1]!;
        now += Math.ceil(hp / damage) * shotMs;
        attempt = store.recordRearGuardKill(pilot, id, escort, now)!;
        assert.equal(store.recordRearGuardKill(pilot, id, escort, now), undefined);
      }
    }
    if ('coreHealth' in giant) {
      assert.equal(attempt.monsterHealth, giant.coreHealth);
      for (const part of ['left', 'right', 'core'] as const)
        for (let hp: number = part === 'core' ? giant.coreHealth : giant.turretHealth; hp > 0; hp -= damage)
          attempt = store.hitFortressComponent(pilot, id, part, now += shotMs)!;
    } else {
      assert.equal(attempt.monsterHealth, giant.bossHealth);
      for (let hp: number = giant.bossHealth; hp > 0; hp -= damage)
        attempt = store.hitTransport(pilot, id, now += shotMs)!;
    }
  } else if (boss) {
    assert.equal(attempt.monsterHealth, boss.bossHealth);
    const create = boss.id === journey.journeyDallas23.id ? createPursuitWarlordEncounter : createFinalWarlordEncounter;
    const encounter = create(id, pilot, go, dallasElevationAt, []);
    try {
      travel({ x: boss.monster.x, y: boss.monster.height, z: boss.monster.z });
      const target = { x: previous.x + 3000, y: previous.y, z: previous.z };
      for (let sequence = 1; attempt.status === 'RACING' && now < go + boss.timeLimitMs; sequence++) {
        now += shotMs;
        stepM19(encounter, target, { x: 0, y: 0, z: 0 }, 20, now);
        const { x, y, z } = encounter.frame.limbs.body;
        const hit = encounter.engine.damage({ encounterId: id, source: pilot, sequence, amount: damage, radius: 1,
          from: { x: x - 4000, y, z }, to: { x: x + 4000, y, z }, delta: 0 });
        if (hit) attempt = store.hitMonster(pilot, id, now, hit)!;
      }
    } finally { disposeM19(encounter); }
  } else {
    const point = (n: number) => ({ ...dallasCoinTrail[n]!, y: trailHeight });
    const end = slot.chapterNumber * 4;
    const coins = store.collectCoins(pilot, id, point(0), point(end), now += 5000)!;
    assert.ok(coins.coinHunt!.collected >= end);
    assert.equal(store.collectCoins(pilot, id, point(0), point(end), now), undefined);
    assert.equal(launch().attemptId, id);
    attempt = store.settleExpiredCoinHunts(go + mission.timeLimitMs)[0]!;
    assert.equal(attempt.coinHunt!.collected, coins.coinHunt!.collected);
  }
  assert.ok(now < go + mission.timeLimitMs, slot.title);
  assert.equal(attempt?.status, 'COMPLETED', slot.title);
  return attempt;
}

function runJourney(store: JourneyAttemptStore, profiles: PlayerProfileStore, pilot: string, aircraft: AircraftType) {
  profiles.createFreshGuest(pilot);
  if (aircraft === 'privateJet') {
    profiles.awardServerReward(pilot, 15_000, undefined, 'ADMIN_ADJUSTMENT');
    assert.ok(profiles.purchaseCosmetic(pilot, 'nightowl-sunset-red', 'CREDITS').ok);
  }
  if (aircraft === 'fighter') profiles.grantAircraftEntitlements(pilot, ['fighter']);
  assert.equal(profiles.equipAircraft(pilot, aircraft)?.selectedAircraft, aircraft);
  assert.equal(store.qaMissionAccess(pilot), false);
  let balance = profiles.walletBalances(pilot)!.credits;
  let now = Date.now();
  const receipts = new Map<string, number>();
  assert.equal(journeyCategorySlots.length, 32);
  for (const [i, slot] of journeyCategorySlots.entries()) {
    const canPlay = store.missionAccessSnapshot(pilot);
    assert.deepEqual(journeyCategorySlots.filter(s => canPlay(s.id)), journeyCategorySlots.slice(0, i + 1), slot.title);
    assert.equal(store.progress(pilot, slot.id).completed, false);
    const cleared = simulate(store, pilot, aircraft, slot, now, false);
    const expected = slot.kind === 'bonus' ? cleared.coinHunt!.collected :
      (Object.values(journey).find(m => typeof m === 'object' && 'id' in m && m.id === slot.missionId) as { firstClearCredits: number }).firstClearCredits;
    assert.equal(cleared.firstClearCredits, expected, slot.title);
    assert.equal(store.progress(pilot, slot.id).firstAttemptId, cleared.attemptId);
    assert.equal(profiles.walletBalances(pilot)?.credits, balance += expected);
    receipts.set(slot.id, expected);
    now = cleared.finishedAt! + 2000;
  }
  return { balance, receipts, now };
}

for (const aircraft of ['trainer', 'privateJet', 'fighter'] as const) {
  test(aircraft + ' completes the entire required Journey in sequence, persists and retries without repeat rewards', () => {
    const dir = mkdtempSync(join(tmpdir(), 'journey-progression-'));
    const path = join(dir, 'synthetic.sqlite');
    const pilot = 'journey-' + aircraft;
    try {
      const profiles = new PlayerProfileStore(path);
      const { balance, receipts, now } = runJourney(new JourneyAttemptStore(path), profiles, pilot, aircraft);
      const restarted = new JourneyAttemptStore(path);
      let clock = now;
      for (const slot of journeyCategorySlots) {
        const first = restarted.progress(pilot, slot.id);
        assert.equal(first.completed, true);
        if (slot.kind !== 'bonus') {
          const failed = simulate(restarted, pilot, aircraft, slot, clock, true);
          assert.equal(failed.firstClearCredits, 0);
          clock = failed.finishedAt! + 2000;
        }
        const replay = simulate(restarted, pilot, aircraft, slot, clock, false);
        assert.notEqual(replay.attemptId, first.firstAttemptId);
        assert.equal(replay.firstClearCredits, 0);
        assert.equal(restarted.progress(pilot, slot.id).firstAttemptId, first.firstAttemptId);
        clock = replay.finishedAt! + 2000;
      }
      assert.equal(new PlayerProfileStore(path).walletBalances(pilot)?.credits, balance);
      const db = new DatabaseSync(path, { readOnly: true });
      try {
        const rows = db.prepare("SELECT reference_id, amount FROM wallet_transactions WHERE pilot_id=? AND reason='MISSION_REWARD' ORDER BY rowid")
          .all(pilot);
        assert.deepEqual(rows.map(r => [r.reference_id, r.amount]), [...receipts]);
        assert.equal(db.prepare("SELECT 1 FROM journey_attempts WHERE status IN ('READY','APPROACH','RACING')").get(), undefined);
      } finally { db.close(); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}
