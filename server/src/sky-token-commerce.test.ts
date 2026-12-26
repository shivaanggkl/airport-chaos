import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import Stripe from 'stripe';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { aircraftSkyTokenPrices, skyTokenPacks, type SkyTokenPackId } from '../../shared/sky-token-economy.mjs';
import { googleVoidedPurchaseNotification } from './native-purchases.js';
import { FirehawkPayments } from './firehawk-payments.js';
import { stagingWebOrigin } from './release-config.js';
import { PilotSessionStore } from './session-auth.js';
import { PlayerProfileStore } from './player-profiles.js';
import { SkyTokenPayments, productionWebOrigin, skyTokenStripeCatalog, skyTokenStripePrices } from './sky-token-payments.js';

function fixture(): { store: PlayerProfileStore; db: DatabaseSync; path: string; cleanup: () => void } {
  const directory = mkdtempSync(join(tmpdir(), 'airport-chaos-tokens-'));
  const path = join(directory, 'profiles.sqlite');
  const store = new PlayerProfileStore(path);
  store.getOrCreate('token-pilot', 'Token Pilot');
  store.getOrCreate('other-pilot', 'Other Pilot');
  const db = new DatabaseSync(path);
  new PilotSessionStore(path, db);
  db.exec(`INSERT INTO accounts VALUES('account-one',1,1),('account-two',1,1);
    INSERT INTO account_profile_links VALUES('account-one','token-pilot',1),('account-two','other-pilot',1);`);
  return { store, db, path, cleanup: () => { db.close(); rmSync(directory, { recursive: true, force: true }); } };
}

function stripePurchase(store: PlayerProfileStore, transactionId: string, packId: SkyTokenPackId, refunded = 0) {
  return store.recordVerifiedSkyTokenPurchase({ pilotId: 'token-pilot', accountId: 'account-one', provider: 'stripe',
    transactionId, packId, productId: `price_${packId}`, environment: 'test', amountCents: Number(packId.slice(11)),
    currency: 'usd', paymentIntentId: `pi_${transactionId}`, initialRefundedQuantity: refunded });
}

test('verified Token packs are durable, once-only wallet grants with a purchase record', () => {
  const { store, db, cleanup } = fixture();
  try {
    assert.equal(store.walletBalances('token-pilot')?.skyTokens, 0);
    const longReference = `cs_${'a'.repeat(260)}`;
    assert.equal(stripePurchase(store, longReference, 'SKY_TOKENS_500').profile.skyTokens, 500);
    assert.equal(stripePurchase(store, longReference, 'SKY_TOKENS_500').applied, false);
    assert.throws(() => store.recordVerifiedSkyTokenPurchase({ pilotId: 'other-pilot', accountId: 'account-two', provider: 'stripe',
      transactionId: longReference, packId: 'SKY_TOKENS_500', productId: 'price_other', environment: 'test' }), /ACCOUNT_MISMATCH/);
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM wallet_transactions WHERE reason='SKY_TOKEN_PURCHASE'").get() as { n: number }).n, 1);
    assert.equal((db.prepare("SELECT quantity FROM sky_token_purchases WHERE provider='stripe'").get() as { quantity: number }).quantity, 500);
  } finally { cleanup(); }
});

