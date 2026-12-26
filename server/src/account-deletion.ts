import { createHash } from 'node:crypto';
import { lstatSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { bluejayRoyalSkyId } from '../../shared/cosmetics.mjs';
import { checkIntegrity, checkSchema, schemaVersion } from './database-schema.js';
import { deletionProofKey } from './session-auth.js';
import type { ReleaseEnvironment } from './release-config.js';

// This is a private operator operation. Never accept these attestations over HTTP.
type Subject = { pilotId: string; accountId: string };
type Provider = 'apple' | 'google';
type Review = { caseId: string; providers: Provider[]; revoked: Provider[]; googleWebRevoked: boolean; holds: string[]; expiredPurchases: number; pendingReferrals: number };
type Approval = Subject & {
  caseId: string; ownerVerified: boolean; financialReviewComplete: boolean; writersStopped: boolean;
  settlementRef?: string; referralRef?: string;
  revocations: Partial<Record<Provider, { status: string; evidenceRef: string }>>;
};

function requireSafe(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Error('[deletion] ' + reason);
}

function digest(...values: unknown[]) {
  return createHash('sha256').update(JSON.stringify(values)).digest('hex');
}

// Compare the independent operator register with the existing transactional
// deletion markers on an isolated restore. Never infer approval from the copy.
export function checkPrivacyRestore(path: string, environment: ReleaseEnvironment, input: unknown) {
  const register = input as { environment: string; holds: number; markers: unknown[] };
  requireSafe(environment !== 'unknown' && lstatSync(path).isFile() && register?.environment === environment &&
    register.holds === 0 && Array.isArray(register.markers), 'Verify environment and resolve all privacy holds.');
  const expected = new Set(register.markers);
  requireSafe(expected.size === register.markers.length &&
    register.markers.every(marker => typeof marker === 'string' && /^[a-f0-9]{64}$/.test(marker)),
    'Invalid deletion register.');
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec('PRAGMA trusted_schema=OFF; BEGIN');
    requireSafe(checkSchema(db) === schemaVersion, 'Current schema required.');
    const message = 'Deletion register mismatch. Keep the restore isolated.';
    for (const { key } of db.prepare("SELECT key FROM profile_store_metadata WHERE key GLOB 'deletion:*'").iterate())
      requireSafe(expected.delete(String(key).slice('deletion:'.length)), message);
    requireSafe(!expected.size, message);
    return { matched: register.markers.length };
  } finally { db.close(); }
}

