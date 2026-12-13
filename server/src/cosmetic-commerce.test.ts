import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { bluejayRoyalSkyId, cosmeticCatalog, cosmeticUnlockPrice, firehawkCrimsonRoyaleId, firehawkNeonVenomId, isStandaloneFirehawkPaint } from '../../shared/cosmetics.mjs';
import { publicStoreCatalog } from '../../shared/store-catalog.mjs';
import { PlayerProfileStore } from './player-profiles.js';
import { PlayerWallet } from './player-wallet.js';

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'airport-combo-commerce-'));
  const path = join(directory, 'profiles.sqlite');
  const store = new PlayerProfileStore(path);
  const database = new DatabaseSync(path);
  const wallet = new PlayerWallet(database);
  return { store, database, wallet, path, cleanup: () => { database.close(); rmSync(directory, { recursive: true, force: true }); } };
}

const prices: Record<string, [number | undefined, number]> = {
  'bluejay-classic': [750, 75], 'bluejay-aurora': [1_500, 125], [bluejayRoyalSkyId]: [1_500, 125],
  'mammoth-sand': [15_000, 600], 'mammoth-desert-sand': [15_000, 600], 'mammoth-arctic-rescue': [15_000, 600],
  'nightowl-sky-blue': [15_000, 600], 'nightowl-sunset-red': [15_000, 600],
  'nightowl-forest-green': [15_000, 600], 'nightowl-premium-gold': [15_000, 600],
  'firehawk-inferno': [undefined, 2_400],
  'firehawk-midnight-black': [undefined, 2_400],
  'firehawk-stealth-gray': [undefined, 2_400],
  [firehawkNeonVenomId]: [undefined, 2_400],
  [firehawkCrimsonRoyaleId]: [undefined, 2_400],
};
const firehawkPaintIds = cosmeticCatalog.filter(item => item.aircraftRestriction === 'fighter' && !item.retired && !isStandaloneFirehawkPaint(item.id)).map(item => item.id);

test('every aircraft and appearance combination has one fixed catalog price', () => {
  assert.equal(cosmeticCatalog.filter(item => !item.retired).length, 14);
  for (const item of cosmeticCatalog) {
    if (item.retired) {
      assert.equal(cosmeticUnlockPrice(item), undefined);
      assert.equal(cosmeticUnlockPrice(item, 'SKY_TOKENS'), undefined);
      continue;
    }
    if (item.id === 'bluejay-skybolt') {
      assert.equal(item.unlockType, 'included');
      assert.deepEqual([item.creditPrice, item.skyTokenPrice], [0, 0]);
    } else assert.deepEqual([cosmeticUnlockPrice(item), cosmeticUnlockPrice(item, 'SKY_TOKENS')], prices[item.id]);
  }
});

test('aircraft-only purchases are unavailable; each selected appearance atomically unlocks its aircraft', () => {
  const { store, database, wallet, path, cleanup } = fixture();
  try {
    for (const [type, id] of [['privateJet', 'nightowl-sky-blue']] as const) {
      assert.match(store.purchaseAircraft('pilot', type).reason ?? '', /CHOOSE AN APPEARANCE/);
      assert.match(store.purchaseAircraftWithSkyTokens('pilot', type).reason ?? '', /CHOOSE AN APPEARANCE/);
      for (const currency of ['CREDITS', 'SKY_TOKENS'] as const) {
        const pilotId = `${type}-${currency}`;
        const price = prices[id]![currency === 'CREDITS' ? 0 : 1]!;
        store.getOrCreate(pilotId, 'Pilot');
        if (currency === 'CREDITS') store.awardServerReward(pilotId, price, undefined, 'ADMIN_ADJUSTMENT');
        else wallet.credit({ pilotId, currency, amount: price, reason: 'ADMIN_ADJUSTMENT' });
        const bought = store.purchaseCosmetic(pilotId, id, currency);
        assert.equal(bought.ok, true);
        assert.ok(bought.profile?.unlockedAircraft.includes(type));
        assert.ok(bought.profile?.cosmetics.ownedIds.includes(id));
        assert.equal(bought.profile?.cosmetics.equipped[`livery:${type}`], id);
        assert.equal(new PlayerProfileStore(path).purchaseCosmetic(pilotId, id, currency).ok, false);
        assert.equal(store.walletBalances(pilotId)?.[currency === 'CREDITS' ? 'credits' : 'skyTokens'], 0);
        assert.equal((database.prepare('SELECT COUNT(*) n FROM wallet_transactions WHERE pilot_id=? AND reference_id=?').get(pilotId, `cosmetic:${id}`) as { n: number }).n, 1);
      }
    }
  } finally { cleanup(); }
});

