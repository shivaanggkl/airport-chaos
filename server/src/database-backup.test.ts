import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { type TestContext } from 'node:test';
import { ECONOMY_VERSION } from '../../shared/aircraft-economy.mjs';
import { backupHealth, createBackup, restoreBackup, verifyBackup } from './database-backup.js';
import { initializeDatabase, migrateDatabase } from './database-migration.js';
import { schemaVersion } from './database-schema.js';
import { JourneyAttemptStore } from './journey-attempts.js';
import { PlayerWallet } from './player-wallet.js';
import { SkyDuelStore } from './sky-duel-store.js';

const checksum = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'airport-db-backup-'));
  const active = join(root, 'profiles.sqlite');
  initializeDatabase(active);
  const writer = new DatabaseSync(active);
  t.after(() => { writer.close(); rmSync(root, { recursive: true, force: true }); });
  writer.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0');
  const wallet = new PlayerWallet(writer);
  for (const pilotId of ['pilot-a', 'pilot-b']) {
    writer.prepare('INSERT INTO player_profiles(pilot_id,pilot_name,economy_version) VALUES(?,?,?)')
      .run(pilotId, pilotId, ECONOMY_VERSION);
    writer.prepare('INSERT INTO pilot_progression(pilot_id) VALUES(?)').run(pilotId);
    assert.ok(wallet.credit({ pilotId, amount: 2500, currency: 'CREDITS', reason: 'MIGRATION' }).applied);
  }
  return { root, active, writer };
}

function history(db: DatabaseSync) {
  const tables = [
    'player_profiles', 'pilot_progression', 'pilot_xp_ledger', 'wallet_transactions', 'wallet_idempotency_receipts',
    'sky_duel_matches', 'sky_duel_receipts', 'sky_duel_ratings', 'journey_attempts', 'journey_completions',
    'journey_continuations', 'push_accounts', 'pilot_portal_flights', 'sponsorship_inquiries',
  ];
  return Object.fromEntries(tables.map(table => [table, db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()]));
}

test('online WAL backup preserves committed history during writes and restores only into a new private directory', async t => {
  const { root, active, writer } = fixture(t);
  const duels = new SkyDuelStore(active);
  const now = Date.now();
  const round = duels.reserve('pilot-a', 'pilot-b', now - 100_000);
  assert.ok(round.ok);
  duels.start(round.match.id, now - 90_000);
  const receipt = duels.settle(round.match.id, 'WIN_A', 3, 2, now, { a: true, b: true });
  assert.ok(receipt);
  const pending = duels.reserve('pilot-a', 'pilot-b', now);
  assert.ok(pending.ok);
  duels.close();
  writer.exec(`BEGIN;
    INSERT INTO journey_attempts(attempt_id,pilot_id,mission_id,city_id,aircraft_type,status,created_at,coin_hunt_state)
      VALUES('first','pilot-a','journey-dallas-01','dallas','trainer','COMPLETED',1,NULL),
            ('bonus','pilot-b','journey-dallas-coin-hunt-01','dallas','trainer','COMPLETED',2,'{"coins":7}'),
            ('retired','pilot-a','journey-dallas-13','dallas','trainer','FAILED',3,NULL);
    UPDATE journey_attempts SET finished_at=800 WHERE attempt_id='retired';
    INSERT INTO journey_completions VALUES('pilot-a','journey-dallas-01','first',1001,1000,1);
    INSERT INTO journey_continuations VALUES('first','pilot-a',800,900,'{"heading":1}',850);
    INSERT INTO journey_continuations VALUES('retired','pilot-a',800,600800,'{"heading":2}',NULL);
    INSERT INTO pilot_portal_flights VALUES('pilot-b','{"phase":"TRANSIT","routeId":"route"}');
    INSERT INTO push_accounts(pilot,prefs,consent) VALUES('pilot-a','{"enabled":true,"N02":false}',1);
    INSERT INTO sponsorship_inquiries(id,company_name,work_email,interest,message,created_at,request_kind,email_consent)
      VALUES('waitlist','','synthetic@example.invalid','HUB','','2026-01-01','WAITLIST',1);
    COMMIT;`);
  assert.ok(statSync(active + '-wal').size > 32);
  const committed = history(writer);
  assert.ok(committed.pilot_xp_ledger.some(row => row.source === 'SKY_DUEL_WIN'));
  const job = createBackup(active, 'predeploy');
  // Another connection commits a pair during the copy and leaves an uncommitted balance change.
  writer.exec(`BEGIN;
    INSERT INTO analytics_events(event_name,pilot_id,environment,host,created_at)
      VALUES ('takeoff','pilot-a','development','example.invalid',1),('takeoff','pilot-b','development','example.invalid',1);
    COMMIT; BEGIN IMMEDIATE; UPDATE player_profiles SET credits=0;`);
  const entry = await job;
  writer.exec('ROLLBACK');
  assert.ok(entry);
  assert.equal(writer.prepare('PRAGMA journal_mode').get()?.journal_mode, 'wal');
  const directory = join(active + '.backups', entry.id);
  const snapshot = join(directory, 'snapshot.sqlite');
  assert.deepEqual(readdirSync(directory).sort(), ['manifest.json', 'snapshot.sqlite']);
  assert.equal(entry.schemaVersion, schemaVersion);
  assert.equal(entry.bytes, statSync(snapshot).size);
  assert.equal(entry.sha256, checksum(snapshot));
  assert.deepEqual(await verifyBackup(directory), entry);

  const isolated = join(root, 'isolated');
  const restored = join(isolated, 'profiles.sqlite');
  assert.deepEqual(await restoreBackup(directory, isolated, active), entry);
  for (const path of [active + '.backups', directory, snapshot, join(directory, 'manifest.json'), isolated, restored])
    assert.equal(statSync(path).mode & 0o077, 0);
  await assert.rejects(restoreBackup(directory, root, active), /active storage/);
  for (const target of [active + '-journal', active + '-wal', active + '-shm', join(directory, 'restore'), join(active + '.backups', 'restore')])
    await assert.rejects(restoreBackup(directory, target, active), /active storage/);
  await assert.rejects(restoreBackup(directory, isolated, active), { code: 'EEXIST' });
  assert.equal(checksum(restored), entry.sha256);
  migrateDatabase(restored);
  const journey = new JourneyAttemptStore(restored);
  assert.equal(journey.continuation('pilot-a', 'retired', 900), undefined);
  const replay = new SkyDuelStore(restored);
  assert.deepEqual(replay.activeFor('pilot-a'), pending.match);
  assert.deepEqual(replay.settle(round.match.id, 'WIN_A', 3, 2), receipt);
  replay.reconcileXp();
  replay.close();
  const checked = new DatabaseSync(restored, { readOnly: true });
  try {
    assert.deepEqual(history(checked), committed);
    // Either side of the racing commit is consistent. A partial transaction is not.
    const count = checked.prepare('SELECT COUNT(*) n FROM analytics_events').get()?.n;
    assert.ok(count === 0 || count === 2);
    assert.deepEqual(history(writer), committed);
  } finally { checked.close(); }
});

