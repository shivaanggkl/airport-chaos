// Offline only. Supply independently checked identifiers on private stdin.
// No provider calls, recovery codes, customer details or identifiers in the result.
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { firehawkProduct } from '../shared/aircraft-economy.mjs';

function openRestore(path) {
  if (process.argv.length !== 4 || process.argv[2] !== '--isolated-copy' || process.stdin.isTTY ||
      process.env.RENDER || process.env.RENDER_SERVICE_ID || process.env.AIRPORT_CHAOS_PROFILE_DB ||
      !/\/(legacy-)?restore\/profiles\.sqlite$/.test(path) || path.startsWith('/var/data/') ||
      path.startsWith('/private/var/data/') || realpathSync(path) !== path) throw new Error();
  const file = lstatSync(path), dir = lstatSync(dirname(path));
  if (!file.isFile() || file.nlink !== 1 || [file, dir].some(s => s.uid !== process.getuid() || (s.mode & 0o077)) ||
      ['-wal', '-shm', '-journal'].some(s => lstatSync(path + s, { throwIfNoEntry: false }))) throw new Error();
  // An immutable, quiescent restore never needs journal or shared-memory files.
  return new DatabaseSync(pathToFileURL(path).href + '?immutable=1', { readOnly: true });
}

function reconcile(db, evidence) {
  const { sessionId, paymentIntentId, pilotId, accountId, currentPilotId = pilotId, currentAccountId = accountId } = evidence;
  const valid = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,256}$/.test(id);
  if (![sessionId, paymentIntentId, pilotId, currentPilotId].every(valid) || !sessionId.startsWith('cs_live_') ||
      !paymentIntentId.startsWith('pi_') || ![accountId, currentAccountId].every(id => id === null || valid(id)) ||
      ('currentPilotId' in evidence) !== ('currentAccountId' in evidence)) throw new Error();
  db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY');
  const one = (sql, ...args) => {
    const rows = db.prepare(sql + ' LIMIT 2').all(...args);
    return rows.length === 1 ? rows[0] : undefined;
  };
  const purchase = one(`SELECT checkout_session_id,payment_intent_id,pilot_id,account_id,entitled_pilot_id,
      product,entitlement,amount,currency,stripe_mode,status,paid_at,refunded_at,refunded_amount,
      recovery_hash IS NULL AND recovery_created_at IS NULL AS cleared
    FROM firehawk_purchases WHERE checkout_session_id=? OR payment_intent_id=?`, sessionId, paymentIntentId);
  const ledger = one(`SELECT provider_transaction_id,provider_original_id,pilot_id,account_id,product_id,
      entitlement,amount,currency,environment,source,status,revoked_at
    FROM firehawk_purchase_ledger WHERE provider='stripe' AND (provider_transaction_id=? OR provider_original_id=?)`,
    sessionId, paymentIntentId);
  const { productId, entitlement } = firehawkProduct;
  const issues = new Set();
  const check = (ok, label) => { if (!ok) issues.add(label); };
  check(purchase && purchase.checkout_session_id === sessionId && purchase.payment_intent_id === paymentIntentId &&
    purchase.product === productId && purchase.entitlement === entitlement && purchase.stripe_mode === 'live' &&
    purchase.amount === 999 && purchase.currency === 'usd' && purchase.paid_at > 0, 'original_receipt');
  check(purchase?.status === 'refunded' && purchase.refunded_amount === 999 && purchase.refunded_at > 0 &&
    purchase.cleared, 'full_refund');
  check(ledger && ledger.provider_transaction_id === sessionId && ledger.provider_original_id === paymentIntentId &&
    ledger.product_id === productId && ledger.entitlement === entitlement && ledger.source === 'stripe:live' &&
    ledger.environment === 'live' && ledger.amount === 999 && ledger.currency === 'usd' &&
    ledger.status === 'refunded' && ledger.revoked_at > 0, 'refund_ledger');

  // A public pilot ID or a later sign-in alone cannot prove the original buyer.
  if (purchase?.account_id === null || accountId === null) issues.add('legacy_account_unproven');
  check(purchase?.pilot_id === pilotId && purchase?.account_id === accountId &&
    purchase?.entitled_pilot_id === currentPilotId && ledger?.pilot_id === currentPilotId &&
    ledger?.account_id === currentAccountId && (currentPilotId !== pilotId || currentAccountId === accountId),
  'owner_or_transfer');
  for (const [pilot, account] of new Map([[pilotId, accountId], [currentPilotId, currentAccountId]])) {
    check(account && one(`SELECT 1 FROM account_profile_links l JOIN accounts a ON a.account_id=l.account_id
      WHERE l.pilot_id=? AND l.account_id=? AND EXISTS(SELECT 1 FROM auth_identities WHERE account_id=a.account_id)`,
      pilot, account), 'account_link');
    const profile = one('SELECT aircraft_entitlements,credits,sky_tokens,sky_token_deficit FROM player_profiles WHERE pilot_id=?', pilot);
    check(profile && [profile.credits, profile.sky_tokens, profile.sky_token_deficit].every(
      value => Number.isSafeInteger(value) && value >= 0), 'wallet_balance');
    const grants = db.prepare('SELECT source FROM aircraft_entitlement_sources WHERE pilot_id=? AND entitlement=?')
      .all(pilot, entitlement).map(row => row.source);
    const flags = JSON.parse(profile?.aircraft_entitlements ?? '[]');
    check(profile && Array.isArray(flags) && flags.filter(x => x === entitlement || x === 'aircraft:fighter').length ===
      Number(grants.length > 0) && new Set(grants).size === grants.length, 'entitlement');
    for (const source of grants) {
      // Unexpected legacy or further Stripe grants require separate receipt review.
      if (source === 'tester') continue;
      if (source === 'sky_tokens') {
        const debit = one(`SELECT r.transaction_id AS receipt FROM wallet_transactions w
          LEFT JOIN wallet_idempotency_receipts r ON r.transaction_id=w.transaction_id AND r.pilot_id=w.pilot_id
            AND r.idempotency_key=w.idempotency_key AND r.result='APPLIED' AND r.requested_amount=w.amount
            AND r.direction=w.direction AND r.currency=w.currency AND r.balance_after=w.balance_after
          WHERE w.pilot_id=? AND w.currency='SKY_TOKENS' AND w.direction='DEBIT' AND w.reason='SKY_TOKEN_SPEND'
            AND w.amount=2400 AND (w.reference_id='aircraft:fighter' OR w.reference_id LIKE 'cosmetic:firehawk-%')`, pilot);
        check(debit?.receipt, 'token_ownership');
      } else {
        check(one(`SELECT 1 FROM firehawk_purchase_ledger WHERE provider IN ('apple','google') AND
          environment='production' AND status='active' AND entitlement=? AND pilot_id=? AND source=?`,
        entitlement, pilot, source), 'independent_ownership');
      }
    }
  }
  // Direct Firehawk purchases never credit or debit the in-game wallet.
  check(!db.prepare(`SELECT 1 FROM sky_token_purchases WHERE provider='stripe' AND
      (provider_transaction_id=? OR payment_intent_id=?) UNION ALL
    SELECT 1 FROM wallet_transactions WHERE reference_id IN (?,?) LIMIT 1`)
    .get(sessionId, paymentIntentId, sessionId.slice(0, 160), paymentIntentId), 'wallet_collision');
  return [...issues];
}

let db;
try {
  db = openRestore(process.argv[3]);
  const issues = reconcile(db, JSON.parse(readFileSync(0, 'utf8')));
  console.log(JSON.stringify({ status: issues.length ? 'REVIEW' : 'PASS', issues }));
  if (issues.length) process.exitCode = 1;
} catch {
  console.error('BLOCKED - check isolated restore, schema and private evidence.');
  process.exitCode = 2;
} finally {
  db?.close();
}