test('buying another appearance keeps its full listed price, even after reload', () => {
  const { store, database, path, cleanup } = fixture();
  try {
    for (const [pilotId, type, first, second, fullPrice] of [
      ['nightowl', 'privateJet', 'nightowl-premium-gold', 'nightowl-sunset-red', 15_000],
    ] as const) {
      store.getOrCreate(pilotId, 'Pilot');
      store.awardServerReward(pilotId, 100_000, undefined, 'ADMIN_ADJUSTMENT');
      assert.equal(store.purchaseCosmetic(pilotId, first).ok, true);
      const before = store.walletBalances(pilotId)!.credits;
      const reopened = new PlayerProfileStore(path);
      assert.equal(reopened.purchaseCosmetic(pilotId, second).ok, true);
      assert.equal(reopened.walletBalances(pilotId)!.credits, before - fullPrice);
      assert.equal(reopened.getOrCreate(pilotId, 'Pilot').cosmetics.equipped[`livery:${type}`], second);
      assert.equal((database.prepare('SELECT amount FROM wallet_transactions WHERE pilot_id=? AND reference_id=?').get(pilotId, `cosmetic:${second}`) as { amount: number }).amount, fullPrice);
    }
  } finally { cleanup(); }
});

test('Bluejay paints are separate; one Firehawk unlock includes every Firehawk appearance', () => {
  const { store, wallet, path, cleanup } = fixture();
  try {
    assert.deepEqual(store.getOrCreate('bluejay', 'Pilot').cosmetics.ownedIds.sort(), ['bluejay-skybolt']);
    assert.equal(store.purchaseCosmetic('bluejay', 'bluejay-classic').ok, false);
    store.awardServerReward('bluejay', 750);
    assert.equal(store.purchaseCosmetic('bluejay', 'bluejay-classic').ok, false);
    assert.equal(store.getOrCreate('bluejay', 'Pilot').cosmetics.equipped['livery:trainer'], 'bluejay-skybolt');
    assert.equal(store.getOrCreate('bluejay', 'Pilot').cosmetics.ownedIds.includes('bluejay-aurora'), false);
    store.getOrCreate('firehawk', 'Pilot');
    wallet.credit({ pilotId: 'firehawk', currency: 'SKY_TOKENS', amount: 2_400, reason: 'ADMIN_ADJUSTMENT' });
    assert.equal(store.purchaseCosmetic('firehawk', 'firehawk-inferno', 'CREDITS').ok, false);
    const result = store.purchaseAircraftWithSkyTokens('firehawk', 'fighter');
    assert.equal(result.ok, true);
    assert.equal(result.profile?.skyTokens, 0);
    assert.ok(result.profile?.unlockedAircraft.includes('fighter'));
    assert.deepEqual(firehawkPaintIds.filter(id => result.profile?.cosmetics.ownedIds.includes(id)), firehawkPaintIds);
    assert.equal(store.purchaseCosmetic('firehawk', 'firehawk-inferno', 'SKY_TOKENS').ok, false);
    assert.equal(store.purchaseCosmetic('firehawk', 'firehawk-midnight-black', 'SKY_TOKENS').ok, false);
    assert.equal(store.walletBalances('firehawk')?.skyTokens, 0);
    store.getOrCreate('firehawk-paint', 'Pilot');
    wallet.credit({ pilotId: 'firehawk-paint', currency: 'SKY_TOKENS', amount: 2_400, reason: 'ADMIN_ADJUSTMENT' });
    const paintRoute = store.purchaseCosmetic('firehawk-paint', 'firehawk-stealth-gray', 'SKY_TOKENS');
    assert.equal(paintRoute.ok, true);
    assert.ok(paintRoute.profile?.unlockedAircraft.includes('fighter'));
    assert.equal(paintRoute.profile?.cosmetics.equipped['livery:fighter'], 'firehawk-stealth-gray');
    assert.deepEqual(firehawkPaintIds.filter(id => paintRoute.profile?.cosmetics.ownedIds.includes(id)), firehawkPaintIds);
    assert.equal(paintRoute.profile?.skyTokens, 0);
    store.getOrCreate('firehawk-midnight', 'Pilot');
    wallet.credit({ pilotId: 'firehawk-midnight', currency: 'SKY_TOKENS', amount: 2_400, reason: 'ADMIN_ADJUSTMENT' });
    const midnightRoute = store.purchaseCosmetic('firehawk-midnight', 'firehawk-midnight-black', 'SKY_TOKENS');
    assert.equal(midnightRoute.ok, true);
    assert.ok(midnightRoute.profile?.unlockedAircraft.includes('fighter'));
    assert.equal(midnightRoute.profile?.cosmetics.equipped['livery:fighter'], 'firehawk-midnight-black');
    assert.deepEqual(firehawkPaintIds.filter(id => midnightRoute.profile?.cosmetics.ownedIds.includes(id)), firehawkPaintIds);
    assert.equal(midnightRoute.profile?.skyTokens, 0);
    assert.equal(store.equipCosmetic('firehawk-midnight', 'firehawk-stealth-gray').ok, true);
    assert.equal(new PlayerProfileStore(path).getOrCreate('firehawk-midnight', 'Pilot').cosmetics.equipped['livery:fighter'], 'firehawk-stealth-gray');
    store.getOrCreate('firehawk-stealth', 'Pilot');
    wallet.credit({ pilotId: 'firehawk-stealth', currency: 'SKY_TOKENS', amount: 2_400, reason: 'ADMIN_ADJUSTMENT' });
    const stealthRoute = store.purchaseCosmetic('firehawk-stealth', 'firehawk-stealth-gray', 'SKY_TOKENS');
    assert.equal(stealthRoute.ok, true);
    assert.deepEqual(firehawkPaintIds.filter(id => stealthRoute.profile?.cosmetics.ownedIds.includes(id)), firehawkPaintIds);
    assert.equal(stealthRoute.profile?.cosmetics.equipped['livery:fighter'], 'firehawk-stealth-gray');
    assert.equal(stealthRoute.profile?.skyTokens, 0);
    assert.equal(store.purchaseCosmetic('firehawk-stealth', 'firehawk-inferno', 'SKY_TOKENS').ok, false);
    assert.equal(store.walletBalances('firehawk-stealth')?.skyTokens, 0);
  } finally { cleanup(); }
});

