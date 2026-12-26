import { releaseEnvironment } from './release-config.js';
import { createHash, createPrivateKey, createPublicKey, sign, verify, type JsonWebKey } from 'node:crypto';

export type OAuthProvider = 'google' | 'apple';
export type NativeAuthPlatform = 'ios' | 'android';

export type OAuthProviderConfig = {
  provider: OAuthProvider;
  clientId: string;
  dedicatedGoogleProject?: boolean;
  clientSecret?: string;
  redirectUri: string;
  teamId?: string;
  keyId?: string;
  privateKey?: string;
};

export type NativeProviderConfig = {
  provider: OAuthProvider;
  platform: NativeAuthPlatform;
  audience: string;
  iosClientId?: string;
  serverClientId?: string;
};

export type VerifiedProviderIdentity = {
  provider: OAuthProvider;
  subject: string;
  email?: string;
  displayName?: string;
  avatarUrl?: string;
  tokenHash: string;
  expiresAt: number;
};

type JwtHeader = { alg?: unknown; kid?: unknown; typ?: unknown };
type JwtClaims = Record<string, unknown>;
type Jwks = { keys?: JsonWebKey[] };

const googleIssuer = new Set(['https://accounts.google.com', 'accounts.google.com']);
const providerMetadata = {
  google: {
    authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
    jwksUri: 'https://www.googleapis.com/oauth2/v3/certs',
  },
  apple: {
    authorizationEndpoint: 'https://appleid.apple.com/auth/authorize',
    tokenEndpoint: 'https://appleid.apple.com/auth/token',
    jwksUri: 'https://appleid.apple.com/auth/keys',
  },
} as const;