test('a payment cannot move between pilots or fund another checkout', () => {
  const { store, db, cleanup } = fixture();
  try {
    const purchase = { pilotId: 'token-pilot', accountId: 'account-two', provider: 'stripe' as const, transactionId: 'cs_wrong_owner',
      paymentIntentId: 'pi_one_charge', packId: 'SKY_TOKENS_100' as const, productId: 'price_100', amountCents: 100, currency: 'usd', environment: 'test' };
    assert.throws(() => store.recordVerifiedSkyTokenPurchase(purchase), /ACCOUNT_MISMATCH/);
    assert.equal(store.walletBalances('token-pilot')?.skyTokens, 0);
    purchase.accountId = 'account-one';
    assert.equal(store.recordVerifiedSkyTokenPurchase(purchase).profile.skyTokens, 100);
    assert.throws(() => store.recordVerifiedSkyTokenPurchase({ ...purchase, transactionId: 'cs_another_id' }), /PAYMENT_REUSED/);
    assert.equal(store.walletBalances('token-pilot')?.skyTokens, 100);
    assert.equal(store.walletBalances('other-pilot')?.skyTokens, 0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM sky_token_purchases').get()?.n, 1);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM wallet_transactions WHERE currency='SKY_TOKENS'").get()?.n, 1);
  } finally { cleanup(); }
});

test('approved packs and aircraft Token prices keep the exact 100-Token base unit', () => {
  assert.deepEqual(Object.values(skyTokenPacks).map(pack => [pack.tokens, pack.usdCents]),
    [[100, 100], [500, 500], [1200, 1200], [2400, 2400]]);
  assert.deepEqual(aircraftSkyTokenPrices, { cargo: 600, privateJet: 600, fighter: 2400 });
});

test('the server resolves all four approved Stripe Price IDs separately for test and live', () => {
  assert.deepEqual(skyTokenStripePrices('test'), {
    SKY_TOKENS_100: 'price_1UNLxIEggQDpuQ3Q4tKIr0wv',
    SKY_TOKENS_500: 'price_1UNLxQEggQDpuQ3Q9PvnSOnv',
    SKY_TOKENS_1200: 'price_1UNLxVEggQDpuQ3Q2hmcE6v1',
    SKY_TOKENS_2400: 'price_1UNLxaEggQDpuQ3Qn3wfuSgt',
  });
  assert.deepEqual(skyTokenStripePrices('live'), {
    SKY_TOKENS_100: 'price_1UNLiNEggQDpuQ3QXQdzfoWl',
    SKY_TOKENS_500: 'price_1UNLmSEggQDpuQ3QeGUVkzOY',
    SKY_TOKENS_1200: 'price_1UNLmXEggQDpuQ3QzLnds85A',
    SKY_TOKENS_2400: 'price_1UNLmcEggQDpuQ3QfPJ1cmta',
  });
  assert.equal(skyTokenStripePrices('test', { ...skyTokenStripeCatalog, SKY_TOKENS_500: undefined }), undefined);
});

function stripeEnvironment(mode: 'test' | 'live'): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'production',
    ...(mode === 'test' ? {
      RENDER: 'true', RENDER_SERVICE_ID: 'srv-db246fflot8c73dp2p40', RENDER_GIT_BRANCH: 'staging',
      AIRPORT_CHAOS_WEB_ORIGIN: stagingWebOrigin,
    } : { AIRPORT_CHAOS_WEB_ORIGIN: productionWebOrigin }),
    AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED: 'true',
    AIRPORT_CHAOS_SKY_TOKEN_LIVE_ENABLED: String(mode === 'live'),
    STRIPE_MODE: mode, STRIPE_SECRET_KEY: 'sk_' + mode + '_' + 'x'.repeat(32), STRIPE_WEBHOOK_SECRET: 'whsec_' + 'y'.repeat(32),
  };
}

