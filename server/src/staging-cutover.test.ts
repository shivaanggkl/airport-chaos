import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { initializeDatabase, migrateDatabase } from './database-migration.js';
import { checkSchema, schemaVersion } from './database-schema.js';
import { releaseEnvironment, stagingWebOrigin } from './release-config.js';
import { committedStateSha256 } from './staging-cutover.js';

function digest(db: DatabaseSync) {
  db.exec('BEGIN');
  try { return committedStateSha256(db); }
  finally { db.exec('ROLLBACK'); }
}

test('staging requires a recent matching snapshot before the first migration, including changes only in WAL', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'cutover-'));
  const path = join(dir, 'fixture.sqlite');
  const candidate = 'a'.repeat(40);
  const file = path + '.07b-' + candidate + '.json';
  const env = process.env;
  t.after(() => {
    process.env = env;
    rmSync(dir, { recursive: true, force: true });
  });
  initializeDatabase(path);
  const db = new DatabaseSync(path);
  t.after(() => db.close());
  db.exec(`INSERT INTO player_profiles(pilot_id,pilot_name,economy_version) VALUES('guest','Guest',5);
    DROP TRIGGER database_first_player; DROP TABLE database_release; PRAGMA user_version=0;
    PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;
    CREATE TABLE extra(value);
    INSERT INTO extra VALUES ('a'||char(0)||'b'),(X'610062'),(9007199254740993),(1.25),(NULL)`);
  process.env = { ...env, RENDER: 'true', NODE_ENV: 'production', IS_PULL_REQUEST: 'false',
    RENDER_SERVICE_ID: 'srv-db246fflot8c73dp2p40', RENDER_GIT_BRANCH: 'staging',
    RENDER_GIT_COMMIT: candidate, AIRPORT_CHAOS_WEB_ORIGIN: stagingWebOrigin };
  assert.equal(releaseEnvironment(), 'staging');
  await backup(db, path + '.snapshot');
  const snapshot = new DatabaseSync(path + '.snapshot', { readOnly: true });
  const expected = digest(snapshot);
  snapshot.close();
  assert.equal(digest(db), expected);
  function authorize(overrides = {}) {
    writeFileSync(file, JSON.stringify({ outgoing: '744621ebc213d2e16ee650a3e78ba2d670760d4f', candidate,
      verifiedAt: Date.now(), backupSha256: 'b'.repeat(64), committedStateSha256: expected, ...overrides }), { mode: 0o600 });
  }
  function blocked() {
    const before = digest(db);
    assert.throws(() => migrateDatabase(path), /staging cutover snapshot/);
    assert.equal(digest(db), before);
    assert.equal(checkSchema(db), 0);
  }
  blocked();
  for (const invalid of [{ candidate: 'c'.repeat(40) }, { outgoing: 'd'.repeat(40) },
    { verifiedAt: Date.now() - 31 * 60_000 }, { verifiedAt: Date.now() + 60_000 }, { backupSha256: '' }]) {
    authorize(invalid);
    blocked();
  }
  authorize();
  chmodSync(file, 0o400);
  blocked();
  chmodSync(file, 0o600);
  db.exec("UPDATE extra SET value='a'||char(0)||'c' WHERE rowid=1");
  blocked();
  db.exec("UPDATE extra SET value='a'||char(0)||'b' WHERE rowid=1");
  assert.equal(digest(db), expected);
  migrateDatabase(path);
  rmSync(file);
  migrateDatabase(path);
  assert.equal(checkSchema(db), schemaVersion);
  assert.equal(db.prepare('SELECT count(*) AS n FROM database_release').get()?.n, 1);
});

test('committed state distinguishes schema, rowid, storage classes and exact large integers', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE sample(value); INSERT INTO sample VALUES (9007199254740992)');
    assert.throws(() => committedStateSha256(db), /snapshot/);
    const states = new Set([digest(db)]);
    for (const change of ['UPDATE sample SET value=9007199254740993', 'UPDATE sample SET rowid=8',
      "UPDATE sample SET value='AB'", "UPDATE sample SET value=X'4142'", 'CREATE INDEX idx ON sample(value)']) {
      db.exec(change);
      const next = digest(db);
      assert.equal(states.has(next), false);
      states.add(next);
    }
    db.exec('CREATE TABLE ambiguous(_rowid_)');
    assert.throws(() => digest(db), /Shadowed/);
  } finally { db.close(); }
});
