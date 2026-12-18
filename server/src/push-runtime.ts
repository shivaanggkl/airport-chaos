import { Worker } from 'node:worker_threads';
import { randomUUID } from 'node:crypto';
import { PushStore, type PushMetric } from './push-store.js';
import { fcmProvider } from './push-provider.js';
import { analyticsHost, type AnalyticsStore } from './analytics.js';

export function startPush(path: string, analytics: AnalyticsStore, origin: string) {
  try {
    const ready = Boolean(fcmProvider());
    const host = analyticsHost(origin ? new URL(origin).host : undefined);
    const instance = randomUUID();
    const metric: PushMetric = (pilotId, action, type, eventId) => {
      // Analytics has its own connection. Never contend with a pending registration transaction.
      setImmediate(() => analytics.recordEvent({ pilotId,...host },'native_push',
        {source:action,metadata:{type,eventId,action,...(action === 'sent' ? {providerAccepted:true,deliveryConfirmed:false} : {})}}));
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
      worker.unref();
      setInterval(() => {
        try { store.db.prepare('INSERT OR REPLACE INTO push_instances VALUES(?,?)').run(instance,Date.now()); }
        catch { /* a missed lease is retried at the next heartbeat */ }
      },30_000).unref();
    }
    return {
      ready,store,
      flight(socket: string,pilot: string,connected: boolean) {
        if (!ready) return;
        setImmediate(() => {
          try { store.flight(instance,socket,pilot,connected); } catch { /* never block flight entry/exit */ }
        });
      },
      viewed(pilot: string) {
        try { store.viewed(pilot,true,true); } catch { /* best effort */ }
      },
    };
  } catch { console.warn('[push] Notifications disabled. Check configuration.'); }
}
