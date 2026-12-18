import type { IncomingMessage, ServerResponse } from 'node:http';
import { NATIVE_APP_ORIGINS, PRODUCTION_BACKEND_ORIGIN, STAGING_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';

const nativeOrigins = new Set<string>(NATIVE_APP_ORIGINS);

function normalizedOrigin(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (nativeOrigins.has(value)) return value;
  try {
    const origin = new URL(value).origin;
    return origin === 'null' ? undefined : origin;
  } catch { return undefined; }
}

export function isNativeAppOrigin(value: string | undefined): boolean {
  return Boolean(value && nativeOrigins.has(value));
}

export function nativePlatformForOrigin(value: string | undefined): 'ios' | 'android' | undefined {
  if (value === 'capacitor://localhost') return 'ios';
  if (value === 'https://localhost') return 'android';
  return undefined;
}

export function isTrustedRequestOrigin(originValue: string | undefined, hostValue: string | undefined, configuredWebOrigin: string): boolean {
  const origin = normalizedOrigin(originValue);
  if (!origin || originValue !== origin) return false;
  if (nativeOrigins.has(origin)) return true;

  const configured = normalizedOrigin(configuredWebOrigin);
  if (configured && origin === configured) return true;
  if (configured === PRODUCTION_BACKEND_ORIGIN || configured === STAGING_BACKEND_ORIGIN) return false;

  const host = String(hostValue ?? '').toLowerCase();
  let parsed: URL;
  try { parsed = new URL(origin); } catch { return false; }
  // Only local Vite and the local API need separate loopback ports.
  return /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host) &&
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname === host.split(':')[0];
}

export function applyCors(request: IncomingMessage, response: ServerResponse, configuredWebOrigin: string): boolean {
  const origin = String(request.headers.origin ?? '');
  if (!origin) return true;
  if (!isTrustedRequestOrigin(origin, request.headers.host, configuredWebOrigin)) return false;
  response.setHeader('Access-Control-Allow-Origin', origin);
  response.setHeader('Access-Control-Allow-Credentials', 'true');
  response.setHeader('Vary', 'Origin');
  return true;
}