function stringEnv(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function privateKeyEnv(value: string | undefined): string | undefined {
  return stringEnv(value)?.replace(/\\n/g, '\n');
}

// SHA-256 fingerprints of the approved public client IDs. A valid callback
// alone cannot detect a credential copied from the wrong Render environment.
const googleAudiences = {
  staging: {
    ios: '7c8c456de3ca61fb66a463014481aa7f6635c7975c35106feeaf47778a32e9c4',
    legacy: 'dd912afa9be4c2d7667ca34a198f9e310e4cb97d860b351fd75b11f94887e04e',
    web: '8d9b1215a516471f0a2a523fad85f14dcabc41de0e90f3b6612dd137fd6a3de5',
  },
  production: {
    ios: '9c9ee4a67694297885cec00d8e3fd30b68f4ce0c1ced5c0bf422b563248a23ce',
    legacy: 'd4fe72f51cb06a22bcc34a68cdd54fb70690f9fd2d88e8ebe35c0580990ee066',
    web: '385ac3427e318bd7b2e8d9b5e3e5843865018925952289fcc290f2371d2df86d',
  },
};

function fingerprint(id: string) {
  return createHash('sha256').update(id).digest('hex');
}

export function checkGoogleDeployment(env: NodeJS.ProcessEnv = process.env): void {
  const release = releaseEnvironment(env);
  if (release !== 'staging' && release !== 'production') return;
  const expected = googleAudiences[release];
  const web = stringEnv(env.AIRPORT_CHAOS_GOOGLE_CLIENT_ID);
  const android = stringEnv(env.AIRPORT_CHAOS_GOOGLE_NATIVE_SERVER_CLIENT_ID ?? web);
  const ios = stringEnv(env.AIRPORT_CHAOS_GOOGLE_IOS_CLIENT_ID);
  if ((web && ![expected.legacy, expected.web].includes(fingerprint(web))) ||
      (android && fingerprint(android) !== expected.legacy) ||
      (ios && !nativeProviderConfig('google', 'ios', env)) ||
      (web && !providerConfig('google', env))) {
    throw new Error('[config] Check Google web credentials, callback, iOS client and Android audience for this environment.');
  }
}

export function providerConfig(provider: OAuthProvider, environment: NodeJS.ProcessEnv = process.env): OAuthProviderConfig | undefined {
  if (releaseEnvironment(environment) === 'unknown' || !environment.AIRPORT_CHAOS_WEB_ORIGIN) return undefined;
  const callback = environment.AIRPORT_CHAOS_WEB_ORIGIN + '/api/auth/oauth/' + provider + '/callback';
  if (provider === 'google') {
    const clientId = stringEnv(environment.AIRPORT_CHAOS_GOOGLE_CLIENT_ID);
    const redirectUri = stringEnv(environment.AIRPORT_CHAOS_GOOGLE_REDIRECT_URI);
    const clientSecret = stringEnv(environment.AIRPORT_CHAOS_GOOGLE_CLIENT_SECRET);
    if (!clientId || !clientSecret || redirectUri !== callback) return undefined;
    const release = releaseEnvironment(environment);
    const dedicatedGoogleProject = (release === 'production' || release === 'staging') &&
      fingerprint(clientId) === googleAudiences[release].web;
    return { provider, clientId, redirectUri, clientSecret, dedicatedGoogleProject };
  }
  const clientId = stringEnv(environment.AIRPORT_CHAOS_APPLE_CLIENT_ID);
  const redirectUri = stringEnv(environment.AIRPORT_CHAOS_APPLE_REDIRECT_URI);
  const teamId = stringEnv(environment.AIRPORT_CHAOS_APPLE_TEAM_ID);
  const keyId = stringEnv(environment.AIRPORT_CHAOS_APPLE_KEY_ID);
  const privateKey = privateKeyEnv(environment.AIRPORT_CHAOS_APPLE_PRIVATE_KEY);
  if (!clientId || redirectUri !== callback || !teamId || !keyId || !privateKey) return undefined;
  try {
    if (createPrivateKey(privateKey).asymmetricKeyDetails?.namedCurve !== 'prime256v1') return undefined;
  } catch { return undefined; }
  return { provider, clientId, redirectUri, teamId, keyId, privateKey };
}

export function nativeProviderConfig(
  provider: OAuthProvider,
  platform: NativeAuthPlatform,
  environment: NodeJS.ProcessEnv = process.env,
): NativeProviderConfig | undefined {
  if (provider === 'apple') {
    if (platform !== 'ios') return undefined;
    return { provider, platform, audience: 'com.vadensoftware.airportchaos' };
  }
  const release = releaseEnvironment(environment);
  if (release === 'unknown') return undefined;
  if (platform === 'ios') {
    // The same dedicated project issues the iOS client and its backend audience.
    // Never send the legacy Android audience to an iOS login or deletion request.
    const serverClientId = stringEnv(environment.AIRPORT_CHAOS_GOOGLE_CLIENT_ID);
    const iosClientId = stringEnv(environment.AIRPORT_CHAOS_GOOGLE_IOS_CLIENT_ID);
    if (!serverClientId || !iosClientId || serverClientId === iosClientId) return undefined;
    if (release !== 'local' && (fingerprint(serverClientId) !== googleAudiences[release].web ||
        fingerprint(iosClientId) !== googleAudiences[release].ios)) return undefined;
    return { provider, platform, audience: serverClientId, iosClientId, serverClientId };
  }
  // Preserve Android's existing audience and explicit empty disable switch.
  const serverClientId = stringEnv(environment.AIRPORT_CHAOS_GOOGLE_NATIVE_SERVER_CLIENT_ID ??
    environment.AIRPORT_CHAOS_GOOGLE_CLIENT_ID);
  if (!serverClientId) return undefined;
  return { provider, platform, audience: serverClientId, serverClientId };
}

function base64UrlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function parseJwtPart<T>(value: string): T {
  try { return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as T; }
  catch { throw new Error('Provider authentication failed.'); }
}

function exactAudience(provider: OAuthProvider, claims: JwtClaims, expected: string): boolean {
  if (claims.aud === expected) return true;
  if (!Array.isArray(claims.aud) || !claims.aud.every((entry) => typeof entry === 'string') || !claims.aud.includes(expected)) return false;
  // A Google flow trusts only its own audience, never a web/native or environment mix.
  return claims.aud.length === 1 || (provider === 'apple' && claims.azp === expected);
}

function verifiedEmail(claims: JwtClaims): string | undefined {
  const verified = claims.email_verified === true || claims.email_verified === 'true';
  return verified && typeof claims.email === 'string' ? claims.email : undefined;
}

function verifiedGoogleAvatar(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2_048) return undefined;
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password ||
      !(hostname === 'googleusercontent.com' || hostname.endsWith('.googleusercontent.com'))) return undefined;
    return url.toString();
  } catch { return undefined; }
}

