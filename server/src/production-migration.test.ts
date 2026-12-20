import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { migrateDatabase } from './database-migration.js';
import { PlayerProfileStore } from './player-profiles.js';
import { PilotSessionStore } from './session-auth.js';

// Pin the reviewed main revision. No branch switching, network access, inherited credentials or live files.
const productionRevision = '045e74959206b8f35f6ca21fc66681c15752f6a7';
function prepareLegacyCode(cwd: string) {
  const archive = execFileSync('git', ['archive', productionRevision, 'server/src', 'server/package.json', 'shared'], {
    cwd: new URL('../../', import.meta.url), maxBuffer: 16 * 1024 * 1024,
  });
  execFileSync('tar', ['-xf', '-'], { cwd, input: archive });
  symlinkSync(new URL('../../node_modules', import.meta.url), join(cwd, 'node_modules'), 'dir');
  copyFileSync(new URL('./fixtures/production-v3.mjs', import.meta.url), join(cwd, 'server/src/fixture.mjs'));
  return (mode: 'seed' | 'rollback') => execFileSync(process.execPath, ['--import', 'tsx', 'server/src/fixture.mjs', mode], {
    cwd, env: { NODE_ENV: 'production', PATH: process.env.PATH },
  });
}

// Compare complete business rows and retained fields on evolving tables.
// Additional default paint grants must never replace historical purchases.
function history(db: DatabaseSync) {
  const rows = (sql: string) => db.prepare(sql).all();
  const tables = [
    'accounts', 'auth_identities', 'account_profile_links', 'pilot_sessions', 'pilot_progression',
    'wallet_transactions', 'wallet_idempotency_receipts', 'sky_token_purchases', 'profile_reward_receipts',
    'firehawk_purchases', 'firehawk_purchase_ledger', 'aircraft_entitlement_sources', 'firehawk_trial_network_usage',
    'pilot_equipped_cosmetics', 'pilot_daily_rewards', 'pilot_daily_reward_claims', 'pilot_referrals',
    'pilot_referral_codes', 'pilot_weekly_events', 'weekly_leaderboard', 'pilot_intercity_completions', 'analytics_events',
  ];
  return {
    profiles: rows(`SELECT pilot_id,pilot_name,credits,sky_tokens,sky_token_deficit,credit_revision,owned_aircraft,
      aircraft_entitlements,fighter_trial,missions,discoveries FROM player_profiles ORDER BY pilot_id`),
    tutorials: rows('SELECT pilot_id,version,status,completed_at,evidence FROM pilot_tutorial_state ORDER BY pilot_id'),
    ...Object.fromEntries(tables.map(table => [table, rows(`SELECT * FROM ${table} ORDER BY rowid`)])),
  };
}

