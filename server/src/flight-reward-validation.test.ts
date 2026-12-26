import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { type TestContext } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import ts from 'typescript';
import { Scene, Vector3 } from 'three';
import { scaledDallasWorld } from '../../client/src/dallas-scaled-world.js';
import { SkyChallengeSystem } from '../../client/src/sky-challenges.js';
import { playerFlightEnvelope } from '../../shared/aircraft-flight-envelope.mjs';
import { aircraftGroundOffset, airportForCity } from '../../shared/city-airports.mjs';
import { bankGateCrossing, bankRunId, challengeForCity, cityChallenges } from '../../shared/city-challenges.mjs';
import { journeyDallas06, journeyDallas24, journeyDallasAirportHop01 } from '../../shared/journey-mission.mjs';
import { landingGradeForScore, landingPrecisionScore } from '../../shared/landing-scoring.mjs';
import { utcDayId } from '../../shared/pilot-progression.mjs';
import { challengeCreditReward } from '../../shared/reward-economy.mjs';
import { observedChampionshipTouchdown } from './championship-landing.js';
import { scoringSpeedScale, validateClientTransform } from './transform-validation.js';
import { PlayerProfileStore } from './player-profiles.js';

test('client sweeps the entry gate once and does not fail a pilot still inside the last DFW ring', () => {
  const scene = new Scene();
  const route = challengeForCity('dallas', 'dfw-speed')!;
  const passed: number[] = [];
  const noop = () => {};
  const flight = new SkyChallengeSystem(scene, [{ ...route, type: 'speed', name: route.id }], () => 0, {
    onMessage: noop, onStateChange: noop, onScore: noop, onCredits: noop, onGate: (_, index) => passed.push(index),
  });
  const [a, b] = route.gates.map(({ x, altitude, z }) => new Vector3(x, altitude, z));
  const update = (at: Vector3) => flight.update(0.05, at, 0, at.y, 0);
  const aircraft = playerFlightEnvelope.fighter;
  const step = aircraft.maxSpeed * aircraft.boostMaxSpeed * 0.05;
  // A grazing chord can be shorter than a single 50 ms frame at boost speed.
  const entry = a.clone().add(new Vector3(0, 0, route.gates[0].radius - 12));
  for (let i = -8; i < 2; i++) update(entry.clone().add(new Vector3((i + 0.5) * step, 0, 0)));
  assert.deepEqual(passed, [0]);
  const edge = b.clone().lerp(a, (route.gates[1].radius - 4) / a.distanceTo(b));
  update(edge);
  update(edge.clone().lerp(b, 0.1));
  assert.deepEqual(passed, [0, 1]);
  assert.equal(flight.getHud()?.gate, 3);
  update(a);
  assert.equal(flight.getHud(), null, 'leaving the route still ends the challenge');
  flight.dispose();
});

