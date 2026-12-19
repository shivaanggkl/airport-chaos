import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { initializeDatabase, migrateDatabase } from './database-migration.js';
import { checkSchema, schemaVersion } from './database-schema.js';
import { releaseEnvironment, stagingWebOrigin } from './release-config.js';
import { createBackup, verifyBackup } from './database-backup.js';
import { holdSnapshot } from './release-snapshot.js';
import { committedStateSha256, cutoverEvidence } from './staging-cutover.js';

function digest(db: DatabaseSync) {
  db.exec('BEGIN');
  try { return committedStateSha256(db); }
  finally { db.exec('ROLLBACK'); }
}

const production = '045e74959206b8f35f6ca21fc66681c15752f6a7';
const staging = '4be482779cc64b79082308bbb49eb7ba702e9568';

for (const scope of ['production', 'staging'] as const)
  for (const version of [0, schemaVersion])
    test(`${scope} v${version} requires a matching snapshot including WAL for each release, then restarts without evidence`,
      t => checkHandoff(t, version, scope));

async function checkHandoff(t: import('node:test').TestContext, version: number, scope: 'production'|'staging') {
  const outgoing = scope === 'production' ? production : staging;
  const dir = mkdtempSync(join(tmpdir(), 'cutover-'));
  const path = join(dir, 'fixture.sqlite');
  const candidate = 'a'.repeat(40);
  const file = path + '.cutover-' + candidate + '.json';
  const env = process.env;
  t.after(() => {
    process.env = env;
    rmSync(dir, { recursive: true, force: true });
  });
  initializeDatabase(path);
  const db = new DatabaseSync(path);
  t.after(() => db.close());
  db.exec(`INSERT INTO player_profiles(pilot_id,pilot_name,economy_version,credits) VALUES('guest','Guest',5,100);
    PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;`);
  if (version === 0) db.exec(`DROP TRIGGER database_first_player; DROP TABLE database_release; PRAGMA user_version=0;
    CREATE TABLE extra(value);
    INSERT INTO extra VALUES ('a'||char(0)||'b'),(X'610062'),(9007199254740993),(1.25),(NULL)`);
  process.env = { ...env, RENDER: 'true', NODE_ENV: 'production', IS_PULL_REQUEST: 'false',
    RENDER_SERVICE_ID: scope === 'staging' ? 'srv-db246fflot8c73dp2p40' : 'srv-dahokh1594qs73ftqjdg',
    RENDER_GIT_BRANCH: scope === 'staging' ? 'staging' : 'main', RENDER_GIT_COMMIT: candidate,
    AIRPORT_CHAOS_WEB_ORIGIN: scope === 'staging' ? stagingWebOrigin : 'https://fly.vadensoftware.com' };
  assert.equal(releaseEnvironment(), scope);
  if (scope === 'staging') db.prepare("INSERT INTO profile_store_metadata VALUES ('staging_cutover_07b2',?)").run(staging);
  await backup(db, path + '.snapshot');
  const snapshot = new DatabaseSync(path + '.snapshot', { readOnly: true });
  const expected = digest(snapshot);
  snapshot.close();
  assert.equal(digest(db), expected);
  const seal = path + '.cutover-' + candidate + '.sealed';
  const marker = path + '.paused-' + outgoing;
  function authorize(overrides = {}) {
    const proof = JSON.stringify({ scope, outgoing, holder: outgoing, candidate, createdAt: Date.now(),
      verifiedAt: Date.now(), backupSha256: 'b'.repeat(64), committedStateSha256: expected, ...overrides });
    // The offline CLI emits a newline. The draining holder writes canonical JSON.
    writeFileSync(file, proof + '\n', { mode: 0o600 });
    writeFileSync(seal, proof, { mode: 0o600 });
    writeFileSync(marker, candidate, { mode: 0o600 });
  }
  function blocked() {
    const before = digest(db);
    assert.throws(() => migrateDatabase(path), /cutover snapshot/);
    assert.equal(digest(db), before);
    assert.equal(checkSchema(db), version);
  }
  blocked();
  authorize();
  rmSync(seal);
  blocked();
  writeFileSync(seal, '{}', { mode: 0o600 });
  blocked();
  authorize();
  writeFileSync(marker, 'f'.repeat(40));
  blocked();
  for (const invalid of [{ holder: 'd'.repeat(40) }, { candidate: 'c'.repeat(40) }, { outgoing: scope === 'production' ? staging : production },
    { scope: 'other' }, { createdAt: Date.now() - 25 * 60_000 }, { createdAt: Date.now() - 31 * 60_000 },
    { verifiedAt: Date.now() - 31 * 60_000 }, { verifiedAt: Date.now() + 60_000 }, { backupSha256: '' }]) {
    authorize(invalid);
    blocked();
  }
  authorize();
  chmodSync(file, 0o400);
  blocked();
  chmodSync(file, 0o600);
  if (version === 0) {
    db.exec("UPDATE extra SET value='a'||char(0)||'c' WHERE rowid=1");
    blocked();
    db.exec("UPDATE extra SET value='a'||char(0)||'b' WHERE rowid=1");
    assert.equal(digest(db), expected);
  } else {
    db.exec('UPDATE player_profiles SET credits=101');
    blocked();
    // Returning to the same balance still advances the durable credit revision.
    db.exec('UPDATE player_profiles SET credits=100');
    blocked();
    await backup(db, path + '.updated');
    const updated = new DatabaseSync(path + '.updated', { readOnly: true });
    authorize({ committedStateSha256: digest(updated) });
    updated.close();
  }
  migrateDatabase(path);
  rmSync(file);
  assert.equal(db.prepare("SELECT value FROM profile_store_metadata WHERE key='release_cutover'").get()?.value, scope + ':' + candidate);
  db.exec('UPDATE player_profiles SET credits=102');
  const after = digest(db);
  migrateDatabase(path);
  assert.equal(digest(db), after);
  assert.equal(checkSchema(db), schemaVersion);
  assert.equal(db.prepare('SELECT count(*) AS n FROM database_release').get()?.n, 1);
  const next = 'c'.repeat(40);
  const entry = await createBackup(path, 'predeploy');
  const directory = join(path + '.backups', entry!.id);
  const evidence = await cutoverEvidence(directory, scope, next);
  assert.equal(evidence.backupSha256, entry!.sha256);
  await assert.rejects(cutoverEvidence(directory, scope === 'production' ? 'staging' : 'production', next));
  process.env.RENDER_GIT_COMMIT = next;
  assert.throws(() => migrateDatabase(path), /cutover snapshot/);
  assert.equal(digest(db), after);
  writeFileSync(path + '.cutover-' + next + '.json', JSON.stringify(evidence), { mode: 0o600 });
  assert.throws(() => migrateDatabase(path), /cutover snapshot/);
  writeFileSync(path + '.paused-' + candidate, next, { mode: 0o600 });
  writeFileSync(path + '.cutover-' + next + '.sealed', JSON.stringify(evidence), { mode: 0o600 });
  migrateDatabase(path);
  assert.equal(db.prepare('SELECT credits FROM player_profiles').get()?.credits, 102);
  db.exec("UPDATE profile_store_metadata SET value='' WHERE key='release_cutover'");
  assert.throws(() => migrateDatabase(path), /cutover snapshot/);
}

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

