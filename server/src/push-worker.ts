import { parentPort, workerData } from 'node:worker_threads';
import { PushStore } from './push-store.js';
import { fcmProvider } from './push-provider.js';

const provider = fcmProvider();
if (provider && parentPort) {
  const port = parentPort;
  const store = new PushStore(workerData.path,(...metric) => port.postMessage(metric));
  let failures = 0;
  async function tick() {
    let more = false;
    try {
      more = Boolean(await store.run(provider!));
      failures = 0;
    } catch {
      if (!failures) console.warn('[push] Worker unavailable. Retrying with backoff.');
      failures = Math.min(5,failures+1);
    }
    setTimeout(tick,more ? 100 : 15_000 * 2**failures);
  }
  void tick();
}
