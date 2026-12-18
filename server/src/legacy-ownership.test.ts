import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { ECONOMY_VERSION, firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { PlayerProfileStore } from './player-profiles.js';

test('economy upgrades preserve high balances, original grants, retired equipment and durable receipts', () => {
  const db = new DatabaseSync(':memory:');
  const open = () => new PlayerProfileStore(':memory:', false, false, db);
  try {
    const original = open();
    for (const id of ['legacy', 'refunded', 'tester']) original.getOrCreate(id, id);
    original.grantAircraftEntitlements('tester', ['fighter'], 'tester');
    db.exec(`
      UPDATE player_profiles SET credits=900000, sky_tokens=500, economy_version=3;
      UPDATE player_profiles SET owned_aircraft='["trainer","fighter"]' WHERE pilot_id IN ('legacy','refunded');
      UPDATE player_profiles SET economy_version=0 WHERE pilot_id='legacy';
      INSERT INTO pilot_cosmetics VALUES ('legacy','bluejay-skybolt',1);
      UPDATE pilot_equipped_cosmetics SET cosmetic_id='bluejay-skybolt' WHERE pilot_id='legacy' AND category='livery:trainer';
      INSERT INTO profile_reward_receipts VALUES ('legacy','server:old-event',1), ('legacy','contract:expired',1);
      DELETE FROM profile_store_metadata;
    `);
    for (let pass = 0; pass < 2; pass++) {
      db.exec('BEGIN IMMEDIATE');
      const upgraded = open();
      upgraded.migrateFighterEntitlementSources([], ['tester']);
      db.exec('COMMIT');
      upgraded.pruneRewardReceipts();
      assert.equal(upgraded.awardServerRewardOnce('legacy', 'old-event', 100, { eventCompletions: 1 }).awarded, false);
      assert.equal(db.prepare('SELECT count(*) AS n FROM profile_reward_receipts').get()?.n, 1);
      assert.equal(db.prepare('SELECT count(*) AS n FROM wallet_transactions').get()?.n, 0);
      assert.equal(db.prepare('SELECT count(*) AS n FROM player_profiles WHERE credits=900000 AND sky_tokens=500 AND economy_version=?').get(ECONOMY_VERSION)?.n, 3);
      const pilot = upgraded.getOrCreate('legacy', 'Legacy');
      assert.deepEqual(pilot.aircraftEntitlements, [firehawkProduct.entitlement]);
      assert.equal(pilot.cosmetics.equipped['livery:trainer'], 'bluejay-royal-sky');
      assert.equal(db.prepare("SELECT cosmetic_id FROM pilot_equipped_cosmetics WHERE pilot_id='legacy' AND category='livery:trainer'").get()?.cosmetic_id, 'bluejay-skybolt');
      assert.equal(upgraded.getOrCreate('refunded', 'Refunded').unlockedAircraft.includes('fighter'), false);
      assert.deepEqual(db.prepare('SELECT source FROM aircraft_entitlement_sources ORDER BY source').all().map(row => row.source), ['legacy', 'tester']);
    }
  } finally { db.close(); }
});

test('invalid ownership data fails the migration before changing balances or aircraft records', () => {
  const db = new DatabaseSync(':memory:');
  const open = () => new PlayerProfileStore(':memory:', false, false, db);
  try {
    open().getOrCreate('legacy', 'Legacy');
    db.exec("UPDATE player_profiles SET credits=750, economy_version=3, owned_aircraft='{}'");
    assert.throws(open, /ownership data/);
    const row = db.prepare('SELECT credits,economy_version,owned_aircraft FROM player_profiles').get();
    assert.deepEqual({ ...row }, { credits: 750, economy_version: 3, owned_aircraft: '{}' });
  } finally { db.close(); }
});