test('checkout validates the provider Price and uses only the selected environment catalog', async () => {
  for (const mode of ['test', 'live'] as const) {
    const payments = new SkyTokenPayments(mode, stripeEnvironment(mode));
    assert.equal(payments.enabled, true);
    const selected = skyTokenStripePrices(mode)!;
    const created: Array<{ price: string; successUrl: string; cancelUrl: string; packId: string }> = [];
    let activePack: SkyTokenPackId = 'SKY_TOKENS_100';
    let validPrice = true;
    Object.assign(payments, { stripe: {
      prices: { retrieve: async (priceId: string) => ({ active: true, livemode: mode === 'live', type: 'one_time',
        currency: 'usd', unit_amount: validPrice ? skyTokenPacks[activePack].usdCents : 1, id: priceId }) },
      checkout: { sessions: { create: async (input: { line_items: Array<{ price: string }>; success_url: string; cancel_url: string; metadata: { packId: string } }) => {
        created.push({ price: input.line_items[0]!.price, successUrl: input.success_url, cancelUrl: input.cancel_url, packId: input.metadata.packId });
        return { id: 'cs_test_checkout', livemode: mode === 'live', url: 'https://checkout.stripe.com/test' };
      } } },
    } });
    const origin = mode === 'test' ? stagingWebOrigin : productionWebOrigin;
    await assert.rejects(payments.createCheckout('token-pilot-12345', '12345678-1234-1234-1234-123456789abc', activePack, 'https://untrusted.example'), /TOKEN_CHECKOUT_UNAVAILABLE/);
    for (const id of Object.keys(skyTokenPacks) as SkyTokenPackId[]) {
      activePack = id;
      await payments.createCheckout('token-pilot-12345', '12345678-1234-1234-1234-123456789abc', id, origin);
      assert.deepEqual(created.at(-1), { price: selected[id],
        successUrl: `${origin}/?token_checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${origin}/?token_checkout=cancel`, packId: id });
    }
    validPrice = false;
    await assert.rejects(payments.createCheckout('token-pilot-12345', '12345678-1234-1234-1234-123456789abc', activePack, origin), /TOKEN_PRICE_INVALID/);
    assert.equal(created.length, 4);
  }
});

test('Stripe delayed-payment success verifies the same checkout and a partial refund reverses exact integer Tokens', async () => {
  const payments = new SkyTokenPayments('test', { ...stripeEnvironment('test'), AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED: 'false' });
  assert.equal(payments.enabled, false);
  const metadata = { purchaseType: 'sky_tokens', pilotId: 'token-pilot-12345', accountId: '12345678-1234-1234-1234-123456789abc', packId: 'SKY_TOKENS_100' };
  const session = { id: 'cs_paid_100', metadata, payment_status: 'paid', mode: 'payment', status: 'complete',
    currency: 'usd', amount_total: 100, payment_intent: 'pi_paid_100', livemode: false };
  const charge = { id: 'ch_paid_100', payment_intent: session.payment_intent, amount_refunded: 1, amount: 100, currency: 'usd', paid: true, captured: true, livemode: false };
  const intent = { id: session.payment_intent, metadata: { ...metadata }, livemode: false, status: 'succeeded', amount: 100, amount_received: 100, currency: 'usd', latest_charge: charge };
  const line = { price: { id: 'price_100' }, quantity: 1 };
  Object.assign(payments, {
    prices: { SKY_TOKENS_100: 'price_100' },
    stripe: {
      checkout: { sessions: { retrieve: async () => session, listLineItems: async () => ({ data: [line], has_more: false }) } },
      paymentIntents: { retrieve: async () => intent },
      refunds: { list: async () => ({ data: [{ id: 're_1', status: 'succeeded', charge: charge.id, payment_intent: intent.id, amount: 1, currency: 'usd' }], has_more: false }) },
    },
  });
  const event = { livemode: false, type: 'checkout.session.async_payment_succeeded', created: 1000,
    data: { object: session } } as unknown as Parameters<SkyTokenPayments['paidCheckout']>[0];
  await assert.rejects(payments.paidCheckout({ ...event, livemode: true }), /TOKEN_CHECKOUT_MODE_MISMATCH/);
  const purchase = await payments.paidCheckout(event);
  assert.equal(purchase?.packId, 'SKY_TOKENS_100');
  assert.equal(purchase?.initialRefundedQuantity, 1);
  assert.equal(await payments.paidCheckout({ ...event, type: 'checkout.session.async_payment_failed' } as Parameters<SkyTokenPayments['paidCheckout']>[0]), undefined);
  intent.metadata.accountId = 'other';
  await assert.rejects(payments.paidCheckout(event), /PAYMENT_INVALID/);
  intent.metadata.accountId = metadata.accountId;
  charge.captured = false;
  await assert.rejects(payments.paidCheckout(event), /PAYMENT_INVALID/);
  charge.captured = true;
  line.quantity = 2;
  await assert.rejects(payments.paidCheckout(event), /PRICE_MISMATCH/);
  session.payment_status = 'unpaid';
  assert.equal(await payments.paidCheckout(event), undefined);
});