test('missing, corrupted, relationally invalid and incompatible snapshots never reach the restore destination', async t => {
  const { root, active, writer } = fixture(t);
  const entry = await createBackup(active, 'manual');
  assert.ok(entry);
  const directory = join(active + '.backups', entry.id);
  const file = join(directory, 'snapshot.sqlite'), manifest = join(directory, 'manifest.json');
  const original = readFileSync(file);
  const target = join(root, 'isolated');
  const reject = async () => {
    await assert.rejects(verifyBackup(directory));
    await assert.rejects(restoreBackup(directory, target, active));
    assert.equal(existsSync(target), false);
  };
  rmSync(manifest);
  await reject();
  writeFileSync(manifest, JSON.stringify(entry), { mode: 0o600 });
  writeFileSync(file, original.subarray(0, -1));
  await reject();
  writeFileSync(file, original);
  writeFileSync(file + '-wal', 'stray sidecar');
  await reject();
  rmSync(file + '-wal');
  const copy = new DatabaseSync(file);
  copy.exec('UPDATE player_profiles SET credits=99');
  copy.close();
  await reject(); // Valid SQLite, changed checksum.

  for (const sql of [
    "PRAGMA foreign_keys=OFF; UPDATE wallet_transactions SET pilot_id='missing'",
    'PRAGMA user_version=999',
  ]) {
    writeFileSync(file, original);
    const changed = new DatabaseSync(file);
    changed.exec(sql);
    changed.close();
    writeFileSync(manifest, JSON.stringify({ ...entry, bytes: statSync(file).size, sha256: checksum(file) }));
    await reject(); // Correct checksum alone is insufficient.
  }
  assert.equal(writer.prepare('SELECT SUM(credits) balance FROM player_profiles').get()?.balance, 5000);
});

test('restart resumes the sealed daily copy, catches up and finishes only verified local cleanup', async t => {
  const { active } = fixture(t);
  const root = active + '.backups';
  const state = join(root, 'status.json');
  const now = Date.UTC(2026, 1, 1, 2, 55);
  t.mock.timers.enable({ apis: ['Date'], now });
  await assert.rejects(createBackup(active, 'daily', async () => { throw new Error('offline'); }, true), /offline/);
  const interrupted = backupHealth(active, true).pendingDaily;
  assert.ok(interrupted);
  // Recreate a crash between sealing the retry marker and publishing the folder.
  renameSync(join(root, interrupted), join(root, '.pending-' + interrupted));
  const manual = await createBackup(active, 'manual');
  assert.ok(manual);
  assert.equal(backupHealth(active, true).result, 'failed');
  assert.equal((await verifyBackup(join(root, interrupted))).id, interrupted);

  t.mock.timers.setTime(now + 10 * 60_000);
  const verified: string[] = [];
  const current = await createBackup(active, 'daily', async (dir, entry) => {
    assert.deepEqual(await verifyBackup(dir), entry);
    verified.push(entry.id);
  }, true);
  assert.ok(current);
  assert.deepEqual(verified, [interrupted, current.id]);
  assert.equal(backupHealth(active, true).lastDaily, current.createdAt);
  assert.equal(backupHealth(active, true).result, 'verified');
  assert.equal(backupHealth(active, true).pendingDaily, undefined);
  assert.ok(!existsSync(join(root, interrupted)) && !existsSync(join(root, current.id)));

  // Recreate an interruption after recording a verified upload but before
  // deleting the entire local folder. No new capture is due on restart.
  const status = JSON.parse(readFileSync(state, 'utf8'));
  writeFileSync(state, JSON.stringify({ ...status, archivedForCleanup: current.id }));
  const remainder = join(root, current.id);
  mkdirSync(remainder, { mode: 0o700 });
  writeFileSync(join(remainder, 'manifest.json'), JSON.stringify(current));
  assert.equal(await createBackup(active, 'daily', async () => assert.fail('duplicate'), true), undefined);
  assert.equal(existsSync(remainder), false);
  assert.deepEqual(await verifyBackup(join(root, manual.id)), manual);
});
