import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { type TestContext } from 'node:test';
import { checkPrivacyRestore, processDeletion } from './account-deletion.js';
import { initializeDatabase } from './database-migration.js';
import { checkSchema, schemaVersion } from './database-schema.js';
import { PilotSessionStore } from './session-auth.js';
import { PlayerProfileStore } from './player-profiles.js';
import { FirehawkPayments } from './firehawk-payments.js';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'deletion-'));
  const path = join(dir, 'profiles.sqlite');
  initializeDatabase(path);
  const db = new DatabaseSync(path);
  t.after(() => { if (db.isOpen) db.close(); rmSync(dir, { recursive: true, force: true }); });
  const profiles = new PlayerProfileStore(path, false, false, db);
  const auth = new PilotSessionStore(path, db);
  const guest = auth.issue(undefined, false);
  profiles.getOrCreate(guest.pilotId, 'Synthetic');
  return { path, db, profiles, auth, guest };
}

function review(path: string, pilotId: string, accountId = '') {
  const result = processDeletion(path, 'local', { pilotId, accountId }, false);
  assert.ok('caseId' in result);
  return { ...result, pilotId, accountId, settlementRef: 'fixture-settlement', revocations: {}, ownerVerified: true, financialReviewComplete: true, writersStopped: true };
}
const apply = (path: string, input: unknown) => processDeletion(path, 'local', input, true);

test('no request, changed guest ownership, stale sign-in and wrong account cannot authorize deletion', async t => {
  const { path, guest, auth, db } = fixture(t);
  assert.throws(() => review(path, guest.pilotId), /authenticated request/);
  assert.ok(auth.requestAccountDeletion(guest));
  const stale = review(path, guest.pilotId);
  const registration = await auth.signUp(guest, 'synthetic@example.invalid', randomUUID());
  assert.ok(registration.identity);
  assert.equal(auth.requestAccountDeletion(registration.identity, Date.now() + 301_000), false);
  assert.equal(auth.requestAccountDeletion(guest), false);
  assert.equal(auth.requestAccountDeletion(registration.identity), true);
  db.close();
  assert.throws(() => apply(path, stale), /link changed/);
  assert.throws(() => review(path, guest.pilotId, 'incorrect'), /authenticated request/);
  assert.throws(() => apply(path, { ...review(path, guest.pilotId, registration.identity.accountId), ownerVerified: false }), /confirmations/);
});

test('a child safety hold or missing deletion blocks restore clearance without authorizing erasure', t => {
  const { path, guest, db, auth } = fixture(t);
  const register = { environment: 'local', holds: 1, markers: [] as string[] };
  const check = () => checkPrivacyRestore(path, 'local', register);
  assert.throws(check, /privacy holds/);
  assert.throws(() => review(path, guest.pilotId), /authenticated request/);
  assert.ok(auth.resolveTokenHash(guest.tokenHash));
  assert.ok(auth.requestAccountDeletion(guest));
  const request = review(path, guest.pilotId);
  const before = join(path, '..', 'older.sqlite');
  db.prepare('VACUUM INTO ?').run(before);
  db.close();
  assert.deepEqual(apply(path, request), { status: 'completed' });
  register.markers.push(request.marker);
  assert.throws(check, /privacy holds/);
  register.holds = 0;
  assert.throws(() => checkPrivacyRestore(before, 'local', register), /register mismatch/);
  assert.throws(() => checkPrivacyRestore(path, 'staging', register), /environment/);
  assert.throws(() => checkPrivacyRestore(path, 'local', { ...register, markers: [] }), /register mismatch/);
  assert.deepEqual(check(), { matched: 1 });
  assert.deepEqual(check(), { matched: 1 });
});

