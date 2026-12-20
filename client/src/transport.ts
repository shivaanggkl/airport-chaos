import { Capacitor, registerPlugin } from '@capacitor/core';
import { PRODUCTION_BACKEND_ORIGIN, resolveTransport, STAGING_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';

export const internalTestFlight = import.meta.env?.MODE === 'testflight';
export const appStoreRelease = import.meta.env?.MODE === 'appstore';
export const freeIosBuild = internalTestFlight || appStoreRelease;
if (freeIosBuild && (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'ios')) {
  throw new Error('This build requires the iOS bridge.');
}
// The public app has no runtime host selector, including for invite and ticket URLs.
const transport = appStoreRelease ? {
  apiOrigin: PRODUCTION_BACKEND_ORIGIN,
  websocketOrigin: PRODUCTION_BACKEND_ORIGIN.replace('https:', 'wss:'),
} : resolveTransport({
  native: Capacitor.isNativePlatform(),
  development: import.meta.env?.DEV === true,
  staging: internalTestFlight || import.meta.env?.MODE === 'staging',
  nativeBackendOrigin: internalTestFlight ? STAGING_BACKEND_ORIGIN : undefined,
  pageOrigin: internalTestFlight ? STAGING_BACKEND_ORIGIN : globalThis.location?.origin ?? PRODUCTION_BACKEND_ORIGIN,
  webSocketOverride: import.meta.env?.DEV ? import.meta.env.VITE_WS_URL : undefined,
});

export const apiOrigin = transport.apiOrigin;
export const testingBackend = !appStoreRelease && (import.meta.env?.DEV === true || apiOrigin === STAGING_BACKEND_ORIGIN);
const useIosNativeHttp = Capacitor.getPlatform() === 'ios';
type SecureSessionResponse = { status: number; url: string; headers: Record<string, string>; body: string };
const SecureSessionHttp = registerPlugin<{ request(options: {
  url: string; method: string; headers: Record<string, string>; body?: string; timeoutMs: number;
}): Promise<SecureSessionResponse> }>('SecureSessionHttp');

export function apiUrl(path: string): URL {
  return new URL(path, apiOrigin);
}

export function referralUrl(code: string): string {
  return apiUrl(`/invite/${encodeURIComponent(code)}`).href;
}

export class RealtimeSessionExpired extends Error {}

export class RealtimeServerFull extends Error {
  constructor(readonly retryAfterMs: number) { super('SERVER_FULL'); }
}

export async function capacityDelay(response: Response): Promise<number | undefined> {
  if (response.status !== 429) {
    if (response.status !== 503) return;
    const reason = await response.clone().json().catch(() => undefined);
    if (reason?.code !== 'SERVER_FULL') return;
  }
  const value = response.headers.get('Retry-After') ?? '';
  const delay = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(delay) ? Math.max(5000, delay) : 5000;
}

export async function realtimeUrl(flightTab: string): Promise<URL> {
  const url = new URL(transport.websocketOrigin);
  if (!useIosNativeHttp) return url;
  const response = await apiFetch('/api/realtime-ticket?flightTab=' + encodeURIComponent(flightTab), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
  });
  if (response.status === 401) throw new RealtimeSessionExpired();
  const delay = await capacityDelay(response);
  if (delay !== undefined) throw new RealtimeServerFull(delay);
  const result = await response.json() as { ticket?: string };
  if (!response.ok || !result.ticket || !/^[A-Za-z0-9_-]{40,128}$/.test(result.ticket)) {
    throw new Error('Unable to authorize realtime connection.');
  }
  // The ticket remains in memory only and is consumed by one WebSocket
  // handshake within the server's short expiry window.
  url.searchParams.set('ticket', result.ticket);
  return url;
}

export async function apiFetch(pathOrUrl: string | URL, init: RequestInit = {}, timeoutMs = 12_000): Promise<Response> {
  const url = pathOrUrl instanceof URL ? pathOrUrl : apiUrl(pathOrUrl);
  if (url.origin !== apiOrigin) throw new Error('Backend request origin rejected.');

  if (freeIosBuild && /^\/api\/(?:native-push|rewarded-ads|analytics|sponsorship|sky-tokens|firehawk)(?:\/|$)/.test(url.pathname)) {
    throw new Error('Service disabled in this build.');
  }
  if (useIosNativeHttp) {
    if (init.signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
    if (init.body !== undefined && init.body !== null && typeof init.body !== 'string') {
      throw new TypeError('iOS native API requests require a string body.');
    }
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    const nativeResponse = await SecureSessionHttp.request({
      url: url.toString(),
      method: init.method ?? 'GET',
      headers,
      body: typeof init.body === 'string' ? init.body : undefined,
      timeoutMs,
    });
    const body = nativeResponse.status === 204 || nativeResponse.status === 205
      ? null
      : nativeResponse.body;
    return new Response(body, { status: nativeResponse.status, headers: nativeResponse.headers });
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  init.signal?.addEventListener('abort', abort, { once: true });
  try {
    return await fetch(url, { ...init, credentials: 'include', signal: controller.signal });
  } finally {
    window.clearTimeout(timeout);
    init.signal?.removeEventListener('abort', abort);
  }
}
