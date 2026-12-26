import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { type TestContext } from 'node:test';
import { backupHealth, createBackup, dailyPeriod, requireSpace, verifyBackup } from './database-backup.js';
import { initializeDatabase, migrateDatabase } from './database-migration.js';
import { checkSchema, schemaVersion } from './database-schema.js';

function storage(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'airport-storage-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return join(root, 'profiles.sqlite');
}

test('missing, empty, unrelated and incomplete stores fail closed, including after a successful migration', t => {
  const path = storage(t);
  assert.throws(() => migrateDatabase(path), /Missing or empty/);
  assert.equal(existsSync(path), false);
  writeFileSync(path + '-wal', 'orphan');
  assert.throws(() => initializeDatabase(path), /already exists/);
  rmSync(path + '-wal');
  initializeDatabase(path);
  assert.throws(() => initializeDatabase(path), /already exists/);
  migrateDatabase(path);
  const db = new DatabaseSync(path);
  db.exec("INSERT INTO player_profiles(pilot_id,pilot_name,economy_version) VALUES('guest','Guest',5); DELETE FROM player_profiles");
  db.close();
  assert.throws(() => migrateDatabase(path), /existing schema/);
  const missing = new DatabaseSync(path);
  missing.exec("INSERT INTO player_profiles(pilot_id,pilot_name,economy_version) VALUES('guest','Guest',5); DROP TABLE wallet_idempotency_receipts");
  missing.close();
  assert.throws(() => migrateDatabase(path), /existing schema/);
  const incomplete = new DatabaseSync(path, { readOnly: true });
  assert.equal(incomplete.prepare("SELECT 1 FROM sqlite_schema WHERE name='wallet_idempotency_receipts'").get(), undefined);
  incomplete.close();
  for (const data of ['', 'unrecognized database']) {
    const bad = storage(t);
    writeFileSync(bad, data);
    assert.throws(() => migrateDatabase(bad));
    assert.equal(readFileSync(bad, 'utf8'), data);
  }
});

test('an abrupt process exit with uncommitted schema and wallet changes recovers on the next startup', t => {
  const path = storage(t);
  initializeDatabase(path);
  const db = new DatabaseSync(path);
  db.exec("INSERT INTO player_profiles(pilot_id,pilot_name,economy_version,credits) VALUES('guest','Guest',5,3200)");
  db.close();
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', [
    "import { DatabaseSync } from 'node:sqlite';",
    'const db = new DatabaseSync(process.argv[1]);',
    "db.exec('PRAGMA cache_size=1; BEGIN IMMEDIATE; UPDATE player_profiles SET credits=0; DROP TABLE pilot_cosmetics; PRAGMA user_version=2');",
    'process.exit(75);',
  ].join('\n'), path], { env: {} });
  assert.equal(child.status, 75);
  assert.ok(existsSync(path + '-journal'));
  migrateDatabase(path);
  const after = new DatabaseSync(path, { readOnly: true });
  assert.equal(checkSchema(after), schemaVersion);
  assert.equal(after.prepare('SELECT credits FROM player_profiles').get()?.credits, 3200);
  after.close();
});

test('a restart before 03:00 UTC catches up the previous period without skipping the next run', () => {
  const early = dailyPeriod('2026-02-01T00:05:00Z');
  assert.equal(early, dailyPeriod('2026-01-31T03:00:00Z'));
  assert.equal(early + 1, dailyPeriod('2026-02-01T03:00:00Z'));
});

test('space gate, exclusive jobs, failed transfer retention, daily retry, stale threshold and temp cleanup', async t => {
  const path = storage(t);
  initializeDatabase(path);
  const root = path + '.backups';
  const previous = await createBackup(path, 'predeploy');
  assert.ok(previous);
  assert.throws(() => requireSpace(root, previous.bytes, previous.bytes - 1), /Insufficient/);
  assert.equal(backupHealth(path, false).stale, false);
  const incomplete = join(root, '.pending-' + previous.id);
  mkdirSync(incomplete);
  mkdirSync(join(root, '.pending-unrelated'));
  let attempted = '';
  await assert.rejects(createBackup(path, 'daily', async (_dir, entry) => {
    attempted = entry.id;
    await assert.rejects(createBackup(path, 'manual'), /already running/);
    throw new Error('simulated unavailable storage');
  }, true), /simulated/);
  assert.equal(existsSync(incomplete), false);
  assert.ok(existsSync(join(root, '.pending-unrelated')));
  const status = backupHealth(path, true);
  assert.equal(status.result, 'failed');
  assert.equal(status.stale, true);
  assert.equal(status.latest?.id, previous.id);
  assert.equal(status.pendingDaily, attempted);
  assert.deepEqual(await verifyBackup(join(root, previous.id)), previous);
  assert.equal((await verifyBackup(join(root, attempted))).id, attempted);
  const retried = await createBackup(path, 'daily', async (dir, entry) => {
    assert.equal(entry.id, attempted);
    assert.deepEqual(await verifyBackup(dir), entry);
  }, true);
  assert.ok(retried);
  assert.equal(existsSync(join(root, attempted)), false);
  assert.ok(readdirSync(root).includes(previous.id));
  assert.equal(await createBackup(path, 'daily', async () => assert.fail('duplicate'), true), undefined);
  const limit = Date.parse(retried.createdAt) + 26 * 3600_000;
  assert.equal(backupHealth(path, true, limit).stale, false);
  assert.equal(backupHealth(path, true, limit + 1).stale, true);
  assert.equal(backupHealth(path, true).latest?.offsite, true);
});
