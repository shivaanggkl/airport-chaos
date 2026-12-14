import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {bluejayEmeraldStormId,bluejayRoyalSkyId,cosmeticCatalog,firehawkCrimsonRoyaleId,firehawkNeonVenomId,nightowlSapphireGoldId} from '../../shared/cosmetics.mjs';
import {storeAircraftTab,storePaints,storeFeatured,storePurchaseTarget,storeItemState} from '../../client/src/store-catalog.ts';
import {firehawkProduct} from '../../shared/aircraft-economy.mjs';
import {publicStoreCatalog} from '../../shared/store-catalog.mjs';
import {PlayerProfileStore} from './player-profiles.js';

const hidden=['mammoth-sand','firehawk-inferno','mammoth-desert-sand','mammoth-arctic-rescue','firehawk-midnight-black','firehawk-stealth-gray'];
const removed = [
  'bluejay-classic', 'bluejay-skybolt', 'bluejay-aurora',
  'nightowl-sky-blue', 'nightowl-forest-green', 'nightowl-premium-gold',
  'nightowl-midnight-executive', 'nightowl-forest', 'nightowl-royal-violet',
];

test('Aircraft hides the starter Bluejay card and lists the purchasable Bluejay paints alongside the other aircraft', () => {
  const availableIds = new Set(publicStoreCatalog().map(item => item.id));
  const visible = storeAircraftTab.filter(item => availableIds.has(item.id));
  assert.deepEqual(visible.map(item => item.id), [
    'privateJet', 'fighter', bluejayRoyalSkyId, bluejayEmeraldStormId, nightowlSapphireGoldId, firehawkNeonVenomId, firehawkCrimsonRoyaleId,
  ]);
  for (const item of storeFeatured) assert.ok(visible.includes(item));
  assert.equal(storePurchaseTarget(visible.find(item => item.id === 'privateJet')).id, 'nightowl-sunset-red');
  const store = readFileSync(new URL('../../client/src/game-store.ts', import.meta.url), 'utf8');
  assert.match(store, /this\.category === 'FEATURED' \? storeFeatured : storeAircraftTab/);
});

test('Store hides only the requested paints; featured offers retain a visible, valid purchase target',()=>{
 assert.deepEqual(storePaints.map(p=>p.id),[bluejayRoyalSkyId,bluejayEmeraldStormId,'nightowl-sunset-red',nightowlSapphireGoldId,firehawkNeonVenomId,firehawkCrimsonRoyaleId]);
 for(const id of hidden){assert.ok(cosmeticCatalog.some(p=>p.id===id),'cosmetic asset/config must remain');assert.equal(storePaints.some(p=>p.id===id),false);}
 for(const item of storeFeatured)assert.ok(storePurchaseTarget(item));
 assert.deepEqual(storeFeatured.map(item=>item.id),['fighter']);
 const royal=storePaints.find(p=>p.id===bluejayRoyalSkyId);
 const royalProfile={selectedAircraft:'trainer',unlockedAircraft:['trainer'],cosmetics:{ownedIds:[],equipped:{}}};
 assert.equal(storeItemState(royal,royalProfile),'LOCKED');
 royalProfile.cosmetics.ownedIds.push(bluejayRoyalSkyId);
 assert.equal(storeItemState(royal,royalProfile),'OWNED');
 royalProfile.cosmetics.equipped['livery:trainer']=bluejayRoyalSkyId;
 assert.equal(storeItemState(royal,royalProfile),'EQUIPPED');
 for (const id of [firehawkNeonVenomId,firehawkCrimsonRoyaleId]) {
  const appearance=storePaints.find(p=>p.id===id);
  assert.equal(appearance.subtitle,'FIREHAWK APPEARANCE');
  assert.equal(storePurchaseTarget(appearance),appearance);
  const profile={selectedAircraft:'fighter',aircraftEntitlements:[],unlockedAircraft:['trainer'],cosmetics:{ownedIds:[],equipped:{}}};
  assert.equal(storeItemState(appearance,profile),'REQUIRES AIRCRAFT');
  profile.aircraftEntitlements.push(firehawkProduct.entitlement);
  assert.equal(storeItemState(appearance,profile),'LOCKED');
  profile.cosmetics.ownedIds.push(id);
  assert.equal(storeItemState(appearance,profile),'OWNED');
  profile.cosmetics.equipped['livery:fighter']=id;
  assert.equal(storeItemState(appearance,profile),'EQUIPPED');
 }
});
test('removed paints cannot be bought, equipped, or returned in a pilot profile', () => {
  const dir = mkdtempSync(join(tmpdir(), 'airport-store-visibility-'));
  const path = join(dir, 'profiles.sqlite');
  const store = new PlayerProfileStore(path);
  const db = new DatabaseSync(path);
  try {
    const fresh = store.getOrCreate('new', 'Pilot');
    assert.deepEqual(fresh.unlockedAircraft, ['trainer']);
    assert.deepEqual(fresh.cosmetics, { ownedIds: [], equipped: {} });

    store.getOrCreate('legacy', 'Pilot');
    db.prepare('UPDATE player_profiles SET owned_aircraft=?, selected_aircraft=? WHERE pilot_id=?')
      .run(JSON.stringify(['trainer', 'privateJet']), 'privateJet', 'legacy');
    const grant = db.prepare('INSERT INTO pilot_cosmetics VALUES(?,?,?)');
    for (const id of [...removed, nightowlSapphireGoldId]) grant.run('legacy', id, 1);
    const equip = db.prepare('INSERT INTO pilot_equipped_cosmetics VALUES(?,?,?)');
    equip.run('legacy', 'livery:trainer', 'bluejay-skybolt');
    equip.run('legacy', 'livery:privateJet', 'nightowl-royal-violet');
    const before = store.walletBalances('legacy');
    const reopened = new PlayerProfileStore(path);
    const profile = reopened.getOrCreate('legacy', 'Pilot');
    assert.equal(profile.selectedAircraft, 'privateJet');
    assert.deepEqual(profile.cosmetics, {
      ownedIds: [nightowlSapphireGoldId],
      equipped: { 'livery:privateJet': nightowlSapphireGoldId },
    });
    assert.deepEqual(reopened.walletBalances('legacy'), before);
    const currentCatalog = publicStoreCatalog();
    for (const id of removed) {
      assert.equal(cosmeticCatalog.some(item => item.id === id), false);
      assert.equal(currentCatalog.some(item => item.id === id), false);
      assert.equal(reopened.purchaseCosmetic('legacy', id).reason, 'COSMETIC UNAVAILABLE');
      assert.equal(reopened.equipCosmetic('legacy', id).reason, 'COSMETIC NOT OWNED');
    }
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