/** Verifies provider signature and all identity-bearing claims. Exported for deterministic security tests. */
export function verifyProviderIdToken(
  provider: OAuthProvider,
  token: string,
  expected: { clientId: string; nonce: string; now?: number; platform?: NativeAuthPlatform; iosClientId?: string },
  jwks: Jwks,
): VerifiedProviderIdentity {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => !part)) throw new Error('Provider authentication failed.');
  const header = parseJwtPart<JwtHeader>(parts[0]);
  const claims = parseJwtPart<JwtClaims>(parts[1]);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new Error('Provider authentication failed.');
  const key = jwks.keys?.find((candidate) => candidate.kid === header.kid && candidate.kty === 'RSA' && (!candidate.use || candidate.use === 'sig') && (!candidate.alg || candidate.alg === 'RS256'));
  if (!key) throw new Error('Provider authentication failed.');
  let signatureValid = false;
  try {
    signatureValid = verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key, format: 'jwk' }), Buffer.from(parts[2], 'base64url'));
  } catch { /* generic provider failure below */ }
  if (!signatureValid) throw new Error('Provider authentication failed.');

  const nowSeconds = Math.floor((expected.now ?? Date.now()) / 1_000);
  const issuerValid = provider === 'google' ? typeof claims.iss === 'string' && googleIssuer.has(claims.iss) : claims.iss === 'https://appleid.apple.com';
  if (!issuerValid || !exactAudience(provider, claims, expected.clientId)) throw new Error('Provider authentication failed.');
  // Google iOS tokens target the web audience but identify the presenting app
  // separately. A web code exchange may omit azp or name only the web client.
  if (provider === 'google') {
    if (expected.platform === 'ios' && (!expected.iosClientId || claims.azp !== expected.iosClientId))
      throw new Error('Provider authentication failed.');
    if (!expected.platform && claims.azp !== undefined && claims.azp !== expected.clientId)
      throw new Error('Provider authentication failed.');
  }
  if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp) || claims.exp <= nowSeconds ||
      typeof claims.iat !== 'number' || !Number.isFinite(claims.iat) || claims.iat > nowSeconds + 60 || claims.iat >= claims.exp) throw new Error('Provider authentication failed.');
  if (claims.nonce !== expected.nonce) throw new Error('Provider authentication failed.');
  if (typeof claims.sub !== 'string' || claims.sub.length < 1 || claims.sub.length > 255) throw new Error('Provider authentication failed.');

  return {
    provider,
    subject: claims.sub,
    email: verifiedEmail(claims),
    displayName: provider === 'google' && typeof claims.name === 'string' ? claims.name.slice(0, 200) : undefined,
    avatarUrl: provider === 'google' ? verifiedGoogleAvatar(claims.picture) : undefined,
    tokenHash: createHash('sha256').update(token).digest('hex'),
    expiresAt: claims.exp * 1_000,
  };
}