test('guest erasure invalidates tickets and sessions, clears the final profile and rearms the storage guard', t => {
  const { path, guest, db, auth } = fixture(t);
  const ticket = auth.issueWebSocketTicket(guest)!;
  assert.ok(auth.requestAccountDeletion(guest));
  const request = review(path, guest.pilotId);
  assert.throws(() => apply(path, { ...request, writersStopped: false }), /offline/);
  db.exec('BEGIN IMMEDIATE');
  assert.throws(() => apply(path, request), /locked|busy/i);
  db.exec('ROLLBACK');
  assert.ok(auth.resolveTokenHash(guest.tokenHash));
  db.close();
  assert.deepEqual(apply(path, request), { status: 'completed' });
  assert.deepEqual(apply(path, request), { status: 'already-completed' });
  const restored = new DatabaseSync(path);
  try {
    assert.equal(checkSchema(restored), schemaVersion);
    assert.equal(restored.prepare('SELECT 1 FROM player_profiles').get(), undefined);
    const sessions = new PilotSessionStore(path, restored);
    assert.equal(sessions.resolveTokenHash(guest.tokenHash), undefined);
    assert.equal(sessions.consumeWebSocketTicket(ticket.ticket), undefined);
    new PlayerProfileStore(path, false, false, restored).getOrCreate('new-guest', 'Next');
    assert.equal(restored.prepare('SELECT has_players FROM database_release').get()?.has_players, 1);
  } finally { restored.close(); }
});

test('verified credentials, contacts, preferences and gameplay disappear, receipts and late refunds survive', async t => {
  const { path, db, profiles, auth, guest } = fixture(t);
  const registration = await auth.signUp(guest, 'synthetic@example.invalid', randomUUID());
  const identity = registration.identity!;
  const { pilotId } = identity;
  const accountId = identity.accountId!;
  const ticket = auth.issueWebSocketTicket(identity)!;
  const other = auth.issue(undefined, false);
  profiles.getOrCreate(other.pilotId, 'Control');
  db.prepare("INSERT INTO push_devices(installation,pilot,token) VALUES('fixture',?,'remove')").run(pilotId);
  db.prepare("INSERT INTO analytics_events(event_name,pilot_id,environment,host,created_at) VALUES('hub_viewed',?,'test','localhost',1)").run(pilotId);
  db.prepare("INSERT INTO weekly_leaderboard VALUES('city','week','category',?,'Synthetic',1,1)").run(pilotId);
  db.prepare("INSERT INTO journey_attempts(attempt_id,pilot_id,mission_id,city_id,aircraft_type,status,created_at) VALUES('one',?,'m','city','trainer','FAILED',1)").run(pilotId);
  db.prepare("INSERT INTO sky_duel_matches(id,pilot_a,pilot_b,status,created_at) VALUES('hold',?,?,'RESERVED',1)").run(pilotId, other.pilotId);
  assert.ok(auth.requestAccountDeletion(identity));
  assert.ok(auth.requestAccountDeletion(identity));
  const held = review(path, pilotId, accountId);
  assert.deepEqual(held.holds, ['unsettled-duel']);
  assert.throws(() => apply(path, held), /Outstanding transactions/);
  db.exec("DELETE FROM sky_duel_matches WHERE id='hold'");
  const beforePurchase = review(path, pilotId, accountId);
  const purchase = { pilotId, accountId, provider: 'stripe', transactionId: 'session-fixture-100', paymentIntentId: 'mock-pi',
    packId: 'SKY_TOKENS_100', productId: 'mock-price', amountCents: 100, currency: 'usd', environment: 'test' } as const;
  assert.equal(profiles.recordVerifiedSkyTokenPurchase(purchase).profile.skyTokens, 100);
  db.prepare("INSERT INTO sky_token_purchase_contexts VALUES('fixture','binding',?,?,'apple','SKY_TOKENS_100',1,2,NULL)").run(pilotId, accountId);
  const request = review(path, pilotId, accountId);
  assert.equal(request.expiredPurchases, 1);
  db.close();
  assert.throws(() => apply(path, beforePurchase), /Case changed/);
  assert.throws(() => apply(path, { ...request, settlementRef: undefined }), /expired purchase/);
  assert.deepEqual(apply(path, { ...request, settlementRef: 'fixture-review' }), { status: 'completed' });
  const after = new DatabaseSync(path);
  try {
    for (const table of ['accounts', 'auth_identities', 'account_profile_links', 'account_deletion_requests', 'push_devices',
      'analytics_events', 'weekly_leaderboard', 'journey_attempts', 'sky_token_purchase_contexts'])
      assert.equal(after.prepare('SELECT 1 FROM ' + table).get(), undefined, table);
    assert.equal(after.prepare('SELECT pilot_name FROM player_profiles WHERE pilot_id=?').get(pilotId)?.pilot_name, 'Deleted pilot');
    const sessions = new PilotSessionStore(path, after);
    assert.equal(sessions.resolveTokenHash(identity.tokenHash), undefined);
    assert.equal(sessions.consumeWebSocketTicket(ticket.ticket), undefined);
    assert.equal(sessions.resolveTokenHash(other.tokenHash)?.pilotId, other.pilotId);
    const store = new PlayerProfileStore(path, false, false, after);
    assert.equal(store.walletBalances(pilotId)?.skyTokens, 100);
    assert.equal(store.recordVerifiedSkyTokenPurchase(purchase).applied, false);
    assert.equal(store.refundVerifiedSkyTokenPurchase('stripe', purchase.transactionId, 100).applied, true);
    assert.equal(store.refundVerifiedSkyTokenPurchase('stripe', purchase.transactionId, 100).applied, false);
    assert.equal(store.walletBalances(pilotId)?.skyTokens, 0);
    assert.equal(after.prepare('SELECT count(*) n FROM sky_token_purchases').get()?.n, 1);
    assert.equal(after.prepare('SELECT count(*) n FROM wallet_transactions WHERE pilot_id=?').get(pilotId)?.n, 2);
  } finally { after.close(); }
});

