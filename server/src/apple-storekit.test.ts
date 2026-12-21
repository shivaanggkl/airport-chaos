import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { skyTokenPacks, type SkyTokenPackId } from '../../shared/sky-token-economy.mjs';
import { NativePurchaseLedger, NativePurchaseVerifier } from './native-purchases.js';
import { PlayerProfileStore } from './player-profiles.js';
import { PilotSessionStore } from './session-auth.js';

const bundleId = 'com.vadensoftware.airportchaos';
const envelope = 'signed-fixture-'.repeat(12);

function fixture(path = ':memory:') {
  const profiles = new PlayerProfileStore(path);
  const db = profiles.purchaseDatabase;
  const env = { NODE_ENV: 'test' };
  const ledger = new NativePurchaseLedger(path, env, db);
  const verifier = new NativePurchaseVerifier(env);
  const pilotId = 'synthetic-pilot-a';
  const accountId = 'synthetic-account-a';
  profiles.getOrCreate(pilotId, 'Pilot A');
  profiles.getOrCreate('synthetic-pilot-b', 'Pilot B');
  new PilotSessionStore(path, db);
  db.exec(`INSERT INTO accounts VALUES('synthetic-account-a',1,1),('synthetic-account-b',1,1);
    INSERT INTO account_profile_links VALUES('synthetic-account-a','synthetic-pilot-a',1),('synthetic-account-b','synthetic-pilot-b',1);`);
  let note: Record<string, unknown>;
  let transaction: Record<string, unknown>;
  const app = { bundleId, receiptType: 'Sandbox', appTransactionId: 'offline-app-transaction' };
  // Replace only the provider's cryptographic boundary. Production verification
  // is never contacted, and the code under test must not bypass either layer.
  Object.assign(verifier, { appleEnvironment: 'Sandbox', appleVerifier: {
    verifyAndDecodeNotification: async (input: string) => { assert.equal(input, envelope); return note; },
    verifyAndDecodeTransaction: async (input: string) => { assert.equal(input, 'payment'); return transaction; },
    verifyAndDecodeAppTransaction: async (input: string) => { assert.equal(input, 'app'); return app; },
  } });
  function purchase(packId: SkyTokenPackId) {
    const context = profiles.createSkyTokenPurchaseContext(pilotId, accountId, 'apple', packId)!;
    const pack = skyTokenPacks[packId];
    const signed = { transactionId: 'transaction-' + pack.tokens, productId: context.productId, bundleId,
      appAccountToken: context.contextId.toUpperCase(), environment: 'Sandbox', type: 'Consumable', quantity: 1,
      inAppOwnershipType: 'PURCHASED', storefront: 'USA', currency: 'USD', price: pack.usdCents * 10, purchaseDate: Date.now() };
    const receipt = { pilotId, accountId, provider: 'apple' as const, transactionId: signed.transactionId, packId,
      productId: context.productId, environment: 'sandbox', accountBinding: context.contextId, purchasedAt: signed.purchaseDate };
    return { signed, receipt };
  }
  async function deliver(notificationUUID: string, notificationType: string, signedDate: number, data: Record<string, unknown>,
                         target = { ledger, profiles }) {
    transaction = data;
    note = { notificationUUID, notificationType, signedDate, data: { signedTransactionInfo: 'payment' } };
    const event = await verifier.decodeAppleNotification(envelope);
    assert.ok(event.tokenEvent);
    return target.ledger.settleAppleTokens(target.profiles, event.notificationId, event.tokenEvent);
  }
  async function withdraw(signedAppTransactionInfo?: string) {
    note = { notificationUUID: 'offline-withdrawal', notificationType: 'RESCIND_CONSENT', appData: { signedAppTransactionInfo } };
    const event = await verifier.decodeAppleNotification(envelope);
    assert.ok(event.withdrawalDigest);
    ledger.recordAppleWithdrawal(event.notificationId, event.withdrawalDigest);
  }
  const count = (sql: string) => Number(db.prepare('SELECT COUNT(*) AS n FROM ' + sql).get()!.n);
  const balance = () => profiles.walletBalances(pilotId)!.skyTokens;
  return { db, profiles, ledger, pilotId, purchase, deliver, withdraw, app, count, balance };
}

