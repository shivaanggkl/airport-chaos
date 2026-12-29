import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {bluejayCrimsonRedGoldId,bluejayRoyalBlueGoldId,bluejayRoyalSkyId,cosmeticCatalog,nightowlChampagneLuxuryId} from '../../shared/cosmetics.mjs';
import {affordableAircraftListings,storeAircraftTab,storePaints,storeFeatured,storePurchaseTarget,storeItemState} from '../../client/src/store-catalog.ts';
import {firehawkProduct} from '../../shared/aircraft-economy.mjs';
import {publicStoreCatalog} from '../../shared/store-catalog.mjs';
import {PlayerProfileStore} from './player-profiles.js';

const hidden=['mammoth-sand','firehawk-inferno','mammoth-desert-sand','mammoth-arctic-rescue','firehawk-midnight-black','firehawk-stealth-gray'];
const removed = [
  'bluejay-classic', 'bluejay-skybolt', 'bluejay-aurora', 'bluejay-emerald-storm',
  'nightowl-sky-blue', 'nightowl-forest-green', 'nightowl-premium-gold',
  'nightowl-midnight-executive', 'nightowl-forest', 'nightowl-royal-violet',
  'nightowl-sapphire-gold', 'firehawk-neon-venom', 'firehawk-crimson-royale',
];

test('Aircraft groups Bluejays first, then Nightowls, then the featured Firehawk', () => {
  const availableIds = new Set(publicStoreCatalog().map(item => item.id));
  const visible = storeAircraftTab.filter(item => availableIds.has(item.id));
  assert.deepEqual(visible.map(item => item.id), [
    bluejayRoyalSkyId, bluejayRoyalBlueGoldId, bluejayCrimsonRedGoldId,
    'privateJet', nightowlChampagneLuxuryId, 'fighter',
  ]);
  for (const item of storeFeatured) assert.ok(visible.includes(item));
  assert.equal(storePurchaseTarget(visible.find(item => item.id === 'privateJet')).id, 'nightowl-sunset-red');
  const store = readFileSync(new URL('../../client/src/game-store.ts', import.meta.url), 'utf8');
  assert.match(store, /this\.category === 'FEATURED' \? storeFeatured : storeAircraftTab/);
});

test('guided Store groups both affordable Nightowl unlocks and drops the badges after ownership or spending', () => {
  const catalog = publicStoreCatalog();
  const profile = { credits: 15000, unlockedAircraft: ['trainer'], cosmetics: { ownedIds: [] } };
  const ids = ['privateJet'];
  assert.deepEqual(affordableAircraftListings(ids, catalog, profile), ['privateJet', nightowlChampagneLuxuryId]);
  assert.deepEqual(affordableAircraftListings([], catalog, profile), []);
  assert.deepEqual(affordableAircraftListings(ids, catalog, { ...profile, credits: 14999 }), []);
  assert.deepEqual(affordableAircraftListings(ids, catalog, { ...profile, unlockedAircraft: ['trainer', 'privateJet'] }), []);
  const unavailable = catalog.filter(item => item.id !== nightowlChampagneLuxuryId);
  assert.deepEqual(affordableAircraftListings(ids, unavailable, profile), ['privateJet']);
  for (const credits of [undefined, 0, 15001]) {
    const changed = catalog.map(item => item.id === nightowlChampagneLuxuryId ? { ...item, credits } : item);
    assert.deepEqual(affordableAircraftListings(ids, changed, profile), ['privateJet']);
  }
});

