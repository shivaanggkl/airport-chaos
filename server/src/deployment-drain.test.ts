import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { initializeDatabase } from './database-migration.js';
import { DeploymentDrain } from './deployment-drain.js';
import { pausePath, releaseControl } from './release-snapshot.js';
import { cutoverEvidence, handoffLifetime } from './staging-cutover.js';
import { verifyBackup } from './database-backup.js';

async function requestControl(path: string, command: string) {
  const socket = connect(path);
  let data = '';
  socket.on('data', part => { data += part; });
  const done = once(socket, 'end');
  socket.write(command + '\n');
  await done;
  return data.trim();
}

test('the private barrier refuses busy flights and drains requests, scheduled writes and workers before locking', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'drain-'));
  const database = join(dir, 'fixture.sqlite');
  const runtime = 'b'.repeat(40);
  const candidate = 'c'.repeat(40);
  initializeDatabase(database);
  const env = process.env;
  process.env = { ...env, RENDER_GIT_COMMIT: runtime };
  t.after(() => { process.env = env; });
  const db = new DatabaseSync(database);
  db.prepare("INSERT INTO profile_store_metadata VALUES ('release_cutover',?)").run('staging:' + runtime);
  db.exec('PRAGMA busy_timeout=0');
  const gate = new DeploymentDrain();
  let active = true;
  let workersStopped = 0;
  const write = db.prepare("INSERT INTO profile_store_metadata(key,value) VALUES(?, 'saved')");
  const pending = Promise.withResolvers<void>();
  gate.track(pending.promise.then(() => { write.run('pending'); }));
  const control = releaseControl(database, 'staging', runtime, () => !active, () =>
    gate.stop(async () => { await wait(10); write.run('worker'); workersStopped++; }));
  t.after(() => {
    control.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const send = (command: string) => requestControl(control.path, command);
  const request = 'pause ' + runtime + ' ' + candidate;
  const phase = async () => JSON.parse(await send('status ' + runtime)).phase;
  assert.equal(await send(request), 'refused');
  assert.equal(gate.paused, false);
  active = false;
  let cycles = 0;
  gate.every(() => {
    db.prepare('DELETE FROM journey_continuations WHERE expires_at<=?').run(Date.now());
    cycles++;
  }, 10);
  assert.equal(JSON.parse(await send(request)).phase, 'draining');
  assert.equal(gate.paused, true);
  await wait(40);
  assert.equal(await phase(), 'draining');
  assert.equal(workersStopped, 0);
  assert.ok(cycles > 0);
  pending.resolve();
  for (let i = 0; i < 200 && await phase() === 'draining'; i++) await wait(20);
  assert.equal(await phase(), 'held');
  const handoff = 'handoff ' + runtime + ' ' + candidate;
  const held = JSON.parse(await send('status ' + runtime));
  const proof = database + '.cutover-' + candidate;
  const evidence = await cutoverEvidence(join(database + '.backups', held.id), 'staging', candidate);
  writeFileSync(proof + '.json', JSON.stringify(evidence) + '\n', { mode: 0o600 });
  assert.equal(await send('handoff ' + runtime + ' ' + 'a'.repeat(40)), 'refused');
  assert.equal(existsSync(proof + '.sealed'), false);
  assert.equal(JSON.parse(await send(handoff)).phase, 'sealed');
  assert.equal(readFileSync(proof + '.sealed', 'utf8'), JSON.stringify(evidence));
  assert.equal(await send(handoff), 'refused');
  const count = cycles;
  await wait(65);
  assert.equal(cycles, count);
  assert.equal(workersStopped, 1);
  assert.equal(await send(request), 'refused');
  assert.throws(() => write.run('late'), /locked/);
  assert.equal(db.prepare("SELECT count(*) AS n FROM profile_store_metadata WHERE value='saved'").get()?.n, 2);
});