test('provider deletion checks exact identity and single-use proof, protects a transferred purchase', t => {
  const { path, db, auth, guest } = fixture(t);
  const login = auth.beginOAuthFlow(guest, 'apple', 'login', 'native:ios', 'native:ios')!;
  const verified = { provider: 'apple', subject: 'mock', tokenHash: randomUUID(), expiresAt: Date.now() + 60_000 } as const;
  const identity = auth.completeProviderAuth(auth.consumeOAuthFlow(login.state, 'apple')!, verified).identity!;
  const { pilotId, accountId } = identity;
  const payments = new FirehawkPayments(path, 'test', { NODE_ENV: 'test' }, db);
  db.prepare(`INSERT INTO firehawk_purchases(stripe_event_id,checkout_session_id,pilot_id,entitlement,product,amount,currency,status,created_at,paid_at)
    VALUES('evt','checkout','original',?,?,999,'usd','paid',1,1)`).run(firehawkProduct.entitlement, firehawkProduct.productId);
  const code = payments.status('original', 'checkout').recoveryCode;
  assert.ok(code);
  const transfer = payments.restore(code, pilotId);
  assert.ok(transfer.recoveryCode);
  const start = auth.beginOAuthFlow(identity, 'apple', 'delete', 'native:ios', 'native:ios')!;
  const flow = auth.consumeOAuthFlow(start.state, 'apple')!;
  assert.equal(auth.consumeOAuthFlow(start.state, 'apple'), undefined);
  assert.equal(auth.requestProviderDeletion(flow, { ...verified, subject: 'wrong' }), false);
  assert.equal(auth.requestProviderDeletion(flow, verified), false);
  assert.ok(auth.requestProviderDeletion(flow, { ...verified, tokenHash: randomUUID() }));
  const request = review(path, pilotId, accountId);
  assert.deepEqual(request.providers, ['apple']);
  assert.throws(() => apply(path, request), /provider evidence/);
  assert.throws(() => apply(path, { ...request, revocations: { apple: { status: 'pending', evidenceRef: 'mock-review' } } }), /provider revocation/);
  auth.markProviderRevoked({ ...flow, nonce: 'stale' });
  assert.deepEqual(review(path, pilotId, accountId).providers, ['apple']);
  auth.markProviderRevoked(flow);
  const cleared = review(path, pilotId, accountId);
  assert.deepEqual(cleared.revoked, ['apple']);
  db.close();
  assert.deepEqual(apply(path, cleared), { status: 'completed' });
  const after = new DatabaseSync(path);
  try {
    const ledger = new FirehawkPayments(path, 'test', { NODE_ENV: 'test' }, after);
    assert.equal(ledger.status('original', 'checkout').recoveryCode, undefined);
    assert.equal(ledger.restore(transfer.recoveryCode, 'original').ok, false);
    assert.equal(after.prepare('SELECT entitled_pilot_id FROM firehawk_purchases').get()?.entitled_pilot_id, pilotId);
  } finally { after.close(); }
});

