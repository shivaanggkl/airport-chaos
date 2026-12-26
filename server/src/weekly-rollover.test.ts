import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { PlayerProfileStore } from './player-profiles.js';

test('UTC daily rollover preserves both cities’ weekly plans and unique airports until Monday', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 8, 23, 59) });
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const open = () => new PlayerProfileStore(':memory:', false, false, db);
  const store = open();
  const pilot = 'weekly-rollover';
  const initial = store.getOrCreate(pilot, 'Test');
  const land = (profiles: PlayerProfileStore, airport: string) =>
    profiles.recordObjectiveActivity(pilot, 'dallas', 'landing', 1, airport)!;
  const weekly = land(store, 'dfw').cycle.weekly;
  assert.equal(weekly.find(item => item.activity === 'landing')?.progress, 1);
  // Simulate the legacy single-list format before the date changes.
  db.exec("UPDATE player_profiles SET objectives=json_remove(objectives,'$.dallas.weeklyLandingAirportIds')");
  const other = initial.objectives.milwaukee!.weekly.find(item => item.activity !== 'landing')!;
  const completed = store.recordObjectiveActivity(pilot, 'milwaukee', other.activity, other.target)!.cycle;
  assert.ok(completed.weekly.find(item => item.id === other.id)?.rewarded);

  t.mock.timers.tick(60_000);
  const next = store.objectivesForCity(pilot, 'dallas')!.objectives;
  assert.equal(next.dallas!.dailyId, '2026-12-09');
  assert.ok(next.dallas!.daily.every(item => !item.completed && !item.progress));
  assert.deepEqual(next.dallas!.weekly, weekly);
  assert.deepEqual(next.milwaukee!.weekly, completed.weekly);
  const reopened = open();
  const repeat = land(reopened, 'dfw');
  assert.equal(repeat.cycle.daily.find(item => item.activity === 'landing')?.progress, 1);
  assert.deepEqual(repeat.cycle.weekly, weekly);
  assert.deepEqual(land(reopened, 'dfw').completed, []);
  const second = land(reopened, 'love');
  assert.deepEqual(second.completed.map(item => item.id), ['daily-landing']);
  assert.equal(second.cycle.weekly.find(item => item.activity === 'landing')?.progress, 2);
  const beforeMonday = Date.UTC(2026, 11, 13, 23, 59);
  t.mock.timers.setTime(beforeMonday);
  assert.deepEqual(reopened.objectivesForCity(pilot, 'dallas')!.objectives.dallas!.weeklyLandingAirportIds, ['dfw', 'love']);
  t.mock.timers.tick(60_000);
  const monday = reopened.objectivesForCity(pilot, 'dallas')!;
  for (const plan of [monday.objectives.dallas!, monday.objectives.milwaukee!]) {
    assert.equal(plan.weeklyId, '2026-12-14');
    assert.ok(plan.weekly.every(item => !item.completed && !item.rewarded && !item.progress));
    assert.deepEqual(plan.landingAirportIds, []);
    assert.deepEqual(plan.weeklyLandingAirportIds, []);
  }
  assert.equal(monday.credits, initial.credits);
});