function review(db: DatabaseSync, environment: ReleaseEnvironment, subject: Subject, now: number): Review {
  const { pilotId, accountId } = subject;
  const request = db.prepare('SELECT requested_at FROM account_deletion_requests WHERE pilot_id=? AND account_id=?')
    .get(pilotId, accountId);
  requireSafe(request && db.prepare('SELECT 1 FROM player_profiles WHERE pilot_id=?').get(pilotId), 'No matching authenticated request.');
  const link = db.prepare('SELECT account_id,linked_at FROM account_profile_links WHERE pilot_id=?').get(pilotId);
  requireSafe((link?.account_id ?? '') === accountId && (!link || Number(link.linked_at) <= Number(request.requested_at)),
    'Account link changed. Obtain a new request.');
  const identities = accountId ? db.prepare(`SELECT identity_id,provider,provider_subject,updated_at FROM auth_identities
    WHERE account_id=? ORDER BY identity_id`).all(accountId) : [];
  requireSafe(!accountId || identities.length, 'Verify account ownership.');
  const proof = db.prepare('SELECT value FROM profile_store_metadata WHERE key=?').get(deletionProofKey(pilotId, accountId));
  requireSafe(typeof proof?.value === 'string', 'Request needs fresh verification.');
  const { verifiedAt, method, revocation } = JSON.parse(proof.value);
  requireSafe(Number.isSafeInteger(verifiedAt) && verifiedAt >= Number(request.requested_at) && verifiedAt <= now,
    'Request needs fresh verification.');
  const providers: Provider[] = [];
  const revoked: Provider[] = [];
  for (const { provider } of identities) {
    if (provider === 'password') continue;
    requireSafe(provider === 'apple' || provider === 'google', 'Unrecognized identity provider.');
    requireSafe(!providers.includes(provider) && !revoked.includes(provider), 'Multiple grants from one provider require individual review.');
    // Historical proofs predate project separation. Neither they nor a new
    // web grant prove that other Google connections have been resolved.
    if (provider === 'apple' && provider === method && revocation === 'revoked') revoked.push(provider);
    else providers.push(provider);
  }
  const holds: string[] = [];
  const referrals = db.prepare(`SELECT referred_pilot_id,referrer_pilot_id,status FROM pilot_referrals
    WHERE referred_pilot_id=? OR referrer_pilot_id=? ORDER BY referred_pilot_id`).all(pilotId, pilotId);
  const pendingReferrals = referrals.filter(row => row.status === 'pending').length;
  if (db.prepare("SELECT 1 FROM sky_duel_matches WHERE (pilot_a=? OR pilot_b=?) AND status!='SETTLED' LIMIT 1")
    .get(pilotId, pilotId)) holds.push('unsettled-duel');
  if (db.prepare(`SELECT 1 FROM rewarded_ad_attempts WHERE pilot_id=? AND status IN
    ('CREATED','AD_STARTED','PENDING_VERIFICATION') AND expires_at>? LIMIT 1`).get(pilotId, now)) holds.push('pending-ad');
  let expiredPurchases = 0;
  // Expired checkout windows can still represent a delayed native purchase.
  // Bind approval to the reviewed purchase and wallet state, including reversals.
  const state = createHash('sha256');
  for (const table of ['sky_token_purchase_contexts', 'firehawk_purchase_contexts', 'sky_token_purchases',
    'firehawk_purchase_ledger', 'firehawk_purchases', 'wallet_transactions']) {
    const transferred = table === 'firehawk_purchases';
    const query = db.prepare(`SELECT * FROM ${table} WHERE pilot_id=?${transferred ? ' OR entitled_pilot_id=?' : ''} ORDER BY rowid`);
    state.update(table);
    for (const row of query.iterate(...(transferred ? [pilotId, pilotId] : [pilotId]))) {
      state.update(JSON.stringify(row));
      if (row.consumed_at !== null) continue;
      if (Number(row.expires_at) > now) {
        if (!holds.includes('pending-purchase')) holds.push('pending-purchase');
      } else if (row.intent !== 'restore') expiredPurchases++;
    }
  }
  const caseId = digest(environment, pilotId, accountId, request.requested_at, link?.linked_at, identities,
    state.digest('hex'), proof.value, holds, expiredPurchases, referrals);
  const googleWebRevoked = method === 'google' && revocation === 'web-revoked';
  return { caseId, providers, revoked, googleWebRevoked, holds, expiredPurchases, pendingReferrals };
}

function validReference(value: unknown) {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(value);
}

function approve(input: Approval, current: Review) {
  requireSafe(current.caseId === input.caseId, 'Case changed. Repeat review.');
  requireSafe(!current.holds.length, 'Outstanding transactions. Repeat review after reconciliation.');
  requireSafe(input.ownerVerified === true && input.financialReviewComplete === true && input.writersStopped === true,
    'Ownership, settlement and offline confirmations required.');
  requireSafe((!input.accountId && !current.expiredPurchases) || validReference(input.settlementRef),
    'Verify checkout settlement and expired purchase bindings.');
  requireSafe(!current.pendingReferrals || validReference(input.referralRef), 'Review pending referral rights.');
  // Unresolved grants require a provider receipt or a documented no-token disconnect notice.
  const receipts = input.revocations;
  requireSafe(receipts && typeof receipts === 'object' && !Array.isArray(receipts) &&
    Object.keys(receipts).length === current.providers.length, 'Check provider evidence.');
  const references = new Set<string>();
  for (const provider of current.providers) {
    const evidence = receipts[provider];
    requireSafe((evidence?.status === 'revoked' || evidence?.status === 'no-grant-notice') && validReference(evidence.evidenceRef) &&
      !references.has(evidence.evidenceRef), 'Missing or unfinished provider revocation.');
    references.add(evidence.evidenceRef);
  }
}