// Exercise the message handlers and their accepted-state hook without starting a listener.
const source = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
function section(start: string, end: string) {
  const offset = source.indexOf(start), stop = source.indexOf(end, offset);
  assert.ok(offset >= 0 && stop > offset);
  return source.slice(offset, stop);
}
const handlers = ts.transpileModule([
  section('function startSkyChallenge(', 'function broadcastEvent('),
  section('function distanceToSegmentSquared(', 'function sweptProjectileHitTime('),
  `function accept(previousAcceptedPosition, previousAcceptedRotation, elapsedMs=80) {
    const playerId="p", firstValidTransform=false, stateNow=Date.now(), flight=landingFlightState.get(playerId),
      wasAirborne=flight.airborne, journeyAttemptId=playerJourneyAttempts.get(playerId),
      currentJourney=journeyAttemptId && journeyStore.activeSnapshot(), traveled=Math.hypot(
        player.position.x-previousAcceptedPosition.x, player.position.y-previousAcceptedPosition.y, player.position.z-previousAcceptedPosition.z);`,
  section('let speedScale = 1;', 'if (firstValidTransform || !progressionEnabled(player)'),
  section('const challenge = activeChallenges.get(playerId);', "if(journeyAttemptId && !firstValidTransform && player.lifeState==='alive'"),
  '}',
].join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const ground = 64;
function fixture(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), 'flight-rewards-')), path = join(directory, 'profiles.sqlite');
  const profileStore = new PlayerProfileStore(path), db = new DatabaseSync(path);
  t.after(() => { db.close(); rmSync(directory, { recursive: true, force: true }); });
  const profile = () => profileStore.getOrCreate('pilot', 'Pilot');
  let now = Date.UTC(2026, 4, 20);
  const player = { pilotId: 'pilot', cityId: 'dallas', lifeState: 'alive', hasRespawnTransform: true,
    profile: profile(), score: 0, lastStateAt: now, position: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: -4, z: -54 }, rotation: { x: 0, y: 0, z: 0 } };
  const activeChallenges = new Map(), weekly: number[] = [];
  const noop = () => {};
  const context = createContext({
    player, profileStore, activeChallenges, Date: { now: () => now }, bankGateCrossing, challengeForCity, aircraftGroundOffset,
    observedChampionshipTouchdown, scoringSpeedScale, airportForCity, botTerrainHeight: () => ground, dallasAirportElevations: new Map([['dfw',ground]]),
    journeyDallas06, journeyDallas24, journeyDallasAirportHop01, landingGradeForScore, landingPrecisionScore, utcDayId,
    landingFlightState: new Map([['p', { airborne: true }]]), landingReceipts: new Map(), championshipTouchdowns: new Map(),
    playerJourneyAttempts: new Map(), flightAnalytics: new Map(), airborneMilestones: { reset: noop },
    gameplayFlightEnvelope: () => ({ safeLandingSpeed: 75, safeDescentRate: 8, landingTilt: 0.4 }),
    progressionEnabled: () => true, isHumanPilot: () => true, challengeForPlayer: noop, pilotProfileSummaryStore: { recordSmoothLanding: noop },
    recordWeeklyActivity: (_: string, category: string, quality: number) => { assert.equal(category, 'precisionLanding'); weekly.push(quality); },
    persistScore: noop, sendProfile: noop, recordAnalytics: noop, recordObjectiveActivity: noop, awardMastery: noop,
    sendToPlayer: noop, broadcastLeaderboard: noop, completeLandingChaosEvent: noop, missionSignal: noop,
    controlledTerritoryIds: noop, flushFlightRecords: noop, reportPilotXp: noop,
  });
  runInContext(handlers, context);
  return { player, profile, db, context, weekly, activeChallenges, tick(ms = 500) { now += ms; player.lastStateAt = now; } };
}

test('paired late and early arrivals preserve legitimate landing speeds without accepting overspeed or late jumps', t => {
  for (const type of ['trainer', 'privateJet', 'fighter'] as const) {
    const aircraft = playerFlightEnvelope[type];
    for (const [previous, current, lastMs, expected] of [
      [0.95, 0.95, 70, 1], [1.25, 1.25, 70, 0], [1.25, 1.25, 130, 0],
      [1.15, 1.19, 70, 0], [0.5, 1.25, 70, 0],
    ]) {
      for (const mission of [undefined, journeyDallasAirportHop01, journeyDallas24]) {
        const { player, context, tick, weekly, profile } = fixture(t);
        context.gameplayFlightEnvelope = () => aircraft;
        const airport = airportForCity('dallas', 'dfw')!;
        let landings = 0;
        if (mission) {
          context.playerJourneyAttempts.set('p', 'attempt');
          context.cityAirports = { dallas: [airport] };
          const record = () => { landings++; };
          context.journeyStore = {
            activeSnapshot: () => ({ missionId: mission.id, status: 'RACING', legendaryPhase: 'LANDING', approachCycle: 1 }),
            airportHopEvent: record, recordLegendaryLanding: record,
          };
        }
        const y = ground + aircraftGroundOffset;
        player.position = { x: airport.x, y: y + 0.8, z: airport.z };
        const advance = (speed: number, height: number, elapsed: number) => {
          tick(elapsed);
          const before = player.position;
          player.position = { x: before.x, y: y + height, z: before.z - aircraft.safeLandingSpeed * speed * 0.1 };
          const observed = validateClientTransform(before, player.position, elapsed, aircraft);
          assert.ok(observed.accepted);
          player.velocity = observed.velocity;
          context.accept(before, player.rotation, elapsed);
        };
        advance(previous, 0.4, 200 - lastMs);
        const intent = () => context.validateAndRecordLanding('p', player, 'dfw',
          { speed: 0.95 * aircraft.safeLandingSpeed, descentRate: -4, bankAngle: 0, pitch: 0, headingError: 0 });
        intent();
        advance(current, 0, lastMs);
        if (mission) intent();
        assert.equal(profile().successfulLandings, expected, `${type} ${mission?.id ?? 'flight'} ${previous}->${current} at ${lastMs} ms`);
        assert.equal(mission ? landings : weekly.length, expected);
      }
    }
  }
});