test('writer guard rejects competing writes and exits cleanly after an interrupted handoff', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'guard-'));
  const path = join(dir, 'fixture.sqlite');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  initializeDatabase(path);
  const writer = new DatabaseSync(path);
  t.after(() => writer.close());
  writer.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=0');
  const write = () => writer.exec("INSERT INTO profile_store_metadata VALUES('guard-test','ok')");
  await assert.rejects(holdSnapshot(path, async id => {
    assert.equal((await verifyBackup(join(path + '.backups', id))).kind, 'predeploy');
    assert.throws(write, /locked/);
    await assert.rejects(holdSnapshot(path, async () => assert.fail()), /locked/);
    throw new Error('cancelled');
  }), /cancelled/);
  write();
  assert.equal(writer.prepare("SELECT count(*) n FROM profile_store_metadata WHERE key='guard-test'").get()?.n, 1);
});

test('explicit first installation requires a revision and authorizes only that build', t => {
  const dir = mkdtempSync(join(tmpdir(), 'first-release-'));
  const path = join(dir, 'fixture.sqlite');
  const env = process.env;
  t.after(() => {
    process.env = env;
    rmSync(dir, { recursive: true, force: true });
  });
  process.env = { NODE_ENV: 'production', AIRPORT_CHAOS_WEB_ORIGIN: 'https://fly.vadensoftware.com' };
  assert.throws(() => initializeDatabase(path), /Missing release revision/);
  process.env.AIRPORT_CHAOS_APP_REVISION = 'a'.repeat(40);
  initializeDatabase(path);
  migrateDatabase(path);
  assert.throws(() => initializeDatabase(path), /already exists/);
  process.env.AIRPORT_CHAOS_APP_REVISION = 'b'.repeat(40);
  assert.throws(() => migrateDatabase(path), /cutover snapshot/);
});