export function createAuthorizationUrl(config: OAuthProviderConfig, values: { state: string; nonce: string; codeChallenge?: string }): string {
  const metadata = providerMetadata[config.provider];
  const url = new URL(metadata.authorizationEndpoint);
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', config.provider === 'apple' ? 'name email' : 'openid email profile');
  url.searchParams.set('state', values.state);
  url.searchParams.set('nonce', values.nonce);
  if (config.provider === 'google') {
    if (!values.codeChallenge) throw new Error('Provider authentication failed.');
    url.searchParams.set('code_challenge', values.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    url.searchParams.set('prompt', 'select_account');
  } else {
    url.searchParams.set('response_mode', 'form_post');
  }
  return url.toString();
}

function appleClientSecret(config: OAuthProviderConfig, now = Date.now()): string {
  if (!config.teamId || !config.keyId || !config.privateKey) throw new Error('Provider authentication is not configured.');
  const issuedAt = Math.floor(now / 1_000);
  const header = base64UrlJson({ alg: 'ES256', kid: config.keyId, typ: 'JWT' });
  const claims = base64UrlJson({ iss: config.teamId, iat: issuedAt, exp: issuedAt + 5 * 60, aud: 'https://appleid.apple.com', sub: config.clientId });
  const signingInput = `${header}.${claims}`;
  const signature = sign('sha256', Buffer.from(signingInput), { key: createPrivateKey(config.privateKey), dsaEncoding: 'ieee-p1363' });
  return `${signingInput}.${signature.toString('base64url')}`;
}

type CachedJwks = { value: Jwks; expiresAt: number };
const jwksCache = new Map<string, CachedJwks>();

async function fetchJwks(uri: string, fetcher: typeof fetch, forceRefresh = false): Promise<Jwks> {
  const cached = jwksCache.get(uri);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) return cached.value;
  const response = await fetcher(uri, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error('Provider authentication failed.');
  const value = await response.json() as Jwks;
  if (!Array.isArray(value.keys)) throw new Error('Provider authentication failed.');
  const maxAge = /max-age=(\d+)/i.exec(response.headers.get('cache-control') ?? '')?.[1];
  const ttl = Math.min(60 * 60_000, Math.max(60_000, Number(maxAge ?? 300) * 1_000));
  jwksCache.set(uri, { value, expiresAt: Date.now() + ttl });
  return value;
}

export async function verifyNativeProviderToken(
  config: NativeProviderConfig,
  token: string,
  nonce: string,
  fetcher: typeof fetch = fetch,
): Promise<VerifiedProviderIdentity> {
  if (token.length < 100 || token.length > 16_384 || !/^[A-Za-z0-9._-]+$/.test(token)) {
    throw new Error('Provider authentication failed.');
  }
  const jwksUri = providerMetadata[config.provider].jwksUri;
  const expected = { clientId: config.audience, platform: config.platform, iosClientId: config.iosClientId, nonce };
  try {
    return verifyProviderIdToken(config.provider, token, expected, await fetchJwks(jwksUri, fetcher));
  } catch {
    return verifyProviderIdToken(config.provider, token, expected, await fetchJwks(jwksUri, fetcher, true));
  }
}

async function verifiedGrant(
  config: OAuthProviderConfig,
  values: { code: string; nonce: string; codeVerifier?: string },
  fetcher: typeof fetch = fetch,
) {
  const form = new URLSearchParams({
    grant_type: 'authorization_code', code: values.code, client_id: config.clientId,
    redirect_uri: config.redirectUri,
  });
  if (config.provider === 'google') {
    if (!values.codeVerifier) throw new Error('Provider authentication failed.');
    form.set('code_verifier', values.codeVerifier);
    if (config.clientSecret) form.set('client_secret', config.clientSecret);
  } else {
    form.set('client_secret', appleClientSecret(config));
  }
  const response = await fetcher(providerMetadata[config.provider].tokenEndpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: form, signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('Provider authentication failed.');
  const payload = await response.json() as { id_token?: unknown; access_token?: unknown; refresh_token?: unknown };
  if (typeof payload.id_token !== 'string') throw new Error('Provider authentication failed.');
  const jwksUri = providerMetadata[config.provider].jwksUri;
  const expected = { clientId: config.clientId, nonce: values.nonce };
  let identity: VerifiedProviderIdentity;
  try {
    identity = verifyProviderIdToken(config.provider, payload.id_token, expected, await fetchJwks(jwksUri, fetcher));
  } catch {
    // Refresh once for normal provider key rotation; the caller still receives only a generic failure.
    identity = verifyProviderIdToken(config.provider, payload.id_token, expected, await fetchJwks(jwksUri, fetcher, true));
  }
  return { identity, payload };
}

export async function exchangeAndVerifyProviderCode(
  config: OAuthProviderConfig,
  values: { code: string; nonce: string; codeVerifier?: string },
  fetcher: typeof fetch = fetch,
): Promise<VerifiedProviderIdentity> {
  return (await verifiedGrant(config, values, fetcher)).identity;
}

// Only a fresh, signed provider response for the exact requesting account may
// authorize revocation. Never store or expose the grant, even when delivery fails.
export async function verifyAndRevokeForDeletion(
  config: OAuthProviderConfig,
  values: { code: string; nonce: string; codeVerifier?: string },
  accept: (identity: VerifiedProviderIdentity) => boolean,
  fetcher: typeof fetch = fetch,
): Promise<'mismatch' | 'pending' | 'revoked'> {
  const { identity, payload } = await verifiedGrant(config, values, fetcher);
  if (!accept(identity)) return 'mismatch';
  // Google revokes access across the entire project. A legacy client shares
  // its project with other applications, including during a rollback.
  if (config.provider === 'google' && !config.dedicatedGoogleProject) return 'pending';
  const refresh = typeof payload.refresh_token === 'string' && !!payload.refresh_token;
  const token = refresh ? payload.refresh_token : payload.access_token;
  if (typeof token !== 'string' || !token) return 'pending';
  try {
    const body = new URLSearchParams({ token });
    if (config.provider === 'apple') {
      body.set('client_id', config.clientId);
      body.set('client_secret', appleClientSecret(config));
      body.set('token_type_hint', refresh ? 'refresh_token' : 'access_token');
    }
    const endpoint = config.provider === 'apple' ? 'https://appleid.apple.com/auth/revoke' : 'https://oauth2.googleapis.com/revoke';
    const response = await fetcher(endpoint, { method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(10_000) });
    return response.status === 200 ? 'revoked' : 'pending';
  } catch { return 'pending'; }
}

export function pkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}
