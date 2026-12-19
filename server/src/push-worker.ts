import { parentPort, workerData } from 'node:worker_threads';
import { PushStore } from './push-store.js';
import { fcmProvider } from './push-provider.js';

const provider = fcmProvider();
if (provider && parentPort) {
  const port = parentPort;
  const store = new PushStore(workerData.path,(...metric) => port.postMessage(metric));
  let failures = 0;
  let draining = false;
  let timer: NodeJS.Timeout | undefined;
  function close() {
    store.db.close();
    port.close();
  }
  port.once('message', message => {
    if (message !== 'drain') return;
    draining = true;
    // Never interrupt a delivery between provider acceptance and settlement.
    if (timer) {
      clearTimeout(timer);
      close();
    }
  });
  async function tick() {
    timer = undefined;
    let more = false;
    try {
      more = Boolean(await store.run(provider!));
      failures = 0;
    } catch {
      if (!failures) console.warn('[push] Worker unavailable. Retrying with backoff.');
      failures = Math.min(5,failures+1);
    }
    if (draining) close();
    else timer = setTimeout(tick,more ? 100 : 15_000 * 2**failures);
  }
  void tick();
}
