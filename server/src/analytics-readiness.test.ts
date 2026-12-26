import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { type TestContext } from 'node:test';
import { productAnalyticsSessionId, recordProductIntent } from '../../client/src/product-analytics.js';
import { AnalyticsStore, analyticsDeployment } from './analytics.js';
import { parseClientIntent } from './analytics-catalog.js';
import { initializeDatabase, migrateDatabase } from './database-migration.js';
import { checkSchema, schemaVersion } from './database-schema.js';
import { PlayerProfileStore } from './player-profiles.js';
import { PlayerWallet } from './player-wallet.js';
import { PilotSessionStore } from './session-auth.js';

const day = 86_400_000;
function fixture(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), 'airport-report-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return { cwd, path: join(cwd, 'fixture.sqlite') };
}

test('v1 fingerprint checked before additive upgrade, repeated startup preserves receipts and requests', t => {
  const { cwd, path } = fixture(t);
  const archive = execFileSync('git', ['archive', '46ea18104cc663d5012feb469b1c0a1d5860c610', 'server/src', 'server/package.json', 'shared', 'docs/advertising-p0-inventory.json', 'docs/advertising-p1-qualification.json'], {
    cwd: new URL('../../', import.meta.url), maxBuffer: 32 * 1024 * 1024,
  });
  execFileSync('tar', ['-xf', '-'], { cwd, input: archive });
  symlinkSync(new URL('../../node_modules', import.meta.url), join(cwd, 'node_modules'), 'dir');
  execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e',
    "import {initializeDatabase} from './server/src/database-migration.ts'; initializeDatabase('fixture.sqlite')"],
    { cwd, env: { NODE_ENV: 'test', PATH: process.env.PATH } });
  const db = new DatabaseSync(path);
  t.after(() => db.close());
  assert.equal(checkSchema(db), 1);
  db.exec('CREATE TABLE unexpected(value TEXT)');
  assert.throws(() => migrateDatabase(path), /checking the existing schema/);
  db.exec('DROP TABLE unexpected');
  db.exec("INSERT INTO analytics_events(event_name,pilot_id,environment,host,source,created_at) VALUES('firehawk_restore_succeeded','old','qa','localhost','old-ref',1)");
  migrateDatabase(path);
  assert.equal(checkSchema(db), schemaVersion);
  const analytics = new AnalyticsStore(path, undefined, true);
  const context = { pilotId: 'old', ...analyticsDeployment('local') };
  analytics.recordEvent(context, 'firehawk_restore_succeeded', { source: 'old-ref' });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM analytics_events WHERE event_name='firehawk_restore_succeeded'").get()?.n, 1);
  assert.equal(analytics.recordActivation(context, 1), true);
  analytics.prune(180 * day + 2);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM analytics_events').get()?.n, 0);
  db.exec("INSERT INTO account_deletion_requests VALUES('old','',2)");
  migrateDatabase(path);
  assert.equal(checkSchema(db), schemaVersion);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM account_deletion_requests').get()?.n, 1);
  assert.equal(new AnalyticsStore(path, undefined, true).recordActivation(context), false);
});

test('guest and registered deletion requests stay separate, verified, durable and non-destructive', async t => {
  const { path } = fixture(t);
  initializeDatabase(path);
  const auth = new PilotSessionStore(path);
  const profiles = new PlayerProfileStore(path);
  const db = profiles.purchaseDatabase;
  const guest = auth.issue(undefined, false);
  profiles.getOrCreate(guest.pilotId, 'Test');
  const before = db.prepare('SELECT credits,sky_tokens,owned_aircraft FROM player_profiles').get();
  assert.equal(auth.requestAccountDeletion({ ...guest, pilotId: 'wrong' }), false);
  assert.equal(auth.requestAccountDeletion(guest), true);
  assert.equal(auth.requestAccountDeletion(guest), true);
  const result = await auth.signUp(guest, 'test@example.invalid', randomUUID());
  assert.ok(result.ok);
  assert.equal(auth.requestAccountDeletion(guest), false);
  assert.equal(auth.requestAccountDeletion({ ...result.identity, accountId: undefined }), false);
  assert.equal(auth.requestAccountDeletion(result.identity), true);
  auth.revoke(result.identity.tokenHash);
  assert.equal(auth.requestAccountDeletion(result.identity), false);
  assert.deepEqual(db.prepare('SELECT account_id FROM account_deletion_requests ORDER BY account_id').all().map(r => r.account_id),
    ['', result.identity.accountId]);
  assert.deepEqual(db.prepare('SELECT credits,sky_tokens,owned_aircraft FROM player_profiles').get(), before);
});

