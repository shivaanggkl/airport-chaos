import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs, { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import type { AnalyticsStore } from './analytics.js';
import { hasBackupHeadroom, scheduleDatabaseBackup } from './database-schedule.js';
import { startPush } from './push-runtime.js';

test('maintenance waits for a running archive and cancels all future work', async t => {
  const env = process.env;
  process.env = { AIRPORT_CHAOS_BACKUP_DAILY: 'true', AIRPORT_CHAOS_BACKUP_BUCKET: 'fixture' };
  const child = new EventEmitter();
  const spawn = t.mock.method(childProcess, 'spawn', () => child);
  syncBuiltinESMExports();
  t.after(() => {
    process.env = env;
    spawn.mock.restore();
    syncBuiltinESMExports();
  });
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  const drain = scheduleDatabaseBackup('local', failed => assert.equal(failed, false));
  t.mock.timers.tick(60_000);
  assert.equal(spawn.mock.callCount(), 1);
  let drained = false;
  const done = drain().then(() => { drained = true; });
  await nextTurn();
  assert.equal(drained, false);
  child.emit('close', 0);
  await done;
  t.mock.timers.tick(2 * 86_400_000);
  assert.equal(spawn.mock.callCount(), 1);
});

test('maintenance drains deferred metrics exactly once before closing the push store', async t => {
  const env = process.env;
  process.env = { NODE_ENV: 'test', AIRPORT_CHAOS_PUSH_ENABLED: 'false' };
  t.after(() => { process.env = env; });
  const dir = mkdtempSync(join(tmpdir(), 'airport-push-drain-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'test.sqlite');
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE wallet_transactions(id)');
  db.close();
  const recordEvent = t.mock.fn();
  const push = startPush(file, { recordEvent } as unknown as AnalyticsStore, { environment: 'synthetic', host: 'local' });
  assert.ok(push && !push.ready);
  push.store.db.exec("INSERT INTO push_accounts(pilot,active,zone,consent) VALUES('pilot',0,'UTC',1)");
  push.store.flight('server', 'socket', 'pilot', true);
  const expected = push.store.db.prepare('SELECT count(*) AS n FROM push_jobs').get()!.n;
  assert.ok(Number(expected) > 0);
  assert.equal(recordEvent.mock.callCount(), 0);
  await Promise.all([push.drain(), push.drain()]);
  assert.equal(recordEvent.mock.callCount(), expected);
  assert.equal(push.store.db.isOpen, false);
});

test('a failed daily job retries after 15 minutes and returns to 03:00 UTC without overlapping', async t => {
  const env = process.env;
  process.env = { AIRPORT_CHAOS_BACKUP_DAILY: 'true', AIRPORT_CHAOS_BACKUP_BUCKET: 'fixture' };
  t.after(() => { process.env = env; });
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2026, 0, 2, 2, 40) });
  const failures: boolean[] = [];
  const stop = scheduleDatabaseBackup('staging', failed => failures.push(failed), async () => failures.length > 0);
  for (const [ms, expected] of [[60_000, 1], [899_999, 1], [1, 2], [240_000, 3], [86_400_000, 4]]) {
    t.mock.timers.tick(ms);
    await nextTurn();
    assert.equal(failures.length, expected);
  }
  assert.deepEqual(failures, [true, false, false, false]);
  await stop();
});

test('daily jobs prefer a quiet minute but ongoing flights cannot starve the schedule', async t => {
  const env = process.env;
  process.env = { AIRPORT_CHAOS_BACKUP_DAILY: 'true', AIRPORT_CHAOS_BACKUP_BUCKET: 'fixture' };
  t.after(() => { process.env = env; });
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2026, 0, 1, 2, 58) });
  let busy = true;
  const calls: string[] = [];
  const stop = scheduleDatabaseBackup('staging', failed => assert.equal(failed, false), async () => {
    calls.push(new Date().toISOString().slice(11, 16));
    return true;
  }, () => busy);
  const tick = async (minutes: number) => { t.mock.timers.tick(minutes * 60_000); await nextTurn(); };
  await tick(1);
  await tick(1);
  assert.deepEqual(calls, ['02:59']);
  busy = false;
  await tick(1);
  assert.deepEqual(calls, ['02:59', '03:01']);
  busy = true;
  await tick(1439);
  for (let n = 0; n < 15; n++) await tick(1);
  assert.deepEqual(calls, ['02:59', '03:01', '03:15']);
  await stop();
});