test('existing Firehawk entitlements retain both available bundled appearances', () => {
  const { store, database, cleanup } = fixture();
  try {
    store.getOrCreate('legacy-firehawk', 'Pilot');
    const granted = store.grantAircraftEntitlements('legacy-firehawk', ['fighter']);
    assert.ok(granted);
    database.prepare("DELETE FROM pilot_cosmetics WHERE pilot_id=?").run('legacy-firehawk');
    database.prepare('INSERT INTO pilot_cosmetics VALUES(?,?,?)').run('legacy-firehawk', 'firehawk-inferno', Date.now());
    database.prepare('UPDATE pilot_equipped_cosmetics SET cosmetic_id=? WHERE pilot_id=? AND category=?')
      .run('firehawk-inferno', 'legacy-firehawk', 'livery:fighter');
    const restored = store.getOrCreate('legacy-firehawk', 'Pilot');
    assert.deepEqual(firehawkPaintIds.filter(id => restored.cosmetics.ownedIds.includes(id)), firehawkPaintIds);
    assert.ok(restored.cosmetics.ownedIds.includes('firehawk-inferno'));
    assert.equal(restored.cosmetics.equipped['livery:fighter'], 'firehawk-midnight-black');
    assert.equal(store.equipCosmetic('legacy-firehawk', 'firehawk-inferno').ok, false);
    assert.equal(store.walletBalances('legacy-firehawk')?.skyTokens, 0);
  } finally { cleanup(); }
});

