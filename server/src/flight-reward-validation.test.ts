import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { type TestContext } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import ts from 'typescript';
import { aircraftGroundOffset, airportForCity } from '../../shared/city-airports.mjs';
import { challengeForCity, cityChallenges } from '../../shared/city-challenges.mjs';
import { journeyDallas06, journeyDallas24, journeyDallasAirportHop01 } from '../../shared/journey-mission.mjs';
import { landingGradeForScore, landingPrecisionScore } from '../../shared/landing-scoring.mjs';
import { utcDayId } from '../../shared/pilot-progression.mjs';
import { challengeCreditReward } from '../../shared/reward-economy.mjs';
import { observedChampionshipTouchdown } from './championship-landing.js';
import { PlayerProfileStore } from './player-profiles.js';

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
  'function accept(previousAcceptedPosition,previousAcceptedRotation){const playerId="p", firstValidTransform=false, stateNow=Date.now(), flight=landingFlightState.get(playerId), wasAirborne=flight.airborne, elapsedMs=80;',
  section('const challenge = activeChallenges.get(playerId);', 'if (journeyAttemptId && wasAirborne)'),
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
    player, profileStore, activeChallenges, Date: { now: () => now }, challengeForCity, aircraftGroundOffset,
    observedChampionshipTouchdown, airportForCity, botTerrainHeight: () => ground, dallasAirportElevations: new Map([['dfw',ground]]),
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
  return { player, profile, db, context, weekly, activeChallenges, tick() { now += 500; player.lastStateAt = now; } };
}

test('all sky challenge routes require ordered gate crossings and award each first clear once', t => {
  const { player, profile, db, context, tick, activeChallenges } = fixture(t);
  let expected = profile().credits;
  assert.equal(cityChallenges.dallas.length, 8);
  for (const [route, challenge] of [...cityChallenges.dallas, cityChallenges.dallas[0]].entries()) {
    context.startSkyChallenge('p', player, challenge.id);
    assert.equal(challenge.gateCount, challenge.gates.length);
    for (const [index, gate] of challenge.gates.entries()) {
      const pass = () => {
        context.requestSkyChallengeGate('p', player, challenge.id, index);
        context.accept({ ...player.position, z: player.position.z + 4 }, player.rotation);
      };
      if (index === 0) {
        context.requestSkyChallengeGate('p', player, challenge.id, 1);
        assert.equal(activeChallenges.get('p').gateRequestedAt, undefined);
      }
      player.position = { x: gate.x, y: ground + gate.altitude + 1000, z: gate.z };
      player.rotation.z = 0; player.velocity.y = 0;
      pass();
      player.position.y -= 1000;
      if (gate.inverted || gate.minDescentRate !== undefined) pass();
      assert.equal(activeChallenges.get('p').gateIndex, index);
      assert.equal(profile().credits, expected);
      player.rotation.z = gate.inverted ? Math.PI : 0;
      player.velocity.y = gate.minDescentRate ?? 0;
      pass();
      tick();
    }
    assert.equal(activeChallenges.has('p'), false);
    if (route < cityChallenges.dallas.length) expected += challengeCreditReward(challenge.reward);
    assert.equal(profile().credits, expected);
  }
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM wallet_transactions WHERE reason='CHALLENGE_REWARD'").get()?.n, 8);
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
