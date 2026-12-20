import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { backupHealth } from './database-backup.js';
import { databaseVersion, schemaVersion } from './database-schema.js';

// This separate automation credential cannot open analytics or any other admin route.
export function validMonitorToken(path: string, authorization?: string, expectedHash?: string) {
  if (path !== '/admin/monitoring' || !expectedHash || !/^[a-f0-9]{64}$/.test(expectedHash)) return false;
  const token = /^Bearer ([a-f0-9]{64})$/.exec(authorization ?? '')?.[1];
  return !!token && timingSafeEqual(createHash('sha256').update(token).digest(), Buffer.from(expectedHash, 'hex'));
}

// cgroup v2 limits may be absent or unlimited. Keep the raw process numbers
// and leave ratios unknown rather than assuming a particular hosting plan.
function groupStat(root: string, name: string) {
  try {
    return readFileSync(join(root, name), 'utf8').trim();
  } catch { return ''; }
}

function serviceResources(root: string) {
  const [quota, period] = groupStat(root, 'cpu.max').split(/\s+/).map(Number);
  const cores = quota > 0 && period > 0 ? quota / period : null;
  const memoryLimit = Number(groupStat(root, 'memory.max')) || null;
  const usage = () => Number(/^usage_usec\s+(\d+)$/m.exec(groupStat(root, 'cpu.stat'))?.[1]);
  let previous = usage();
  return {
    cores, memoryLimit,
    // CPU includes short-lived child workers that exited between polls.
    // memory.current is a snapshot including charged file cache, not a peak.
    sample(elapsedMs: number) {
      const current = usage();
      const delta = current - previous;
      previous = current;
      const bytes = Number(groupStat(root, 'memory.current')) || null;
      return {
        serviceCpuPercentOfQuota: cores && delta >= 0 && elapsedMs > 0 ? delta / (10 * elapsedMs * cores) : null,
        serviceMemoryBytes: bytes,
        serviceMemoryPercentOfLimit: memoryLimit && bytes ? 100 * bytes / memoryLimit : null,
      };
    },
  };
}

function timestamp(value: unknown) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
}

function storage(database: string) {
  try {
    const status = backupHealth(database, process.env.AIRPORT_CHAOS_BACKUP_DAILY === 'true');
    const lastDaily = timestamp(status.lastDaily);
    return {
      databaseBytes: status.databaseBytes, walBytes: status.walBytes, disk: status.disk,
      backup: {
        scheduled: status.scheduled, stale: status.stale || (status.scheduled && !lastDaily),
        result: ['running', 'failed', 'verified'].find(s => s === status.result) ?? 'unknown',
        lastAttempt: timestamp(status.lastAttempt), lastVerified: timestamp(status.latest?.verifiedAt),
        lastDaily, latestOffsite: status.latest?.offsite === true,
      },
    };
  } catch { return null; }
}

// Fixed counters since process start. No per-player time series, URLs, bodies
// or exception strings. Read only through the existing administrator gate.
export class ServiceMonitor {
  // A worker can fail before it is able to write the durable backup status.
  backupWorkerFailed = false;
  readonly counts = {
    readinessFailures: 0, databaseErrors: 0, httpErrors: 0, unavailable: 0,
    authenticationFailures: 0, rateLimited: 0, purchaseFailures: 0, rewardFailures: 0,
    webhookRejected: 0, webhookProcessingErrors: 0, disputes: 0, paymentFailedEvents: 0, rejectedRewardClaims: 0,
    wsHandshakeRejected: 0, wsErrors: 0, wsInvalidMessages: 0, wsRateLimited: 0,
    wsHandlerErrors: 0, unexpectedDisconnects: 0,
  };
  private readonly launches = { measured: 0, overFiveSeconds: 0, maxMs: 0 };
  private readonly resources;
  private readonly startedAt = new Date(performance.timeOrigin).toISOString();
  private readonly delay = monitorEventLoopDelay({ resolution: 10 });
  private readonly timer: NodeJS.Timeout;
  private last = performance.now();
  private cpu = process.cpuUsage();
  private lastWindow: ReturnType<ServiceMonitor['sample']> | null = null;
  private checkAt = 0;
  private healthy = false;
  private readonly file;
  private reader?: DatabaseSync;

  constructor(private readonly database: string, cgroup = '/sys/fs/cgroup') {
    this.file = statSync(database, { bigint: true });
    this.resources = serviceResources(cgroup);
    this.delay.enable();
    this.timer = setInterval(() => { this.lastWindow = this.sample(); }, 60_000).unref();
  }

