import type { IncomingMessage } from 'node:http';
import { isTrustedRequestOrigin } from './request-origin.js';

export function sameOriginJsonRequest(request: IncomingMessage, configuredWebOrigin = 'https://fly.vadensoftware.com'): boolean {
  const contentType = String(request.headers['content-type'] ?? '').toLowerCase();
  const origin = String(request.headers.origin ?? '');
  if (contentType.split(';', 1)[0]?.trim() !== 'application/json' || !origin || !request.headers.host) return false;
  return isTrustedRequestOrigin(origin, request.headers.host, configuredWebOrigin);
}

export function isAppleOAuthFormPostCallback(request: IncomingMessage, pathname: string): boolean {
  const contentType = String(request.headers['content-type'] ?? '').toLowerCase();
  return pathname === '/api/auth/oauth/apple/callback' && request.method === 'POST' &&
    (!request.headers.origin || request.headers.origin === 'https://appleid.apple.com') &&
    contentType.split(';', 1)[0]?.trim() === 'application/x-www-form-urlencoded';
}

export function rejectsApiRequestOrigin(
  request: IncomingMessage,
  pathname: string,
  configuredWebOrigin = 'https://fly.vadensoftware.com',
): boolean {
  const origin = String(request.headers.origin ?? '');
  if (!origin || !pathname.startsWith('/api/')) return false;
  if (isAppleOAuthFormPostCallback(request, pathname)) return false;
  return !isTrustedRequestOrigin(origin, request.headers.host, configuredWebOrigin);
}

export function allowedOAuthReturn(value: unknown, requestOrigin: string, configuredOrigin: string): string | undefined {
  if (typeof value !== 'string' || value.length > 2_048) return undefined;
  try {
    const target = new URL(value);
    if (target.username || target.password || !['http:', 'https:'].includes(target.protocol)) return undefined;
    const allowedOrigins = new Set([requestOrigin, configuredOrigin].filter(Boolean));
    return allowedOrigins.has(target.origin) ? target.toString() : undefined;
  } catch { return undefined; }
}

// Apple's cross-site form POST may omit the Lax session cookie. Bind the
// one-use state to the initiating browser without relaxing the session cookie.
export function oauthStateCookie(provider: 'google' | 'apple', state: string, secure: boolean): string {
  const name = oauthCookieName(provider, secure);
  const sameSite = secure && provider === 'apple' ? 'None' : 'Lax';
  return name + '=' + state + '; HttpOnly; Path=/; SameSite=' + sameSite +
    '; Max-Age=' + (state ? 600 : 0) + (secure ? '; Secure' : '');
}

function oauthCookieName(provider: 'google' | 'apple', secure: boolean): string {
  return (secure ? '__Host-' : '') + 'airport_chaos_oauth_' + provider;
}

export function matchesOAuthState(cookie: string | undefined, provider: 'google' | 'apple', state: string, secure: boolean): boolean {
  if (!cookie || !/^[A-Za-z0-9_-]{43}$/.test(state)) return false;
  const expected = oauthCookieName(provider, secure) + '=' + state;
  return cookie.split(';').some(part => part.trim() === expected);
}