test('Royal Sky charges the chosen currency once and requires explicit equip', () => {
  const { store, database, wallet, path, cleanup } = fixture();
  try {
    const offer = publicStoreCatalog().find(item => item.id === bluejayRoyalSkyId);
    assert.equal(offer?.kind, 'paint');
    assert.equal(offer?.credits, 1_500);
    assert.equal(offer?.tokens, 125);
    for (const currency of ['CREDITS', 'SKY_TOKENS'] as const) {
      const pilotId = `royal-sky-${currency}`;
      const initial = store.getOrCreate(pilotId, 'Pilot');
      assert.equal(initial.cosmetics.ownedIds.includes(bluejayRoyalSkyId), false);
      assert.equal(initial.cosmetics.equipped['livery:trainer'], 'bluejay-skybolt');
      assert.equal(store.equipCosmetic(pilotId, bluejayRoyalSkyId).reason, 'COSMETIC NOT OWNED');
      assert.equal(store.purchaseCosmetic(pilotId, bluejayRoyalSkyId, currency).ok, false);
      assert.equal(wallet.credit({ pilotId, currency: 'CREDITS', amount: 5_000, reason: 'ADMIN_ADJUSTMENT' }).ok, true);
      assert.equal(wallet.credit({ pilotId, currency: 'SKY_TOKENS', amount: 300, reason: 'ADMIN_ADJUSTMENT' }).ok, true);
      const before = store.walletBalances(pilotId)!;
      const bought = store.purchaseCosmetic(pilotId, bluejayRoyalSkyId, currency);
      assert.equal(bought.purchased, true);
      assert.ok(bought.profile?.cosmetics.ownedIds.includes(bluejayRoyalSkyId));
      assert.equal(bought.profile.cosmetics.equipped['livery:trainer'], 'bluejay-skybolt');
      assert.deepEqual(bought.profile.unlockedAircraft, initial.unlockedAircraft);
      const expectedCredits = before.credits - (currency === 'CREDITS' ? 1_500 : 0);
      const expectedTokens = before.skyTokens - (currency === 'SKY_TOKENS' ? 125 : 0);
      assert.deepEqual([bought.profile.credits, bought.profile.skyTokens], [expectedCredits, expectedTokens]);
      const reopened = new PlayerProfileStore(path);
      for (const retryCurrency of ['CREDITS', 'SKY_TOKENS'] as const) {
        assert.equal(reopened.purchaseCosmetic(pilotId, bluejayRoyalSkyId, retryCurrency).reason, 'ALREADY OWNED');
      }
      const ledger = database.prepare('SELECT currency, amount FROM wallet_transactions WHERE pilot_id=? AND reference_id=?')
        .all(pilotId, `cosmetic:${bluejayRoyalSkyId}`);
      assert.deepEqual(ledger.map(row => [row.currency, row.amount]), [[currency, currency === 'CREDITS' ? 1_500 : 125]]);
      for (const id of [bluejayRoyalSkyId, 'bluejay-skybolt', bluejayRoyalSkyId]) {
        assert.equal(reopened.equipCosmetic(pilotId, id).profile?.cosmetics.equipped['livery:trainer'], id);
      }
      const after = new PlayerProfileStore(path).getOrCreate(pilotId, 'Pilot');
      assert.equal(after.cosmetics.equipped['livery:trainer'], bluejayRoyalSkyId);
      assert.deepEqual([after.credits, after.skyTokens], [expectedCredits, expectedTokens]);
    }
  } finally { cleanup(); }
});

