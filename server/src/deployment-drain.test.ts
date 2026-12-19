import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { initializeDatabase } from './database-migration.js';
import { DeploymentDrain } from './deployment-drain.js';
import { releaseControl } from './release-snapshot.js';

test('the private barrier refuses busy flights and drains requests, scheduled writes and workers before locking', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'drain-'));
  const database = join(dir, 'fixture.sqlite');
  const runtime = 'b'.repeat(40);
  const candidate = 'c'.repeat(40);
  initializeDatabase(database);
  const db = new DatabaseSync(database);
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
  async function send(command: string) {
    const socket = connect(control.path);
    let data = '';
    socket.on('data', part => { data += part; });
    const done = once(socket, 'end');
    socket.write(command + '\n');
    await done;
    return data.trim();
  }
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
  const count = cycles;
  await wait(65);
  assert.equal(cycles, count);
  assert.equal(workersStopped, 1);
  assert.equal(await send(request), 'refused');
  assert.throws(() => write.run('late'), /locked/);
  assert.equal(db.prepare("SELECT count(*) AS n FROM profile_store_metadata WHERE value='saved'").get()?.n, 2);
});