  private sample() {
    const now = performance.now(), elapsedMs = now - this.last;
    const cpu = process.cpuUsage();
    const percentOneCore = (cpu.user + cpu.system - this.cpu.user - this.cpu.system) / (10 * elapsedMs);
    const rssBytes = process.memoryUsage.rss();
    const loopP95Ms = this.delay.count ? this.delay.percentile(95) / 1e6 : null;
    const loopMaxMs = this.delay.count ? this.delay.max / 1e6 : null;
    this.cpu = cpu;
    this.last = now;
    this.delay.reset();
    return {
      endedAt: new Date().toISOString(), elapsedMs, percentOneCore, rssBytes, loopP95Ms, loopMaxMs,
      cpuPercentOfQuota: this.resources.cores ? percentOneCore / this.resources.cores : null,
      rssPercentOfLimit: this.resources.memoryLimit ? 100 * rssBytes / this.resources.memoryLimit : null,
      ...this.resources.sample(elapsedMs),
    };
  }

  // A separate read-only handle never waits on the game writer's busy timeout.
  // Check the mounted file too, since SQLite can still read a deleted inode.
  ready(now = performance.now()) {
    if (now < this.checkAt) return this.healthy;
    this.checkAt = now + 5000;
    try {
      const file = statSync(this.database, { bigint: true });
      this.healthy = file.dev === this.file.dev && file.ino === this.file.ino && file.size > 0;
      if (this.healthy) {
        if (!this.reader) {
          this.reader = new DatabaseSync(this.database, { readOnly: true });
          this.reader.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=0');
        }
        this.healthy = databaseVersion(this.reader) === schemaVersion;
        if (this.healthy) this.reader.prepare('SELECT 1 FROM player_profiles LIMIT 1').get();
      }
    } catch (error) {
      this.healthy = false;
      this.checkDatabaseError(error);
    }
    if (!this.healthy) this.counts.readinessFailures++;
    return this.healthy;
  }

  checkDatabaseError(error: unknown) {
    if (error instanceof Error && /^ERR_SQLITE/.test((error as NodeJS.ErrnoException).code ?? ''))
      this.counts.databaseErrors++;
  }

  response(pathname: string, status: number, capacityRejection: boolean) {
    if (status < 400 || capacityRejection) return;
    if (status === 429) this.counts.rateLimited++;
    if (status === 401 && (pathname.startsWith('/api/auth/') || pathname.startsWith('/admin/')))
      this.counts.authenticationFailures++;
    if (status === 503) this.counts.unavailable++;
    else if (status >= 500) this.counts.httpErrors++;
    if (pathname === '/api/stripe/webhook' || pathname === '/api/store/apple/notifications' ||
        pathname === '/api/store/google/notifications' || pathname === '/api/rewarded-ads/admob/ssv')
      this.counts.webhookRejected++;
    if (status >= 500 && (pathname === '/api/daily-reward' || pathname.startsWith('/api/rewarded-ads/')))
      this.counts.rewardFailures++;
    if ((status >= 500 || status === 400) && (pathname.startsWith('/api/firehawk/') || pathname.startsWith('/api/sky-tokens/')))
      this.counts.purchaseFailures++;
    if ((status === 400 || status === 409 || status === 429) &&
        (pathname === '/api/daily-reward' || pathname === '/api/rewarded-ads/attempt'))
      this.counts.rejectedRewardClaims++;
  }

  // Delivery counts, including provider retries. No transaction IDs or amounts.
  recordStripeEvent(type: string) {
    if (type === 'payment_intent.payment_failed' || type === 'checkout.session.async_payment_failed' || type === 'refund.failed')
      this.counts.paymentFailedEvents++;
  }

  launch(elapsedMs: number) {
    if (elapsedMs < 0) return;
    this.launches.measured++;
    if (elapsedMs > 5000) this.launches.overFiveSeconds++;
    this.launches.maxMs = Math.max(elapsedMs, this.launches.maxMs);
  }

  report() {
    return {
      startedAt: this.startedAt, uptimeSeconds: process.uptime(), ready: this.ready(), lastWindow: this.lastWindow,
      counts: { ...this.counts }, reservationToJoin: { ...this.launches }, storage: storage(this.database),
      backupWorkerFailed: this.backupWorkerFailed,
    };
  }

  close() {
    clearInterval(this.timer);
    this.delay.disable();
    this.reader?.close();
  }
}