test('worker reserves startup, file cache and working-set headroom independently', t => {
  const root = mkdtempSync(join(tmpdir(), 'backup-group-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'memory.max'), String(512 * 2 ** 20));
  const used = (mb: number) => writeFileSync(join(root, 'memory.current'), String(mb * 2 ** 20));
  const writeCache = (mb: number) => writeFileSync(join(root, 'memory.stat'), 'inactive_file ' + mb * 2 ** 20);
  used(450);
  writeCache(5);
  assert.equal(hasBackupHeadroom(root), false);
  writeCache(90);
  assert.equal(hasBackupHeadroom(root), false, 'cache is still charged during startup');
  used(386);
  writeCache(0);
  assert.equal(hasBackupHeadroom(root), false);
  writeCache(70);
  assert.equal(hasBackupHeadroom(root, 36 * 2 ** 20), true);
  assert.equal(hasBackupHeadroom(root, 100 * 2 ** 20), false);
  used(320);
  assert.equal(hasBackupHeadroom(root, 100 * 2 ** 20), false, 'a cold source and its copy may both be charged');
  used(250);
  assert.equal(hasBackupHeadroom(root, 100 * 2 ** 20), true);
  used(440);
  assert.equal(hasBackupHeadroom(root, 0, true), true);
  used(451);
  assert.equal(hasBackupHeadroom(root, 0, true), false);
  used(405);
  writeCache(0);
  assert.equal(hasBackupHeadroom(root, 0, true), false);
  writeFileSync(join(root, 'memory.max'), 'invalid');
  assert.equal(hasBackupHeadroom(root), false);
});

test('persistent memory pressure reports failures, stops an unsafe worker and retries after recovery', async t => {
  const env = process.env;
  process.env = { RENDER: 'true', AIRPORT_CHAOS_BACKUP_DAILY: 'true', AIRPORT_CHAOS_BACKUP_BUCKET: 'fixture' };
  let used = 389;
  const read = fs.readFileSync;
  const files = t.mock.method(fs, 'readFileSync', (path: string, ...args: []) => {
    if (path === '/sys/fs/cgroup/memory.max') return String(512 * 2 ** 20);
    if (path === '/sys/fs/cgroup/memory.current') return String(used * 2 ** 20);
    if (path === '/sys/fs/cgroup/memory.stat') return 'inactive_file ' + 70 * 2 ** 20;
    return read(path, ...args);
  });
  const kill = t.mock.fn();
  const child = Object.assign(new EventEmitter(), { kill });
  const spawn = t.mock.method(childProcess, 'spawn', () => child);
  syncBuiltinESMExports();
  t.after(() => {
    process.env = env;
    files.mock.restore();
    spawn.mock.restore();
    syncBuiltinESMExports();
  });
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  const failures: boolean[] = [];
  const stop = scheduleDatabaseBackup('staging', failed => failures.push(failed));
  const advance = async (ms: number) => { t.mock.timers.tick(ms); await nextTurn(); };
  await advance(60_000);
  await advance(900_000);
  assert.equal(spawn.mock.callCount(), 0);
  assert.deepEqual(failures, [true, true]);
  used = 340;
  await advance(900_000);
  assert.equal(spawn.mock.callCount(), 1);
  used = 452;
  await advance(50);
  assert.deepEqual(kill.mock.calls[0].arguments, ['SIGKILL']);
  child.emit('close', null);
  await nextTurn();
  used = 340;
  await advance(900_000);
  assert.equal(spawn.mock.callCount(), 2);
  child.emit('close', 0);
  await nextTurn();
  await stop();
  assert.deepEqual(failures, [true, true, true, false]);
  assert.equal(kill.mock.callCount(), 1);
});
