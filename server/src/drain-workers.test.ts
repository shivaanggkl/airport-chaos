import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

test('worker defers on a constrained service and can resume when file cache is reclaimable', t => {
  const root = mkdtempSync(join(tmpdir(), 'backup-group-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'memory.max'), String(512 * 2 ** 20));
  writeFileSync(join(root, 'memory.current'), String(450 * 2 ** 20));
  const writeCache = (mb: number) => writeFileSync(join(root, 'memory.stat'), 'inactive_file ' + mb * 2 ** 20);
  writeCache(5);
  assert.equal(hasBackupHeadroom(root), false);
  writeCache(90);
  assert.equal(hasBackupHeadroom(root), true);
});