for (const [paint, name] of [[firehawkNeonVenomId, 'Neon Venom'], [firehawkCrimsonRoyaleId, 'Crimson Royale']] as const) {
  test(`${name} requires Firehawk ownership, charges once, and equips only on request`, () => {
    const { store, database, wallet, path, cleanup } = fixture();
    try {
      const offer = publicStoreCatalog().find(item => item.id === paint);
      assert.equal(offer?.tokens, 2_400);
      assert.equal(offer?.credits, undefined);
      const pilotId = 'standalone-paint-pilot';
      store.getOrCreate(pilotId, 'Pilot');
      wallet.credit({ pilotId, currency: 'SKY_TOKENS', amount: 2_399, reason: 'ADMIN_ADJUSTMENT' });
      assert.equal(store.purchaseCosmetic(pilotId, paint, 'SKY_TOKENS').reason, 'OWN AIRCRAFT FIRST');
      assert.equal(store.walletBalances(pilotId)?.skyTokens, 2_399);
      const fighter = store.grantAircraftEntitlements(pilotId, ['fighter'])!;
      assert.equal(fighter.cosmetics.ownedIds.includes(paint), false);
      const reopened = new PlayerProfileStore(path);
      assert.equal(reopened.getOrCreate(pilotId, 'Pilot').cosmetics.ownedIds.includes(paint), false);
      assert.equal(reopened.equipCosmetic(pilotId, paint).reason, 'COSMETIC NOT OWNED');
      assert.equal(reopened.purchaseCosmetic(pilotId, paint, 'CREDITS').reason, 'CURRENCY NOT SUPPORTED FOR PAINT');
      assert.equal(reopened.purchaseCosmetic(pilotId, paint, 'SKY_TOKENS').reason, 'NEED 1 MORE SKY TOKENS');
      assert.equal(reopened.walletBalances(pilotId)?.skyTokens, 2_399);
      wallet.credit({ pilotId, currency: 'SKY_TOKENS', amount: 2_601, reason: 'ADMIN_ADJUSTMENT' });
      const bought = reopened.purchaseCosmetic(pilotId, paint, 'SKY_TOKENS');
      assert.equal(bought.ok, true);
      assert.equal(bought.profile?.skyTokens, 2_600);
      assert.equal(bought.profile?.cosmetics.ownedIds.includes(paint), true);
      assert.equal(bought.profile?.cosmetics.equipped['livery:fighter'], 'firehawk-midnight-black');
      assert.equal(store.purchaseCosmetic(pilotId, paint, 'SKY_TOKENS').reason, 'ALREADY OWNED');
      for (const id of [paint, 'firehawk-stealth-gray', 'firehawk-midnight-black', paint]) {
        assert.equal(reopened.equipCosmetic(pilotId, id).profile?.cosmetics.equipped['livery:fighter'], id);
      }
      const restored = new PlayerProfileStore(path).getOrCreate(pilotId, 'Pilot');
      assert.equal(restored.cosmetics.equipped['livery:fighter'], paint);
      assert.equal(restored.skyTokens, 2_600);
      const ledger = database.prepare('SELECT amount FROM wallet_transactions WHERE pilot_id=? AND reference_id=?')
        .all(pilotId, `cosmetic:${paint}`);
      assert.deepEqual(ledger.map(row => row.amount), [2_400]);
    } finally { cleanup(); }
  });
}

test('Local QA aircraft seeding does not grant standalone Firehawk appearances', () => {
  const { path, cleanup } = fixture();
  try {
    const profile = new PlayerProfileStore(path, false, true).getOrCreate('local-qa-pilot', 'Pilot');
    assert.ok(profile.unlockedAircraft.includes('fighter'));
    assert.ok(profile.cosmetics.ownedIds.includes('firehawk-midnight-black'));
    assert.equal(profile.unlockedAircraft.includes('cargo'), false);
    assert.equal(profile.cosmetics.ownedIds.includes(firehawkNeonVenomId), false);
    assert.equal(profile.cosmetics.ownedIds.includes(firehawkCrimsonRoyaleId), false);
  } finally { cleanup(); }
});

test('invalid currency, insufficient balance, and failed entitlement write never debit', () => {
  const { store, database, wallet, cleanup } = fixture();
  try {
    store.getOrCreate('pilot', 'Pilot');
    assert.equal(store.purchaseCosmetic('pilot', 'nightowl-sky-blue', 'FORGED').ok, false);
    assert.equal(store.purchaseCosmetic('pilot', 'not-a-paint').ok, false);
    assert.equal(store.purchaseCosmetic('pilot', 'nightowl-sky-blue').ok, false);
    assert.equal(store.getOrCreate('pilot', 'Pilot').unlockedAircraft.includes('privateJet'), false);
    store.awardServerReward('pilot', 15_000, undefined, 'ADMIN_ADJUSTMENT');
    database.exec(`CREATE TRIGGER reject_combo BEFORE INSERT ON pilot_cosmetics
      WHEN NEW.cosmetic_id='nightowl-sky-blue' BEGIN SELECT RAISE(ABORT,'test rollback'); END;`);
    assert.throws(() => store.purchaseCosmetic('pilot', 'nightowl-sky-blue'), /test rollback/);
    assert.equal(store.walletBalances('pilot')!.credits, 15_000);
    assert.equal(store.getOrCreate('pilot', 'Pilot').unlockedAircraft.includes('privateJet'), false);
    assert.equal((database.prepare("SELECT COUNT(*) n FROM wallet_transactions WHERE reference_id='cosmetic:nightowl-sky-blue'").get() as { n: number }).n, 0);
    database.exec('DROP TRIGGER reject_combo');
    wallet.credit({ pilotId: 'pilot', currency: 'SKY_TOKENS', amount: 600, reason: 'ADMIN_ADJUSTMENT' });
    assert.equal(store.purchaseCosmetic('pilot', 'nightowl-sky-blue', 'SKY_TOKENS').ok, true);
    assert.equal(store.walletBalances('pilot')!.credits, 15_000);
  } finally { cleanup(); }
});

