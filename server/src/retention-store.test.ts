import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PlayerProfileStore } from './player-profiles.js';
import { DAILY_REWARD_COOLDOWN_MS, dailyRewardCredits } from '../../shared/daily-rewards.mjs';

function store() { return new PlayerProfileStore(join(mkdtempSync(join(tmpdir(), 'airport-retention-')), 'profiles.sqlite')); }

test('daily rewards use the configured cooldown, preserve progress after missed days, and cycle after day seven', () => {
  const db = store(); db.getOrCreate('pilot-a', 'Pilot A');
  const day = Date.UTC(2026, 0, 1);
  assert.equal(db.claimDailyReward('pilot-a', day)?.credits, dailyRewardCredits[0]);
  assert.equal(db.claimDailyReward('pilot-a', day + DAILY_REWARD_COOLDOWN_MS - 1)?.claimed, false);
  for (let index = 1; index < 7; index += 1) db.claimDailyReward('pilot-a', day + index * DAILY_REWARD_COOLDOWN_MS);
  assert.equal(db.dailyRewardState('pilot-a', day + 7 * DAILY_REWARD_COOLDOWN_MS)?.nextDay, 1);
  const afterMissedDays = db.claimDailyReward('pilot-a', day + 10 * 86_400_000);
  assert.equal(afterMissedDays?.day, 1);
  assert.equal(afterMissedDays?.credits, dailyRewardCredits[0]);
});

test('daily flight plan is compact, solo-achievable, and reward progress is idempotent', () => {
  const db = store(); const profile = db.getOrCreate('daily-plan', 'Daily Pilot');
  const plan = profile.objectives.dallas!;
  assert.equal(plan.daily.length, 3);
  assert.equal(plan.daily.some(item => item.activity === 'kill'), false);
  const task = plan.daily.find(item => item.activity !== 'landing')!;
  const first = db.recordObjectiveActivity('daily-plan', 'dallas', task.activity, task.target)!;
  const persisted = db.getOrCreate('daily-plan', 'Daily Pilot');
  assert.deepEqual(first.cycle, persisted.objectives.dallas);
  assert.equal(first.completed.some(item => item.id === task.id), true);
  const repeat = db.recordObjectiveActivity('daily-plan', 'dallas', task.activity, task.target)!;
  assert.equal(db.getOrCreate('daily-plan', 'Daily Pilot').credits, persisted.credits);
  assert.deepEqual(repeat.cycle, first.cycle);
  assert.equal(repeat.completed.length, 0);
});

test('flight progress rolls back together and preserves XP notification order across sessions', t => {
  const dir = mkdtempSync(join(tmpdir(), 'airport-flight-progress-'));
  const path = join(dir, 'profiles.sqlite');
  const db = new DatabaseSync(path);
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  const profiles = new PlayerProfileStore(path, false, false, db);
  const pilot = 'distance-pilot', now = Date.now();
  const plan = profiles.getOrCreate(pilot, 'Pilot').objectives.dallas!;
  plan.daily = [{ id: 'daily-distance', label: 'Distance', activity: 'distance', target: 12000,
    progress: 0, reward: 0, completed: false, rewarded: false }];
  db.prepare('UPDATE player_profiles SET objectives=? WHERE pilot_id=?').run(JSON.stringify({ dallas: plan }), pilot);
  db.exec(`CREATE TEMP TRIGGER reject_objective BEFORE UPDATE OF objectives ON player_profiles
    BEGIN SELECT RAISE(ABORT, 'failed objective'); END`);
  assert.throws(() => profiles.recordFlightProgress(pilot, 3000, now, 'dallas'), /failed objective/);
  assert.equal(profiles.getOrCreate(pilot, 'Pilot').totalDistance, 0);
  assert.equal(db.prepare('SELECT meters FROM pilot_verified_distance_progress WHERE pilot_id=?').get(pilot), undefined);
  db.exec('DROP TRIGGER reject_objective');
  const first = profiles.recordFlightProgress(pilot, 3000, now, 'dallas');
  assert.deepEqual(first.awards, []);
  assert.equal(first.objective?.cycle.daily[0]?.progress, 3000);
  const second = new PlayerProfileStore(path);
  const crossing = second.recordFlightProgress(pilot, 2000, now + 1000, 'dallas');
  assert.equal(crossing.awards.length, 1);
  assert.equal(crossing.awards[0]?.amount, 5);
  assert.equal(crossing.objective, undefined);
  const intermediate = profiles.getOrCreate(pilot, 'Pilot');
  assert.equal(intermediate.totalDistance, 5000);
  assert.equal(intermediate.pilotProgress.xp, 5);
  assert.equal(intermediate.objectives.dallas?.daily[0]?.progress, 3000);
  second.recordObjectiveActivity(pilot, 'dallas', 'distance', 2000);
  assert.equal(profiles.getOrCreate(pilot, 'Pilot').objectives.dallas?.daily[0]?.progress, 5000);
});

