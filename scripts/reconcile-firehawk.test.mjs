import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { initializeDatabase } from '../server/src/database-migration.ts';

const evidence = { sessionId: 'cs_live_synthetic', paymentIntentId: 'pi_synthetic', pilotId: 'pilot-original', accountId: 'account-original' };
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'offline-refund-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'restore');
  mkdirSync(dir, { mode: 0o700 });
  const path = join(dir, 'profiles.sqlite');
  initializeDatabase(path);
  function exec(sql) {
    const db = new DatabaseSync(path);
    try { db.exec(sql); } finally { db.close(); }
  }
  exec(`INSERT INTO player_profiles(pilot_id,pilot_name) VALUES ('pilot-original','Pilot'), ('pilot-next','Pilot');
    INSERT INTO accounts VALUES ('account-original',1,1),('account-next',1,1);
    INSERT INTO account_profile_links VALUES ('account-original','pilot-original',1),('account-next','pilot-next',1);
    INSERT INTO auth_identities(identity_id,account_id,provider,provider_subject,created_at,updated_at)
      VALUES ('a','account-original','google','one',1,1),('b','account-next','apple','two',1,1);
    INSERT INTO firehawk_purchases(stripe_event_id,checkout_session_id,payment_intent_id,pilot_id,account_id,entitled_pilot_id,
      entitlement,product,amount,currency,status,stripe_mode,created_at,paid_at,refunded_amount,refunded_at)
      VALUES ('evt_fixture','cs_live_synthetic','pi_synthetic','pilot-original','account-original','pilot-original',
        'REDSPEAR_FIGHTER_PREMIUM','firehawk',999,'usd','refunded','live',1,1,999,2);
    INSERT INTO firehawk_purchase_ledger VALUES ('stripe','cs_live_synthetic','pi_synthetic','account-original','pilot-original',
      'REDSPEAR_FIGHTER_PREMIUM','firehawk',999,'usd','live','stripe:live','refunded',1,2,2);`);
  function run(expected, records = evidence, target = path) {
    const result = spawnSync(process.execPath, ['scripts/reconcile-firehawk.mjs', '--isolated-copy', target],
      { input: JSON.stringify(records), env: { NODE_NO_WARNINGS: '1' }, encoding: 'utf8' });
    assert.doesNotMatch(result.stdout + result.stderr, /synthetic|pilot-original|account-original|offline-refund/);
    assert.equal(result.status, expected, result.stdout + result.stderr);
    return result.stdout;
  }
  return { dir, path, run, exec };
}

test('read-only refund review checks both owners, retains separate ownership and discloses no identifiers', t => {
  const { path, dir, run, exec } = fixture(t);
  const before = readFileSync(path);
  run(0);
  assert.match(run(1, { ...evidence, accountId: 'account-next', currentPilotId: evidence.pilotId,
    currentAccountId: evidence.accountId }), /owner_or_transfer/);
  assert.deepEqual(readFileSync(path), before);
  assert.deepEqual(readdirSync(dir), ['profiles.sqlite']);
  exec(`UPDATE firehawk_purchases SET entitled_pilot_id='pilot-next';
    UPDATE firehawk_purchase_ledger SET pilot_id='pilot-next',account_id='account-next';
    INSERT INTO aircraft_entitlement_sources VALUES ('pilot-original','REDSPEAR_FIGHTER_PREMIUM','tester',1);
    UPDATE player_profiles SET aircraft_entitlements='["REDSPEAR_FIGHTER_PREMIUM"]' WHERE pilot_id='pilot-original';`);
  assert.match(run(1), /owner_or_transfer/);
  run(0, { ...evidence, currentPilotId: 'pilot-next', currentAccountId: 'account-next' });
  exec('UPDATE firehawk_purchases SET account_id=NULL');
  assert.match(run(1, { ...evidence, accountId: null }), /legacy_account_unproven/);
});

test('a separate Token unlock requires a matching debit and receipt', t => {
  const { run, exec } = fixture(t);
  exec(`INSERT INTO aircraft_entitlement_sources VALUES ('pilot-original','REDSPEAR_FIGHTER_PREMIUM','sky_tokens',1);
    UPDATE player_profiles SET aircraft_entitlements='["REDSPEAR_FIGHTER_PREMIUM"]' WHERE pilot_id='pilot-original';
    INSERT INTO wallet_transactions(transaction_id,pilot_id,currency,direction,amount,balance_after,reason,reference_id,idempotency_key,created_at)
      VALUES ('tx','pilot-original','SKY_TOKENS','DEBIT',2400,0,'SKY_TOKEN_SPEND','aircraft:fighter','aircraft:fighter',1);`);
  assert.match(run(1), /token_ownership/);
  exec(`INSERT INTO wallet_idempotency_receipts VALUES
    ('pilot-original','aircraft:fighter','SKY_TOKENS','DEBIT',2400,'APPLIED',0,'tx',1)`);
  run(0);
});

test('duplicate payment, incorrect refund, residual entitlement and wallet movement require review', t => {
  const { run, exec } = fixture(t);
  exec(`UPDATE firehawk_purchases SET refunded_amount=500, recovery_hash='fixture';
    UPDATE firehawk_purchase_ledger SET status='active';
    INSERT INTO aircraft_entitlement_sources VALUES ('pilot-original','REDSPEAR_FIGHTER_PREMIUM','stripe:live',1);
    INSERT INTO wallet_transactions(transaction_id,pilot_id,currency,direction,amount,balance_after,reason,reference_id,created_at)
      VALUES ('tx','pilot-original','SKY_TOKENS','CREDIT',1,1,'SKY_TOKEN_PURCHASE','cs_live_synthetic',1);`);
  const result = run(1);
  for (const issue of ['full_refund','refund_ledger','entitlement','independent_ownership','wallet_collision'])
    assert.ok(result.includes(issue));
  exec(`INSERT INTO firehawk_purchases(stripe_event_id,checkout_session_id,payment_intent_id,pilot_id,entitlement,product,
    amount,currency,status,stripe_mode,created_at,paid_at) VALUES ('different-event','different-session','pi_synthetic',
    'pilot-original','REDSPEAR_FIGHTER_PREMIUM','firehawk',999,'usd','paid','live',1,1)`);
  assert.match(run(1), /original_receipt/);
});

test('default storage names, symlinks, sidecars and invalid evidence are refused', t => {
  const { run, path, dir } = fixture(t);
  run(2, { ...evidence, sessionId: 'cs_test_synthetic' });
  run(2, evidence, join(dir, 'player-profiles.sqlite'));
  symlinkSync(dir, join(dir,'..','legacy-restore'));
  run(2, evidence, join(dir,'..','legacy-restore','profiles.sqlite'));
  writeFileSync(path + '-wal', '');
  run(2);
});
