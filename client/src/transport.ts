import { Capacitor, registerPlugin } from '@capacitor/core';
import { NativePurchase } from './native-store-bridge';
import { PRODUCTION_BACKEND_ORIGIN, resolveTransport, STAGING_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';

export const internalTestFlight = import.meta.env?.MODE === 'testflight';
const sandboxStore = import.meta.env?.MODE === 'ios-sandbox';
export const appStoreRelease = import.meta.env?.MODE === 'appstore' || sandboxStore;
export const nativeStoreKitBuild = appStoreRelease;
// Both dedicated channels forbid push, telemetry, legacy checkout and external sales.
export type IosFeatures = Readonly<Record<'gameplay' | 'accounts' | 'multiplayer' | 'directInvites' |
  'ads' | 'purchases' | 'sponsorship' | 'enrollment' | 'optionalData', boolean>>;
let features: IosFeatures | undefined;
export const iosCommercialAccess = async (service: 'ads' | 'purchases') =>
  !internalTestFlight && !(reviewSandbox && service === 'ads') && (!appStoreRelease || features?.[service] === true);
export const iosSponsorVisible = () => appStoreRelease && features?.sponsorship === true;
export const iosEnrollmentAllowed = () => appStoreRelease && features?.enrollment === true;
export const multiplayerAllowed = () => !appStoreRelease || features?.multiplayer === true;
export const directInvitesAllowed = () => !appStoreRelease || (multiplayerAllowed() && features?.directInvites === true);

// An external sign-in can return before the foreground withdrawal check.
// Only a previously admitted session may wait. Never queue the credential.
let resume: { ready: Promise<void>; done: () => void } | undefined;
export async function accountAccessReady(): Promise<boolean> {
  if (!appStoreRelease) return true;
  if (resume) {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([resume.ready, new Promise<void>(resolve => { timeout = setTimeout(resolve, 15_000); })]);
    } finally { clearTimeout(timeout); }
  }
  return features?.accounts === true;
}

export function setIosAccess(next?: IosFeatures, rechecking = false): void {
  if (!appStoreRelease) return;
  if (rechecking && features && !resume) {
    let done!: () => void;
    const ready = new Promise<void>(resolve => { done = resolve; });
    resume = { ready, done };
  } else if (!rechecking) {
    resume?.done();
    resume = undefined;
  }
  // A missing or malformed bridge reply grants no permissions. Analytics
  // remain disabled independently of age, commercial or guest status.
  features = next?.gameplay === true && next.accounts === true && next.optionalData === false
    ? Object.freeze({ ...next }) : undefined;
}
export const freeIosBuild = internalTestFlight || appStoreRelease;
if (freeIosBuild && (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'ios')) {
  throw new Error('This build requires the iOS bridge.');
}
// The public app has no user-configurable host selector, including for invite and ticket URLs.
const transport = appStoreRelease && !sandboxStore ? {
  apiOrigin: PRODUCTION_BACKEND_ORIGIN,
  websocketOrigin: PRODUCTION_BACKEND_ORIGIN.replace('https:', 'wss:'),
} : resolveTransport({
  native: Capacitor.isNativePlatform(),
  development: import.meta.env?.DEV === true,
  staging: sandboxStore || internalTestFlight || import.meta.env?.MODE === 'staging',
  nativeBackendOrigin: (internalTestFlight || sandboxStore) ? STAGING_BACKEND_ORIGIN : undefined,
  pageOrigin: (internalTestFlight || sandboxStore) ? STAGING_BACKEND_ORIGIN : globalThis.location?.origin ?? PRODUCTION_BACKEND_ORIGIN,
  webSocketOverride: import.meta.env?.DEV ? import.meta.env.VITE_WS_URL : undefined,
});

export let apiOrigin = transport.apiOrigin;
export let reviewSandbox = false;
let pinnedProof: string | undefined;

// Only the native bridge can attest a signed AppTransaction. A review result
// also requires the staging server's independent verification. No JS inputs,
// persistent settings or fallback routes may select a different environment.
export async function readAppleStoreProof(refresh = false) {
  const proof = await NativePurchase.consentStatusKey({ refresh });
  const { transactionDigest, unsupported, reviewSandbox: review } = proof;
  if (review !== undefined && (review !== true || import.meta.env?.MODE !== 'appstore'))
    throw new Error('Unexpected store environment.');
  if (import.meta.env?.MODE !== 'appstore') return proof;
  if (unsupported === true && transactionDigest === undefined && review === undefined && !pinnedProof) return proof;
  if (unsupported !== undefined || typeof transactionDigest !== 'string' || !/^[a-f0-9]{64}$/.test(transactionDigest) ||
      (pinnedProof && (pinnedProof !== transactionDigest || reviewSandbox !== (review === true))))
    throw new Error('Invalid or changed store proof.');
  pinnedProof = transactionDigest;
  if (review === true) {
    reviewSandbox = true;
    apiOrigin = STAGING_BACKEND_ORIGIN;
  }
  return proof;
}

// Review must never enable development controls or tester entitlements.
export const testingBackend = sandboxStore || !appStoreRelease && (import.meta.env?.DEV === true || apiOrigin === STAGING_BACKEND_ORIGIN);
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
  if (appStoreRelease && features?.gameplay !== true) throw new Error('Flight access unavailable.');
  const url = new URL(reviewSandbox ? STAGING_BACKEND_ORIGIN.replace('https:', 'wss:') : transport.websocketOrigin);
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

  if (appStoreRelease && /^\/api\/(?:profile|auth)(?:\/|$)/.test(url.pathname) && features?.accounts !== true)
    throw new Error('Account access unavailable.');

  if (freeIosBuild && /^\/api\/(?:native-push|rewarded-ads|analytics|sponsorship|sky-tokens|firehawk)(?:\/|$)/.test(url.pathname)) {
    const action = url.pathname.slice(5);
    const recovery = ['sky-tokens/native/verify', 'rewarded-ads/attempt-status', 'rewarded-ads/journey-continue'];
    const allowed = action === 'sky-tokens/catalog' || recovery.includes(action) ||
      (action === 'sky-tokens/native/context' && features?.purchases === true) ||
      (action === 'sponsorship/waitlist' && iosEnrollmentAllowed()) ||
      (features?.ads === true && ['rewarded-ads/status', 'rewarded-ads/attempt',
        'rewarded-ads/journey-attempt', 'rewarded-ads/event'].includes(action));
    if (!appStoreRelease || !allowed || (reviewSandbox && action.startsWith('rewarded-ads/'))) throw new Error('Service disabled in this build.');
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