test('pilot XP migration is once-only and records only improve', () => {
  const db = store(); const first = db.getOrCreate('pilot-b', 'Pilot B');
  const xp = db.awardVerifiedXp({ pilotId: 'pilot-b', source: 'MISSION_FIRST', eventId: 'dallas:test-extreme',
    cityId: 'dallas', missionId: 'test-extreme', difficulty: 'EXTREME', now: Date.UTC(2026, 0, 1) })!;
  assert.equal(xp.result.awarded, true);
  assert.equal(db.updatePersonalRecord('pilot-b', 'top_speed', 500, 'dallas'), true);
  assert.equal(db.updatePersonalRecord('pilot-b', 'top_speed', 400, 'dallas'), false);
  assert.equal(db.getOrCreate('pilot-b', 'Pilot B').pilotProgress.xp, first.pilotProgress.xp + 250);
});

test('PvP reward is idempotent, pair-cooled, and practice remains playable', () => {
  const db = store(); db.getOrCreate('winner', 'Winner'); db.getOrCreate('loser', 'Loser');
  const now = Date.UTC(2026, 0, 1);
  assert.equal(db.awardPvpWin('00000000-0000-4000-8000-000000000001', 'winner', 'loser', 200, now).rewarded, true);
  assert.equal(db.awardPvpWin('00000000-0000-4000-8000-000000000001', 'winner', 'loser', 200, now).rewarded, false);
  assert.equal(db.awardPvpWin('00000000-0000-4000-8000-000000000002', 'winner', 'loser', 200, now + 1_000).rewarded, false);
});

test('weekly payout chooses one best placement and is idempotent', () => {
  const db = store(); db.getOrCreate('weekly-pilot', 'Weekly Pilot');
  db.recordWeeklyLeaderboard('weekly-pilot', 'dallas', 'kills', 10);
  db.recordWeeklyLeaderboard('weekly-pilot', 'dallas', 'territories', 4);
  const nextWeek = Date.now() + 7 * 86_400_000;
  const reward = db.finalizePreviousWeeklyReward('weekly-pilot', nextWeek);
  assert.equal(reward?.rank, 1); assert.equal(reward?.credits, 1_000);
  assert.deepEqual(db.finalizePreviousWeeklyReward('weekly-pilot', nextWeek), reward);
});

test('aircraft and selected paint unlock together, persist, and cannot be charged twice', () => {
  const db = store(); db.getOrCreate('cosmetic-pilot', 'Cosmetic Pilot');
  db.awardServerReward('cosmetic-pilot', 50_000, undefined, 'ADMIN_ADJUSTMENT');
  assert.equal(db.purchaseAircraft('cosmetic-pilot', 'cargo').ok, false);
  const before = db.getOrCreate('cosmetic-pilot', 'Cosmetic Pilot').credits;
  const purchase = db.purchaseCosmetic('cosmetic-pilot', 'nightowl-sunset-red');
  assert.equal(purchase.ok, true); assert.equal(purchase.profile?.credits, before - 15_000);
  assert.equal(purchase.profile?.unlockedAircraft.includes('privateJet'), true);
  const repeat = db.purchaseCosmetic('cosmetic-pilot', 'nightowl-sunset-red');
  assert.equal(repeat.ok, false); assert.equal(repeat.profile?.credits, before - 15_000);
  assert.equal(db.equipCosmetic('cosmetic-pilot', 'nightowl-sunset-red').ok, true);
  assert.equal(db.getOrCreate('cosmetic-pilot', 'Cosmetic Pilot').cosmetics.equipped['livery:privateJet'], 'nightowl-sunset-red');
  assert.equal(db.equipCosmetic('cosmetic-pilot', 'unknown').ok, false);
});

