import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { on, once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import Stripe from 'stripe';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { skyTokenPacks, type SkyTokenPackId } from '../../shared/sky-token-economy.mjs';
import { initializeDatabase } from './database-migration.js';
import { PlayerProfileStore } from './player-profiles.js';
import { skyTokenStripeCatalog } from './sky-token-payments.js';

test('signed webhooks settle all packs without an open browser, across failures, refunds and restart', { timeout: 45_000 }, async t => {
  const root = mkdtempSync(join(tmpdir(), 'offline-checkout-'));
  const path = join(root, 'profiles.sqlite');
  const fixture = join(root, 'responses.json');
  initializeDatabase(path);
  const profiles = new PlayerProfileStore(path);
  const db = new DatabaseSync(path);
  const now = Date.now();
  function account() {
    const pilotId = randomUUID(), accountId = randomUUID(), token = randomBytes(32).toString('base64url');
    profiles.getOrCreate(pilotId, 'Pilot');
    db.prepare('INSERT INTO accounts VALUES (?,?,?)').run(accountId, now, now);
    db.prepare('INSERT INTO account_profile_links VALUES (?,?,?)').run(accountId, pilotId, now);
    db.prepare('INSERT INTO pilot_sessions(token_hash,pilot_id,account_id,created_at,last_seen_at,expires_at) VALUES (?,?,?,?,?,?)')
      .run(createHash('sha256').update(token).digest('hex'), pilotId, accountId, now, now, now + 600000);
    return { pilotId, accountId, cookie: 'airport_chaos_session=' + token };
  }
  const owner = account(), other = account();
  // Before account linking and the price change, a direct purchase was $9.99.
  const legacy = { session: 'cs_test_historical', payment: 'pi_historical', amount: 999 };
  db.prepare(`INSERT INTO firehawk_purchases
    (stripe_event_id,checkout_session_id,payment_intent_id,pilot_id,entitled_pilot_id,entitlement,product,
     amount,currency,status,stripe_mode,created_at,paid_at) VALUES(?,?,?,?,?,?,?,?,'usd','paid','test',?,?)`)
    .run('evt_original', legacy.session, legacy.payment, owner.pilotId, owner.pilotId,
      firehawkProduct.entitlement, firehawkProduct.productId, legacy.amount, now, now);
  profiles.grantAircraftEntitlements(owner.pilotId, ['fighter'], 'stripe:test');
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const address = probe.address();
  assert.ok(address && typeof address !== 'string');
  await new Promise<void>(resolve => probe.close(() => resolve()));
  const origin = 'http://127.0.0.1:' + address.port;
  const secret = 'whsec_' + randomBytes(16).toString('hex');
  const key = 'sk_' + 'test_' + randomBytes(16).toString('hex');
  const stripe = new Stripe(key);
  async function start() {
    const child = spawn(process.execPath, ['--import', 'tsx', '--import', './server/src/fixtures/stripe-offline.mjs', 'server/src/index.ts'], {
      cwd: new URL('../../', import.meta.url), stdio: ['ignore', 'pipe', 'pipe'],
      env: { NODE_ENV: 'test', PORT: String(address.port), AIRPORT_CHAOS_PROFILE_DB: path, AIRPORT_CHAOS_WEB_ORIGIN: origin,
        STRIPE_MODE: 'test', STRIPE_SECRET_KEY: key, STRIPE_WEBHOOK_SECRET: secret, STRIPE_FIXTURE: fixture,
        AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED: 'false' },
    });
    child.stderr.resume();
    const stop = async () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const closed = once(child, 'exit');
      child.kill();
      await closed;
    };
    try {
      for await (const [line] of on(child.stdout, 'data', { close: ['end'], signal: AbortSignal.timeout(15000) }))
        if (line.toString().includes('healthy and listening')) break;
      assert.equal(child.exitCode, null);
      child.stdout.resume();
      return stop;
    } catch (error) { await stop(); throw error; }
  }
  let stop = await start();
  t.after(async () => { await stop(); db.close(); rmSync(root, { recursive: true, force: true }); });

  const send = async (type: string, object: object, tamper = false) => {
    const payload = JSON.stringify({ id: 'evt_' + randomUUID(), object: 'event', type, created: Math.floor(now/1000), livemode: false, data: { object } });
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
    const response = await fetch(origin + '/api/stripe/webhook', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'stripe-signature': signature }, body: tamper ? payload + ' ' : payload });
    await response.text();
    return response.status;
  };
  const state = (tokens: number, purchases: number, operations: number) => {
    assert.deepEqual(profiles.walletBalances(owner.pilotId), { credits: 0, skyTokens: tokens });
    assert.equal(profiles.walletBalances(other.pilotId)?.skyTokens, 0);
    for (const [table, count] of [['sky_token_purchases', purchases], ['wallet_transactions', operations], ['wallet_idempotency_receipts', operations]])
      assert.equal(db.prepare('SELECT COUNT(*) n FROM ' + table).get()!.n, count, String(table));
  };
  const completed = 'checkout.session.completed';
  const headers = { Origin: origin, Cookie: owner.cookie, 'Content-Type': 'application/json' };
  const catalog = await fetch(origin + '/api/sky-tokens/catalog', { headers });
  assert.equal(catalog.status, 200);
  assert.deepEqual(await catalog.json(), {
    enabled: false, checkoutEnabled: false, recoveryEnabled: false, spendingEnabled: true,
    packs: Object.entries(skyTokenPacks).map(([id, pack]) => ({ id, tokens: pack.tokens, usdCents: pack.usdCents })),
  });
  for (const [path, status] of [['sky-tokens', 403], ['firehawk', 409]] as const) {
    const blocked = await fetch(origin + '/api/' + path + '/checkout', {
      method: 'POST', headers, body: JSON.stringify({ packId: 'SKY_TOKENS_100' }),
    });
    assert.equal(blocked.status, status);
  }
  state(0, 0, 0);

  const historicalStatus = async () => {
    const response = await fetch(origin + '/api/firehawk/purchase-status?sessionId=' + legacy.session, { headers });
    assert.equal(response.status, 200);
    return await response.json() as { status: string; recoveryCode?: string };
  };
  const original = await historicalStatus();
  assert.equal(original.status, 'completed');
  assert.ok(original.recoveryCode);
  const refundLegacy = async (amount: number, refunded: number) => {
    const charge = { id: 'ch_historical', payment_intent: legacy.payment, paid: true, captured: true,
      amount, amount_refunded: refunded, currency: 'usd', livemode: false };
    const intent = { id: legacy.payment, latest_charge: charge, status: 'succeeded', amount, amount_received: amount,
      currency: 'usd', livemode: false, metadata: { pilotId: owner.pilotId, product: firehawkProduct.productId,
        entitlement: firehawkProduct.entitlement } };
    const refund = { id: 're_historical', charge: charge.id, payment_intent: intent.id, amount: refunded,
      status: 'succeeded', currency: 'usd' };
    writeFileSync(fixture, JSON.stringify({ session: { id: legacy.session }, intent, refunds: [refund] }));
    return send('charge.refunded', charge);
  };
  const legacyState = (refunded: number) => {
    const full = refunded === legacy.amount;
    const row = db.prepare(`SELECT p.amount,p.refunded_amount,p.status,l.status AS ledger,p.recovery_hash IS NULL AS cleared
      FROM firehawk_purchases p JOIN firehawk_purchase_ledger l ON l.provider_transaction_id=p.checkout_session_id
      WHERE l.provider='stripe' AND p.checkout_session_id=?`).get(legacy.session);
    assert.deepEqual({ ...row }, { amount: legacy.amount, refunded_amount: refunded, status: full ? 'refunded' : 'paid',
      ledger: full ? 'refunded' : 'active', cleared: Number(full) });
    assert.equal(profiles.getOrCreate(owner.pilotId, 'Pilot').aircraftEntitlements.includes(firehawkProduct.entitlement), !full);
  };
  legacyState(0);
  db.exec(`INSERT INTO firehawk_purchases
    (stripe_event_id,checkout_session_id,payment_intent_id,pilot_id,entitlement,product,amount,currency,status,stripe_mode,created_at,paid_at)
    SELECT 'evt_conflict','cs_test_conflict',payment_intent_id,pilot_id,entitlement,product,amount,currency,status,stripe_mode,created_at,paid_at
    FROM firehawk_purchases WHERE stripe_event_id='evt_original'`);
  assert.equal(await refundLegacy(legacy.amount, legacy.amount), 400);
  legacyState(0);
  db.exec("DELETE FROM firehawk_purchases WHERE stripe_event_id='evt_conflict'");
  assert.equal(await refundLegacy(2400, 2400), 400);
  legacyState(0);
  assert.equal(await refundLegacy(legacy.amount, 250), 200);
  legacyState(250);
  assert.equal(await refundLegacy(legacy.amount, legacy.amount), 200);
  legacyState(legacy.amount);
  assert.equal((await historicalStatus()).status, 'pending');
  state(0, 0, 0);
  let balance = 0, count = 0;
  for (const packId of Object.keys(skyTokenPacks) as SkyTokenPackId[]) {
    const { tokens, usdCents: amount } = skyTokenPacks[packId];
    const metadata = { purchaseType: 'sky_tokens', pilotId: owner.pilotId, accountId: owner.accountId, packId };
    const session = { id: 'cs_test_' + tokens, metadata, payment_intent: 'pi_test_' + tokens, mode: 'payment', status: 'complete',
      payment_status: 'paid', currency: 'usd', amount_total: amount, livemode: false };
    const charge = { id: 'ch_test_' + tokens, payment_intent: session.payment_intent, livemode: false, currency: 'usd',
      captured: true, paid: true, amount, amount_refunded: 0 };
    const intent = { id: session.payment_intent, metadata, livemode: false, status: 'succeeded', amount, amount_received: amount,
      currency: 'usd', latest_charge: charge };
    const line = { price: { id: skyTokenStripeCatalog[packId].test }, quantity: 1 };
    const refunds: object[] = [];
    const publish = () => writeFileSync(fixture, JSON.stringify({ session, lines: [line], intent, refunds }));
    publish();
    if (tokens === 100) {
      assert.equal(await send(completed, session, true), 400);
      await send('checkout.session.expired', session);
      await send('checkout.session.async_payment_failed', session);
      for (const change of [{ amount_total: 1 }, { currency: 'eur' }, { payment_status: 'unpaid' },
        { metadata: { ...metadata, accountId: other.accountId } }]) {
        const invalid = { ...session, ...change };
        writeFileSync(fixture, JSON.stringify({ session: invalid, lines: [line], intent: { ...intent, metadata: invalid.metadata }, refunds }));
        await send(completed, invalid);
        state(0, 0, 0);
      }
      line.quantity = 2; publish();
      assert.equal(await send(completed, session), 400);
      line.quantity = 1; publish();
      const status = async (cookie: string) => {
        const response = await fetch(origin + '/api/sky-tokens/purchase-status?sessionId=' + session.id, { headers: { Cookie: cookie, Origin: origin } });
        assert.equal(response.status, 200);
        return (await response.json() as { status: string }).status;
      };
      assert.notEqual(await status(owner.cookie), 'paid');
      db.exec("CREATE TRIGGER fail_checkout BEFORE INSERT ON sky_token_purchases BEGIN SELECT RAISE(ABORT,'test interruption'); END");
      assert.equal(await send(completed, session), 400);
      db.exec('DROP TRIGGER fail_checkout');
      state(0, 0, 0);
      await stop();
      stop = await start();
      assert.equal(await refundLegacy(legacy.amount, legacy.amount), 200);
      legacyState(legacy.amount);
      state(0, 0, 0);
      publish();
      assert.equal(await send('checkout.session.async_payment_succeeded', session), 200);
      assert.equal(await status(owner.cookie), 'paid');
      assert.notEqual(await status(other.cookie), 'paid');
    }
    const refund = { id: 're_test_' + tokens, charge: charge.id, payment_intent: intent.id, status: 'succeeded',
      currency: 'usd', amount: 25 };
    if (tokens === 500) {
      charge.amount_refunded = 25;
      refunds.push(refund);
      publish();
      await send('charge.refunded', charge);
      state(balance, count, count);
    }
    assert.deepEqual(await Promise.all([send(completed, session), send(completed, session)]), [200, 200]);
    balance += tokens - charge.amount_refunded;
    count++;
    state(balance, count, count);
    if (tokens === 2400) {
      charge.amount_refunded = 25;
      refunds.push(refund);
      for (const status of ['pending', 'failed']) {
        refund.status = status; publish();
        await send('refund.updated', refund);
        if (status === 'failed') assert.equal(await send('refund.failed', refund), 200);
        state(balance, count, count);
      }
      refund.status = 'succeeded'; publish();
      assert.equal(await send('refund.updated', refund), 200);
      state(balance - 25, 4, 5);
      await stop();
      stop = await start();
      refunds.push({ ...refund, id: 're_final', amount: amount - 25 });
      charge.amount_refunded = amount; publish();
      assert.equal(await send('charge.refunded', charge), 200);
      assert.equal(await send('charge.refunded', charge), 200);
      assert.equal(await send(completed, session), 200);
      state(balance - tokens, 4, 6);
    }
  }
});
