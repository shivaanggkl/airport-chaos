import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { storeFeatured, storePaints, storeAircraft, storeItemState, isStoreItemEquipped, storeEquipAppearanceId } from '../../client/src/store-catalog.ts';

const defaultOffer = storeFeatured.find(item => item.id === 'fighter');
const neon = storePaints.find(item => item.id === 'firehawk-neon-venom');
const profile = () => ({ selectedAircraft: 'fighter', unlockedAircraft: ['trainer', 'fighter'],
 aircraftEntitlements: [firehawkProduct.entitlement], cosmetics: {
 ownedIds: ['firehawk-neon-venom', 'firehawk-stealth-gray', 'firehawk-midnight-black'],
 equipped: { 'livery:fighter': 'firehawk-neon-venom' },
 }});

test('only the active Firehawk appearance is equipped; ownership remains independent', () => {
 const current = profile();
 for (const [appearance, defaultEquipped, neonEquipped] of [
  ['firehawk-stealth-gray', true, false], ['firehawk-neon-venom', false, true], ['firehawk-midnight-black', false, false],
 ]) {
  current.cosmetics.equipped['livery:fighter'] = appearance;
  assert.deepEqual([isStoreItemEquipped(defaultOffer, current), isStoreItemEquipped(neon, current)], [defaultEquipped, neonEquipped]);
  assert.equal(storeItemState(defaultOffer, current), defaultEquipped ? 'EQUIPPED' : 'OWNED');
  assert.equal(storeItemState(neon, current), neonEquipped ? 'EQUIPPED' : 'OWNED');
 }
 current.selectedAircraft = 'trainer';
 assert.equal(isStoreItemEquipped(neon, current), false);
 assert.equal(storeItemState(neon, current), 'OWNED');
 for (const item of storeAircraft.filter(item => item.aircraftType !== 'fighter'))
  assert.equal(storeEquipAppearanceId(item), undefined, 'other aircraft offers preserve the current appearance');
 const store = readFileSync(new URL('../../client/src/game-store.ts', import.meta.url), 'utf8');
 assert.match(store, /const equipped = this.profile \? isStoreItemEquipped\(item, this.profile\) : false/);
});

const bootstrap = readFileSync(new URL('../../client/src/bootstrap.ts', import.meta.url), 'utf8');
const equipSource = bootstrap.slice(bootstrap.indexOf('async function equipStoreItem('), bootstrap.indexOf('async function startStoreFirehawkTrial('));
function fixture(confirmAppearance = true) {
 const current = profile(), requests = [];
 const context = vm.createContext({ garageProfile: current, storeEquipAppearanceId, isStoreItemEquipped,
  apiUrl: () => new URL('https://example.invalid/api/profile'), garageIdentity: { pilotId: 'pilot', displayName: 'Pilot' },
  apiFetch: async (_url, options) => {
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
test('equipping either Firehawk offer selects its shown appearance through the existing server API', async () => {
 const { current, requests, equip } = fixture();
 assert.equal((await equip(defaultOffer)).ok, true);
 assert.equal(current.cosmetics.equipped['livery:fighter'], 'firehawk-stealth-gray');
 assert.deepEqual(requests, [{ equipCosmetic: 'firehawk-stealth-gray' }]);
 assert.equal((await equip(defaultOffer)).ok, true);
 assert.equal(requests.length, 1, 'already selected appearance makes no repeat request');
 current.selectedAircraft = 'trainer';
 assert.equal((await equip(neon)).ok, true);
 assert.deepEqual(requests.slice(1), [{ equipCosmetic: 'firehawk-neon-venom' }, { equipAircraft: 'fighter' }]);
 assert.equal(isStoreItemEquipped(neon, current), true);
 assert.equal(isStoreItemEquipped(defaultOffer, current), false);
});
test('unconfirmed appearance changes do not report a successful equip', async () => {
 const { equip } = fixture(false);
 const result = await equip(defaultOffer);
 assert.equal(result.ok, false);
 assert.equal(result.message, 'AIRCRAFT CHANGE NOT CONFIRMED');
});
