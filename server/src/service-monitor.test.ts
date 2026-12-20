import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { type TestContext } from 'node:test';
import { schemaVersion } from './database-schema.js';
import { ServiceMonitor, validMonitorToken } from './service-monitor.js';

test('automation bearer token is opt-in, read-only and scoped to the monitoring route', () => {
  const token = 'd'.repeat(64);
  const authorization = 'Bearer ' + token;
  const hash = createHash('sha256').update(token).digest('hex');
  const path = '/admin/monitoring';
  assert.equal(validMonitorToken(path, authorization, hash), true);
  assert.equal(validMonitorToken('/admin/analytics', authorization, hash), false);
  assert.equal(validMonitorToken(path, authorization), false);
  assert.equal(validMonitorToken(path, authorization, 'wrong'), false);
  assert.equal(validMonitorToken(path, authorization, '0'.repeat(64)), false);
  assert.equal(validMonitorToken(path, 'Basic ' + token, hash), false);
  assert.equal(validMonitorToken(path, undefined, hash), false);
});

function fixture(t: TestContext, cgroup?: string) {
  const dir = mkdtempSync(join(tmpdir(), 'service-monitor-'));
  const file = join(dir, 'db.sqlite');
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE player_profiles(id); PRAGMA user_version=${schemaVersion}`);
  const monitor = new ServiceMonitor(file, cgroup);
  t.after(() => {
    monitor.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { db, file, monitor };
}

test('cached readiness handles locks, schema loss and missing or replaced storage without creating files', t => {
  const { db, file, monitor } = fixture(t);
  assert.equal(monitor.ready(0), true);
  db.exec('BEGIN EXCLUSIVE');
  assert.equal(monitor.ready(4999), true);
  assert.equal(monitor.ready(5000), false);
  db.exec('ROLLBACK');
  assert.equal(monitor.ready(10000), true);
  db.exec('PRAGMA user_version=0');
  assert.equal(monitor.ready(15000), false);
  db.exec(`PRAGMA user_version=${schemaVersion}; DROP TABLE player_profiles`);
  assert.equal(monitor.ready(20000), false);
  db.exec('CREATE TABLE player_profiles(id)');
  assert.equal(monitor.ready(25000), true);
  renameSync(file, file + '.offline');
  assert.equal(monitor.ready(30000), false);
  assert.equal(existsSync(file), false);
  writeFileSync(file, 'invalid');
  assert.equal(monitor.ready(35000), false);
  assert.equal(monitor.counts.readinessFailures, 5);
  assert.equal(monitor.counts.databaseErrors, 2);
});

test('aggregate CPU includes workers, charged memory uses the service limit and missing data stays unknown', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const root = mkdtempSync(join(tmpdir(), 'monitor-cgroup-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'cpu.max'), '50000 100000\n');
  writeFileSync(join(root, 'cpu.stat'), 'usage_usec 500\nuser_usec 450\n');
  writeFileSync(join(root, 'memory.max'), String(512 * 1024 ** 2));
  writeFileSync(join(root, 'memory.current'), String(384 * 1024 ** 2));
  const { monitor } = fixture(t, root);
  const start = monitor.report().startedAt;
  writeFileSync(join(root, 'cpu.stat'), 'usage_usec 1250\nuser_usec 900\n');
  t.mock.timers.tick(60_000);
  const sample = monitor.report().lastWindow;
  assert.ok(sample);
  assert.equal(sample.serviceCpuPercentOfQuota, 750 / (10 * sample.elapsedMs * 0.5));
  assert.equal(sample.serviceMemoryBytes, 384 * 1024 ** 2);
  assert.equal(sample.serviceMemoryPercentOfLimit, 75);
  writeFileSync(join(root, 'cpu.stat'), 'usage_usec 0\n');
  rmSync(join(root, 'memory.current'));
  monitor.backupWorkerFailed = true;
  t.mock.timers.tick(60_000);
  const next = monitor.report();
  assert.equal(next.startedAt, start);
  assert.equal(next.lastWindow?.serviceCpuPercentOfQuota, null);
  assert.equal(next.lastWindow?.serviceMemoryPercentOfLimit, null);
  assert.equal(next.backupWorkerFailed, true);
});

test('minute sampling and request counters separate capacity, throttling and processing failures', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const { monitor } = fixture(t);
  assert.equal(monitor.report().lastWindow, null);
  t.mock.timers.tick(60_000);
  monitor.response('/api/gameplay/admission', 503, true);
  monitor.response('/api/sky-tokens/checkout', 503, false);
  monitor.response('/api/rewarded-ads/attempt', 500, false);
  monitor.response('/api/stripe/webhook', 400, false);
  monitor.response('/api/auth/status', 429, false);
  monitor.response('/api/daily-reward', 409, false);
  monitor.response('/api/rewarded-ads/attempt', 400, false);
  monitor.response('/api/rewarded-ads/journey-continue', 409, false);
  monitor.recordStripeEvent('payment_intent.payment_failed');
  monitor.recordStripeEvent('checkout.session.async_payment_failed');
  monitor.recordStripeEvent('checkout.session.completed');
  assert.equal(monitor.report().counts.paymentFailedEvents, 2);
  monitor.recordStripeEvent('refund.failed');
  monitor.launch(5000);
  monitor.launch(5001);
  const { lastWindow, counts, reservationToJoin } = monitor.report();
  assert.ok(lastWindow && lastWindow.rssBytes > 0 && lastWindow.percentOneCore >= 0);
  assert.equal(counts.unavailable, 1);
  assert.equal(counts.httpErrors, 1);
  assert.equal(counts.rateLimited, 1);
  assert.equal(counts.purchaseFailures, 1);
  assert.equal(counts.rewardFailures, 1);
  assert.equal(counts.rejectedRewardClaims, 2);
  assert.equal(counts.paymentFailedEvents, 3);
  assert.equal(counts.webhookRejected, 1);
  assert.deepEqual(reservationToJoin, { measured: 2, overFiveSeconds: 1, maxMs: 5001 });
});

test('backup read failures are isolated and the report contains only expected metadata', t => {
  const { file, monitor } = fixture(t);
  mkdirSync(file + '.backups', { mode: 0o700 });
  const status = join(file + '.backups', 'status.json');
  writeFileSync(status, '{');
  assert.equal(monitor.report().storage, null);
  assert.equal(monitor.ready(), true);
  writeFileSync(status, JSON.stringify({
    result: 'failed', latest: { id: file, verifiedAt: '2026-01-01T00:00:00.000Z', offsite: true },
    lastAttempt: file, error: file,
  }));
  const report = monitor.report();
  assert.equal(report.storage?.backup.result, 'failed');
  assert.equal(report.storage?.backup.lastVerified, '2026-01-01T00:00:00.000Z');
  assert.equal(report.storage?.backup.lastAttempt, null);
  assert.equal(JSON.stringify(report).includes(file), false);
});