test('new pilots start with Royal Sky and verified Firehawk grants include Stealth Gray', () => {
  const db = store();
  const initial = db.getOrCreate('cosmetic-defaults', 'Pilot');
  assert.deepEqual(initial.cosmetics.ownedIds, ['bluejay-royal-sky']);
  assert.equal(initial.cosmetics.equipped['livery:trainer'], 'bluejay-royal-sky');
  assert.equal(db.equipCosmetic('cosmetic-defaults', 'bluejay-royal-sky').ok, true);
  db.awardServerReward('cosmetic-defaults', 100_000, undefined, 'ADMIN_ADJUSTMENT');
  assert.equal(db.purchaseCosmetic('cosmetic-defaults', 'mammoth-sand').ok, false);
  assert.equal(db.purchaseCosmetic('cosmetic-defaults', 'nightowl-sunset-red').profile?.cosmetics.equipped['livery:privateJet'], 'nightowl-sunset-red');
  const trial = db.requestFighterTrial('cosmetic-defaults');
  assert.equal(trial.ok, true);
  assert.equal(trial.profile?.cosmetics.ownedIds.includes('firehawk-stealth-gray'), false);
  const paid = db.grantAircraftEntitlements('cosmetic-defaults', ['fighter'], 'stripe:test')!;
  assert.equal(paid.cosmetics.ownedIds.includes('firehawk-stealth-gray'), true);
  assert.equal(paid.cosmetics.equipped['livery:fighter'], 'firehawk-stealth-gray');
  const refunded = db.revokeAircraftEntitlementSource('cosmetic-defaults', 'fighter', 'stripe:test')!;
  assert.equal(refunded.cosmetics.ownedIds.includes('firehawk-stealth-gray'), true);
  assert.equal(refunded.cosmetics.equipped['livery:fighter'], undefined);
});

test('legacy cosmetic ids remain stored but are hidden and invalid equipped slots normalize safely', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'airport-legacy-cosmetics-')), 'profiles.sqlite');
  const db = new PlayerProfileStore(path); db.getOrCreate('legacy-cosmetic', 'Legacy Pilot');
  const raw = new DatabaseSync(path);
  raw.prepare('INSERT OR IGNORE INTO pilot_cosmetics VALUES(?,?,?)').run('legacy-cosmetic', 'bluejay-sunset', 1);
  raw.prepare(`INSERT INTO pilot_equipped_cosmetics VALUES(?,?,?) ON CONFLICT(pilot_id,category) DO UPDATE SET cosmetic_id=excluded.cosmetic_id`)
    .run('legacy-cosmetic', 'livery:trainer', 'bluejay-sunset');
  raw.close();
  const profile = db.getOrCreate('legacy-cosmetic', 'Legacy Pilot');
  assert.equal(profile.cosmetics.ownedIds.includes('bluejay-sunset'), false);
  assert.equal(profile.cosmetics.equipped['livery:trainer'], 'bluejay-royal-sky');
});

test('Chaos Event completion persists once without reactivating retired Credits', () => {
  const db = store(); db.getOrCreate('chaos-pilot', 'Chaos Pilot');
  db.saveActiveChaosEvent('chaos-pilot', { id:'event-1', type:'cargoRush', cityId:'dallas', startedAt:1_000, expiresAt:Date.now()+60_000, target:{ targetAirportId:'executive' } });
  db.updateChaosEventProgress('chaos-pilot', 'event-1', 1);
  assert.equal(db.activeChaosEvent('chaos-pilot')?.progress, 1);
  const first = db.awardServerRewardOnce('chaos-pilot', 'chaos-event:event-1', 240, { eventCompletions:1 });
  const repeat = db.awardServerRewardOnce('chaos-pilot', 'chaos-event:event-1', 240, { eventCompletions:1 });
  assert.equal(first.awarded, true); assert.equal(repeat.awarded, false);
  assert.equal(first.profile?.credits, 0);
  assert.equal(repeat.profile?.credits, 0);
  assert.equal(repeat.profile?.eventCompletions, 1);
  assert.equal(db.purchaseDatabase.prepare("SELECT count(*) n FROM wallet_transactions WHERE pilot_id='chaos-pilot'").get()!.n, 0);
  db.finishChaosEvent('chaos-pilot', 'event-1', 'completed', { airportId:'executive' });
  assert.equal(db.activeChaosEvent('chaos-pilot'), undefined);
});

