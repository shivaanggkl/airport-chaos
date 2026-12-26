import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import type Stripe from 'stripe';
import { PRODUCTION_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { AnalyticsStore } from './analytics.js';
import { NativePurchaseLedger } from './native-purchases.js';
import { FirehawkPayments, stripeModeAcceptsEvent } from './firehawk-payments.js';
import { PilotSessionStore } from './session-auth.js';
import { PlayerProfileStore } from './player-profiles.js';

function refundEvent(id: string, livemode: boolean, refundedAmount: number) {
  return { id, livemode, created: 1_800_000_000, paymentIntentId: 'pi_refund', amount: firehawkProduct.amountCents,
    currency: firehawkProduct.currency, refundedAmount, metadata: { product: firehawkProduct.productId } };
}

test('paid purchase emits one recovery code and successful restore rotates it', () => {
  const databasePath = join(mkdtempSync(join(tmpdir(), 'airport-chaos-recovery-')), 'profiles.sqlite');
  const payments = new FirehawkPayments(databasePath, 'test', { NODE_ENV: 'test' });
  const database = new DatabaseSync(databasePath);
  database.prepare(`INSERT INTO firehawk_purchases
    (stripe_event_id,checkout_session_id,pilot_id,entitlement,product,amount,currency,status,created_at,paid_at)
    VALUES(?,?,?,?,?,?,?,?,?,?)`).run('evt_paid', 'cs_paid', 'paid-pilot-0000001', firehawkProduct.entitlement, firehawkProduct.productId, firehawkProduct.amountCents, firehawkProduct.currency, 'paid', 1, 1);
  const status = payments.status('paid-pilot-0000001', 'cs_paid');
  assert.match(status.recoveryCode ?? '', /^(?:[A-Z0-9]{4}-){4}[A-Z0-9]{4}$/);
  assert.equal(payments.status('paid-pilot-0000001', 'cs_paid').recoveryCode, undefined);
  const restored = payments.restore(status.recoveryCode!, 'restored-pilot-00001');
  assert.equal(restored.ok, true);
  assert.notEqual(restored.recoveryCode, status.recoveryCode);
  assert.equal(payments.restore(status.recoveryCode!, 'restored-pilot-00001').ok, false);
  const stored = database.prepare('SELECT recovery_hash FROM firehawk_purchases').get() as { recovery_hash: string };
  assert.match(stored.recovery_hash, /^[a-f0-9]{64}$/);
  assert.equal(stored.recovery_hash.includes(status.recoveryCode!), false);
});

test('interrupted recovery preserves the original owner and recovery code until both ledgers commit', t => {
  const root = mkdtempSync(join(tmpdir(), 'airport-chaos-recovery-transfer-'));
  const path = join(root, 'profiles.sqlite');
  const profiles = new PlayerProfileStore(path);
  const db = profiles.purchaseDatabase;
  t.after(() => { db.close(); rmSync(root, { recursive: true, force: true }); });
  const env = { NODE_ENV: 'test' };
  const payments = new FirehawkPayments(path, 'test', env, db);
  const owner = 'original-owner', recipient = 'restored-owner';
  profiles.getOrCreate(owner, 'Original');
  profiles.getOrCreate(recipient, 'Restored');
  db.prepare(`INSERT INTO firehawk_purchases
    (stripe_event_id,checkout_session_id,pilot_id,entitlement,product,amount,currency,status,created_at,paid_at)
    VALUES(?,?,?,?,?,?,?,?,?,?)`).run('evt_paid', 'cs_paid', owner, firehawkProduct.entitlement, firehawkProduct.productId,
      firehawkProduct.amountCents, firehawkProduct.currency, 'paid', 1, 1);
  const ledger = new NativePurchaseLedger(path, env, db);
  profiles.grantAircraftEntitlements(owner, ['fighter'], 'stripe:test');
  const code = payments.status(owner, 'cs_paid').recoveryCode!;
  const transfer = () => profiles.purchaseTransaction(() => {
    const result = payments.restore(code, recipient);
    assert.ok(result.ok && result.sessionId && result.stripeMode);
    ledger.transferStripePurchase(result.sessionId, result.stripeMode, recipient, 'recipient-account');
    profiles.revokeAircraftEntitlementSource(owner, 'fighter', 'stripe:test');
    profiles.grantAircraftEntitlements(recipient, ['fighter'], 'stripe:test');
  });
  db.exec("CREATE TEMP TRIGGER reject_transfer BEFORE INSERT ON aircraft_entitlement_sources BEGIN SELECT RAISE(ABORT,'interrupted'); END");
  assert.throws(transfer, /interrupted/);
  assert.equal(ledger.activeEntitlementOwners()[0].pilotId, owner);
  assert.equal(payments.completedForPilot(owner), true);
  assert.equal(profiles.getOrCreate(owner, 'Original').unlockedAircraft.includes('fighter'), true);
  db.exec('DROP TRIGGER reject_transfer');
  transfer();
  assert.equal(ledger.activeEntitlementOwners()[0].pilotId, recipient);
  assert.equal(payments.restore(code, owner).ok, false);
  assert.equal(payments.completedForPilot(owner), false);
  assert.deepEqual(payments.status(owner, 'cs_paid'), { status: 'pending' });
  const status = payments.status(recipient, 'cs_paid');
  assert.equal(status.status, 'completed');
  assert.equal(status.recoveryCode, undefined);
  assert.equal(profiles.getOrCreate(owner, 'Original').unlockedAircraft.includes('fighter'), false);
  assert.equal(profiles.getOrCreate(recipient, 'Restored').unlockedAircraft.includes('fighter'), true);
});

test('legacy sandbox rows migrate to TEST and never reconcile or restore in LIVE mode', () => {
  const databasePath = join(mkdtempSync(join(tmpdir(), 'airport-chaos-stripe-mode-')), 'profiles.sqlite');
  const legacy = new DatabaseSync(databasePath);
  legacy.exec(`CREATE TABLE firehawk_purchases (
    stripe_event_id TEXT NOT NULL UNIQUE, checkout_session_id TEXT NOT NULL UNIQUE, payment_intent_id TEXT,
    pilot_id TEXT NOT NULL, entitlement TEXT NOT NULL, product TEXT NOT NULL, amount INTEGER NOT NULL,
    currency TEXT NOT NULL, status TEXT NOT NULL, customer_email TEXT, created_at INTEGER NOT NULL, paid_at INTEGER NOT NULL
  )`);
  legacy.prepare(`INSERT INTO firehawk_purchases
    (stripe_event_id,checkout_session_id,pilot_id,entitlement,product,amount,currency,status,created_at,paid_at)
    VALUES(?,?,?,?,?,?,?,?,?,?)`).run('evt_legacy_test', 'cs_legacy_test', 'legacy-test-pilot-01', firehawkProduct.entitlement,
      firehawkProduct.productId, firehawkProduct.amountCents, firehawkProduct.currency, 'paid', 1, 1);

  const testPayments = new FirehawkPayments(databasePath, 'test', { NODE_ENV: 'test' });
  const migrated = legacy.prepare('SELECT stripe_mode FROM firehawk_purchases WHERE stripe_event_id=?').get('evt_legacy_test') as { stripe_mode: string };
  assert.equal(migrated.stripe_mode, 'test');
  assert.equal(testPayments.completedForPilot('legacy-test-pilot-01'), true);
  const status = testPayments.status('legacy-test-pilot-01', 'cs_legacy_test');
  assert.ok(status.recoveryCode);

  const livePayments = new FirehawkPayments(databasePath, 'live', { NODE_ENV: 'production', AIRPORT_CHAOS_WEB_ORIGIN: PRODUCTION_BACKEND_ORIGIN });
  const unknown = new FirehawkPayments(databasePath, undefined, {});
  assert.equal(unknown.completedForPilot('legacy-test-pilot-01'), false);
  assert.equal(unknown.restore(status.recoveryCode!, 'other-pilot-000001').ok, false);
  assert.deepEqual(unknown.activeEntitlementOwners(), []);
  assert.deepEqual(testPayments.activeEntitlementOwners().map(owner => ({ ...owner })), [{ pilotId: 'legacy-test-pilot-01', stripeMode: 'test' }]);
  assert.deepEqual(livePayments.activeEntitlementOwners(), []);
  assert.equal(livePayments.completedForPilot('legacy-test-pilot-01'), false);
  assert.equal(livePayments.status('legacy-test-pilot-01', 'cs_legacy_test').status, 'pending');
  assert.equal(livePayments.restore(status.recoveryCode!, 'legacy-live-pilot01').ok, false);
  assert.equal(testPayments.metrics().test.purchases, 1);
  assert.equal(testPayments.metrics().live.purchases, 0);
});

test('configured Stripe mode accepts only matching authoritative livemode events', () => {
  assert.equal(stripeModeAcceptsEvent('test', false), true);
  assert.equal(stripeModeAcceptsEvent('test', true), false);
  assert.equal(stripeModeAcceptsEvent('live', true), true);
  assert.equal(stripeModeAcceptsEvent('live', false), false);
});

test('admin purchase reporting separates LIVE revenue from TEST sandbox value', () => {
  const databasePath = join(mkdtempSync(join(tmpdir(), 'airport-chaos-stripe-metrics-')), 'profiles.sqlite');
  const payments = new FirehawkPayments(databasePath, 'test', { NODE_ENV: 'test' });
  const database = new DatabaseSync(databasePath);
  const insert = database.prepare(`INSERT INTO firehawk_purchases
    (stripe_event_id,checkout_session_id,pilot_id,entitlement,product,amount,currency,status,stripe_mode,created_at,paid_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`);
  insert.run('evt_test', 'cs_test', 'test-metrics-pilot-01', firehawkProduct.entitlement, firehawkProduct.productId, firehawkProduct.amountCents, firehawkProduct.currency, 'paid', 'test', 1, 1);
  insert.run('evt_live', 'cs_live', 'live-metrics-pilot-01', firehawkProduct.entitlement, firehawkProduct.productId, firehawkProduct.amountCents, firehawkProduct.currency, 'paid', 'live', 1, 1);
  const production = new FirehawkPayments(databasePath, undefined, { NODE_ENV: 'production', AIRPORT_CHAOS_WEB_ORIGIN: PRODUCTION_BACKEND_ORIGIN });
  assert.equal(production.enabled, false);
  assert.deepEqual(production.activeEntitlementOwners().map(owner => ({ ...owner })), [{ pilotId: 'live-metrics-pilot-01', stripeMode: 'live' }]);
  assert.equal(production.completedForPilot('live-metrics-pilot-01'), true);
  const metrics = payments.metrics();
  assert.equal(metrics.test.grossRevenue, firehawkProduct.amountCents);
  assert.equal(metrics.live.grossRevenue, firehawkProduct.amountCents);
  const analytics = new AnalyticsStore(databasePath, undefined, true);
  analytics.recordEvent({ pilotId: 'test-metrics-pilot-01', environment: 'production', host: 'fly.vadensoftware.com' }, 'fighter_checkout_created', { metadata: { stripeMode: 'test' } });
  analytics.recordEvent({ pilotId: 'live-metrics-pilot-01', environment: 'production', host: 'fly.vadensoftware.com' }, 'fighter_checkout_created', { metadata: { stripeMode: 'live' } });
  const html = analytics.dashboardHtml(true, Date.now(), metrics, 'test');
  assert.match(html, /STRIPE TEST MODE \/ SANDBOX/);
  assert.match(html, /LIVE · Firehawk purchases/);
  assert.match(html, /TEST · Firehawk purchases/);
  assert.match(html, /Gross sales/);
  assert.match(html, /Sandbox gross/);
  assert.match(html, /Checkout starts<\/span><b>1<\/b>/);
});

test('historical delayed checkout skips pending and failed refunds and preserves successful reversals before settlement', async t => {
  const root = mkdtempSync(join(tmpdir(), 'airport-chaos-direct-purchase-'));
  const path = join(root, 'profiles.sqlite');
  const profiles = new PlayerProfileStore(path);
  const db = profiles.purchaseDatabase;
  t.after(() => { db.close(); rmSync(root, { recursive: true, force: true }); });
  const env = { NODE_ENV: 'test', STRIPE_FIREHAWK_PRICE_ID: 'price_retired', STRIPE_MODE: 'test' };
  const payments = new FirehawkPayments(path, 'test', env, db);
  assert.equal(payments.enabled, false);
  const metadata = { pilotId: 'firehawk-owner-test', accountId: '11111111-1111-1111-1111-111111111111',
    entitlement: firehawkProduct.entitlement, product: firehawkProduct.productId };
  new PilotSessionStore(path, db);
  profiles.getOrCreate(metadata.pilotId, 'Pilot');
  db.prepare('INSERT INTO accounts VALUES(?,1,1)').run(metadata.accountId);
  db.prepare('INSERT INTO account_profile_links VALUES(?,?,1)').run(metadata.accountId, metadata.pilotId);
  const amount = firehawkProduct.amountCents;
  const session = { id: 'cs_direct', metadata, mode: 'payment', status: 'complete', amount_total: amount, payment_status: 'paid',
    payment_intent: 'pi_direct', currency: 'usd', livemode: false };
  const charge = { id: 'ch_direct', payment_intent: session.payment_intent, paid: true, captured: true, livemode: false,
    amount, amount_refunded: amount, currency: 'usd' };
  const refund = { id: 're_direct', charge: charge.id, payment_intent: session.payment_intent, currency: 'usd', amount, status: 'pending' };
  Object.assign(payments, { stripe: {
    checkout: { sessions: { retrieve: async () => session, listLineItems: async () => ({ data: [{ price: { id: env.STRIPE_FIREHAWK_PRICE_ID }, quantity: 1 }] }) } },
    paymentIntents: { retrieve: async () => ({ id: session.payment_intent, livemode: false, metadata, status: 'succeeded',
      amount, amount_received: amount, currency: 'usd', latest_charge: charge }) },
    refunds: { list: async () => ({ data: [refund], has_more: false }) },
  } });
  const notification = { id: 'evt_refund', created: 1, livemode: false, type: 'charge.refunded', data: { object: charge } } as unknown as Stripe.Event;
  assert.equal(await payments.verifiedRefund(notification), undefined);
  refund.status = 'failed';
  assert.equal(await payments.verifiedRefund(notification), undefined);
  refund.status = 'succeeded';
  const evidence = await payments.verifiedRefund(notification);
  assert.ok(evidence);
  assert.throws(() => payments.recordRefund(evidence), /PURCHASE_PENDING/);
  const completed = { id: 'evt_legacy', created: 1, livemode: false, type: 'checkout.session.async_payment_succeeded', data: { object: session } } as unknown as Stripe.Event;
  await assert.rejects(payments.recordPaidCheckout(completed, () => { throw new Error('interrupted'); }), /interrupted/);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM firehawk_purchases').get()?.n, 0);
  const result = await payments.recordPaidCheckout(completed, purchase => { assert.equal(purchase.refundedAmount, amount); });
  assert.equal(result?.refundedAmount, amount);
  assert.equal(payments.completedForPilot(metadata.pilotId), false);
  assert.equal(payments.metrics().test.netRevenue, 0);
  assert.equal(payments.recordRefund(evidence), undefined);
  assert.equal(await payments.recordPaidCheckout(completed, () => assert.fail('replay')), undefined);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM firehawk_purchases').get()?.n, 1);
});

test('partial then full refund is cumulative, idempotent, and invalidates recovery', () => {
  const databasePath = join(mkdtempSync(join(tmpdir(), 'airport-chaos-refund-')), 'profiles.sqlite');
  const payments = new FirehawkPayments(databasePath, 'test', { NODE_ENV: 'test' });
  const database = new DatabaseSync(databasePath);
  database.prepare(`INSERT INTO firehawk_purchases
    (stripe_event_id,checkout_session_id,payment_intent_id,pilot_id,entitled_pilot_id,entitlement,product,amount,currency,status,stripe_mode,created_at,paid_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run('evt_purchase', 'cs_refund', 'pi_refund', 'refund-pilot-00001', 'refund-pilot-00001',
      firehawkProduct.entitlement, firehawkProduct.productId, firehawkProduct.amountCents, firehawkProduct.currency, 'paid', 'test', 1, 1);
  const status = payments.status('refund-pilot-00001', 'cs_refund');
  assert.ok(status.recoveryCode);

  const partial = payments.recordRefund(refundEvent('evt_partial', false, 300));
  assert.equal(partial?.fullRefund, false);
  assert.equal(payments.completedForPilot('refund-pilot-00001'), true);
  assert.equal(payments.metrics().test.netRevenue, firehawkProduct.amountCents - 300);

  const full = payments.recordRefund(refundEvent('evt_full', false, firehawkProduct.amountCents));
  assert.equal(full?.fullRefund, true);
  assert.equal(full?.refundDelta, firehawkProduct.amountCents - 300);
  assert.equal(payments.completedForPilot('refund-pilot-00001'), false);
  assert.equal(payments.restore(status.recoveryCode!, 'other-pilot-000001').ok, false);
  assert.equal(payments.recordRefund(refundEvent('evt_full_duplicate', false, firehawkProduct.amountCents)), undefined);
  const metrics = payments.metrics().test;
  assert.equal(metrics.purchases, 0);
  assert.equal(metrics.refundedPurchases, 1);
  assert.equal(metrics.refundedAmount, firehawkProduct.amountCents);
  assert.equal(metrics.netRevenue, 0);
});

test('refund mode isolation and entitlement sources preserve tester access', () => {
  const databasePath = join(mkdtempSync(join(tmpdir(), 'airport-chaos-refund-source-')), 'profiles.sqlite');
  const profiles = new PlayerProfileStore(databasePath);
  profiles.getOrCreate('source-pilot-00001', 'Tester');
  profiles.grantAircraftEntitlements('source-pilot-00001', ['fighter'], 'tester');
  profiles.grantAircraftEntitlements('source-pilot-00001', ['fighter'], 'stripe:test');
  const payments = new FirehawkPayments(databasePath, 'test', { NODE_ENV: 'test' });
  const database = new DatabaseSync(databasePath);
  database.prepare(`INSERT INTO firehawk_purchases
    (stripe_event_id,checkout_session_id,payment_intent_id,pilot_id,entitled_pilot_id,entitlement,product,amount,currency,status,stripe_mode,created_at,paid_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run('evt_source', 'cs_source', 'pi_refund', 'source-pilot-00001', 'source-pilot-00001',
      firehawkProduct.entitlement, firehawkProduct.productId, firehawkProduct.amountCents, firehawkProduct.currency, 'paid', 'test', 1, 1);
  assert.equal(payments.recordRefund(refundEvent('evt_wrong_mode', true, firehawkProduct.amountCents)), undefined);
  const refund = payments.recordRefund(refundEvent('evt_source_refund', false, firehawkProduct.amountCents));
  assert.equal(refund?.fullRefund, true);
  const profile = profiles.revokeAircraftEntitlementSource('source-pilot-00001', 'fighter', 'stripe:test');
  assert.equal(profile?.aircraftEntitlements.includes(firehawkProduct.entitlement), true);
  assert.equal(profile?.unlockedAircraft.includes('fighter'), true);
});

test('removing the final paid source locks Firehawk and falls selection back to trainer', () => {
  const databasePath = join(mkdtempSync(join(tmpdir(), 'airport-chaos-refund-lock-')), 'profiles.sqlite');
  const profiles = new PlayerProfileStore(databasePath);
  profiles.getOrCreate('lock-pilot-0000001', 'Paid pilot');
  profiles.grantAircraftEntitlements('lock-pilot-0000001', ['fighter'], 'stripe:test');
  const equipped = profiles.equipAircraft('lock-pilot-0000001', 'fighter');
  assert.equal(equipped?.selectedAircraft, 'fighter');
  const revoked = profiles.revokeAircraftEntitlementSource('lock-pilot-0000001', 'fighter', 'stripe:test');
  assert.equal(revoked?.selectedAircraft, 'trainer');
  assert.equal(revoked?.unlockedAircraft.includes('fighter'), false);
  assert.equal(profiles.equipAircraft('lock-pilot-0000001', 'fighter')?.selectedAircraft, 'trainer');
});

test('Firehawk trial is temporary usable access and survives refresh until a post-expiry boundary', () => {
  const databasePath = join(mkdtempSync(join(tmpdir(), 'airport-chaos-trial-flow-')), 'profiles.sqlite');
  const profiles = new PlayerProfileStore(databasePath);
  const pilotId = 'trial-pilot-0000001';
  const initial = profiles.getOrCreate(pilotId, 'Trial pilot');
  assert.equal(initial.aircraftEntitlements.includes(firehawkProduct.entitlement), false);
  assert.equal(initial.unlockedAircraft.includes('fighter'), false);

  const requested = profiles.requestFighterTrial(pilotId);
  assert.equal(requested.ok, true);
  assert.equal(requested.profile?.fighterTrial.status, 'pending');
  assert.equal(requested.profile?.fighterTrial.startedAt, undefined);
  assert.equal(requested.profile?.unlockedAircraft.includes('fighter'), true);

  const startedAt = 10_000;
  const active = profiles.activateFighterTrial(pilotId, startedAt)!;
  assert.equal(active.selectedAircraft, 'fighter');
  assert.equal(active.aircraftEntitlements.includes(firehawkProduct.entitlement), false);
  assert.equal(active.fighterTrial.expiresAt, startedAt + 5 * 60_000);
  assert.equal(profiles.getOrCreate(pilotId, 'Trial pilot').selectedAircraft, 'fighter');

  const afterProgress = profiles.updateProgress(pilotId, {
    totalDistance: 2_000,
    successfulLandings: 0,
    discoveries: { dallas: ['trial-flight-discovery'] },
  })!;
  assert.equal(afterProgress.fighterTrial.status, 'active');
  assert.equal(afterProgress.selectedAircraft, 'fighter');
  assert.equal(afterProgress.unlockedAircraft.includes('fighter'), true);

  const afterReward = profiles.awardServerReward(pilotId, 5)!;
  assert.equal(afterReward.selectedAircraft, 'fighter');
  assert.equal(afterReward.fighterTrial.status, 'active');

  const afterNonExpiredBoundary = profiles.consumeExpiredFighterTrial(pilotId, startedAt + 200_000)!;
  assert.equal(afterNonExpiredBoundary.selectedAircraft, 'fighter');
  assert.equal(afterNonExpiredBoundary.fighterTrial.status, 'active');

  const expiredInFlight = profiles.getOrCreate(pilotId, 'Trial pilot');
  assert.equal(expiredInFlight.fighterTrial.status, 'active');
  assert.equal(expiredInFlight.selectedAircraft, 'fighter');
  const consumed = profiles.consumeExpiredFighterTrial(pilotId, startedAt + 5 * 60_000)!;
  assert.equal(consumed.fighterTrial.status, 'consumed');
  assert.equal(consumed.selectedAircraft, 'trainer');
  assert.equal(consumed.unlockedAircraft.includes('fighter'), false);
});

test('legacy hydration cannot replace a non-expired active Firehawk trial with trainer', () => {
  const databasePath = join(mkdtempSync(join(tmpdir(), 'airport-chaos-trial-import-')), 'profiles.sqlite');
  const profiles = new PlayerProfileStore(databasePath);
  const pilotId = 'trial-import-000001';
  profiles.getOrCreate(pilotId, 'Trial import');
  assert.equal(profiles.requestFighterTrial(pilotId).ok, true);
  const active = profiles.activateFighterTrial(pilotId, 20_000)!;
  assert.equal(active.selectedAircraft, 'fighter');

  const imported = profiles.importLegacy(pilotId, { selectedAircraft: 'trainer' });
  assert.equal(imported.fighterTrial.status, 'active');
  assert.equal(imported.selectedAircraft, 'fighter');
});

test('trial expiry consumes once without resetting an independently entitled Firehawk owner', () => {
  const databasePath = join(mkdtempSync(join(tmpdir(), 'airport-chaos-trial-owner-')), 'profiles.sqlite');
  const profiles = new PlayerProfileStore(databasePath);
  const pilotId = 'trial-owner-0000001';
  profiles.getOrCreate(pilotId, 'Trial owner');
  assert.equal(profiles.requestFighterTrial(pilotId).ok, true);
  const active = profiles.activateFighterTrial(pilotId, 30_000)!;
  assert.equal(active.selectedAircraft, 'fighter');
  profiles.grantAircraftEntitlements(pilotId, ['fighter'], 'tester');

  const consumed = profiles.consumeExpiredFighterTrial(pilotId, active.fighterTrial.expiresAt)!;
  assert.equal(consumed.fighterTrial.status, 'consumed');
  assert.equal(consumed.selectedAircraft, 'fighter');
  assert.equal(consumed.unlockedAircraft.includes('fighter'), true);
  assert.equal(profiles.requestFighterTrial(pilotId).profile?.fighterTrial.status, 'consumed');
});
