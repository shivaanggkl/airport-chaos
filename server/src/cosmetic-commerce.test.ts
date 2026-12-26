import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { bluejayCrimsonRedGoldId, bluejayRoyalBlueGoldId, bluejayRoyalSkyId, cosmeticCatalog, cosmeticUnlockPrice, nightowlChampagneLuxuryId } from '../../shared/cosmetics.mjs';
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

const prices: Record<string, [number | undefined, number | undefined]> = {
  [bluejayRoyalSkyId]: [undefined, undefined],
  [bluejayRoyalBlueGoldId]: [1_500, 125],
  [bluejayCrimsonRedGoldId]: [1_500, 125],
  'mammoth-sand': [15_000, 600], 'mammoth-desert-sand': [15_000, 600], 'mammoth-arctic-rescue': [15_000, 600],
  'nightowl-sunset-red': [15_000, 600],
  [nightowlChampagneLuxuryId]: [15_000, 600],
  'firehawk-inferno': [undefined, 2_400],
  'firehawk-midnight-black': [undefined, 2_400],
  'firehawk-stealth-gray': [undefined, 2_400],
};
const firehawkPaintIds = cosmeticCatalog.filter(item => item.aircraftRestriction === 'fighter' && !item.retired).map(item => item.id);

test('every aircraft and appearance combination has one fixed catalog price', () => {
  assert.equal(cosmeticCatalog.filter(item => !item.retired).length, 9);
  const catalog = publicStoreCatalog();
  assert.deepEqual(catalog.filter(item => item.kind === 'aircraft').map(item => [item.id, item.credits, item.tokens]),
    [['trainer', undefined, undefined], ['privateJet', 15_000, 600], ['fighter', undefined, 2_400]]);
  for (const item of cosmeticCatalog) {
    const offer = catalog.find(offer => offer.id === item.id);
    if (item.retired || item.aircraftRestriction === 'cargo') assert.equal(offer, undefined);
    else {
      assert.ok(offer);
      assert.deepEqual([offer.credits, offer.tokens], prices[item.id]);
    }
    if (item.retired) {
      assert.equal(cosmeticUnlockPrice(item), undefined);
      assert.equal(cosmeticUnlockPrice(item, 'SKY_TOKENS'), undefined);
      continue;
    }
    assert.deepEqual([cosmeticUnlockPrice(item), cosmeticUnlockPrice(item, 'SKY_TOKENS')], prices[item.id]);
  }
});

test('existing Firehawk paint alone never grants a trial pilot permanent ownership or a second charge', () => {
  const { store, database, path, wallet, cleanup } = fixture();
  try {
    const other = new PlayerProfileStore(path);
    for (const route of ['aircraft', 'paint']) {
      const id = 'returning-' + route;
      store.getOrCreate(id, 'Pilot');
      database.prepare('INSERT INTO pilot_cosmetics VALUES(?,?,?)').run(id, 'firehawk-stealth-gray', 1);
      wallet.credit({ pilotId: id, currency: 'SKY_TOKENS', amount: 4_800, reason: 'ADMIN_ADJUSTMENT' });
      assert.equal(store.walletBalances(id)?.skyTokens, 4_800);
      store.requestFighterTrial(id);
      store.activateFighterTrial(id, 1000);
      assert.equal(other.equipCosmetic(id, 'firehawk-stealth-gray').ok, false);
      const aircraft = () => store.purchaseAircraftWithSkyTokens(id, 'fighter');
      const paint = () => other.purchaseCosmetic(id, 'firehawk-stealth-gray', 'SKY_TOKENS');
      const [buy, retry] = route === 'aircraft' ? [aircraft, paint] : [paint, aircraft];
      assert.equal(buy().ok, true);
      assert.equal(retry().ok, false);
      const reopened = new PlayerProfileStore(path);
      const profile = reopened.consumeExpiredFighterTrial(id, 400_000)!;
      assert.equal(profile.fighterTrial.status, 'consumed');
      assert.ok(profile.unlockedAircraft.includes('fighter'));
      assert.equal(profile.cosmetics.equipped['livery:fighter'], 'firehawk-stealth-gray');
      assert.deepEqual(reopened.walletBalances(id), { credits: 0, skyTokens: 2_400 });
      const debits = database.prepare(`SELECT t.currency, t.amount, t.balance_after FROM wallet_transactions t
        JOIN wallet_idempotency_receipts r ON r.transaction_id=t.transaction_id
        WHERE t.pilot_id=? AND t.direction='DEBIT'`).all(id);
      assert.deepEqual(debits.map(row => [row.currency, row.amount, row.balance_after]), [['SKY_TOKENS', 2_400, 2_400]]);
    }
  } finally { cleanup(); }
});