test('a full wallet defers hourly, seasonal, weekly and ranking claims without consuming receipts', t => {
  const dir = mkdtempSync(join(tmpdir(), 'claim-cap-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const path = join(dir, 'profiles.sqlite');
  const store = new PlayerProfileStore(path);
  const db = new DatabaseSync(path);
  const now = Date.UTC(2026,8,2);
  store.getOrCreate('pilot', 'Pilot');
  for (let n = 0; n < 5; n++) store.recordSeasonActivity('pilot', 'dallas', 'landing', 'landing:' + n, 1, now);
  const weekly = store.seasonProgress('pilot', 'dallas', now)!.weeklyEvent!;
  assert.equal(weekly.completed, true);
  store.recordWeeklyLeaderboard('pilot', 'dallas', 'kills', 10);
  const nextWeek = Date.now() + 7 * 86400000;
  db.exec('UPDATE player_profiles SET credits=999990');
  assert.equal(store.claimDailyReward('pilot', now)?.claimed, false);
  assert.equal(store.claimSeasonReward('pilot', 'dallas', 'launch-100', now).ok, false);
  assert.equal(store.claimWeeklyEventReward('pilot', 'dallas', weekly.weeklyEventId, now).ok, false);
  assert.equal(store.finalizePreviousWeeklyReward('pilot', nextWeek), undefined);
  for (const table of ['wallet_transactions', 'wallet_idempotency_receipts', 'pilot_season_claims', 'pilot_daily_reward_claims', 'weekly_reward_claims'])
    assert.equal(db.prepare('SELECT count(*) n FROM ' + table).get()?.n, 0);
  assert.equal(store.walletBalances('pilot')?.credits, 999990);
  db.exec('UPDATE player_profiles SET credits=0');
  const reopened = new PlayerProfileStore(path);
  assert.equal(reopened.claimDailyReward('pilot', now)?.credits, 25);
  assert.equal(reopened.claimSeasonReward('pilot', 'dallas', 'launch-100', now).ok, true);
  assert.equal(reopened.claimWeeklyEventReward('pilot', 'dallas', weekly.weeklyEventId, now).ok, true);
  assert.equal(reopened.finalizePreviousWeeklyReward('pilot', nextWeek)?.credits, 1000);
  assert.equal(reopened.walletBalances('pilot')?.credits, 25 + 500 + 300 + 1000);
  assert.equal(db.prepare('SELECT count(*) n FROM wallet_transactions').get()?.n, 4);
  db.close();
});

test('one weekly snapshot serves every rank without sharing pilot identities or stale standings', () => {
  const db = store();
  for (let rank = 1; rank <= 12; rank++) {
    db.getOrCreate('internal-' + rank, 'Pilot ' + rank);
    db.recordWeeklyLeaderboard('internal-' + rank, 'dallas', 'kills', 13 - rank);
  }
  const snapshot = db.weeklyLeaderboardSnapshot('dallas');
  const leader = snapshot('internal-1', 'session-A');
  assert.equal(leader.length, 7);
  assert.equal(leader.find(board => board.category === 'kills')?.top[0].pilotId, 'session-A');
  const second = snapshot('internal-2', 'session-B').find(board => board.category === 'kills')!;
  assert.equal(second.localRank, 2);
  assert.equal(second.top[0].pilotId, 'rank-1');
  assert.equal(second.top[1].pilotId, 'session-B');
  assert.equal(JSON.stringify(second).includes('internal-'), false);
  assert.equal(leader.find(board => board.category === 'kills')?.top[0].pilotId, 'session-A');
  db.recordWeeklyLeaderboard('internal-12', 'dallas', 'kills', 50);
  const last = snapshot('internal-12', 'session-C').find(board => board.category === 'kills')!;
  assert.equal(last.localRank, 12);
  assert.equal(last.top.length, 10);
  assert.ok(last.top.every((entry, index) => entry.pilotId === 'rank-' + (index + 1)));
  assert.equal(db.weeklyLeaderboardSnapshot('dallas')('internal-12', 'session-C')
    .find(board => board.category === 'kills')?.localRank, 1);
  assert.ok(db.weeklyLeaderboardSnapshot('milwaukee')('internal-1', 'session-A')
    .every(board => board.localRank === undefined && board.top.length === 0));
});