test('Stripe Token checkout fails closed for missing and mismatched environment configuration', () => {
  const staging = stripeEnvironment('test');
  const production = stripeEnvironment('live');
  for (const mode of ['test', 'live'] as const) {
    const env = stripeEnvironment(mode);
    for (const key of ['AIRPORT_CHAOS_WEB_ORIGIN', 'AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED', 'STRIPE_MODE',
      'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']) {
      assert.equal(new SkyTokenPayments(mode, { ...env, [key]: undefined }).enabled, false, key);
    }
    const otherMode = mode === 'test' ? 'live' : 'test';
    const wrongMode = stripeEnvironment(otherMode);
    assert.equal(new SkyTokenPayments(mode, { ...env, STRIPE_SECRET_KEY: wrongMode.STRIPE_SECRET_KEY }).enabled, false);
    assert.equal(new SkyTokenPayments(mode, { ...env, STRIPE_MODE: otherMode }).enabled, false);
    assert.equal(new SkyTokenPayments(mode, { ...env, STRIPE_SKY_TOKENS_500_PRICE_ID: skyTokenStripeCatalog.SKY_TOKENS_500[otherMode] }).enabled, false);
    assert.equal(new SkyTokenPayments(mode, { ...env, AIRPORT_CHAOS_WEB_ORIGIN: wrongMode.AIRPORT_CHAOS_WEB_ORIGIN }).enabled, false);
    assert.equal(new SkyTokenPayments(mode, { ...env, AIRPORT_CHAOS_WEB_ORIGIN: 'https://untrusted.example' }).enabled, false);
  }
  assert.equal(new SkyTokenPayments('live', { ...production, AIRPORT_CHAOS_SKY_TOKEN_LIVE_ENABLED: undefined }).enabled, false);
  assert.equal(new SkyTokenPayments('live', { ...staging, ...production, AIRPORT_CHAOS_WEB_ORIGIN: stagingWebOrigin }).enabled, false);
  assert.equal(new SkyTokenPayments('test', { ...production, STRIPE_MODE: 'test', STRIPE_SECRET_KEY: staging.STRIPE_SECRET_KEY }).enabled, false);
  const local = { NODE_ENV: 'test', AIRPORT_CHAOS_WEB_ORIGIN: 'http://localhost:5173' };
  assert.equal(new SkyTokenPayments('test', { ...local, STRIPE_MODE: 'test', STRIPE_SECRET_KEY: staging.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: staging.STRIPE_WEBHOOK_SECRET, AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED: 'true' }).enabled, true);
  assert.equal(new SkyTokenPayments('live', { ...production, ...local }).enabled, false);
});