const progressTables = [
  'analytics_events', 'analytics_sessions', 'pilot_activation_receipts', 'pilot_network_security',
  'pilot_referral_codes', 'pilot_public_profiles', 'pilot_achievements', 'pilot_records',
  'pilot_progression', 'pilot_xp_ledger', 'pilot_verified_distance_progress', 'pilot_training_film',
  'pilot_training_slides', 'pilot_tutorial_state', 'pilot_tutorial_steps', 'pilot_chaos_events',
  'pilot_seasons', 'pilot_season_contributions', 'pilot_weekly_events', 'weekly_leaderboard',
  'pilot_equipped_cosmetics', 'pilot_profile_cosmetic_equipment', 'pilot_daily_rewards',
  'pilot_intercity_routes', 'pilot_intercity_completions', 'pilot_portal_flights',
  'journey_continuations', 'journey_access_grants', 'journey_qa_unlocked_pilots', 'journey_completions', 'journey_attempts',
  'firehawk_mission_failures', 'firehawk_promo_impressions', 'sky_duel_ratings', 'rewarded_ad_windows',
  'firehawk_purchase_contexts', 'sky_token_purchase_contexts',
];

function erase(db: DatabaseSync, { pilotId, accountId }: Subject) {
  const sessions = "SELECT token_hash FROM pilot_sessions WHERE pilot_id=? OR account_id=NULLIF(?,'')";
  db.prepare(`DELETE FROM websocket_tickets WHERE pilot_id=? OR session_token_hash IN (${sessions})`).run(pilotId, pilotId, accountId);
  db.prepare(`DELETE FROM oauth_flows WHERE session_token_hash IN (${sessions}) OR account_id=NULLIF(?,'')`).run(pilotId, accountId, accountId);
  db.prepare("DELETE FROM pilot_sessions WHERE pilot_id=? OR account_id=NULLIF(?,'')").run(pilotId, accountId);
  if (accountId) {
    // Foreign keys cascade only to this account's sign-in identities and profile link.
    requireSafe(db.prepare('DELETE FROM accounts WHERE account_id=?').run(accountId).changes === 1, 'Account changed.');
  }
  for (const table of ['push_flights', 'push_devices', 'push_jobs', 'push_accounts'])
    db.prepare(`DELETE FROM ${table} WHERE pilot=?`).run(pilotId);
  for (const table of progressTables) db.prepare(`DELETE FROM ${table} WHERE pilot_id=?`).run(pilotId);

  // A transferred historical purchase can belong to a different current pilot.
  db.prepare('UPDATE firehawk_purchases SET customer_email=NULL WHERE pilot_id=?').run(pilotId);
  // NULL would mint another code for a transferred purchase's original buyer.
  db.prepare(`UPDATE firehawk_purchases SET recovery_hash='revoked:'||hex(randomblob(16)),recovery_created_at=NULL
    WHERE COALESCE(entitled_pilot_id,pilot_id)=?`).run(pilotId);
  db.prepare(`DELETE FROM rewarded_ad_attempts WHERE pilot_id=? AND wallet_transaction_id IS NULL AND
    NOT EXISTS (SELECT 1 FROM rewarded_ad_provider_transactions t WHERE t.attempt_id=rewarded_ad_attempts.attempt_id)`).run(pilotId);
  db.prepare(`UPDATE pilot_referrals SET referred_network_id=NULL,referrer_network_id=NULL,gameplay_ms=0,qualified_action=0
    WHERE referred_pilot_id=? OR referrer_pilot_id=?`).run(pilotId, pilotId);
  const removeProof = db.prepare('DELETE FROM profile_store_metadata WHERE key=?');
  for (const row of db.prepare('SELECT account_id FROM account_deletion_requests WHERE pilot_id=?').all(pilotId))
    removeProof.run(deletionProofKey(pilotId, String(row.account_id)));
  db.prepare('DELETE FROM account_deletion_requests WHERE pilot_id=?').run(pilotId);

  // The ledger and refund handlers depend on the original opaque IDs and balances.
  // Keep no sign-in path, public name, equipped selections or playable progress.
  const financial = db.prepare(`SELECT 1 FROM player_profiles p WHERE pilot_id=? AND (
    credits<>0 OR sky_tokens<>0 OR sky_token_deficit<>0 OR owned_aircraft!='["trainer"]' OR aircraft_entitlements!='[]'
    OR EXISTS(SELECT 1 FROM wallet_transactions WHERE pilot_id=p.pilot_id)
    OR EXISTS(SELECT 1 FROM wallet_idempotency_receipts WHERE pilot_id=p.pilot_id)
    OR EXISTS(SELECT 1 FROM sky_token_purchases WHERE pilot_id=p.pilot_id)
    OR EXISTS(SELECT 1 FROM firehawk_purchase_ledger WHERE pilot_id=p.pilot_id)
    OR EXISTS(SELECT 1 FROM firehawk_purchases WHERE pilot_id=p.pilot_id OR entitled_pilot_id=p.pilot_id)
    OR EXISTS(SELECT 1 FROM aircraft_entitlement_sources WHERE pilot_id=p.pilot_id)
    OR EXISTS(SELECT 1 FROM pilot_cosmetics WHERE pilot_id=p.pilot_id AND cosmetic_id<>?)
    OR EXISTS(SELECT 1 FROM pilot_profile_cosmetic_ownership WHERE pilot_id=p.pilot_id)
    OR EXISTS(SELECT 1 FROM pilot_referrals WHERE referrer_pilot_id=p.pilot_id OR referred_pilot_id=p.pilot_id)
    OR EXISTS(SELECT 1 FROM sky_duel_matches WHERE pilot_a=p.pilot_id OR pilot_b=p.pilot_id)
    OR EXISTS(SELECT 1 FROM pilot_daily_reward_claims WHERE pilot_id=p.pilot_id)
    OR EXISTS(SELECT 1 FROM rewarded_ad_attempts WHERE pilot_id=p.pilot_id)
  )`).get(pilotId, bluejayRoyalSkyId);
  if (financial) {
    db.prepare(`UPDATE player_profiles SET pilot_name='Deleted pilot',legacy_imported=1,selected_aircraft='trainer',
      score=0,total_distance=0,successful_landings=0,kills=0,deaths=0,discoveries='{}',challenge_completions=0,
      event_completions=0,objectives='{}',mastery='{}',missions='{}'
      WHERE pilot_id=?`).run(pilotId);
  } else {
    db.prepare('DELETE FROM pilot_session_migrations WHERE pilot_id=?').run(pilotId);
    db.prepare('DELETE FROM pilot_cosmetics WHERE pilot_id=?').run(pilotId);
    requireSafe(db.prepare('DELETE FROM player_profiles WHERE pilot_id=?').run(pilotId).changes === 1, 'Pilot changed.');
    // Only this verified deletion can intentionally remove the final player.
    // The existing first-player trigger arms the empty-database guard again.
    db.exec('UPDATE database_release SET has_players=0 WHERE NOT EXISTS (SELECT 1 FROM player_profiles)');
  }
}