test('all sky challenge routes require ordered gate crossings and award each first clear once', t => {
  const { player, profile, db, context, tick, activeChallenges } = fixture(t);
  let expected = profile().credits;
  assert.equal(cityChallenges.dallas.length, 8);
  for (const [route, challenge] of [...cityChallenges.dallas, cityChallenges.dallas[0], challengeForCity('dallas', bankRunId)!].entries()) {
    context.startSkyChallenge('p', player, challenge.id);
    assert.equal(challenge.gateCount, challenge.gates.length);
    for (const [index, gate] of challenge.gates.entries()) {
      const pass = () => {
        context.requestSkyChallengeGate('p', player, challenge.id, index);
        context.accept({ ...player.position, z: player.position.z + (gate.bank ? gate.radius + 4 : 4) }, player.rotation);
      };
      if (index === 0) {
        context.requestSkyChallengeGate('p', player, challenge.id, 1);
        assert.equal(activeChallenges.get('p').gateRequestedAt, undefined);
      }
      player.position = { x: gate.x, y: ground + gate.altitude + 1000, z: gate.z };
      player.rotation.z = 0; player.velocity.y = 0;
      pass();
      player.position.y -= 1000;
      if (gate.bank || gate.minDescentRate !== undefined) pass();
      assert.equal(activeChallenges.get('p').gateIndex, index);
      assert.equal(profile().credits, expected);
      player.rotation.z = gate.bank ? 35 * Math.PI / 180 : 0;
      player.velocity.y = gate.minDescentRate ?? 0;
      pass();
      tick();
    }
    assert.equal(activeChallenges.has('p'), false);
    if (route < cityChallenges.dallas.length) expected += challengeCreditReward(challenge.reward);
    assert.equal(profile().credits, expected);
  }
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM wallet_transactions WHERE reason='CHALLENGE_REWARD'").get()?.n, 8);
  assert.deepEqual(db.prepare("SELECT amount FROM wallet_transactions WHERE reason='CHALLENGE_REWARD' AND reference_id='trinity-inverted'")
    .all().map(row => row.amount), [238]);
  assert.ok(profile().claimedSkyChallenges.includes('trinity-inverted'));
});

