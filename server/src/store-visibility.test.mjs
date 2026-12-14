import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {bluejayEmeraldStormId,bluejayRoyalSkyId,cosmeticCatalog,firehawkCrimsonRoyaleId,firehawkNeonVenomId,newPilotLiveryIds} from '../../shared/cosmetics.mjs';
import {storeAircraftTab,storePaints,storeFeatured,storePurchaseTarget,storeItemState} from '../../client/src/store-catalog.ts';
import {firehawkProduct} from '../../shared/aircraft-economy.mjs';
import {publicStoreCatalog} from '../../shared/store-catalog.mjs';
import {PlayerProfileStore} from './player-profiles.js';

const hidden=['bluejay-classic','mammoth-sand','firehawk-inferno','bluejay-skybolt','bluejay-aurora','mammoth-desert-sand','mammoth-arctic-rescue','nightowl-sky-blue','nightowl-forest-green','nightowl-premium-gold','firehawk-midnight-black','firehawk-stealth-gray'];

test('Aircraft hides the starter Bluejay card and lists the purchasable Bluejay paints alongside the other aircraft', () => {
  const availableIds = new Set(publicStoreCatalog().map(item => item.id));
  const visible = storeAircraftTab.filter(item => availableIds.has(item.id));
  assert.deepEqual(visible.map(item => item.id), [
    'privateJet', 'fighter', bluejayRoyalSkyId, bluejayEmeraldStormId, firehawkNeonVenomId, firehawkCrimsonRoyaleId,
  ]);
  for (const item of storeFeatured) assert.ok(visible.includes(item));
  assert.equal(storePurchaseTarget(visible.find(item => item.id === 'privateJet')).id, 'nightowl-sunset-red');
  const store = readFileSync(new URL('../../client/src/game-store.ts', import.meta.url), 'utf8');
  assert.match(store, /this\.category === 'FEATURED' \? storeFeatured : storeAircraftTab/);
});

test('Store hides only the requested paints; featured offers retain a visible, valid purchase target',()=>{
 assert.deepEqual(storePaints.map(p=>p.id),[bluejayRoyalSkyId,bluejayEmeraldStormId,'nightowl-sunset-red',firehawkNeonVenomId,firehawkCrimsonRoyaleId]);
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
test('withdrawn Bluejay paint falls back to Skywave Blue without losing ownership or balance',()=>{
 const dir=mkdtempSync(join(tmpdir(),'airport-store-visibility-')),path=join(dir,'profiles.sqlite');
 const store=new PlayerProfileStore(path),db=new DatabaseSync(path);
 try{
  const fresh=store.getOrCreate('new','Pilot');
  assert.equal(newPilotLiveryIds.trainer,'bluejay-skybolt');assert.equal(fresh.cosmetics.equipped['livery:trainer'],'bluejay-skybolt');assert.ok(fresh.cosmetics.ownedIds.includes('bluejay-skybolt'));
  store.getOrCreate('legacy','Pilot');
  const grant=db.prepare('INSERT OR IGNORE INTO pilot_cosmetics VALUES(?,?,?)');for(const id of hidden)grant.run('legacy',id,1);
  const before=store.walletBalances('legacy');
  db.prepare('UPDATE pilot_equipped_cosmetics SET cosmetic_id=? WHERE pilot_id=? AND category=?').run('bluejay-classic','legacy','livery:trainer');
  const reopened=new PlayerProfileStore(path),after=reopened.getOrCreate('legacy','Pilot');
  assert.equal(after.cosmetics.equipped['livery:trainer'],'bluejay-skybolt');assert.equal(after.cosmetics.ownedIds.includes('bluejay-classic'),true);assert.equal(reopened.equipCosmetic('legacy','bluejay-classic').ok,false);
  for(const id of hidden)assert.ok(after.cosmetics.ownedIds.includes(id));
  assert.deepEqual([after.credits,after.skyTokens],[before.credits,before.skyTokens]);
  assert.equal(reopened.equipCosmetic('legacy','bluejay-aurora').ok,true);
  assert.equal(new PlayerProfileStore(path).getOrCreate('legacy','Pilot').cosmetics.equipped['livery:trainer'],'bluejay-aurora');
  assert.equal(reopened.getOrCreate('new','Pilot').cosmetics.equipped['livery:trainer'],'bluejay-skybolt');
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