test('paused analytics writes no telemetry while verified game records still power private reporting', t => {
  assert.equal(productAnalyticsSessionId(), '');
  recordProductIntent('hub_viewed');
  const { path } = fixture(t);
  initializeDatabase(path);
  const store = new AnalyticsStore(path);
  const profiles = new PlayerProfileStore(path);
  const db = profiles.purchaseDatabase;
  const now = Date.now();
  const pilotId = 'paused';
  profiles.getOrCreate(pilotId, 'Private fixture');
  for (const environment of ['production', 'staging', 'qa'] as const) {
    const context = { pilotId, environment, host: 'localhost', sessionId: randomUUID(), platform: 'ios' as const };
    store.startSession(context, now, 'journey');
    store.heartbeat(context.sessionId, 'trainer', now);
    store.recordEvent(context, 'daily_reward_claimed', { amount: 99999 }, now);
    assert.equal(store.recordActivation(context, now), false);
    store.endSession(context, now);
  }
  for (const table of ['analytics_sessions','analytics_events','pilot_activation_receipts'])
    assert.equal(db.prepare(`SELECT COUNT(*) n FROM ${table}`).get()?.n, 0);
  assert.equal(profiles.claimDailyReward(pilotId, now)?.claimed, true);
  assert.equal(profiles.claimDailyReward(pilotId, now)?.claimed, false);
  const fixtureStore = new AnalyticsStore(path, undefined, true);
  for (const environment of ['staging', 'synthetic'] as const) {
    fixtureStore.recordEvent({ pilotId, environment, host: 'localhost' }, 'flight_started', {}, now);
  }
  const production = store.businessReport(now, now - day, 'production');
  assert.equal(production.flights, 0);
  assert.equal(production.dailyClaims, 1);
  assert.equal(production.creditsCreated, 25);
  const html = store.dashboardHtml('production', now);
  assert.match(html, /Optional analytics paused/);
  assert.match(html, /Daily claims<\/span><b>1</);
  assert.match(html, /Credits created<\/span><b>25</);
  assert.doesNotMatch(html, /Business metrics unavailable|DAU|Checkout starts|Private fixture|99999/);
  assert.equal(store.failedOperations, 0);
  store.prune(now + 181 * day);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM analytics_events').get()?.n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM pilot_daily_reward_claims').get()?.n, 1);
});