test('all four Apple packs settle once in either device/server order and stay bound to the original pilot', async () => {
  const f = fixture();
  const credits = f.profiles.walletBalances(f.pilotId)!.credits;
  let tokens = 0;
  let receipts = 0;
  for (const id of Object.keys(skyTokenPacks) as SkyTokenPackId[]) {
    const { signed, receipt } = f.purchase(id);
    if (receipts % 2) assert.equal(f.profiles.recordVerifiedSkyTokenPurchase(receipt).applied, true);
    await f.deliver(id, 'ONE_TIME_CHARGE', 1, signed);
    await f.deliver(id, 'ONE_TIME_CHARGE', 1, signed);
    await f.deliver(id + '-retry', 'ONE_TIME_CHARGE', 2, signed);
    assert.equal(f.profiles.recordVerifiedSkyTokenPurchase(receipt).applied, false);
    assert.throws(() => f.profiles.recordVerifiedSkyTokenPurchase({ ...receipt, environment: 'production' }), /MISMATCH/);
    assert.throws(() => f.profiles.recordVerifiedSkyTokenPurchase({ ...receipt,
      pilotId: 'synthetic-pilot-b', accountId: 'synthetic-account-b' }), /MISMATCH/);
    tokens += skyTokenPacks[id].tokens;
    receipts++;
    assert.equal(f.balance(), tokens);
    assert.equal(f.profiles.walletBalances(f.pilotId)!.credits, credits);
    assert.equal(f.profiles.walletBalances('synthetic-pilot-b')!.skyTokens, 0);
    assert.equal(f.count('sky_token_purchases'), receipts);
    assert.equal(f.count("wallet_transactions WHERE currency='SKY_TOKENS'"), receipts);
  }
  f.db.close();
});

test('an Ask to Buy approval after context expiry and restart credits only the original account once', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'airport-chaos-ask-to-buy-'));
  const path = join(dir, 'synthetic.sqlite');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const f = fixture(path);
  const { signed, receipt } = f.purchase('SKY_TOKENS_500');
  // Simulate a parent answering a day after the order. Pending requests
  // have no receipt, and their local checkout window has long since elapsed.
  f.db.prepare('UPDATE sky_token_purchase_contexts SET created_at=created_at-86400000, expires_at=expires_at-86400000 WHERE context_id=?')
    .run(receipt.accountBinding);
  assert.equal(f.balance(), 0);
  assert.equal(f.count('sky_token_purchases'), 0);
  f.db.close();

  const profiles = new PlayerProfileStore(path);
  const db = profiles.purchaseDatabase;
  try {
    const ledger = new NativePurchaseLedger(path, { NODE_ENV: 'test' }, db);
    assert.throws(() => profiles.recordVerifiedSkyTokenPurchase({ ...receipt,
      pilotId: 'synthetic-pilot-b', accountId: 'synthetic-account-b' }), /CONTEXT_INVALID/);
    assert.equal(profiles.walletBalances('synthetic-pilot-b')!.skyTokens, 0);
    assert.equal(profiles.walletBalances(f.pilotId)!.skyTokens, 0);
    await f.deliver('approved', 'ONE_TIME_CHARGE', Date.now(), signed, { ledger, profiles });
    assert.equal(profiles.recordVerifiedSkyTokenPurchase(receipt).applied, false);
    assert.equal(profiles.walletBalances(f.pilotId)!.skyTokens, 500);
    assert.equal(db.prepare('SELECT count(*) AS n FROM sky_token_purchases').get()!.n, 1);
    assert.equal(db.prepare("SELECT count(*) AS n FROM wallet_transactions WHERE currency='SKY_TOKENS'").get()!.n, 1);
    assert.equal(db.prepare('SELECT count(*) AS n FROM sky_token_purchase_contexts WHERE consumed_at IS NOT NULL').get()!.n, 1);
    const revoked = { ...signed, revocationDate: Date.now() };
    await f.deliver('revoke', 'REVOKE', revoked.revocationDate, revoked, { ledger, profiles });
    await f.deliver('revoke-retry', 'REVOKE', revoked.revocationDate, revoked, { ledger, profiles });
    assert.equal(profiles.walletBalances(f.pilotId)!.skyTokens, 0);
    assert.throws(() => profiles.recordVerifiedSkyTokenPurchase(receipt), /REFUNDED/);
    assert.equal(db.prepare("SELECT count(*) AS n FROM wallet_transactions WHERE currency='SKY_TOKENS'").get()!.n, 2);
  } finally {
    db.close();
  }
});

test('verified Apple partial refunds, reversals, repeat refunds and stale delivery never double-adjust', async () => {
  const f = fixture();
  const { signed, receipt } = f.purchase('SKY_TOKENS_500');
  const refund = { ...signed, revocationDate: 3, revocationPercentage: 25_000 };
  await f.deliver('refund-first', 'REFUND', 3, refund);
  await f.deliver('delayed', 'ONE_TIME_CHARGE', 1, signed);
  assert.equal(f.balance(), 375);
  await f.deliver('refund-full', 'REFUND', 4, { ...refund, revocationPercentage: 100_000 });
  assert.equal(f.balance(), 0);
  assert.throws(() => f.profiles.recordVerifiedSkyTokenPurchase(receipt), /REFUNDED/);
  const unrelated = f.profiles.createSkyTokenPurchaseContext('synthetic-pilot-b', 'synthetic-account-b', 'apple', 'SKY_TOKENS_500')!;
  await assert.rejects(f.deliver('bad-restoration', 'REFUND_REVERSED', 5,
    { ...signed, appAccountToken: unrelated.contextId }), /OWNER_MISMATCH/);
  assert.equal(f.balance(), 0);
  assert.equal(f.profiles.walletBalances('synthetic-pilot-b')!.skyTokens, 0);
  await f.deliver('reverse', 'REFUND_REVERSED', 5, signed);
  await f.deliver('stale', 'REFUND', 4, refund);
  await f.deliver('reverse-again', 'REFUND_REVERSED', 6, signed);
  assert.equal(f.balance(), 500);
  await f.deliver('refund-again', 'REFUND', 7, { ...signed, revocationDate: 7 });
  assert.equal(f.balance(), 0);
  assert.equal(f.count('sky_token_purchases'), 1);
  assert.equal(f.count("wallet_transactions WHERE currency='SKY_TOKENS'"), 4);
  f.db.close();
});

