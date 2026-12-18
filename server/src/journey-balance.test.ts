import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import * as catalog from '../../shared/journey-mission.mjs';
import { journeyCategorySlots, journeyPursuitSlots, type JourneyCategorySlot } from '../../shared/journey-categories.mjs';
import { missionJourneyDetails } from '../../client/src/mission-journey-content.js';
import { JourneyAttemptStore } from './journey-attempts.js';
import { authorizedJourneyAirborneSpawn } from './journey-airborne-spawn.js';
import { createSharpshooterTargets } from './sharpshooter-target.js';

// Independent acceptance table in player-visible order, including each bonus and pursuit.
const limits = [
  '2:00', '2:30', '2:15', '4:15', '3:30', '2:00',
  '2:00', '3:00', '4:30', '4:00', '2:30', '2:00',
  '4:15', '7:30', '3:45', '4:00', '4:00', '2:00',
  '3:30', '4:30', '2:00', '4:00', '4:00', '2:00',
  '5:30', '2:00', '4:20', '7:30', '4:30', '2:00',
  '4:30', '6:00', '3:00', '4:00',
];
const difficulty = [
  'EASY', 'EASY', 'EASY', 'EASY', 'MEDIUM', 'BONUS',
  'EASY', 'EASY', 'MEDIUM', 'MEDIUM', 'MEDIUM', 'BONUS',
  'MEDIUM', 'MEDIUM', 'HARD', 'HARD', 'HARD', 'BONUS',
  'HARD', 'HARD', 'MEDIUM', 'VERY HARD', 'VERY HARD', 'BONUS',
  'VERY HARD', 'HARD', 'VERY HARD', 'VERY HARD', 'LEGENDARY', 'BONUS',
  'HARD', 'LEGENDARY', 'MEDIUM', 'HARD',
];
const slots = [...journeyCategorySlots, ...journeyPursuitSlots];

function start(store: JourneyAttemptStore, slot: JourneyCategorySlot, pilot: string, id: string, go: number) {
  if (slot.kind === 'bonus') {
    store.prepareCoinHunt(pilot, id, 1100);
    return store.startCoinHunt(pilot, id, go);
  }
  if (slot.kind === 'boss') return store.startMonsterArrival(pilot, id, go);
  if (slot.categoryId === 'golden-rings') return store.startRookieRush(pilot, id, go);
  if (slot.categoryId === 'giant-battles') return store.startGiantIncoming(pilot, id, go);
  if (slot.categoryId === 'territory-missions') return store.startTerritoryCapture(pilot, id, go);
  if (slot.categoryId === 'shooting-targets') {
    const spawn = catalog.journeySharpshooterMission(slot.missionId)!.airborneSpawn;
    const targets = createSharpshooterTargets(slot.missionId, { ...spawn, y: spawn.altitude }, spawn.heading, () => 0);
    store.prepareSharpshooter(pilot, id, targets);
    return store.startSharpshooter(pilot, id, go);
  }
  if (catalog.journeyCrossfireMission(slot.missionId)) {
    store.assignCrossfireHunter(pilot, id, 'one', 1);
    store.assignCrossfireHunter(pilot, id, 'two', 2);
    return store.startDoubleThreat(pilot, id, go);
  }
  if (slot.missionId === catalog.journeyDallas15.id) {
    store.assignHunter(pilot, id, 'pursuit');
    return store.startPursuit(pilot, id, go);
  }
  const count = slot.missionNumber === 25 ? 4 : slot.missionNumber === 20 ? 3 : 1;
  for (const n of [1, 2, 3, 4] as const)
    if (n <= count) store.assignFirstContact(pilot, id, 'bot-' + n, n);
  return store.startFirstContact(pilot, id, go);
}

for (const aircraft of ['trainer', 'privateJet', 'fighter']) {
  test(aircraft + ' gets all 34 approved Journey clocks at GO, independent of loading', () => {
    const dir = mkdtempSync(join(tmpdir(), 'journey-balance-'));
    const path = join(dir, 'profiles.sqlite');
    const db = new DatabaseSync(path);
    try {
      db.exec('CREATE TABLE player_profiles(pilot_id TEXT PRIMARY KEY, credits INTEGER NOT NULL, sky_tokens INTEGER NOT NULL)');
      const store = new JourneyAttemptStore(path, true);
      assert.equal(slots.length, 34);
      let credits = 0;
      for (const [i, slot] of slots.entries()) {
        const mission = Object.values(catalog).find(entry => typeof entry === 'object' && 'id' in entry && entry.id === slot.missionId) as
          { difficulty: string; timeLimitMs: number; firstClearCredits: number };
        const detail = missionJourneyDetails.find(m => m.id === slot.missionId)!;
        const [minutes, seconds] = limits[i]!.split(':').map(Number);
        const duration = (minutes! * 60 + seconds!) * 1000;
        assert.equal(mission.difficulty, difficulty[i], slot.title);
        assert.equal(mission.timeLimitMs, duration, slot.title);
        assert.equal(detail.timeLimit, limits[i], slot.title);
        const pilot = 'pilot-' + i;
        db.prepare('INSERT INTO player_profiles VALUES (?,0,0)').run(pilot);
        const bonus = slot.kind === 'bonus' ? slot.id : undefined;
        const ready = store.launch(pilot, aircraft, 1000, slot.missionId, bonus);
        assert.equal(ready.bonusSlotId, bonus);
        assert.equal(ready.deadlineAt, null);
        const approach = store.approach(pilot, ready.attemptId, 4000)!;
        assert.equal(approach.startedAt, null);
        assert.equal(approach.deadlineAt, null);
        const go = 45_000;
        const race = start(store, slot, pilot, ready.attemptId, go);
        assert.equal(race?.status, 'RACING', slot.title);
        assert.equal(race!.aircraftType, aircraft);
        assert.equal(race!.startedAt, go);
        assert.equal(race!.deadlineAt, go + duration, slot.title);
        if (slot.missionNumber !== null) credits += mission.firstClearCredits;
        if (slot.missionNumber === 15) assert.equal(credits, 15_350);
        if (slot.missionNumber === 27) assert.equal(credits, 41_000);
      }
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test('all five active ring courses launch level, on bearing, 8 km before ring one', () => {
  const terrain = (x: number, z: number) => 250 + x * .001 + z * .002;
  for (const m of [catalog.journeyDallas01, catalog.journeyDallas03, catalog.journeyDallas04, catalog.journeyDallas05, catalog.journeyDallas06]) {
    const first = m.gates[0]!;
    const spawn = authorizedJourneyAirborneSpawn({ missionId: m.id, status: 'APPROACH' }, m, terrain)!;
    assert.equal(spawn.speed, 650);
    assert.equal(spawn.position.y, terrain(first.x, first.z) + first.altitude);
    assert.ok(Math.abs(spawn.position.x - 8000 * Math.sin(spawn.heading) - first.x) < 1e-6);
    assert.ok(Math.abs(spawn.position.z - 8000 * Math.cos(spawn.heading) - first.z) < 1e-6);
    assert.equal(m.courseRevision, m.id === catalog.journeyDallas01.id ? 5 : 3);
    assert.equal(m.gates.length, 10);
  }
});
