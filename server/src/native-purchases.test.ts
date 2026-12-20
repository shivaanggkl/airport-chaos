import assert from 'node:assert/strict';
import { generateKeyPairSync, X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { rootCertificates } from 'node:tls';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { PRODUCTION_BACKEND_ORIGIN, STAGING_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';
import { skyTokenPacks } from '../../shared/sky-token-economy.mjs';
import { NativePurchaseLedger, NativePurchaseVerifier, googleNotificationToken, googleSkyTokenNotification, googlePurchaseStatus, type VerifiedNativePurchase } from './native-purchases.js';
import { PlayerProfileStore } from './player-profiles.js';

function databasePath(): string {
  return join(mkdtempSync(join(tmpdir(), 'airport-chaos-native-purchase-')), 'profiles.sqlite');
}

test('native checkout requires explicit production switches, while recovery stays environment-bound', async () => {
  // Offline fixtures only. No store calls, signing files or real credentials.
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const production = {
    NODE_ENV: 'production', AIRPORT_CHAOS_WEB_ORIGIN: PRODUCTION_BACKEND_ORIGIN,
    AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED: 'true', AIRPORT_CHAOS_SKY_TOKEN_IOS_ENABLED: 'true',
    AIRPORT_CHAOS_SKY_TOKEN_ANDROID_ENABLED: 'true', AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT: 'production',
    AIRPORT_CHAOS_APPLE_IAP_APP_APPLE_ID: '123456789',
    AIRPORT_CHAOS_APPLE_IAP_ROOT_CERTIFICATES_BASE64: new X509Certificate(rootCertificates[0]!).raw.toString('base64'),
    AIRPORT_CHAOS_GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: JSON.stringify({ type: 'service_account',
      client_email: 'publisher@offline.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
    AIRPORT_CHAOS_GOOGLE_PLAY_PUBSUB_SERVICE_ACCOUNT: 'push@offline.iam.gserviceaccount.com',
    AIRPORT_CHAOS_GOOGLE_PLAY_PUBSUB_AUDIENCE: `${PRODUCTION_BACKEND_ORIGIN}/api/store/google/notifications`,
  };
  const staging = {
    ...production, RENDER: 'true', RENDER_SERVICE_ID: 'srv-db246fflot8c73dp2p40', RENDER_GIT_BRANCH: 'staging',
    AIRPORT_CHAOS_WEB_ORIGIN: STAGING_BACKEND_ORIGIN, AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT: 'sandbox',
    AIRPORT_CHAOS_GOOGLE_PLAY_PUBSUB_AUDIENCE: `${STAGING_BACKEND_ORIGIN}/api/store/google/notifications`,
  };
  const live = new NativePurchaseVerifier(production);
  assert.equal(live.skyTokenCheckoutEnabled('apple'), true);
  assert.equal(live.skyTokenCheckoutEnabled('google'), true);
  const off = new NativePurchaseVerifier({ ...production, AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED: undefined });
  const sandbox = new NativePurchaseVerifier(staging);
  for (const verifier of [off, sandbox]) {
    assert.equal(verifier.skyTokenCheckoutEnabled('apple'), false);
    assert.equal(verifier.skyTokenCheckoutEnabled('google'), false);
    assert.equal(verifier.appleEnabled, true);
    assert.equal(verifier.googleRefundNotificationsEnabled, true);
  }
  const iosOnly = { ...production, AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED: 'false',
    AIRPORT_CHAOS_SKY_TOKEN_LIVE_ENABLED: 'false', AIRPORT_CHAOS_SKY_TOKEN_IOS_INDEPENDENT: 'true' };
  assert.equal(new NativePurchaseVerifier(iosOnly).skyTokenCheckoutEnabled('apple'), true);
  assert.equal(new NativePurchaseVerifier(iosOnly).skyTokenCheckoutEnabled('google'), false);
  for (const overrides of [{ AIRPORT_CHAOS_SKY_TOKEN_IOS_INDEPENDENT: undefined }, { AIRPORT_CHAOS_SKY_TOKEN_IOS_ENABLED: 'false' },
    { AIRPORT_CHAOS_SKY_TOKEN_LIVE_ENABLED: 'true' }, { AIRPORT_CHAOS_SKY_TOKEN_IOS_SANDBOX_ENABLED: 'true' },
    { AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT: 'sandbox' }]) {
    assert.equal(new NativePurchaseVerifier({ ...iosOnly, ...overrides }).skyTokenCheckoutEnabled('apple'), false);
  }
  const sandboxOnly = { ...staging, AIRPORT_CHAOS_SKY_TOKEN_IOS_ENABLED: 'false', AIRPORT_CHAOS_SKY_TOKEN_IOS_SANDBOX_ENABLED: 'true' };
  assert.equal(new NativePurchaseVerifier(sandboxOnly).skyTokenCheckoutEnabled('apple'), true);
  assert.equal(new NativePurchaseVerifier({ ...sandboxOnly, AIRPORT_CHAOS_SKY_TOKEN_IOS_ENABLED: 'true' }).skyTokenCheckoutEnabled('apple'), false);
  assert.equal(new NativePurchaseVerifier({ ...sandboxOnly, AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT: 'production' }).skyTokenCheckoutEnabled('apple'), false);
  assert.equal(new NativePurchaseVerifier({ ...production, AIRPORT_CHAOS_SKY_TOKEN_IOS_ENABLED: 'false' }).skyTokenCheckoutEnabled('apple'), false);
  assert.equal(new NativePurchaseVerifier({ ...production, AIRPORT_CHAOS_SKY_TOKEN_ANDROID_ENABLED: 'false' }).skyTokenCheckoutEnabled('google'), false);
  assert.equal(new NativePurchaseVerifier({ ...production, AIRPORT_CHAOS_APPLE_IAP_APP_APPLE_ID: undefined }).appleEnabled, false);
  assert.equal(new NativePurchaseVerifier({ ...production, AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT: 'sandbox' }).appleEnabled, false);
  assert.equal(new NativePurchaseVerifier({ ...staging, AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT: 'production' }).appleEnabled, false);
  assert.equal(new NativePurchaseVerifier({ ...production, AIRPORT_CHAOS_GOOGLE_PLAY_PUBSUB_AUDIENCE:
    staging.AIRPORT_CHAOS_GOOGLE_PLAY_PUBSUB_AUDIENCE }).skyTokenCheckoutEnabled('google'), false);
  assert.equal(new NativePurchaseVerifier({ ...production, AIRPORT_CHAOS_GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: '{}' }).googleEnabled, false);
  assert.equal(new NativePurchaseVerifier({ ...production, NODE_ENV: undefined }).googleEnabled, false);

  const pack = skyTokenPacks.SKY_TOKENS_100.googleProductId;
  for (const [verifier, expected] of [[off, 'production'], [sandbox, 'sandbox']] as const) {
    let purchaseType: number | undefined = expected === 'sandbox' ? 0 : undefined;
    Object.assign(verifier, { googlePurchase: async (_token: string, productId = firehawkProduct.googleProductId) =>
      ({ productId, purchaseType, purchaseState: 0, consumptionState: 0, orderId: 'offline-order', purchaseTimeMillis: '1000' }) });
    assert.equal((await verifier.verifySkyTokenGoogle('offline-token', pack)).environment, expected);
    assert.equal((await verifier.verifyGoogle('offline-token')).environment, expected);
    purchaseType = expected === 'sandbox' ? undefined : 0;
    await assert.rejects(verifier.verifySkyTokenGoogle('offline-token', pack), /ENVIRONMENT_INVALID/);
    await assert.rejects(verifier.verifyGoogle('offline-token'), /ENVIRONMENT_INVALID/);
    purchaseType = 99;
    await assert.rejects(verifier.verifySkyTokenGoogle('offline-token', pack), /ENVIRONMENT_INVALID/);
  }
});

function applePurchase(contextId: string, transactionId = '2000000123456789'): VerifiedNativePurchase {
  return {
    provider: 'apple',
    providerTransactionId: transactionId,
    providerOriginalId: '2000000123456700',
    productId: firehawkProduct.appleProductId,
    environment: 'sandbox',
    purchasedAt: 1_800_000_000_000,
    amountCents: firehawkProduct.amountCents,
    currency: firehawkProduct.currency,
    accountBinding: contextId,
    active: true,
  };
}

function googlePurchase(storeAccountId: string, transactionId = 'purchase-token-digest-0001'): VerifiedNativePurchase {
  return {
    provider: 'google',
    providerTransactionId: transactionId,
    providerOriginalId: 'GPA.1234-5678-9012-34567',
    productId: firehawkProduct.googleProductId,
    environment: 'sandbox',
    purchasedAt: 1_800_000_000_000,
    accountBinding: storeAccountId,
    active: true,
    acknowledged: false,
  };
}

test('Firehawk uses exact $24 shared product configuration on every storefront', () => {
  assert.deepEqual(firehawkProduct, {
    productId: 'firehawk',
    appleProductId: 'com.vadensoftware.airportchaos.firehawk',
    googleProductId: 'firehawk',
    displayPrice: '$24.00',
    amountCents: 2400,
    currency: 'usd',
    entitlement: 'REDSPEAR_FIGHTER_PREMIUM',
  });
});

test('native purchase contexts require an account and bind Apple proof to account and pilot', () => {
  const ledger = new NativePurchaseLedger(databasePath(), { NODE_ENV: 'test' });
  assert.equal(ledger.createContext({ pilotId: 'guest-pilot' }, 'apple'), undefined);
  const identity = { accountId: 'account-a', pilotId: 'pilot-a' };
  const context = ledger.createContext(identity, 'apple', 1_000)!;
  assert.equal(context.productId, firehawkProduct.appleProductId);

  const wrongAccount = ledger.recordVerified({ accountId: 'account-b', pilotId: 'pilot-b' }, context.contextId, applePurchase(context.contextId), 2_000);
  assert.deepEqual(wrongAccount, { ok: false, reason: 'INVALID_CONTEXT' });
  const granted = ledger.recordVerified(identity, context.contextId, applePurchase(context.contextId), 2_000);
  assert.equal(granted.ok, true);
  assert.equal(granted.duplicate, false);
  assert.match(granted.source ?? '', /^apple:/);
});

test('verified native transaction is idempotent for its owner and cannot be replayed by Account B', () => {
  const ledger = new NativePurchaseLedger(databasePath(), { NODE_ENV: 'test' });
  const accountA = { accountId: 'account-a', pilotId: 'pilot-a' };
  const context = ledger.createContext(accountA, 'apple')!;
  const purchase = applePurchase(context.contextId);
  assert.equal(ledger.recordVerified(accountA, context.contextId, purchase).ok, true);

  const repeat = ledger.recordVerified(accountA, 'expired-or-new-context', purchase);
  assert.equal(repeat.ok, true);
  assert.equal(repeat.duplicate, true);
  const accountB = ledger.recordVerified({ accountId: 'account-b', pilotId: 'pilot-b' }, 'anything', purchase);
  assert.deepEqual(accountB, { ok: false, reason: 'ACCOUNT_MISMATCH' });
});

test('restore is idempotent for a known owner and can recover only a purchase-bound transaction', () => {
  const ledger = new NativePurchaseLedger(databasePath(), { NODE_ENV: 'test' });
  const accountA = { accountId: 'account-a', pilotId: 'pilot-a' };
  const purchaseContext = ledger.createContext(accountA, 'apple', 'purchase')!;
  const purchase = applePurchase(purchaseContext.contextId);
  assert.equal(ledger.recordVerified(accountA, purchaseContext.contextId, purchase).ok, true);
  const knownRestore = ledger.createContext(accountA, 'apple', 'restore')!;
  assert.deepEqual(ledger.recordVerified(accountA, knownRestore.contextId, purchase), {
    ok: true, pilotId: accountA.pilotId, source: ledger.activeNativeSourcesForPilot(accountA.pilotId)[0], duplicate: true,
  });

  const recoverablePurchaseContext = ledger.createContext(accountA, 'apple', 'purchase')!;
  const restoreContext = ledger.createContext(accountA, 'apple', 'restore')!;
  const recoverablePurchase = { ...applePurchase(recoverablePurchaseContext.contextId, '2000000123456798'), providerOriginalId: '2000000123456798' };
  assert.equal(ledger.recordVerified(accountA, restoreContext.contextId, recoverablePurchase).ok, true);

  const restoreOnlyContext = ledger.createContext(accountA, 'apple', 'restore')!;
  assert.deepEqual(ledger.recordVerified(accountA, restoreOnlyContext.contextId, applePurchase(restoreOnlyContext.contextId, '2000000123456799')),
    { ok: false, reason: 'INVALID_CONTEXT' });
});

test('StoreKit original transaction binds recovery, early revocations and later refunds across transaction IDs', () => {
  const identity = { accountId: 'account-a', pilotId: 'pilot-a' };
  const ledger = new NativePurchaseLedger(databasePath(), { NODE_ENV: 'test' });
  const original = ledger.createContext(identity, 'apple')!;
  const purchase = applePurchase(original.contextId);
  const grant = ledger.recordVerified(identity, original.contextId, purchase);
  assert.ok(grant.ok);
  const recovery = ledger.createContext(identity, 'apple', 'restore')!;
  const proof = { ...purchase, providerTransactionId: 'apple-restore' };
  assert.equal(ledger.recordVerified(identity, recovery.contextId, proof).duplicate, true);
  assert.equal(ledger.activeEntitlementOwners().length, 1);
  assert.equal(ledger.revoke('apple', proof.providerTransactionId, Date.now(), proof.providerOriginalId)?.pilotId, identity.pilotId);
  assert.equal(ledger.recordVerified(identity, recovery.contextId, purchase).reason, 'PURCHASE_INACTIVE');
  assert.deepEqual(ledger.activeEntitlementOwners(), []);
  const early = ledger.createContext(identity, 'apple')!;
  ledger.revoke('apple', 'early-refund', Date.now(), 'original-early');
  assert.equal(ledger.recordVerified(identity, early.contextId, { ...applePurchase(early.contextId, 'another-id'),
    providerOriginalId: 'original-early' }).reason, 'PURCHASE_INACTIVE');
});

test('StoreKit Token proofs require verification, exact application, product, environment and quantity', async () => {
  const verifier = new NativePurchaseVerifier({ NODE_ENV: 'test' });
  const signed = 'x'.repeat(150);
  await assert.rejects(verifier.verifySkyTokenApple(signed), /UNAVAILABLE/);
  const transaction = { transactionId: 'apple-verified', bundleId: 'com.vadensoftware.airportchaos', quantity: 1,
    productId: skyTokenPacks.SKY_TOKENS_100.appleProductId, environment: 'Sandbox', inAppOwnershipType: 'PURCHASED',
    type: 'Consumable', purchaseDate: Date.now(), storefront: 'USA', currency: 'USD', price: 1000 };
  let proof = { ...transaction };
  Object.assign(verifier, { appleEnvironment: 'Sandbox', appleVerifier: { verifyAndDecodeTransaction: async () => proof } });
  assert.equal((await verifier.verifySkyTokenApple(signed)).packId, 'SKY_TOKENS_100');
  for (const bad of [{ productId: 'other' }, { bundleId: 'wrong' }, { environment: 'Production' }, { quantity: 2 },
    { price: 500 }, { currency: 'EUR' }, { price: undefined }, { currency: undefined }, { revocationPercentage: 10 }]) {
    proof = { ...transaction, ...bad };
    await assert.rejects(verifier.verifySkyTokenApple(signed), /APPLE_TOKEN/);
  }
  proof = { ...transaction, currency: 'EUR', storefront: 'FRA', price: 1190 };
  assert.equal((await verifier.verifySkyTokenApple(signed)).amountCents, 119);
  Object.assign(proof, { revocationDate: Date.now() });
  assert.equal((await verifier.verifySkyTokenApple(signed)).active, false);
});

test('inactive, wrong-product, expired, and already-consumed purchase contexts do not grant', () => {
  const ledger = new NativePurchaseLedger(databasePath(), { NODE_ENV: 'test' });
  const identity = { accountId: 'account-a', pilotId: 'pilot-a' };
  const inactiveContext = ledger.createContext(identity, 'apple')!;
  assert.deepEqual(ledger.recordVerified(identity, inactiveContext.contextId, { ...applePurchase(inactiveContext.contextId), active: false }),
    { ok: false, reason: 'PURCHASE_INACTIVE' });
  const productContext = ledger.createContext(identity, 'apple')!;
  assert.deepEqual(ledger.recordVerified(identity, productContext.contextId, { ...applePurchase(productContext.contextId), productId: 'fake-product' }),
    { ok: false, reason: 'INVALID_CONTEXT' });
  const expiredContext = ledger.createContext(identity, 'apple', 1_000)!;
  assert.deepEqual(ledger.recordVerified(identity, expiredContext.contextId, applePurchase(expiredContext.contextId), 31 * 60_000),
    { ok: false, reason: 'INVALID_CONTEXT' });

  const consumedContext = ledger.createContext(identity, 'apple')!;
  assert.equal(ledger.recordVerified(identity, consumedContext.contextId, applePurchase(consumedContext.contextId, '2000000123456790')).ok, true);
  assert.deepEqual(ledger.recordVerified(identity, consumedContext.contextId, applePurchase(consumedContext.contextId, '2000000123456791')),
    { ok: false, reason: 'INVALID_CONTEXT' });
});

test('a verified Firehawk revocation before the first grant survives restart and stays provider scoped', () => {
  const path = databasePath();
  const ledger = new NativePurchaseLedger(path, { NODE_ENV: 'test' });
  const identity = { accountId: 'account-a', pilotId: 'pilot-a' };
  const context = ledger.createContext(identity, 'apple')!;
  const purchase = applePurchase(context.contextId);
  assert.equal(ledger.revoke('apple', purchase.providerTransactionId), undefined);
  const reopened = new NativePurchaseLedger(path, { NODE_ENV: 'test' });
  assert.deepEqual(reopened.recordVerified(identity, context.contextId, purchase), { ok: false, reason: 'PURCHASE_INACTIVE' });
  assert.deepEqual(reopened.activeNativeSourcesForPilot(identity.pilotId), []);
  const google = reopened.createContext(identity, 'google')!;
  assert.equal(reopened.recordVerified(identity, google.contextId, googlePurchase(google.storeAccountId, purchase.providerTransactionId)).ok, true);
});

test('native reconciliation isolates old sandbox grants without deleting them or requiring checkout', () => {
  const path = databasePath();
  const sandbox = new NativePurchaseLedger(path, { NODE_ENV: 'test' });
  const production = new NativePurchaseLedger(path, { NODE_ENV: 'production', AIRPORT_CHAOS_WEB_ORIGIN: PRODUCTION_BACKEND_ORIGIN });
  const unknown = new NativePurchaseLedger(path, {});
  const identity = { accountId: 'account-a', pilotId: 'pilot-a' };
  const context = sandbox.createContext(identity, 'apple')!;
  const purchase = applePurchase(context.contextId);
  const source = sandbox.recordVerified(identity, context.contextId, purchase).source!;
  assert.ok(source);
  for (const ledger of [production, unknown]) {
    assert.deepEqual(ledger.activeEntitlementOwners(), []);
    assert.deepEqual(ledger.activeNativeSourcesForPilot(identity.pilotId), []);
    assert.equal(ledger.hasActiveSource(identity.pilotId, source), false);
    assert.equal(ledger.recordVerified(identity, context.contextId, purchase).ok, false);
    assert.equal(ledger.revoke('apple', purchase.providerTransactionId), undefined);
  }
  const paid = production.createContext(identity, 'google')!;
  const grant = production.recordVerified(identity, paid.contextId, { ...googlePurchase(paid.storeAccountId), environment: 'production' });
  assert.ok(grant.source);
  assert.deepEqual(production.activeEntitlementOwners().map(owner => ({ ...owner })), [{ pilotId: identity.pilotId, source: grant.source }]);
  assert.deepEqual(production.activeNativeSourcesForPilot(identity.pilotId), [grant.source]);
  assert.equal(production.hasActiveSource(identity.pilotId, grant.source), true);
  assert.deepEqual(sandbox.activeNativeSourcesForPilot(identity.pilotId), [source]);
  assert.deepEqual(unknown.activeEntitlementOwners(), []);
});

test('Google pending and unknown purchases remain ungranted without recording a cancellation', () => {
  for (const purchaseState of [2, 99, undefined]) {
    assert.deepEqual(googlePurchaseStatus({ purchaseState, refundableQuantity: 0 }), { active: false, revoked: false });
  }
  assert.deepEqual(googlePurchaseStatus({ purchaseState: 0, refundableQuantity: 1 }), { active: true, revoked: false });
  assert.deepEqual(googlePurchaseStatus({ purchaseState: 0, refundableQuantity: 0 }), { active: false, revoked: true });
  assert.deepEqual(googlePurchaseStatus({ purchaseState: 1 }), { active: false, revoked: true });
});

test('Google purchase uses obfuscated account binding and revocation removes only its source', () => {
  const path = databasePath();
  const ledger = new NativePurchaseLedger(path, { NODE_ENV: 'test' });
  const profiles = new PlayerProfileStore(path);
  const identity = { accountId: 'account-a', pilotId: 'pilot-a' };
  profiles.getOrCreate(identity.pilotId, 'Pilot A');
  profiles.getOrCreate('pilot-b', 'Pilot B');
  const context = ledger.createContext(identity, 'google')!;
  const grant = ledger.recordVerified(identity, context.contextId, googlePurchase(context.storeAccountId));
  assert.equal(grant.ok, true);
  const owned = profiles.grantAircraftEntitlements(identity.pilotId, ['fighter'], grant.source!);
  assert.equal(owned?.aircraftEntitlements.includes(firehawkProduct.entitlement), true);
  assert.equal(profiles.getOrCreate('pilot-b', 'Pilot B').aircraftEntitlements.includes(firehawkProduct.entitlement), false);

  const revoked = ledger.revoke('google', 'purchase-token-digest-0001');
  assert.deepEqual(revoked, { pilotId: identity.pilotId, source: grant.source });
  const removed = profiles.revokeAircraftEntitlementSource(identity.pilotId, 'fighter', revoked!.source);
  assert.equal(removed?.aircraftEntitlements.includes(firehawkProduct.entitlement), false);
  assert.equal(ledger.revoke('google', 'purchase-token-digest-0001'), undefined);
});

test('Firehawk receipt, purchase context and entitlement roll back together on a failed grant or revocation', () => {
  const path = databasePath();
  const profiles = new PlayerProfileStore(path);
  const db = profiles.purchaseDatabase;
  const ledger = new NativePurchaseLedger(path, { NODE_ENV: 'test' }, db);
  const identity = { accountId: 'account-a', pilotId: 'pilot-a' };
  profiles.getOrCreate(identity.pilotId, 'Pilot A');
  const context = ledger.createContext(identity, 'google')!;
  const purchase = googlePurchase(context.storeAccountId);
  const grant = () => profiles.purchaseTransaction(() => {
    const result = ledger.recordVerified(identity, context.contextId, purchase);
    assert.ok(result.ok && result.source);
    return profiles.grantAircraftEntitlements(identity.pilotId, ['fighter'], result.source);
  });
  db.exec("CREATE TEMP TRIGGER reject_grant BEFORE INSERT ON aircraft_entitlement_sources BEGIN SELECT RAISE(ABORT,'grant interrupted'); END");
  assert.throws(grant, /grant interrupted/);
  assert.equal(db.prepare('SELECT consumed_at FROM firehawk_purchase_contexts').get()?.consumed_at, null);
  assert.deepEqual(ledger.activeNativeSourcesForPilot(identity.pilotId), []);
  db.exec('DROP TRIGGER reject_grant');
  assert.ok(grant()?.unlockedAircraft.includes('fighter'));
  assert.ok(grant()?.unlockedAircraft.includes('fighter'));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM firehawk_purchase_ledger').get()?.n, 1);
  assert.throws(() => profiles.purchaseTransaction(() => {
    const revoked = ledger.revoke('google', purchase.providerTransactionId)!;
    profiles.revokeAircraftEntitlementSource(revoked.pilotId, 'fighter', revoked.source);
    throw new Error('interrupted revoke');
  }), /interrupted revoke/);
  assert.equal(ledger.activeNativeSourcesForPilot(identity.pilotId).length, 1);
  assert.ok(new PlayerProfileStore(path).getOrCreate(identity.pilotId, 'Pilot A').unlockedAircraft.includes('fighter'));
});

test('existing Stripe and legacy entitlement sources remain authoritative', () => {
  const path = databasePath();
  const profiles = new PlayerProfileStore(path);
  profiles.getOrCreate('legacy-owner', 'Legacy Owner');
  profiles.grantAircraftEntitlements('legacy-owner', ['fighter'], 'stripe:live');
  const ledger = new NativePurchaseLedger(path, { NODE_ENV: 'test' });
  ledger.recordStripePurchase({ transactionId: 'cs_test_24', originalId: 'pi_test_24', accountId: 'account-a', pilotId: 'pilot-a', mode: 'test' });
  assert.deepEqual(ledger.activeEntitlementOwners().find(row => row.pilotId === 'pilot-a')?.source, 'stripe:test');
  assert.equal(profiles.getOrCreate('legacy-owner', 'Legacy Owner').aircraftEntitlements.includes(firehawkProduct.entitlement), true);
});

test('store notifications are idempotent and Google Pub/Sub payload accepts only Firehawk', () => {
  const ledger = new NativePurchaseLedger(databasePath(), { NODE_ENV: 'test' });
  assert.equal(ledger.recordNotification('apple', 'notification-1'), true);
  assert.equal(ledger.recordNotification('apple', 'notification-1'), false);
  assert.equal(ledger.recordNotification('apple', ''), false);
  const body = (sku: string, packageName = 'com.vadensoftware.airportchaos') => ({ message: { data: Buffer.from(JSON.stringify({
    packageName, oneTimeProductNotification: { sku, purchaseToken: 'play-token-12345678901234567890' },
  })).toString('base64') } });
  assert.equal(googleNotificationToken(body('firehawk')), 'play-token-12345678901234567890');
  assert.equal(googleNotificationToken(body('other-product')), undefined);
  assert.equal(googleNotificationToken(body('firehawk', 'another.app')), undefined);
  const tokens = skyTokenPacks.SKY_TOKENS_100.googleProductId;
  assert.equal(googleSkyTokenNotification(body(tokens))?.productId, tokens);
  assert.equal(googleSkyTokenNotification(body(tokens, 'another.app')), undefined);
  assert.equal(googleNotificationToken({ message: { data: 'not-base64-json' } }), undefined);
});

test('native adapters keep proof server-bound and handle localized price, pending, restore, and StoreKit finish', () => {
  const root = join(import.meta.dirname, '../..');
  const client = readFileSync(join(root, 'client/src/native-purchases.ts'), 'utf8');
  const ios = readFileSync(join(root, 'native-auth/ios/Sources/NativeAuthPlugin/NativePurchasePlugin.swift'), 'utf8');
  const android = readFileSync(join(root, 'native-auth/android/src/main/java/com/vadensoftware/airportchaos/nativeauth/NativePurchasePlugin.java'), 'utf8');
  assert.match(client, /\/api\/firehawk\/native\/verify/);
  assert.match(client, /purchaseContext\('purchase', pilotId\)/);
  assert.match(client, /purchaseContext\('restore', pilotId\)/);
  assert.match(client, /headers\.set\('X-Expected-Pilot', pilotId\)/);
  assert.doesNotMatch(client, /localStorage|sessionStorage/);
  assert.match(ios, /Transaction\.currentEntitlements/);
  assert.match(ios, /AppStore\.sync\(\)/);
  assert.match(ios, /displayPrice/);
  assert.match(android, /Purchase\.PurchaseState\.PENDING/);
  assert.match(android, /queryPurchasesAsync/);
  assert.match(android, /getFormattedPrice/);
  assert.doesNotMatch(android, /acknowledgePurchase/);
});
