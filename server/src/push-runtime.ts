import { Worker } from 'node:worker_threads';
import { randomUUID } from 'node:crypto';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { PushStore, type PushMetric } from './push-store.js';
import { fcmProvider } from './push-provider.js';
import type { AnalyticsContext, AnalyticsStore } from './analytics.js';

export function startPush(path: string, analytics: AnalyticsStore, host: Pick<AnalyticsContext, 'environment' | 'host'>) {
  try {
    const ready = Boolean(fcmProvider());
    const instance = randomUUID();
    let draining: Promise<void> | undefined;
    let stopDelivery: (() => Promise<void>) | undefined;
    let pending = 0;
    function defer(write: () => void) {
      pending++;
      setImmediate(() => {
        try { write(); } finally { pending--; }
      });
    }
    const metric: PushMetric = (pilotId, action, type) => {
      // Analytics has its own connection. Never contend with a pending registration transaction.
      defer(() => analytics.recordEvent({ pilotId,...host },'native_push',
        {source:action,metadata:{type,action,...(action === 'sent' ? {providerAccepted:true,deliveryConfirmed:false} : {})}}));
    };
    const store = new PushStore(path,metric);
    store.db.exec('PRAGMA busy_timeout=10');
    if (ready) {
      const url = new URL(import.meta.url.endsWith('.ts') ? './push-worker.ts' : './push-worker.js',import.meta.url);
      const worker = url.pathname.endsWith('.ts')
        ? new Worker('require("tsx/cjs");require(require("node:worker_threads").workerData.entry)',
            {eval:true,workerData:{path,entry:decodeURIComponent(url.pathname)}})
        : new Worker(url,{workerData:{path}});
      worker.on('message',(args: Parameters<PushMetric>) => metric(...args));
      worker.on('error',() => console.warn('[push] Delivery unavailable.'));
      const exited = new Promise<number>(resolve => worker.once('exit', resolve));
      worker.unref();
      const lease = setInterval(() => {
        try { store.db.prepare('INSERT OR REPLACE INTO push_instances VALUES(?,?)').run(instance,Date.now()); }
        catch { /* a missed lease is retried at the next heartbeat */ }
      },30_000).unref();
      stopDelivery = async () => {
        clearInterval(lease);
        worker.ref();
        worker.postMessage('drain');
        if (await exited !== 0) throw new Error('[push] Worker exited before draining.');
      };
    }
    async function drain() {
      await stopDelivery?.();
      // A queued flight write can itself queue analytics on another turn.
      while (pending) await nextTurn();
      store.db.close();
    }
    return {
      ready,store,
      drain: () => draining ??= drain(),
      flight(socket: string,pilot: string,connected: boolean) {
        if (!ready || draining) return;
        defer(() => {
          try { store.flight(instance,socket,pilot,connected); } catch { /* never block flight entry/exit */ }
        });
      },
      viewed(pilot: string) {
        if (!ready || draining) return;
        try { store.viewed(pilot,true,true); } catch { /* best effort */ }
      },
    };
  } catch { console.warn('[push] Notifications disabled. Check configuration.'); }
}