test('migration keeps historical ownership and grants a usable paint only to preexisting aircraft owners', () => {
  const { store, database, path, cleanup } = fixture();
  try {
    store.getOrCreate('legacy', 'Pilot');
    store.awardServerReward('legacy', 7_000);
    database.prepare("UPDATE player_profiles SET owned_aircraft='[\"trainer\",\"cargo\",\"privateJet\"]', selected_aircraft='cargo' WHERE pilot_id='legacy'").run();
    database.prepare("DELETE FROM profile_store_metadata WHERE key='aircraft_appearance_bundle_v1'").run();
    const before = store.walletBalances('legacy');
    const migrated = new PlayerProfileStore(path).getOrCreate('legacy', 'Pilot');
    assert.equal(migrated.unlockedAircraft.includes('cargo'), false);
    assert.equal(migrated.selectedAircraft, 'trainer');
    assert.equal(store.equipAircraft('legacy', 'cargo')?.selectedAircraft, 'trainer');
    assert.equal(store.equipCosmetic('legacy', 'mammoth-sand').ok, false);
    assert.equal(store.purchaseCosmetic('legacy', 'mammoth-arctic-rescue').ok, false);
    assert.ok((database.prepare("SELECT owned_aircraft FROM player_profiles WHERE pilot_id='legacy'").get() as { owned_aircraft: string }).owned_aircraft.includes('cargo'));
    assert.ok(migrated.unlockedAircraft.includes('privateJet'));
    assert.ok(migrated.cosmetics.ownedIds.includes('mammoth-sand'));
    assert.ok(migrated.cosmetics.ownedIds.includes('nightowl-forest'));
    assert.equal(migrated.cosmetics.equipped['livery:privateJet'], 'nightowl-forest');
    assert.equal(store.equipCosmetic('legacy', 'nightowl-forest').ok, true);
    assert.deepEqual(store.walletBalances('legacy'), before);
    new PlayerProfileStore(path);
    assert.equal((database.prepare("SELECT COUNT(*) n FROM pilot_cosmetics WHERE pilot_id='legacy' AND cosmetic_id IN ('mammoth-sand','nightowl-forest')").get() as { n: number }).n, 2);
    assert.equal(store.getOrCreate('new', 'Pilot').cosmetics.ownedIds.includes('mammoth-sand'), false);
    assert.equal(store.purchaseCosmetic('new', 'nightowl-forest').reason, 'COSMETIC NOT PURCHASABLE');
  } finally { cleanup(); }
});

test('an aircraft owner missing paint after migration receives the legacy included finish', () => {
  const { store, database, cleanup } = fixture();
  try {
    store.getOrCreate('late-owner', 'Pilot');
    database.prepare("UPDATE player_profiles SET owned_aircraft='[\"trainer\",\"privateJet\"]', selected_aircraft='privateJet' WHERE pilot_id='late-owner'").run();
    const before = store.walletBalances('late-owner');
    const repaired = store.getOrCreate('late-owner', 'Pilot');
    assert.equal(repaired.selectedAircraft, 'privateJet');
    assert.equal(repaired.cosmetics.equipped['livery:privateJet'], 'nightowl-forest');
    assert.deepEqual(store.walletBalances('late-owner'), before);
    assert.equal(store.getOrCreate('late-owner', 'Pilot').cosmetics.equipped['livery:privateJet'], 'nightowl-forest');
  } finally { cleanup(); }
});
