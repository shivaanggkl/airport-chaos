import { apiFetch, capacityDelay } from './transport';
import { closeServerFull, showServerFull } from './server-full';

// A tab nonce only identifies which pending request to cancel. The server
// authenticates both the HTTP request and the socket independently.
function newTab(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}
export let flightTab = newTab();
let pending: AbortController | undefined;
let reserved = false;

function admissionRequest(action: 'reserve' | 'cancel' | 'exit', tab: string, signal?: AbortSignal) {
  return apiFetch('/api/gameplay/admission', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, flightTab: tab }), signal, keepalive: action !== 'reserve',
  });
}

function release(tab: string) {
  void admissionRequest('cancel', tab).catch(() => { /* Server expiry covers lost connections. */ });
}

export function exitDisconnectedFlight(): void {
  void admissionRequest('exit', flightTab).catch(() => { /* The reconnect hold also expires automatically. */ });
}

export function admissionClaimed(): void { reserved = false; }

export function cancelAdmission(): void {
  pending?.abort();
  if (reserved) release(flightTab);
  reserved = false;
}

// Mission and training POSTs reserve as part of their existing transaction.
// Other launches use one small request before importing the selected world.
export async function requestGameplay(options: {
  url?: URL; init?: RequestInit; trial?: boolean; reconnectDelayMs?: number; inFlight?: boolean;
} = {}): Promise<Response | undefined> {
  if (pending) return;
  if (!options.inFlight && !options.trial) flightTab = newTab();
  const tab = flightTab;
  const control = new AbortController();
  pending = control;
  const url = options.url && new URL(options.url);
  if (url && !options.trial) url.searchParams.set('flightTab', tab);
  let sending = false;
  try {
    return await new Promise<Response | undefined>((resolve, reject) => {
      const back = () => control.abort();
      control.signal.addEventListener('abort', () => {
        closeServerFull();
        if (sending && !options.trial) release(tab);
        resolve(undefined);
      }, { once: true });
      const full = (retryAfterMs: number) => showServerFull({ retry: send, back, retryAfterMs });
      async function send() {
        if (sending || control.signal.aborted) return;
        sending = true;
        try {
          const response = url ? await apiFetch(url, { ...options.init, signal: control.signal })
            : await admissionRequest('reserve', tab, control.signal);
          const delay = await capacityDelay(response);
          if (control.signal.aborted) {
            // A native request may finish after Back, despite the abort.
            if (response.ok && !options.trial) release(tab);
            return;
          }
          if (delay !== undefined) return full(delay);
          if (options.reconnectDelayMs !== undefined && !response.ok && response.status !== 401) return full(5000);
          if (response.ok && !options.trial) reserved = true;
          resolve(response);
        } catch (error) {
          if (!control.signal.aborted) {
            if (!options.trial) release(tab);
            // A failed manual reconnect stays manual, even while offline.
            if (options.reconnectDelayMs !== undefined) return full(5000);
            reject(error);
          }
        } finally {
          sending = false;
        }
      }
      if (options.reconnectDelayMs !== undefined) full(options.reconnectDelayMs);
      else void send();
    });
  } finally {
    pending = undefined;
  }
}

window.addEventListener('pagehide', cancelAdmission);