test('Store hides only the requested paints; featured offers retain a visible, valid purchase target',()=>{
 assert.deepEqual(storePaints.map(p=>p.id),[bluejayRoyalSkyId,bluejayRoyalBlueGoldId,bluejayCrimsonRedGoldId,'nightowl-sunset-red',nightowlChampagneLuxuryId]);
 for(const id of hidden){assert.ok(cosmeticCatalog.some(p=>p.id===id),'cosmetic asset/config must remain');assert.equal(storePaints.some(p=>p.id===id),false);}
 for(const item of storeFeatured)assert.ok(storePurchaseTarget(item));
 assert.deepEqual(storeFeatured.map(item=>item.id),['fighter']);
 const starter = storePaints.find(p=>p.id===bluejayRoyalSkyId);
 for (const id of [bluejayRoyalBlueGoldId,bluejayCrimsonRedGoldId]) {
  const paint=storePaints.find(p=>p.id===id);
  assert.equal(storePurchaseTarget(paint),paint);
  const profile={selectedAircraft:'trainer',unlockedAircraft:['trainer'],cosmetics:{ownedIds:[],equipped:{}}};
  assert.equal(storeItemState(starter,profile),'EQUIPPED');
  assert.equal(storeItemState(paint,profile),'LOCKED');
  profile.cosmetics.ownedIds.push(id);
  assert.equal(storeItemState(paint,profile),'OWNED');
  profile.cosmetics.equipped['livery:trainer']=id;
  assert.equal(storeItemState(paint,profile),'EQUIPPED');
  assert.equal(storeItemState(starter,profile),'OWNED');
 }
 const fighter = storeFeatured[0];
 const profile={selectedAircraft:'trainer',aircraftEntitlements:[],unlockedAircraft:['trainer'],cosmetics:{ownedIds:[],equipped:{}}};
 assert.equal(storePurchaseTarget(fighter), fighter);
 assert.equal(storeItemState(fighter,profile),'LOCKED');
 profile.aircraftEntitlements.push(firehawkProduct.entitlement);
 assert.equal(storeItemState(fighter,profile),'OWNED');
});
test('removed paints cannot be bought, equipped, or returned in a pilot profile', () => {
  const dir = mkdtempSync(join(tmpdir(), 'airport-store-visibility-'));
  const path = join(dir, 'profiles.sqlite');
  const store = new PlayerProfileStore(path);
  const db = new DatabaseSync(path);
  try {
    const fresh = store.getOrCreate('new', 'Pilot');
    assert.deepEqual(fresh.unlockedAircraft, ['trainer']);
    assert.deepEqual(fresh.cosmetics, { ownedIds: [bluejayRoyalSkyId], equipped: { 'livery:trainer': bluejayRoyalSkyId } });
    assert.equal(storeItemState(storeAircraftTab[0], fresh), 'EQUIPPED');

    store.getOrCreate('legacy', 'Pilot');
    db.prepare('UPDATE player_profiles SET owned_aircraft=?, selected_aircraft=? WHERE pilot_id=?')
      .run(JSON.stringify(['trainer', 'privateJet']), 'privateJet', 'legacy');
    const grant = db.prepare('INSERT INTO pilot_cosmetics VALUES(?,?,?)');
    for (const id of [...removed, 'nightowl-sunset-red']) grant.run('legacy', id, 1);
    const equip = db.prepare('INSERT OR REPLACE INTO pilot_equipped_cosmetics VALUES(?,?,?)');
    equip.run('legacy', 'livery:trainer', 'bluejay-emerald-storm');
    equip.run('legacy', 'livery:privateJet', 'nightowl-sapphire-gold');
    const before = store.walletBalances('legacy');
    const reopened = new PlayerProfileStore(path);
    const profile = reopened.getOrCreate('legacy', 'Pilot');
    assert.equal(profile.selectedAircraft, 'privateJet');
    assert.deepEqual(profile.cosmetics, {
      ownedIds: [bluejayRoyalSkyId, 'nightowl-sunset-red'],
      equipped: { 'livery:trainer': bluejayRoyalSkyId, 'livery:privateJet': 'nightowl-sunset-red' },
    });
    const currentCatalog = publicStoreCatalog();
    for (const id of removed) {
      assert.equal(cosmeticCatalog.some(item => item.id === id), false);
      assert.equal(currentCatalog.some(item => item.id === id), false);
      for (const currency of ['CREDITS', 'SKY_TOKENS']) {
        assert.equal(reopened.purchaseCosmetic('legacy', id, currency).reason, 'COSMETIC UNAVAILABLE');
      }
      assert.equal(reopened.equipCosmetic('legacy', id).reason, 'COSMETIC NOT OWNED');
    }
    assert.deepEqual(reopened.walletBalances('legacy'), before);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