for (const id of ['nightowl-sunset-red', nightowlChampagneLuxuryId]) {
  test(`Nightowl unlocks atomically with ${id} in either currency`, () => {
    const { store, database, wallet, path, cleanup } = fixture();
    try {
      const type = 'privateJet';
      assert.match(store.purchaseAircraft('pilot', type).reason ?? '', /CHOOSE AN APPEARANCE/);
      assert.match(store.purchaseAircraftWithSkyTokens('pilot', type).reason ?? '', /CHOOSE AN APPEARANCE/);
      for (const currency of ['CREDITS', 'SKY_TOKENS'] as const) {
        const pilotId = `${id}-${currency}`;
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
    } finally { cleanup(); }
  });
}

test('Champagne Luxury preserves Sunset Red ownership and persists independently across equips', () => {
  const { store, path, cleanup } = fixture();
  try {
    const pilot = 'nightowl-pilot';
    const sunset = 'nightowl-sunset-red';
    store.getOrCreate(pilot, 'Pilot');
    store.awardServerReward(pilot, 30_000, undefined, 'ADMIN_ADJUSTMENT');
    assert.equal(store.purchaseCosmetic(pilot, sunset).ok, true);
    assert.equal(store.equipCosmetic(pilot, nightowlChampagneLuxuryId).ok, false);
    const bought = store.purchaseCosmetic(pilot, nightowlChampagneLuxuryId);
    assert.equal(bought.ok, true);
    assert.equal(bought.profile?.credits, 0);
    assert.equal(bought.profile?.cosmetics.equipped['livery:privateJet'], nightowlChampagneLuxuryId);
    assert.equal(store.equipCosmetic(pilot, sunset).ok, true);
    const reopened = new PlayerProfileStore(path);
    assert.equal(reopened.getOrCreate(pilot, 'Pilot').cosmetics.equipped['livery:privateJet'], sunset);
    assert.equal(reopened.equipCosmetic(pilot, nightowlChampagneLuxuryId).ok, true);
    assert.equal(store.getOrCreate(pilot, 'Pilot').cosmetics.equipped['livery:privateJet'], nightowlChampagneLuxuryId);
  } finally { cleanup(); }
});

test('Royal Sky is free, cannot be purchased in either currency and has no wallet transaction', () => {
  const { store, database, wallet, cleanup } = fixture();
  try {
    const pilotId = 'starter';
    const offer = publicStoreCatalog().find(item => item.id === bluejayRoyalSkyId);
    assert.deepEqual(offer, { id: bluejayRoyalSkyId, kind: 'paint', free: true, included: false });
    const initial = store.getOrCreate(pilotId, 'Pilot');
    assert.deepEqual(initial.cosmetics, { ownedIds: [bluejayRoyalSkyId], equipped: { 'livery:trainer': bluejayRoyalSkyId } });
    for (const currency of ['CREDITS', 'SKY_TOKENS'] as const) {
      wallet.credit({ pilotId, currency, amount: 2_000, reason: 'ADMIN_ADJUSTMENT' });
      const before = store.walletBalances(pilotId);
      assert.equal(store.purchaseCosmetic(pilotId, bluejayRoyalSkyId, currency).reason, 'ALREADY OWNED');
      assert.deepEqual(store.walletBalances(pilotId), before);
    }
    assert.equal(database.prepare('SELECT 1 FROM wallet_transactions WHERE pilot_id=? AND reference_id=?')
      .get(pilotId, `cosmetic:${bluejayRoyalSkyId}`), undefined);
  } finally { cleanup(); }
});

test('returning pilots get Royal Sky without losing their equipped paint or changing their balance', () => {
  const { store, database, path, cleanup } = fixture();
  try {
    for (const pilotId of ['unpainted', 'custom']) {
      store.getOrCreate(pilotId, 'Pilot');
      if (pilotId === 'custom') {
        store.awardServerReward(pilotId, 1_500, undefined, 'ADMIN_ADJUSTMENT');
        assert.equal(store.purchaseCosmetic(pilotId, bluejayRoyalBlueGoldId).ok, true);
        assert.equal(store.equipCosmetic(pilotId, bluejayRoyalBlueGoldId).ok, true);
      }
      database.prepare('DELETE FROM pilot_equipped_cosmetics WHERE pilot_id=? AND cosmetic_id=?').run(pilotId, bluejayRoyalSkyId);
      database.prepare('DELETE FROM pilot_cosmetics WHERE pilot_id=? AND cosmetic_id=?').run(pilotId, bluejayRoyalSkyId);
      const before = store.walletBalances(pilotId);
      const reopened = new PlayerProfileStore(path);
      const profile = reopened.getOrCreate(pilotId, 'Pilot');
      assert.ok(profile.cosmetics.ownedIds.includes(bluejayRoyalSkyId));
      assert.equal(profile.cosmetics.equipped['livery:trainer'], pilotId === 'custom' ? bluejayRoyalBlueGoldId : bluejayRoyalSkyId);
      assert.equal(reopened.equipCosmetic(pilotId, bluejayRoyalSkyId).ok, true);
      assert.deepEqual(reopened.walletBalances(pilotId), before);
    }
  } finally { cleanup(); }
});

test('buying another appearance keeps its full listed price, even after reload', () => {
  const { store, database, path, cleanup } = fixture();
  try {
    const pilotId = 'multiple-paints';
    store.getOrCreate(pilotId, 'Pilot');
    store.awardServerReward(pilotId, 5_000, undefined, 'ADMIN_ADJUSTMENT');
    const before = store.walletBalances(pilotId)!.credits;
    const reopened = new PlayerProfileStore(path);
    assert.equal(reopened.purchaseCosmetic(pilotId, bluejayRoyalBlueGoldId).ok, true);
    assert.equal(reopened.walletBalances(pilotId)!.credits, before - 1_500);
    assert.equal(reopened.getOrCreate(pilotId, 'Pilot').cosmetics.equipped['livery:trainer'], bluejayRoyalSkyId);
    assert.equal((database.prepare('SELECT amount FROM wallet_transactions WHERE pilot_id=? AND reference_id=?').get(pilotId, `cosmetic:${bluejayRoyalBlueGoldId}`) as { amount: number }).amount, 1_500);
  } finally { cleanup(); }
});

test('one Firehawk unlock includes every Firehawk appearance', () => {
  const { store, wallet, path, cleanup } = fixture();
  try {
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
    assert.equal(midnightRoute.ok, false);
    assert.equal(store.walletBalances('firehawk-midnight')?.skyTokens, 2_400);
    assert.equal(store.getOrCreate('firehawk-midnight', 'Pilot').unlockedAircraft.includes('fighter'), false);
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

test('existing Firehawk entitlements retain historical Midnight Black ownership and equip Stealth Gray', () => {
  const { store, database, cleanup } = fixture();
  try {
    store.getOrCreate('legacy-firehawk', 'Pilot');
    const granted = store.grantAircraftEntitlements('legacy-firehawk', ['fighter']);
    assert.ok(granted);
    database.prepare("DELETE FROM pilot_cosmetics WHERE pilot_id=?").run('legacy-firehawk');
    database.prepare('INSERT INTO pilot_cosmetics VALUES(?,?,?)').run('legacy-firehawk', 'firehawk-midnight-black', Date.now());
    database.prepare('UPDATE pilot_equipped_cosmetics SET cosmetic_id=? WHERE pilot_id=? AND category=?')
      .run('firehawk-midnight-black', 'legacy-firehawk', 'livery:fighter');
    const restored = store.getOrCreate('legacy-firehawk', 'Pilot');
    assert.deepEqual(firehawkPaintIds.filter(id => restored.cosmetics.ownedIds.includes(id)), firehawkPaintIds);
    assert.ok(restored.cosmetics.ownedIds.includes('firehawk-midnight-black'));
    assert.equal(restored.cosmetics.equipped['livery:fighter'], 'firehawk-stealth-gray');
    assert.equal(store.equipCosmetic('legacy-firehawk', 'firehawk-midnight-black').ok, false);
    assert.equal(store.walletBalances('legacy-firehawk')?.skyTokens, 0);
  } finally { cleanup(); }
});

for (const [paint, name, alternate] of [
  [bluejayRoyalBlueGoldId, 'Royal Blue & Gold', bluejayCrimsonRedGoldId],
  [bluejayCrimsonRedGoldId, 'Crimson Red & Gold', bluejayRoyalBlueGoldId],
] as const) {
  test(`${name} charges the chosen currency once and requires explicit equip`, () => {
    const { store, database, wallet, path, cleanup } = fixture();
    try {
      const offer = publicStoreCatalog().find(item => item.id === paint);
      assert.equal(offer?.kind, 'paint');
      assert.equal(offer?.credits, 1_500);
      assert.equal(offer?.tokens, 125);
      for (const currency of ['CREDITS', 'SKY_TOKENS'] as const) {
        const pilotId = `${paint}-${currency}`;
        const initial = store.getOrCreate(pilotId, 'Pilot');
        assert.equal(initial.cosmetics.ownedIds.includes(paint), false);
        assert.equal(initial.cosmetics.equipped['livery:trainer'], bluejayRoyalSkyId);
        assert.equal(store.equipCosmetic(pilotId, paint).reason, 'COSMETIC NOT OWNED');
        assert.equal(store.purchaseCosmetic(pilotId, paint, currency).ok, false);
        assert.equal(wallet.credit({ pilotId, currency: 'CREDITS', amount: 5_000, reason: 'ADMIN_ADJUSTMENT' }).ok, true);
        assert.equal(wallet.credit({ pilotId, currency: 'SKY_TOKENS', amount: 300, reason: 'ADMIN_ADJUSTMENT' }).ok, true);
        const before = store.walletBalances(pilotId)!;
        const bought = store.purchaseCosmetic(pilotId, paint, currency);
        assert.equal(bought.purchased, true);
        assert.ok(bought.profile?.cosmetics.ownedIds.includes(paint));
        assert.equal(bought.profile.cosmetics.equipped['livery:trainer'], bluejayRoyalSkyId);
        assert.deepEqual(bought.profile.unlockedAircraft, initial.unlockedAircraft);
        const expectedCredits = before.credits - (currency === 'CREDITS' ? 1_500 : 0);
        const expectedTokens = before.skyTokens - (currency === 'SKY_TOKENS' ? 125 : 0);
        assert.deepEqual([bought.profile.credits, bought.profile.skyTokens], [expectedCredits, expectedTokens]);
        const reopened = new PlayerProfileStore(path);
        for (const retryCurrency of ['CREDITS', 'SKY_TOKENS'] as const) {
          assert.equal(reopened.purchaseCosmetic(pilotId, paint, retryCurrency).reason, 'ALREADY OWNED');
        }
        const ledger = database.prepare('SELECT currency, amount FROM wallet_transactions WHERE pilot_id=? AND reference_id=?')
          .all(pilotId, `cosmetic:${paint}`);
        assert.deepEqual(ledger.map(row => [row.currency, row.amount]), [[currency, currency === 'CREDITS' ? 1_500 : 125]]);
        for (const id of [paint, alternate, paint]) {
          if (id !== paint) assert.equal(reopened.purchaseCosmetic(pilotId, id, currency).purchased, true);
          assert.equal(reopened.equipCosmetic(pilotId, id).profile?.cosmetics.equipped['livery:trainer'], id);
        }
        const after = new PlayerProfileStore(path).getOrCreate(pilotId, 'Pilot');
        assert.equal(after.cosmetics.equipped['livery:trainer'], paint);
        assert.deepEqual([after.credits, after.skyTokens], [
          expectedCredits - (currency === 'CREDITS' ? 1_500 : 0),
          expectedTokens - (currency === 'SKY_TOKENS' ? 125 : 0),
        ]);
      }
    } finally { cleanup(); }
  });
}

test('removed Firehawk appearances revert to Stealth Gray and retain the aircraft entitlement', () => {
  const { store, database, path, cleanup } = fixture();
  try {
    for (const id of ['firehawk-neon-venom', 'firehawk-crimson-royale']) {
      store.getOrCreate(id, 'Pilot');
      store.grantAircraftEntitlements(id, ['fighter']);
      store.equipAircraft(id, 'fighter');
      database.prepare('INSERT INTO pilot_cosmetics VALUES(?,?,?)').run(id, id, 1);
      database.prepare('UPDATE pilot_equipped_cosmetics SET cosmetic_id=? WHERE pilot_id=? AND category=?').run(id, id, 'livery:fighter');
      const restored = new PlayerProfileStore(path).getOrCreate(id, 'Pilot');
      assert.equal(restored.selectedAircraft, 'fighter');
      assert.ok(restored.unlockedAircraft.includes('fighter'));
      assert.deepEqual(restored.cosmetics.ownedIds, [bluejayRoyalSkyId, 'firehawk-stealth-gray']);
      assert.equal(restored.cosmetics.equipped['livery:fighter'], 'firehawk-stealth-gray');
    }
  } finally { cleanup(); }
});

test('local QA seeds only the available Firehawk appearance', () => {
  const { path, cleanup } = fixture();
  try {
    const profile = new PlayerProfileStore(path, false, true).getOrCreate('local-qa-pilot', 'Pilot');
    assert.ok(profile.unlockedAircraft.includes('fighter'));
    assert.deepEqual(profile.cosmetics.ownedIds.filter(id => id.startsWith('firehawk-')), ['firehawk-stealth-gray']);
    assert.equal(profile.unlockedAircraft.includes('cargo'), false);
  } finally { cleanup(); }
});

test('invalid currency, insufficient balance, and failed entitlement write never debit', () => {
  const { store, database, wallet, cleanup } = fixture();
  try {
    store.getOrCreate('pilot', 'Pilot');
    assert.equal(store.purchaseCosmetic('pilot', 'nightowl-sunset-red', 'FORGED').ok, false);
    assert.equal(store.purchaseCosmetic('pilot', 'not-a-paint').ok, false);
    assert.equal(store.purchaseCosmetic('pilot', 'nightowl-sunset-red').ok, false);
    assert.equal(store.getOrCreate('pilot', 'Pilot').unlockedAircraft.includes('privateJet'), false);
    store.awardServerReward('pilot', 15_000, undefined, 'ADMIN_ADJUSTMENT');
    database.exec(`CREATE TRIGGER reject_combo BEFORE INSERT ON pilot_cosmetics
      WHEN NEW.cosmetic_id='nightowl-sunset-red' BEGIN SELECT RAISE(ABORT,'test rollback'); END;`);
    assert.throws(() => store.purchaseCosmetic('pilot', 'nightowl-sunset-red'), /test rollback/);
    assert.equal(store.walletBalances('pilot')!.credits, 15_000);
    assert.equal(store.getOrCreate('pilot', 'Pilot').unlockedAircraft.includes('privateJet'), false);
    assert.equal((database.prepare("SELECT COUNT(*) n FROM wallet_transactions WHERE reference_id='cosmetic:nightowl-sunset-red'").get() as { n: number }).n, 0);
    database.exec('DROP TRIGGER reject_combo');
    wallet.credit({ pilotId: 'pilot', currency: 'SKY_TOKENS', amount: 600, reason: 'ADMIN_ADJUSTMENT' });
    assert.equal(store.purchaseCosmetic('pilot', 'nightowl-sunset-red', 'SKY_TOKENS').ok, true);
    assert.equal(store.walletBalances('pilot')!.credits, 15_000);
  } finally { cleanup(); }
});

test('migration keeps historical aircraft ownership without granting a removed Nightowl paint', () => {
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
    assert.equal(migrated.cosmetics.ownedIds.includes('nightowl-forest'), false);
    assert.equal(migrated.cosmetics.equipped['livery:privateJet'], undefined);
    assert.equal(store.equipCosmetic('legacy', 'nightowl-forest').ok, false);
    assert.deepEqual(store.walletBalances('legacy'), before);
    new PlayerProfileStore(path);
    assert.equal((database.prepare("SELECT COUNT(*) n FROM pilot_cosmetics WHERE pilot_id='legacy' AND cosmetic_id IN ('mammoth-sand','nightowl-forest')").get() as { n: number }).n, 1);
    assert.equal(store.getOrCreate('new', 'Pilot').cosmetics.ownedIds.includes('mammoth-sand'), false);
    assert.equal(store.purchaseCosmetic('new', 'nightowl-forest').reason, 'COSMETIC UNAVAILABLE');
  } finally { cleanup(); }
});

test('a Nightowl owner without cosmetics can still equip and fly the aircraft', () => {
  const { store, database, cleanup } = fixture();
  try {
    store.getOrCreate('late-owner', 'Pilot');
    database.prepare("UPDATE player_profiles SET owned_aircraft='[\"trainer\",\"privateJet\"]', selected_aircraft='privateJet' WHERE pilot_id='late-owner'").run();
    const before = store.walletBalances('late-owner');
    const repaired = store.getOrCreate('late-owner', 'Pilot');
    assert.equal(repaired.selectedAircraft, 'privateJet');
    assert.equal(repaired.cosmetics.equipped['livery:privateJet'], undefined);
    assert.equal(repaired.unlockedAircraft.includes('privateJet'), true);
    assert.equal(store.equipAircraft('late-owner', 'privateJet')?.selectedAircraft, 'privateJet');
    assert.deepEqual(store.walletBalances('late-owner'), before);
    assert.equal(store.getOrCreate('late-owner', 'Pilot').cosmetics.equipped['livery:privateJet'], undefined);
  } finally { cleanup(); }
});