test('checkout off still permits signed Stripe notifications for the correct environment only', () => {
  const { path, cleanup } = fixture();
  try {
    const env = { ...stripeEnvironment('test'), AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED: 'false' };
    const webhook = new FirehawkPayments(path, undefined, env);
    assert.equal(webhook.mode, 'test');
    assert.equal(webhook.enabled, false);
    const stripe = new Stripe(env.STRIPE_SECRET_KEY!);
    const signed = (livemode: boolean) => {
      const body = Buffer.from(JSON.stringify({ id: 'evt_test', type: 'checkout.session.async_payment_failed', livemode,
        data: { object: { id: 'cs_test' } } }));
      const signature = stripe.webhooks.generateTestHeaderString({ payload: body.toString(), secret: env.STRIPE_WEBHOOK_SECRET! });
      return { body, signature };
    };
    const testEvent = signed(false);
    assert.equal(webhook.verifyEvent(testEvent.body, testEvent.signature).type, 'checkout.session.async_payment_failed');
    assert.throws(() => webhook.verifyEvent(Buffer.from(testEvent.body.toString().replace('failed', 'succeeded')), testEvent.signature));
    const liveEvent = signed(true);
    assert.throws(() => webhook.verifyEvent(liveEvent.body, liveEvent.signature), /STRIPE_MODE_MISMATCH/);
    const production = new FirehawkPayments(path, undefined, { ...env, RENDER: undefined, RENDER_SERVICE_ID: undefined,
      RENDER_GIT_BRANCH: undefined, AIRPORT_CHAOS_WEB_ORIGIN: productionWebOrigin });
    assert.equal(production.mode, 'live');
    assert.throws(() => production.verifyEvent(testEvent.body, testEvent.signature), /INVALID_SIGNATURE/);
  } finally {
    cleanup();
  }
});

test('verified packs fund fixed aircraft plus appearance combinations', () => {
  const { store, db, cleanup } = fixture();
  try {
    assert.equal(store.recordVerifiedSkyTokenPurchase({ pilotId: 'other-pilot', accountId: 'account-two', provider: 'stripe',
      transactionId: 'cs_pack_100', paymentIntentId: 'pi_pack_100', amountCents: 100, currency: 'usd', packId: 'SKY_TOKENS_100', productId: 'price_100', environment: 'test' }).profile.skyTokens, 100);
    assert.equal(stripePurchase(store, 'cs_pack_500', 'SKY_TOKENS_500').profile.skyTokens, 500);
    assert.equal(stripePurchase(store, 'cs_pack_1200', 'SKY_TOKENS_1200').profile.skyTokens, 1700);
    assert.equal(stripePurchase(store, 'cs_pack_2400', 'SKY_TOKENS_2400').profile.skyTokens, 4100);
    assert.equal(stripePurchase(store, 'cs_pack_extra_500', 'SKY_TOKENS_500').profile.skyTokens, 4600);
    assert.equal(store.purchaseAircraftWithSkyTokens('token-pilot', 'cargo').ok, false);
    assert.equal(store.purchaseCosmetic('token-pilot', 'mammoth-sand', 'SKY_TOKENS').ok, false);
    assert.equal(store.purchaseCosmetic('token-pilot', 'nightowl-champagne-luxury', 'SKY_TOKENS').ok, true);
    assert.equal(store.purchaseCosmetic('token-pilot', 'nightowl-sunset-red', 'SKY_TOKENS').ok, true);
    assert.equal(store.purchaseAircraftWithSkyTokens('token-pilot', 'fighter').ok, true);
    const profile = store.getOrCreate('token-pilot', 'Token Pilot');
    assert.equal(profile.skyTokens, 1000);
    assert.deepEqual(profile.unlockedAircraft, ['trainer', 'privateJet', 'fighter']);
    assert.ok(profile.cosmetics.ownedIds.includes('nightowl-champagne-luxury'));
    assert.ok(profile.cosmetics.ownedIds.includes('nightowl-sunset-red'));
    assert.equal(profile.cosmetics.ownedIds.includes('mammoth-sand'), false);
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM wallet_transactions WHERE reason='SKY_TOKEN_SPEND'").get() as { n: number }).n, 3);
  } finally { cleanup(); }
});

