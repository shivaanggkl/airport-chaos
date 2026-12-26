import assert from 'node:assert/strict';
import { createHash, X509Certificate } from 'node:crypto';
import test from 'node:test';
import { rootCertificates } from 'node:tls';
import { PRODUCTION_BACKEND_ORIGIN, STAGING_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';
import { NativePurchaseLedger, NativePurchaseVerifier } from './native-purchases.js';
import { PlayerProfileStore } from './player-profiles.js';
import { PilotSessionStore } from './session-auth.js';

const bundleId = 'com.vadensoftware.airportchaos';
const signed = 'offline-app-proof-'.repeat(10);
// Offline public trust anchor to initialize the SDK. Mock only Apple's signed
// data boundary. No external account, purchase or certificate checks.
const staging = {
  NODE_ENV: 'production', RENDER: 'true', RENDER_SERVICE_ID: 'srv-db246fflot8c73dp2p40', RENDER_GIT_BRANCH: 'staging',
  AIRPORT_CHAOS_WEB_ORIGIN: STAGING_BACKEND_ORIGIN, AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT: 'sandbox',
  AIRPORT_CHAOS_APPLE_IAP_ROOT_CERTIFICATES_BASE64: new X509Certificate(rootCertificates[0]!).raw.toString('base64'),
};
const production = {
  NODE_ENV: 'production', AIRPORT_CHAOS_WEB_ORIGIN: PRODUCTION_BACKEND_ORIGIN,
  AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT: 'production', AIRPORT_CHAOS_APPLE_IAP_APP_APPLE_ID: '123456789',
  AIRPORT_CHAOS_APPLE_IAP_ROOT_CERTIFICATES_BASE64: staging.AIRPORT_CHAOS_APPLE_IAP_ROOT_CERTIFICATES_BASE64,
};

test('review preflight verifies the signed staging installation and its withdrawal digest only', async () => {
  const verifier = new NativePurchaseVerifier(staging);
  const app = { bundleId, receiptType: 'Sandbox', appTransactionId: 'synthetic-app-transaction' };
  const digest = createHash('sha256').update('airport-chaos:consent:' + app.appTransactionId).digest('hex');
  const db = new PlayerProfileStore(':memory:').purchaseDatabase;
  const ledger = new NativePurchaseLedger(':memory:', staging, db);
  Object.assign(verifier, { appleVerifier: { verifyAndDecodeAppTransaction: async (input: string) => {
    if (input !== signed) throw new Error('invalid signature');
    return app;
  } } });
  const permitted = async () => !ledger.appleConsentWithdrawn(await verifier.verifyAppleReview(signed, digest));
  assert.equal(await permitted(), true);
  ledger.recordAppleWithdrawal('synthetic-withdrawal', digest);
  assert.equal(await permitted(), false);
  await assert.rejects(verifier.verifyAppleReview(signed + 'x', digest), /invalid signature/);
  await assert.rejects(verifier.verifyAppleReview(signed, 'a'.repeat(64)), /REVIEW_INVALID/);
  await assert.rejects(verifier.verifyAppleReview('x'.repeat(32001), digest), /UNAVAILABLE/);
  await assert.rejects(verifier.verifyAppleReview({ environment: 'Sandbox' }, digest), /UNAVAILABLE/);
  app.receiptType = 'Production';
  await assert.rejects(permitted(), /REVIEW_INVALID/);
  app.receiptType = 'Sandbox';
  app.bundleId = 'wrong.app';
  await assert.rejects(permitted(), /REVIEW_INVALID/);
  for (const env of [production, { ...staging, RENDER_GIT_BRANCH: 'main' },
    { ...staging, AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT: 'production' },
    { NODE_ENV: 'test', AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT: 'sandbox',
      AIRPORT_CHAOS_APPLE_IAP_ROOT_CERTIFICATES_BASE64: staging.AIRPORT_CHAOS_APPLE_IAP_ROOT_CERTIFICATES_BASE64 }]) {
    await assert.rejects(new NativePurchaseVerifier(env).verifyAppleReview(signed, digest), /UNAVAILABLE/);
  }
  for (const table of ['player_profiles','sky_token_purchases','sky_token_purchase_contexts'])
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ' + table).get()!.n, 0);
  db.close();
});

test('even matching synthetic pilot names cannot bridge review and live wallets or receipt ledgers', async () => {
  const identity = { accountId: 'review-account', pilotId: 'review-pilot' };
  function store(env: NodeJS.ProcessEnv) {
    const profiles = new PlayerProfileStore(':memory:');
    const db = profiles.purchaseDatabase;
    const ledger = new NativePurchaseLedger(':memory:', env, db);
    new PilotSessionStore(':memory:', db);
    profiles.getOrCreate(identity.pilotId, 'Review');
    db.exec("INSERT INTO accounts VALUES('review-account',1,1); INSERT INTO account_profile_links VALUES('review-account','review-pilot',1);");
    const receipts = () => db.prepare('SELECT COUNT(*) AS n FROM sky_token_purchases').get()!.n;
    const balance = () => profiles.walletBalances(identity.pilotId)!;
    return { ledger, profiles, receipts, balance, db };
  }
  const review = store(staging), live = store(production);
  const before = live.balance(), opening = review.balance();
  const packId = 'SKY_TOKENS_100';
  const context = review.profiles.createSkyTokenPurchaseContext(identity.pilotId, identity.accountId, 'apple', packId)!;
  const purchase = { bundleId, environment: 'Sandbox', transactionId: 'offline-review-order', productId: context.productId,
    appAccountToken: context.contextId, type: 'Consumable', quantity: 1, inAppOwnershipType: 'PURCHASED',
    storefront: 'USA', currency: 'USD', price: 1000, purchaseDate: Date.now() };
  const verifier = (env: NodeJS.ProcessEnv) => Object.assign(new NativePurchaseVerifier(env),
    { appleVerifier: { verifyAndDecodeTransaction: async () => purchase } }) as NativePurchaseVerifier;
  const tx = await verifier(staging).verifySkyTokenApple(signed);
  await assert.rejects(verifier(production).verifySkyTokenApple(signed), /APPLE_TOKEN_PURCHASE_INVALID/);
  assert.throws(() => live.ledger.recordVerifiedTokens(live.profiles, identity, 'apple', '', tx), /SETTLEMENT_INVALID/);
  assert.throws(() => review.ledger.recordVerifiedTokens(live.profiles, identity, 'apple', '', tx), /SETTLEMENT_INVALID/);
  assert.throws(() => review.ledger.recordVerifiedTokens(review.profiles, { ...identity, accountId: 'other' }, 'apple', '', tx), /ACCOUNT_MISMATCH/);
  assert.throws(() => live.ledger.settleAppleTokens(live.profiles, 'notice',
    { type: 'ONE_TIME_CHARGE', signedAt: Date.now(), transaction: tx }), /SETTLEMENT_INVALID/);
  assert.deepEqual(review.balance(), opening);
  assert.equal(review.receipts(), 0);
  assert.equal(review.ledger.recordVerifiedTokens(review.profiles, identity, 'apple', context.contextId, tx).applied, true);
  assert.equal(review.ledger.recordVerifiedTokens(review.profiles, identity, 'apple', '', tx).applied, false);
  assert.deepEqual(review.balance(), { ...opening, skyTokens: opening.skyTokens + 100 });
  assert.equal(review.receipts(), 1);
  assert.deepEqual(live.balance(), before);
  assert.equal(live.receipts(), 0);
  live.db.close();
  review.db.close();
});