// Writers, including push workers and active sockets, must be stopped before fulfillment.
export function processDeletion(path: string, environment: ReleaseEnvironment, input: unknown, apply: boolean) {
  requireSafe(environment !== 'unknown' && lstatSync(path).isFile(), 'Verify deployment and storage.');
  const subject = input as Approval;
  requireSafe(subject && typeof subject.pilotId === 'string' && subject.pilotId.length > 0 &&
    typeof subject.accountId === 'string', 'Expected an exact request scope.');
  const db = new DatabaseSync(path, { readOnly: !apply });
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=0');
    db.exec(apply ? 'PRAGMA secure_delete=ON; PRAGMA locking_mode=EXCLUSIVE; BEGIN EXCLUSIVE' : 'BEGIN');
    requireSafe(checkSchema(db) === schemaVersion, 'Current schema required.');
    const key = 'deletion:' + digest(environment, subject.pilotId, subject.accountId, subject.caseId);
    if (apply && db.prepare('SELECT 1 FROM profile_store_metadata WHERE key=?').get(key))
      return { status: 'already-completed' };
    const current = review(db, environment, subject, Date.now());
    if (!apply) return { ...current, marker: digest(environment, subject.pilotId, subject.accountId, current.caseId) };
    approve(subject, current);
    checkIntegrity(db);
    erase(db, subject);
    db.prepare('INSERT INTO profile_store_metadata(key,value) VALUES(?,?)').run(key, new Date().toISOString());
    checkSchema(db);
    checkIntegrity(db);
    db.exec('COMMIT');
    return { status: 'completed' };
  } finally {
    if (db.isTransaction) db.exec('ROLLBACK');
    db.close();
  }
}