test('Token combination purchase spends once and preserves Firehawk entitlement', () => {
  const { store, db, cleanup } = fixture();
  try {
    stripePurchase(store, 'cs_purchase_2400_first', 'SKY_TOKENS_2400');
    const first = store.purchaseCosmetic('token-pilot', 'nightowl-sunset-red', 'SKY_TOKENS');
    assert.equal(first.ok, true); assert.equal(first.profile?.skyTokens, 1800);
    assert.ok(first.profile?.unlockedAircraft.includes('privateJet'));
    assert.equal(store.purchaseCosmetic('token-pilot', 'nightowl-sunset-red', 'SKY_TOKENS').profile?.skyTokens, 1800);
    assert.equal(store.purchaseAircraftWithSkyTokens('token-pilot', 'fighter').ok, false);
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM wallet_transactions WHERE reason='SKY_TOKEN_SPEND'").get() as { n: number }).n, 1);
    stripePurchase(store, 'cs_purchase_2400', 'SKY_TOKENS_2400');
    const fighter = store.purchaseAircraftWithSkyTokens('token-pilot', 'fighter');
    assert.equal(fighter.ok, true);
    assert.ok(fighter.profile?.aircraftEntitlements.includes(firehawkProduct.entitlement));
    assert.equal((db.prepare("SELECT source FROM aircraft_entitlement_sources WHERE pilot_id='token-pilot' AND source='sky_tokens'").get() as { source: string }).source, 'sky_tokens');
  } finally { cleanup(); }
});

test('verified refunds never make a wallet negative and later purchases settle deficit first', () => {
  const { store, db, cleanup } = fixture();
  try {
    stripePurchase(store, 'cs_refund_1200', 'SKY_TOKENS_1200');
    stripePurchase(store, 'cs_refund_extra_100', 'SKY_TOKENS_100');
    stripePurchase(store, 'cs_refund_extra_100b', 'SKY_TOKENS_100');
    store.purchaseCosmetic('token-pilot', 'nightowl-sunset-red', 'SKY_TOKENS');
    const refund = store.refundVerifiedSkyTokenPurchase('stripe', 'cs_refund_1200', 1200);
    assert.equal(refund.applied, true); assert.equal(refund.profile?.skyTokens, 0);
    assert.equal(store.equipCosmetic('token-pilot', 'bluejay-royal-sky').ok, true);
    assert.match(store.purchaseCosmetic('token-pilot', 'bluejay-royal-blue-gold', 'SKY_TOKENS').reason ?? '', /REFUNDED SKY TOKENS/);
    assert.equal(store.refundVerifiedSkyTokenPurchase('stripe', 'cs_refund_1200', 1200).applied, false);
    assert.equal(stripePurchase(store, 'cs_refund_1200', 'SKY_TOKENS_1200').applied, false);
    assert.equal((db.prepare("SELECT sky_token_deficit AS n FROM player_profiles WHERE pilot_id='token-pilot'").get() as { n: number }).n, 400);
    assert.equal(stripePurchase(store, 'cs_replenish_100', 'SKY_TOKENS_100').profile.skyTokens, 0);
    assert.equal((db.prepare("SELECT sky_token_deficit AS n FROM player_profiles WHERE pilot_id='token-pilot'").get() as { n: number }).n, 300);
    assert.equal(stripePurchase(store, 'cs_replenish_1200', 'SKY_TOKENS_1200').profile.skyTokens, 900);
    assert.equal((db.prepare("SELECT sky_token_deficit AS n FROM player_profiles WHERE pilot_id='token-pilot'").get() as { n: number }).n, 0);
  } finally { cleanup(); }
});

test('a one-cent Stripe partial refund reverses one Token once', () => {
  const { store, db, cleanup } = fixture();
  try {
    stripePurchase(store, 'cs_partial_100', 'SKY_TOKENS_100');
    assert.equal(store.refundVerifiedSkyTokenPurchase('stripe', 'cs_partial_100', 1).profile?.skyTokens, 99);
    assert.equal(store.refundVerifiedSkyTokenPurchase('stripe', 'cs_partial_100', 1).applied, false);
    const purchase = db.prepare("SELECT status,refunded_quantity FROM sky_token_purchases WHERE provider_transaction_id='cs_partial_100'")
      .get() as { status: string; refunded_quantity: number };
    assert.equal(purchase.status, 'partially_refunded');
    assert.equal(purchase.refunded_quantity, 1);
  } finally { cleanup(); }
});