test('Apple reversals settle deficits and retain independently granted assets after spending', async () => {
  const f = fixture();
  const { signed } = f.purchase('SKY_TOKENS_2400');
  await f.deliver('charge', 'ONE_TIME_CHARGE', 1, signed);
  assert.ok(f.profiles.purchaseAircraftWithSkyTokens(f.pilotId, 'fighter').ok);
  await f.deliver('revoke', 'REFUND', 2, { ...signed, revocationDate: 2 });
  const profile = () => f.profiles.getOrCreate(f.pilotId, 'Pilot A');
  const deficit = () => f.db.prepare('SELECT sky_token_deficit AS d FROM player_profiles WHERE pilot_id=?').get(f.pilotId)!.d;
  assert.ok(profile().unlockedAircraft.includes('fighter'));
  assert.equal(f.balance(), 0);
  assert.equal(deficit(), 2400);
  await f.deliver('reverse', 'REFUND_REVERSED', 3, signed);
  assert.equal(deficit(), 0);
  assert.equal(f.balance(), 0);
  assert.ok(profile().unlockedAircraft.includes('fighter'));
  f.db.close();
});

test('mismatched proof, invalid refund and failed settlement preserve balances and allow legitimate retry', async () => {
  const f = fixture();
  const { signed } = f.purchase('SKY_TOKENS_100');
  await assert.rejects(f.deliver('a', 'ONE_TIME_CHARGE', 1, { ...signed, appAccountToken: undefined }), /BINDING/);
  await assert.rejects(f.deliver('b', 'ONE_TIME_CHARGE', 1, { ...signed, appAccountToken: 'unknown' }), /CONTEXT/);
  await assert.rejects(f.deliver('c', 'REFUND', 2, signed), /STATUS/);
  await assert.rejects(f.deliver('d', 'REFUND', 2, { ...signed, revocationDate: 2, revocationPercentage: 101_000 }), /INVALID/);
  await assert.rejects(f.deliver('e', 'UNKNOWN', 3, signed), /UNSUPPORTED/);
  f.db.exec("CREATE TEMP TRIGGER interrupt BEFORE INSERT ON sky_token_purchases BEGIN SELECT RAISE(ABORT,'interrupted'); END");
  await assert.rejects(f.deliver('interrupted', 'ONE_TIME_CHARGE', 1, signed), /interrupted/);
  assert.equal(f.balance(), 0);
  assert.equal(f.count('sky_token_purchases'), 0);
  assert.equal(f.count('firehawk_purchase_notifications'), 0);
  f.db.exec('DROP TRIGGER interrupt');
  await f.deliver('interrupted', 'ONE_TIME_CHARGE', 1, signed);
  assert.equal(f.balance(), 100);
  assert.equal(f.count('sky_token_purchases'), 1);
  f.db.close();
});

test('Apple withdrawal requires both signed envelopes and retains only the scoped withdrawal digest', async () => {
  const f = fixture();
  const digest = createHash('sha256').update('airport-chaos:consent:' + f.app.appTransactionId).digest('hex');
  await assert.rejects(f.withdraw(), /WITHDRAWAL_INVALID/);
  f.app.receiptType = 'Production';
  await assert.rejects(f.withdraw('app'), /WITHDRAWAL_INVALID/);
  f.app.receiptType = 'Sandbox';
  await assert.rejects(f.withdraw('wrong'));
  assert.equal(f.ledger.appleConsentWithdrawn(digest), false);
  await f.withdraw('app');
  await f.withdraw('app');
  const restarted = new NativePurchaseLedger(':memory:', { NODE_ENV: 'test' }, f.db);
  assert.equal(restarted.appleConsentWithdrawn(digest), true);
  assert.equal(restarted.appleConsentWithdrawn('0'.repeat(64)), false);
  assert.equal(f.count('firehawk_purchase_notifications'), 2);
  assert.equal(f.count("firehawk_purchase_notifications WHERE notification_id LIKE '%offline-app-transaction%'"), 0);
  assert.equal(f.count('sky_token_purchases'), 0);
  f.db.close();
});
