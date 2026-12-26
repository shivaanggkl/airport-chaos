// The migration test copies this script into a temporary archive of the pinned main revision.
// Only these legacy constructors define the source schema. Never start an application server.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { AnalyticsStore } from './analytics.ts';
import { FirehawkPayments } from './firehawk-payments.ts';
import { NativePurchaseLedger } from './native-purchases.ts';
import { PlayerProfileStore } from './player-profiles.ts';
import { RewardedAdStore } from './rewarded-ads.ts';
import { PilotSessionStore } from './session-auth.ts';
import { TrialNetworkGuard } from './trial-network-guard.ts';
import { ECONOMY_VERSION } from '../../shared/aircraft-economy.mjs';

assert.equal(ECONOMY_VERSION, 3);
const rollback = process.argv[2] === 'rollback';
const path = rollback ? 'rollback.sqlite' : 'synthetic.sqlite';
const profiles = new PlayerProfileStore(path);
new AnalyticsStore(path);
new FirehawkPayments(path);
new NativePurchaseLedger(path);
new RewardedAdStore(path);
new TrialNetworkGuard(path);
new PilotSessionStore(path);

if (rollback) {
  // An old binary can open this schema but its user-facing catalog is incompatible.
  const profile = profiles.getOrCreate('google-pilot', 'Google');
  assert.ok(profile.unlockedAircraft.includes('cargo'));
  assert.equal(profile.cosmetics.equipped['livery:trainer'], 'bluejay-skybolt');
  process.exit(0);
}

const db = new DatabaseSync(path);
const now = Date.now();
for (const id of ['new', 'guest-without-session', 'google-pilot', 'apple-pilot', 'tester']) profiles.getOrCreate(id, id);
for (const provider of ['google', 'apple']) {
  const account = provider + '-account', pilot = provider + '-pilot';
  db.prepare('INSERT INTO accounts VALUES (?,?,?)').run(account, now, now);
  db.prepare('INSERT INTO account_profile_links VALUES (?,?,?)').run(account, pilot, now);
  db.prepare(`INSERT INTO auth_identities(identity_id,account_id,provider,provider_subject,created_at,updated_at)
    VALUES (?,?,?,?,?,?)`).run(provider, account, provider, provider + '-subject', now, now);
  db.prepare(`INSERT INTO pilot_sessions(token_hash,pilot_id,account_id,created_at,last_seen_at,expires_at)
    VALUES (?,?,?,?,?,?)`).run(provider + '-session', pilot, account, now, now, now + 86_400_000);
  db.prepare('UPDATE player_profiles SET legacy_imported=1 WHERE pilot_id=?').run(pilot);
  assert.ok(profiles.recordVerifiedSkyTokenPurchase({
    pilotId: pilot, accountId: account, provider: 'stripe', transactionId: provider + '-receipt',
    packId: 'SKY_TOKENS_500', productId: 'test-pack', environment: 'live',
  }).applied);
}

assert.ok(profiles.purchaseAircraftWithSkyTokens('google-pilot', 'cargo').ok);
assert.ok(profiles.refundVerifiedSkyTokenPurchase('stripe', 'google-receipt', 500).applied);
assert.ok(profiles.awardServerRewardOnce('google-pilot', 'first-flight', 5000, {}, 'MISSION_REWARD').awarded);
assert.ok(profiles.purchaseCosmetic('google-pilot', 'mammoth-arctic-rescue').purchased);
assert.ok(profiles.equipCosmetic('google-pilot', 'mammoth-arctic-rescue').ok);
assert.equal(profiles.equipAircraft('google-pilot', 'cargo').selectedAircraft, 'cargo');
assert.ok(profiles.claimDailyReward('google-pilot', now).claimed);
profiles.grantAircraftEntitlements('tester', ['fighter'], 'tester');
profiles.grantAircraftEntitlements('apple-pilot', ['fighter'], 'stripe:live');
for (const [index, amount] of [100_000, 100_000, 1_234].entries())
  assert.ok(profiles.awardServerRewardOnce('guest-without-session', 'historical-' + index, amount).awarded);
profiles.requestFighterTrial('guest-without-session');
profiles.activateFighterTrial('guest-without-session', now - 400_000);
assert.equal(profiles.consumeExpiredFighterTrial('guest-without-session', now).fighterTrial.status, 'consumed');

db.exec(`
  INSERT INTO pilot_referrals(referred_pilot_id,referrer_pilot_id,status,created_at,attribution_version)
    VALUES('apple-pilot','google-pilot','pending',${now},1);
  INSERT INTO firehawk_purchases(stripe_event_id,checkout_session_id,payment_intent_id,pilot_id,entitlement,product,
    amount,currency,status,stripe_mode,created_at,paid_at,entitled_pilot_id,account_id,recovery_hash)
    VALUES('event','checkout','payment','apple-pilot','REDSPEAR_FIGHTER_PREMIUM','firehawk',2400,'usd',
      'paid','live',${now},${now},'apple-pilot','apple-account','synthetic-recovery');
  INSERT INTO firehawk_purchases(stripe_event_id,checkout_session_id,payment_intent_id,pilot_id,entitlement,product,
    amount,currency,status,stripe_mode,created_at,paid_at,entitled_pilot_id,refunded_amount,refunded_at)
    VALUES('legacy-event','legacy-checkout','legacy-payment','guest-without-session','REDSPEAR_FIGHTER_PREMIUM',
      'firehawk',999,'usd','refunded','live',${now},${now},'guest-without-session',999,${now});
  INSERT INTO analytics_events(event_name,pilot_id,source,environment,host,created_at)
    VALUES('aircraft_unlocked','tester','tester_code','production','example.invalid',${now});
  INSERT INTO firehawk_trial_network_usage VALUES ('synthetic-network',${now},${now + 86_400_000});
  UPDATE player_profiles SET discoveries='{"dallas":["dfw"]}',
    missions='{"dallas":{"completions":{"first-flight":{"count":1,"lastCompletedAt":${now}}}}}'
    WHERE pilot_id='guest-without-session';
  UPDATE pilot_progression SET xp=7500 WHERE pilot_id='guest-without-session';
  INSERT INTO pilot_tutorial_state(pilot_id,version,status,updated_at,completed_at)
    VALUES('guest-without-session','tutorial_v1','completed',${now},${now});
  INSERT INTO pilot_weekly_events VALUES('google-pilot','event',7,${now},${now});
  INSERT INTO weekly_leaderboard VALUES('dallas','week','landings','google-pilot','Google',7,${now});
  INSERT INTO pilot_intercity_completions VALUES('google-pilot','route',${now - 1000},${now},250);
`);
assert.ok(profiles.qualifyReferral('apple-pilot', now).inviterRewarded);
new NativePurchaseLedger(path); // Import the historical Firehawk receipt as on a normal restart.
db.close();