test('River Bend checks signed roll at ring entry, including fast crossings between accepted samples', t => {
  const { player, context, tick, activeChallenges } = fixture(t);
  const route = scaledDallasWorld.skyChallenges.find(item => item.id === 'trinity-inverted')!;
  assert.equal(route.name, 'RIVER BEND BANK RUN');
  assert.equal(route.timeLimit, 162);
  assert.equal(route.reward, 340);
  assert.deepEqual(route.gates.map(g => [g.x, g.z, g.altitude, g.radius]), [
    [-12300, 6900, 1380, 168], [-6750, 3150, 1530, 156], [-1260, 4800, 1410, 168],
  ]);
  const messages: string[] = [], scores: number[] = [];
  const sky = new SkyChallengeSystem(new Scene(), [route], () => ground, {
    onStarted: id => context.startSkyChallenge('p', player, id),
    onGate: (id, i) => context.requestSkyChallengeGate('p', player, id, i),
    onMessage: m => messages.push(m), onScore: n => scores.push(n), onCredits() {}, onStateChange() {},
  });
  t.after(() => sky.dispose());
  assert.equal(sky.getMapMarkers()[0].label, route.name);
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const entry = (index: number, before: number, after: number) => {
    const g = route.gates[index], y = ground + g.altitude;
    const from = new Vector3(g.x - g.radius - 40, y, g.z);
    const to = new Vector3(g.x + g.radius + 40, y, g.z);
    const a = radians(before), b = radians(after);
    // Six render frames, one accepted movement segment. The bank can change on either side of the gate.
    for (let i = 0; i <= 6; i++) sky.update(1/60, from.clone().lerp(to, i/6), a + (b-a)*i/6, g.altitude, 0);
    player.position = to;
    player.rotation.z = b;
    context.accept(from, { ...player.rotation, z: a }, 100);
    tick();
  };
  for (const [before, after] of [[0, 0], [34, 34], [30, 48], [36, 15]]) {
    assert.ok(sky.activate(route.id));
    // Even an explicit request cannot use unrelated banking before or after this crossing.
    context.requestSkyChallengeGate('p', player, route.id, 0);
    entry(0, before, after);
    assert.match(messages.at(-1)!, /TURN SHARPER$/);
    assert.equal(activeChallenges.get('p').gateIndex, 0);
    assert.equal(sky.getHud(), null);
    assert.deepEqual(scores, []);
  }
  sky.activate(route.id);
  assert.equal(sky.getHud()?.name, 'BANK RUN');
  assert.equal(sky.getHud()?.instruction, 'Turn left or right while flying through each ring.');
  sky.cancel();
  assert.equal(sky.getHud(), null);
  sky.activate(route.id);
  entry(0, 35, 35);
  entry(1, 48, 30);
  entry(2, -35, -35);
  assert.deepEqual(scores, [300, 600, 900]);
  assert.equal(messages.at(-1), 'BANK RUN COMPLETE');
  assert.equal(player.score, 340);
  assert.equal(activeChallenges.size, 0);
});

test('landing XP and ranking require runway contact and use observed flight quality', t => {
  const { player, profile, db, context, weekly } = fixture(t);
  const airport = airportForCity('dallas', 'dfw')!;
  const groundY = ground + aircraftGroundOffset;
  const intent = () => context.validateAndRecordLanding('p', player, 'dfw',
    { speed: 54, descentRate: 0, bankAngle: 0, pitch: 0, headingError: 0 });
  const receipts = () => db.prepare("SELECT COUNT(*) AS n FROM pilot_xp_ledger WHERE source='LANDING'").get()?.n;
  const previousRotation = { x: 0.1, y: 0.2, z: 0.2 };
  const openingCredits = profile().credits;
  for (const [before, after] of [[100.3,100], [1,0.8], [0,0], [0.32,0]]) {
    const previous = { x: airport.x, y: groundY + before, z: airport.z };
    player.position = previous;
    intent();
    assert.equal(receipts(), 0);
    assert.deepEqual(weekly, []);
    player.position = { ...previous, y: groundY + after };
    context.accept(previous, previousRotation);
  }
  intent();
  context.accept(player.position, previousRotation);
  const expected = landingPrecisionScore({ speed:54, descentRate:-4, bankAngle:0.2, pitch:0.1, headingError:0.2 },
    { speed:75, descent:8, tilt:0.4 });
  assert.deepEqual(weekly, [expected]);
  assert.equal(receipts(), 1);
  assert.equal(profile().credits, openingCredits);
  assert.equal(profile().successfulLandings, 1);
});
