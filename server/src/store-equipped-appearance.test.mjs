import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { pilotGuard } from '../../client/src/profile-sync.ts';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { storeFeatured, storeAircraft, storeItemById, storeItemState, isStoreItemEquipped, storeEquipAppearanceId } from '../../client/src/store-catalog.ts';

const defaultOffer = storeFeatured.find(item => item.id === 'fighter');
const profile = () => ({ pilotId: 'pilot', selectedAircraft: 'fighter', unlockedAircraft: ['trainer', 'fighter'],
 aircraftEntitlements: [firehawkProduct.entitlement], cosmetics: {
 ownedIds: ['firehawk-stealth-gray', 'firehawk-midnight-black'],
 equipped: { 'livery:fighter': 'firehawk-midnight-black' },
 }});

test('only the active Firehawk appearance is equipped; ownership remains independent', () => {
 const current = profile();
 assert.equal(isStoreItemEquipped(defaultOffer, current), false);
 assert.equal(storeItemState(defaultOffer, current), 'OWNED');
 current.cosmetics.equipped['livery:fighter'] = 'firehawk-stealth-gray';
 assert.equal(isStoreItemEquipped(defaultOffer, current), true);
 assert.equal(storeItemState(defaultOffer, current), 'EQUIPPED');
 current.selectedAircraft = 'trainer';
 assert.equal(isStoreItemEquipped(defaultOffer, current), false);
 assert.equal(storeItemState(defaultOffer, current), 'OWNED');
 assert.equal(storeEquipAppearanceId(storeAircraft.find(item => item.id === 'trainer')), undefined);
 const store = readFileSync(new URL('../../client/src/game-store.ts', import.meta.url), 'utf8');
 assert.match(store, /const equipped = this.profile \? isStoreItemEquipped\(item, this.profile\) : false/);
});

test('Nightowl cards track their own purchases, swatches and equipped appearance', () => {
 const original = storeItemById('privateJet');
 const champagne = storeItemById('nightowl-champagne-luxury');
 assert.deepEqual(champagne.colors, [0xf0d9ad, 0x286b70, 0xc6a477]);
 assert.equal(storeEquipAppearanceId(champagne), champagne.id);
 assert.equal(storeEquipAppearanceId(original), 'nightowl-sunset-red');
 const current = { selectedAircraft: 'privateJet', unlockedAircraft: ['privateJet'],
  cosmetics: { ownedIds: [champagne.id], equipped: { 'livery:privateJet': champagne.id } } };
 assert.equal(storeItemState(original, current), 'LOCKED');
 assert.equal(storeItemState(champagne, current), 'EQUIPPED');
 current.cosmetics.ownedIds.push('nightowl-sunset-red');
 assert.equal(storeItemState(original, current), 'OWNED');
 current.cosmetics.equipped['livery:privateJet'] = 'nightowl-sunset-red';
 assert.equal(storeItemState(original, current), 'EQUIPPED');
 assert.equal(storeItemState(champagne, current), 'OWNED');
});

const bootstrap = readFileSync(new URL('../../client/src/bootstrap.ts', import.meta.url), 'utf8');
const equipSource = bootstrap.slice(bootstrap.indexOf('let pilotRevision = 0;'), bootstrap.indexOf('function recordGarageBusinessEvent(')) +
 bootstrap.slice(bootstrap.indexOf('async function equipStoreItem('), bootstrap.indexOf('async function startStoreFirehawkTrial('));
function fixture(confirmAppearance = true) {
 const current = profile(), requests = [];
 const context = vm.createContext({ pilotGuard, garageProfile: current, storeEquipAppearanceId, isStoreItemEquipped,
  apiUrl: () => new URL('https://example.invalid/api/profile'), garageIdentity: { pilotId: 'pilot', displayName: 'Pilot' },
  apiFetch: async (_url, options) => {
   assert.equal(options.headers['X-Expected-Pilot'], 'pilot');
   assert.equal(options.method, 'POST');
   const payload = JSON.parse(options.body); requests.push(payload);
   if (payload.equipCosmetic && confirmAppearance) current.cosmetics.equipped['livery:fighter'] = payload.equipCosmetic;
   if (payload.equipAircraft) current.selectedAircraft = payload.equipAircraft;
   return { ok: true, json: async () => current };
  },
  applyAuthoritativeHomeProfile() {}, audioManager: { playCue() {} },
  garage: { updateProfile() {} }, gameStore: { update() {} }, hubAccount: { state: 'account' },
  hapticsManager: { emit() {} }, recordProductIntent() {}, aircraftDisplayName: () => 'FIREHAWK',
 });
 vm.runInContext(ts.transpileModule(equipSource, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None }}).outputText, context);
 return { current, requests, equip: item => context.equipStoreItem(item) };
}
test('equipping Firehawk selects its shown appearance through the existing server API', async () => {
 const { current, requests, equip } = fixture();
 assert.equal((await equip(defaultOffer)).ok, true);
 assert.equal(current.cosmetics.equipped['livery:fighter'], 'firehawk-stealth-gray');
 assert.deepEqual(requests, [{ equipCosmetic: 'firehawk-stealth-gray' }]);
 assert.equal((await equip(defaultOffer)).ok, true);
 assert.equal(requests.length, 1, 'already selected appearance makes no repeat request');
 current.selectedAircraft = 'trainer';
 current.cosmetics.equipped['livery:fighter'] = 'firehawk-midnight-black';
 assert.equal((await equip(defaultOffer)).ok, true);
 assert.deepEqual(requests.slice(1), [{ equipCosmetic: 'firehawk-stealth-gray' }, { equipAircraft: 'fighter' }]);
 assert.equal(isStoreItemEquipped(defaultOffer, current), true);
});
test('unconfirmed appearance changes do not report a successful equip', async () => {
 const { equip } = fixture(false);
 const result = await equip(defaultOffer);
 assert.equal(result.ok, false);
 assert.equal(result.message, 'AIRCRAFT CHANGE NOT CONFIRMED');
});