test('a Google web disconnect never clears a separate legacy or native grant', t => {
  const { path, db, auth, guest } = fixture(t);
  const callback = 'https://game.example/api/auth/oauth/google/callback';
  const login = auth.beginOAuthFlow(guest, 'google', 'login', callback, '/')!;
  const verified = { provider: 'google', subject: 'mock', tokenHash: randomUUID(), expiresAt: Date.now() + 60_000 } as const;
  const identity = auth.completeProviderAuth(auth.consumeOAuthFlow(login.state, 'google')!, verified).identity!;
  const start = auth.beginOAuthFlow(identity, 'google', 'delete', callback, '/')!;
  const flow = auth.consumeOAuthFlow(start.state, 'google')!;
  assert.ok(auth.requestProviderDeletion(flow, { ...verified, tokenHash: randomUUID() }));
  auth.markProviderRevoked(flow);
  const request = review(path, identity.pilotId, identity.accountId);
  assert.ok(request.googleWebRevoked);
  assert.deepEqual(request.revoked, []);
  assert.deepEqual(request.providers, ['google']);
  db.close();
  assert.throws(() => apply(path, request), /provider evidence/);
  const google = { status: 'no-grant-notice', evidenceRef: 'fixture-grant-review' };
  assert.deepEqual(apply(path, { ...request, revocations: { google } }), { status: 'completed' });
});

test('pending referral needs explicit resolution and no-token notices never count as provider revocation', t => {
  const { path, db, auth, guest, profiles } = fixture(t);
  const other = auth.issue(undefined, false);
  profiles.getOrCreate(other.pilotId, 'Control');
  const login = auth.beginOAuthFlow(guest, 'google', 'login', 'native:android', 'native:android')!;
  const verified = { provider: 'google', subject: 'mock', tokenHash: randomUUID(), expiresAt: Date.now() + 60_000 } as const;
  const identity = auth.completeProviderAuth(auth.consumeOAuthFlow(login.state, 'google')!, verified).identity!;
  const start = auth.beginOAuthFlow(identity, 'google', 'delete', 'native:android', 'native:android')!;
  const flow = auth.consumeOAuthFlow(start.state, 'google')!;
  assert.ok(auth.requestProviderDeletion(flow, { ...verified, tokenHash: randomUUID() }));
  db.prepare(`INSERT INTO pilot_referrals(referred_pilot_id,referrer_pilot_id,status,created_at,attribution_version)
    VALUES(?,?,'pending',1,1)`).run(other.pilotId, identity.pilotId);
  const request = review(path, identity.pilotId, identity.accountId);
  assert.deepEqual(request.revoked, []);
  assert.equal(request.pendingReferrals, 1);
  const notice = { google: { status: 'no-grant-notice', evidenceRef: 'fixture-notice' } };
  db.close();
  assert.throws(() => apply(path, { ...request, revocations: notice }), /pending referral/);
  assert.deepEqual(apply(path, { ...request, referralRef: 'fixture-resolution', revocations: notice }), { status: 'completed' });
  const after = new DatabaseSync(path);
  try {
    assert.equal(after.prepare('SELECT COUNT(*) n FROM wallet_transactions').get()?.n, 0);
    assert.equal(after.prepare('SELECT referred_pilot_id FROM pilot_referrals').get()?.referred_pilot_id, other.pilotId);
    assert.equal(after.prepare('SELECT COUNT(*) n FROM auth_identities').get()?.n, 0);
  } finally { after.close(); }
});