test('a zero-Credit pilot buys Nightowl plus Sunset Red once for 600 Tokens', () => {
  const { store, cleanup } = fixture();
  try {
    const beforeCredits = store.walletBalances('token-pilot')?.credits;
    stripePurchase(store, 'cs_nightowl_500', 'SKY_TOKENS_500');
    stripePurchase(store, 'cs_nightowl_100', 'SKY_TOKENS_100');
    const unlock = store.purchaseCosmetic('token-pilot', 'nightowl-sunset-red', 'SKY_TOKENS');
    assert.equal(unlock.ok, true);
    assert.equal(unlock.profile?.skyTokens, 0);
    assert.equal(unlock.profile?.credits, beforeCredits);
    assert.ok(unlock.profile?.unlockedAircraft.includes('privateJet'));
    assert.ok(unlock.profile?.cosmetics.ownedIds.includes('nightowl-sunset-red'));
    assert.equal(store.purchaseCosmetic('token-pilot', 'nightowl-sunset-red', 'SKY_TOKENS').ok, false);
  } finally { cleanup(); }
});

test('already refunded checkout never grants its returned Tokens', () => {
  const { store, db, cleanup } = fixture();
  try {
    const result = stripePurchase(store, 'cs_refunded_before_webhook', 'SKY_TOKENS_500', 500);
    assert.equal(result.profile.skyTokens, 0);
    assert.equal(store.skyTokenPurchaseStatus('token-pilot', 'cs_refunded_before_webhook'), 'refunded');
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM wallet_transactions WHERE currency='SKY_TOKENS'").get() as { n: number }).n, 0);
  } finally { cleanup(); }
});

test('native purchase context binds verified transaction to its account and product', () => {
  const { store, cleanup } = fixture();
  try {
    const context = store.createSkyTokenPurchaseContext('token-pilot', 'account-one', 'apple', 'SKY_TOKENS_500')!;
    const purchase = { pilotId: 'token-pilot', accountId: 'account-one', provider: 'apple' as const,
      transactionId: 'apple-transaction-12345', packId: 'SKY_TOKENS_500' as const, productId: context.productId,
      environment: 'sandbox', accountBinding: context.contextId, purchasedAt: Date.now() };
    assert.throws(() => store.recordVerifiedSkyTokenPurchase({ ...purchase, accountBinding: 'forged-context' }), /CONTEXT_INVALID/);
    assert.equal(store.recordVerifiedSkyTokenPurchase(purchase).profile.skyTokens, 500);
    assert.equal(store.recordVerifiedSkyTokenPurchase(purchase).applied, false);
  } finally { cleanup(); }
});

test('a verified native revocation received before purchase blocks stale purchase proof', () => {
  const { store, cleanup } = fixture();
  try {
    const context = store.createSkyTokenPurchaseContext('token-pilot', 'account-one', 'apple', 'SKY_TOKENS_500')!;
    assert.equal(store.refundVerifiedSkyTokenPurchase('apple', 'apple-revoked-12345', 500).applied, false);
    assert.throws(() => store.recordVerifiedSkyTokenPurchase({ pilotId: 'token-pilot', accountId: 'account-one', provider: 'apple',
      transactionId: 'apple-revoked-12345', packId: 'SKY_TOKENS_500', productId: context.productId,
      environment: 'sandbox', accountBinding: context.contextId, purchasedAt: Date.now() }), /REVOKED/);
    assert.equal(store.walletBalances('token-pilot')?.skyTokens, 0);
  } finally { cleanup(); }
});