test('server scope, window boundaries, retries, verified ledger totals and retention', t => {
  const { path } = fixture(t);
  initializeDatabase(path);
  const store = new AnalyticsStore(path, undefined, true);
  const profiles = new PlayerProfileStore(path);
  const db = profiles.purchaseDatabase;
  const now = Date.now();
  const context = { pilotId: 'first', sessionId: randomUUID(), cityId: 'dallas', aircraftType: 'trainer', ...analyticsDeployment('local') };
  assert.equal(analyticsDeployment('local', 'test').environment, 'synthetic');
  assert.equal(analyticsDeployment('staging').environment, 'staging');
  assert.equal(analyticsDeployment('production').environment, 'production');
  assert.equal(analyticsDeployment('unknown').environment, 'development');
  assert.equal(parseClientIntent({ event: 'store_item_viewed', itemId: 'private', itemType: 'paint', category: 'featured', sessionId: context.sessionId }), undefined);
  profiles.getOrCreate(context.pilotId, 'Test');
  db.prepare("INSERT INTO accounts VALUES('account',?,?)").run(now - 40 * day, now);
  db.prepare("INSERT INTO account_profile_links VALUES('account','first',?)").run(now - 40 * day);
  store.startSession(context, now - 10 * day, 'journey');
  store.startSession(context, now - 10 * day, 'journey');
  store.endSession(context, now - 10 * day + 1000);
  store.endSession(context, now - 10 * day + 1001);
  store.recordEvent(context, 'hub_viewed', {}, now - 40 * day);
  store.recordEvent(context, 'hub_viewed', {}, now - day);
  store.recordEvent({ ...context, pilotId: 'second' }, 'hub_viewed', {}, now - 7 * day);
  store.recordEvent({ ...context, pilotId: 'other', environment: 'synthetic' }, 'hub_viewed', {}, now);
  store.recordEvent(context, 'firehawk_restore_succeeded', { source: 'private-reference', metadata: { password: 'private-marker' } }, now);
  store.recordEvent(context, 'firehawk_restore_succeeded', { source: 'private-reference' }, now);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM analytics_events WHERE event_name IN ('session_ended','firehawk_restore_succeeded')").get()?.n, 2);
  assert.doesNotMatch(JSON.stringify(db.prepare('SELECT source,metadata FROM analytics_events').all()), /private-reference|private-marker/);
  const report = store.businessReport(now, now - 30 * day, 'qa');
  assert.deepEqual([report.dau, report.wau, report.mau, report.returning, report.firstSeen, report.flights, report.d30, report.d30Eligible],
    [1, 2, 2, 1, 1, 1, 1, 1]);
  for (const [id, slot, status] of [['a','one','FAILED'],['b','one','COMPLETED'],['c','two','COMPLETED'],['d','one','READY']]) {
    db.prepare(`INSERT INTO journey_attempts(attempt_id,pilot_id,mission_id,bonus_slot_id,city_id,aircraft_type,status,created_at,started_at)
      VALUES(?,'first','hunt',?,'dallas','trainer',?,?,?)`).run(id, slot, status, now, status === 'READY' ? null : now);
  }
  for (const mode of ['live','test']) db.prepare(`INSERT INTO sky_token_purchases(provider,provider_transaction_id,pilot_id,account_id,
      pack_id,product_id,quantity,amount_cents,currency,environment,status,refunded_quantity,purchased_at,updated_at)
      VALUES('stripe',?,'first','account','fixture','fixture',500,500,'usd',?,'partially_refunded',125,?,?)`).run(mode, mode, now, now);
  store.recordEvent(context, 'sky_token_purchase_succeeded', { amount: 999999 }, now);
  const wallet = new PlayerWallet(db);
  const payment = wallet.credit({ pilotId: 'first', currency: 'CREDITS', amount: 25, reason: 'REWARDED_AD', createdAt: now });
  assert.ok(payment.ok && payment.transactionId);
  const ad = db.prepare(`INSERT INTO rewarded_ad_attempts(attempt_id,pilot_id,provider,platform,ad_unit_id,status,
    created_at,expires_at,wallet_transaction_id,continuation_key,verified_at,updated_at)
    VALUES(?,'first','ADMOB','ios','fixture',?,?,?,?,?,?,?)`);
  ad.run('credit', 'REWARDED', now, now + 1000, payment.transactionId, null, now, now);
  ad.run('resume', 'REWARDED', now, now + 1000, null, 'mission', now, now);
  ad.run('failed', 'FAILED', now, now + 1000, null, null, null, now);
  const html = store.dashboardHtml('qa', now);
  assert.match(html, /Verified Credit grants<\/span><b>1</);
  assert.match(html, /Verified continuations<\/span><b>1</);
  assert.match(html, /journey<\/span><b>1</);
  assert.match(html, /Avg gameplay session<\/span><b>0m 1s/);
  assert.doesNotMatch(html, /Business metrics unavailable|private-reference|999999|999,999/);
  assert.match(html, /one<\/span><b>2 \/ 1 \/ 1 \/ 0 \/ 1/);
  assert.match(html, /two<\/span><b>1 \/ 1 \/ 0 \/ 0 \/ 0/);
  assert.equal(html.split('$5.00 / $1.25').length - 1, 2);
  assert.match(html, /Paid at least once \/ signups<\/span><b>0 \/ 0/);
  db.prepare("UPDATE accounts SET created_at=? WHERE account_id='account'").run(now - day);
  assert.match(store.dashboardHtml('qa', now), /Paid at least once \/ signups<\/span><b>1 \/ 1/);
  assert.equal(store.failedOperations, 0);
  store.prune(now + 181 * day);
  for (const table of ['analytics_sessions', 'analytics_events']) assert.equal(db.prepare(`SELECT COUNT(*) n FROM ${table}`).get()?.n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM sky_token_purchases').get()?.n, 2);
});

test('failed telemetry rolls retention back and cannot prevent wallet operations', t => {
  const { path } = fixture(t);
  initializeDatabase(path);
  const store = new AnalyticsStore(path, undefined, true);
  const profiles = new PlayerProfileStore(path);
  const db = profiles.purchaseDatabase;
  profiles.getOrCreate('first', 'Test');
  const context = { pilotId: 'first', sessionId: randomUUID(), ...analyticsDeployment('local') };
  store.startSession(context, 1);
  assert.equal(store.recordActivation(context, 1), true);
  db.exec(`CREATE TRIGGER block_cleanup BEFORE DELETE ON analytics_sessions BEGIN SELECT RAISE(ABORT, 'fixture'); END;
    CREATE TRIGGER block_events BEFORE INSERT ON analytics_events BEGIN SELECT RAISE(ABORT, 'fixture'); END`);
  t.mock.method(console, 'error', () => {});
  store.prune(181 * day);
  store.recordEvent(context, 'hub_viewed');
  assert.equal(store.failedOperations, 2);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM analytics_events').get()?.n, 2);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM pilot_activation_receipts').get()?.n, 0);
  assert.equal(new PlayerWallet(db).credit({ pilotId: 'first', currency: 'CREDITS', amount: 25, reason: 'DAILY_REWARD' }).balance, 25);
});