test('same-revision staging restart drains, locks and expires without issuing or changing cutover evidence', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'resize-'));
  const database = join(dir, 'fixture.sqlite');
  const runtime = 'b'.repeat(40), other = 'c'.repeat(40);
  initializeDatabase(database);
  const env = process.env;
  process.env = { ...env, RENDER_GIT_COMMIT: runtime };
  const db = new DatabaseSync(database);
  db.exec('PRAGMA busy_timeout=0');
  const receipt = 'staging:' + runtime;
  db.prepare("INSERT INTO profile_store_metadata VALUES ('release_cutover',?)").run(receipt);
  const evidence = database + '.cutover-' + runtime;
  const marker = pausePath(database, runtime);
  const preserved = [evidence + '.json', evidence + '.sealed', pausePath(database, other)];
  for (const file of preserved) writeFileSync(file, 'previous', { mode: 0o600 });
  const gate = new DeploymentDrain();
  let idle = false;
  let stopped = 0;
  const control = releaseControl(database, 'staging', runtime, () => idle, () =>
    gate.stop(async () => { stopped++; }));
  const production = releaseControl(database, 'production', runtime, () => true, async () => assert.fail());
  t.after(() => {
    process.env = env;
    control.close();
    production.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const send = (command: string) => requestControl(control.path, command);
  const status = async () => JSON.parse(await send('status ' + runtime));
  const request = 'restart ' + runtime + ' ' + runtime;
  assert.equal(await requestControl(production.path, request), 'refused');
  assert.equal(await send(request), 'refused');
  idle = true;
  assert.equal(await send('restart ' + runtime + ' ' + other), 'refused');
  assert.equal(await send('pause ' + runtime + ' ' + runtime), 'refused');
  assert.equal(gate.paused, false);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  assert.equal(JSON.parse(await send(request)).phase, 'draining');
  for (let i = 0; i < 200 && (await status()).phase === 'draining'; i++) await wait(20);
  const held = await status();
  assert.equal(held.phase, 'held');
  assert.equal(held.runtime, runtime);
  assert.equal(held.candidate, runtime);
  assert.equal(stopped, 1);
  assert.equal(gate.paused, true);
  assert.throws(() => db.exec('BEGIN IMMEDIATE'), /locked/);
  const backup = await verifyBackup(join(database + '.backups', held.id));
  assert.equal(backup.revision, runtime);
  assert.equal(backup.kind, 'predeploy');
  assert.equal(held.expires, Date.parse(backup.createdAt) + handoffLifetime);
  for (const forbidden of [request, 'pause ' + runtime + ' ' + other,
    'handoff ' + runtime + ' ' + runtime, 'handoff ' + runtime + ' ' + other])
    assert.equal(await send(forbidden), 'refused');
  assert.deepEqual(await status(), held);
  t.mock.timers.tick(handoffLifetime);
  assert.equal((await status()).phase, 'expired');
  assert.equal(gate.paused, true);
  assert.equal(await send(request), 'refused');
  db.exec('BEGIN IMMEDIATE; ROLLBACK');
  assert.equal(db.prepare("SELECT value FROM profile_store_metadata WHERE key='release_cutover'").get()?.value, receipt);
  assert.equal(existsSync(marker), false);
  for (const file of preserved) assert.equal(readFileSync(file, 'utf8'), 'previous');
  const replacement = releaseControl(database, 'staging', runtime, () => true, async () => assert.fail());
  t.after(() => replacement.close());
  assert.deepEqual(JSON.parse(await requestControl(replacement.path, 'status ' + runtime)),
    { scope: 'staging', runtime, phase: 'ready' });
});

test('an interrupted holder withdraws its authorization before serving status', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'interrupted-'));
  const db = join(dir, 'fixture.sqlite');
  const runtime = 'd'.repeat(40), next = 'e'.repeat(40);
  const seal = db + '.cutover-' + next + '.sealed';
  writeFileSync(db + '.paused-' + runtime, next, { mode: 0o600 });
  writeFileSync(seal, 'evidence', { mode: 0o600 });
  const control = releaseControl(db, 'staging', runtime, () => true, async () => assert.fail());
  t.after(() => { control.close(); rmSync(dir, { recursive: true, force: true }); });
  const client = connect(control.path);
  let status = '';
  client.on('data', data => { status += data; });
  client.write('status ' + runtime + '\n');
  await once(client, 'end');
  assert.equal(JSON.parse(status).phase, 'interrupted');
  assert.equal(existsSync(seal), false);
  assert.equal(readFileSync(seal + '.interrupted', 'utf8'), 'evidence');
});