test('an older Token purchase table gains the payment-intent index without losing records', () => {
  const { store, db, path, cleanup } = fixture();
  try {
    stripePurchase(store, 'cs_legacy_purchase', 'SKY_TOKENS_500');
    db.exec('DROP INDEX sky_token_purchases_payment_intent; ALTER TABLE sky_token_purchases DROP COLUMN payment_intent_id');
    new PlayerProfileStore(path);
    const columns = db.prepare('PRAGMA table_info(sky_token_purchases)').all() as Array<{ name: string }>;
    assert.ok(columns.some(column => column.name === 'payment_intent_id'));
    assert.equal((db.prepare("SELECT quantity FROM sky_token_purchases WHERE provider_transaction_id='cs_legacy_purchase'")
      .get() as { quantity: number }).quantity, 500);
  } finally { cleanup(); }
});

test('independent profile-store instances cannot spend the same Tokens twice', () => {
  const { store, db, path, cleanup } = fixture();
  try {
    stripePurchase(store, 'cs_cross_instance', 'SKY_TOKENS_500');
    stripePurchase(store, 'cs_cross_instance_100', 'SKY_TOKENS_100');
    stripePurchase(store, 'cs_cross_instance_100b', 'SKY_TOKENS_100');
    const other = new PlayerProfileStore(path);
    assert.equal(store.purchaseCosmetic('token-pilot', 'nightowl-sunset-red', 'SKY_TOKENS').ok, true);
    assert.equal(other.purchaseCosmetic('token-pilot', 'nightowl-sunset-red', 'SKY_TOKENS').ok, false);
    assert.equal(other.purchaseCosmetic('token-pilot', 'nightowl-sunset-red', 'SKY_TOKENS').profile?.skyTokens, 100);
    assert.equal(other.purchaseCosmetic('token-pilot', 'nightowl-champagne-luxury', 'SKY_TOKENS').ok, false);
    assert.equal(store.walletBalances('token-pilot')?.skyTokens, 100);
    assert.equal(other.purchaseCosmetic('token-pilot', 'mammoth-sand', 'SKY_TOKENS').ok, false);
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM wallet_transactions WHERE reason='SKY_TOKEN_SPEND'").get() as { n: number }).n, 1);
  } finally { cleanup(); }
});

test('only a voided one-time purchase for this app reaches the Google refund path', () => {
  const notification = (packageName: string, productType: number) => ({ message: { data: Buffer.from(JSON.stringify({
    packageName, voidedPurchaseNotification: { productType, refundType: 1, purchaseToken: 'purchase-token-from-play-123456' },
  })).toString('base64') } });
  assert.equal(googleVoidedPurchaseNotification(notification('com.vadensoftware.airportchaos', 2)), 'purchase-token-from-play-123456');
  assert.equal(googleVoidedPurchaseNotification(notification('another.app', 2)), undefined);
  assert.equal(googleVoidedPurchaseNotification(notification('com.vadensoftware.airportchaos', 1)), undefined);
});

test('new sales require the linked owner and room for the whole pack, even if a second payment arrives first', () => {
  const { store, db, cleanup } = fixture();
  try {
    db.exec("UPDATE player_profiles SET sky_tokens=999999900 WHERE pilot_id='token-pilot'");
    assert.equal(store.canStartTokenPurchase('token-pilot', 'account-two', 'SKY_TOKENS_100'), false);
    assert.equal(store.canStartTokenPurchase('token-pilot', 'account-one', 'SKY_TOKENS_100'), true);
    assert.equal(store.createSkyTokenPurchaseContext('token-pilot', 'account-one', 'apple', 'SKY_TOKENS_500'), undefined);
    assert.equal(stripePurchase(store, 'payment_a', 'SKY_TOKENS_100').profile.skyTokens, 1_000_000_000);
    assert.equal(store.canStartTokenPurchase('token-pilot', 'account-one', 'SKY_TOKENS_100'), false);
    assert.throws(() => stripePurchase(store, 'payment_b', 'SKY_TOKENS_100'), /TOKEN_WALLET_GRANT_FAILED/);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM sky_token_purchases').get()!.n, 1);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM wallet_transactions').get()!.n, 1);
    assert.deepEqual(store.walletBalances('token-pilot'), { credits: 0, skyTokens: 1_000_000_000 });
  } finally { cleanup(); }
});