test('migrate main economy v3, reopen and replay consumed receipts without financial or ownership changes', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'airport-main-migration-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const runMain = prepareLegacyCode(directory);
  runMain('seed');
  const path = join(directory, 'synthetic.sqlite');
  const legacy = new DatabaseSync(path);
  const before = history(legacy);
  const paints = (db: DatabaseSync) => db.prepare('SELECT * FROM pilot_cosmetics ORDER BY pilot_id,cosmetic_id').all();
  const oldPaints = paints(legacy);
  assert.equal(legacy.prepare('SELECT COUNT(*) n FROM player_profiles WHERE economy_version=3').get()?.n, 5);
  const schema = (db: DatabaseSync) => db.prepare('SELECT name,sql FROM sqlite_schema ORDER BY name').all();
  const oldSchema = schema(legacy);
  legacy.exec(`CREATE TRIGGER abort_upgrade BEFORE UPDATE OF economy_version ON player_profiles
    WHEN OLD.pilot_id='tester' BEGIN SELECT RAISE(ABORT,'injected failure'); END`);
  legacy.close();

  assert.throws(() => migrateDatabase(path), /profiles, economy and accounts/);
  const failed = new DatabaseSync(path);
  failed.exec('DROP TRIGGER abort_upgrade');
  assert.deepEqual(schema(failed), oldSchema);
  assert.deepEqual(history(failed), before);
  assert.deepEqual(paints(failed), oldPaints);
  assert.equal(failed.prepare('PRAGMA user_version').get()?.user_version, 0);
  assert.equal(failed.prepare('SELECT COUNT(*) n FROM player_profiles WHERE economy_version=3').get()?.n, 5);
  failed.close();

  migrateDatabase(path);
  const profiles = new PlayerProfileStore(path);
  const sessions = new PilotSessionStore(path);
  const guest = profiles.getOrCreate('guest-without-session', 'Guest');
  assert.equal(guest.credits, 201234);
  assert.ok(!guest.unlockedAircraft.includes('fighter'));
  assert.equal(guest.pilotProgress.xp, 7500);
  assert.equal(guest.fighterTrial.status, 'consumed');
  assert.equal(profiles.requestFighterTrial(guest.pilotId).ok, false);
  assert.equal(profiles.getOrCreate('new', 'New').credits, 0);
  for (const provider of ['google', 'apple']) {
    const session = sessions.resolveTokenHash(provider + '-session');
    assert.equal(session?.pilotId, provider + '-pilot');
    assert.equal(session?.accountId, provider + '-account');
  }
  const pilot = profiles.getOrCreate('google-pilot', 'Google');
  assert.equal(pilot.selectedAircraft, 'trainer');
  assert.ok(!pilot.unlockedAircraft.includes('cargo'));
  for (const id of ['apple-pilot', 'tester']) assert.ok(profiles.getOrCreate(id, id).unlockedAircraft.includes('fighter'));
  assert.equal(profiles.getOrCreate('apple-pilot', 'Apple').skyTokens, 500);
  assert.equal(profiles.claimDailyReward(pilot.pilotId)?.claimed, false);
  assert.equal(profiles.qualifyReferral('apple-pilot').rewarded, false);
  assert.equal(profiles.awardServerRewardOnce(pilot.pilotId, 'first-flight', 5000, {}, 'MISSION_REWARD').awarded, false);
  assert.equal(profiles.recordVerifiedSkyTokenPurchase({
    pilotId: pilot.pilotId, accountId: 'google-account', provider: 'stripe', transactionId: 'google-receipt',
    packId: 'SKY_TOKENS_500', productId: 'test-pack', environment: 'live',
  }).applied, false);
  assert.equal(profiles.refundVerifiedSkyTokenPurchase('stripe', 'google-receipt', 500).applied, false);

  const check = () => {
    const db = new DatabaseSync(path, { readOnly: true });
    try {
      assert.deepEqual(history(db), before);
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM player_profiles WHERE economy_version=5').get()?.n, 5);
      assert.equal(db.prepare('SELECT sky_token_deficit FROM player_profiles WHERE pilot_id=?').get(pilot.pilotId)?.sky_token_deficit, 500);
      const current = paints(db);
      for (const owned of oldPaints) assert.deepEqual(current.find(row =>
        row.pilot_id === owned.pilot_id && row.cosmetic_id === owned.cosmetic_id), owned);
      return { current, xp: db.prepare('SELECT * FROM pilot_xp_ledger ORDER BY id').all() };
    } finally { db.close(); }
  };
  const first = check();
  migrateDatabase(path);
  new PlayerProfileStore(path).getOrCreate(pilot.pilotId, 'Google');
  assert.deepEqual(check(), first);

  // Main re-exposes Mammoth and silently replaces the new equipped paint on read.
  const source = new DatabaseSync(path, { readOnly: true });
  const rollback = join(directory, 'rollback.sqlite');
  try { await backup(source, rollback); } finally { source.close(); }
  const equipped = new PlayerProfileStore(rollback).equipCosmetic(pilot.pilotId, 'bluejay-royal-sky');
  assert.equal(equipped.profile?.cosmetics.equipped['livery:trainer'], 'bluejay-royal-sky');
  runMain('rollback');
});
