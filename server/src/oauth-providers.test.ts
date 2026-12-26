import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { PRODUCTION_BACKEND_ORIGIN, STAGING_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';
import { checkGoogleDeployment, createAuthorizationUrl, exchangeAndVerifyProviderCode, verifyAndRevokeForDeletion, nativeProviderConfig, pkceChallenge, providerConfig, verifyNativeProviderToken, verifyProviderIdToken, type OAuthProvider } from './oauth-providers.js';

const now = 1_700_000_000_000;
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', use: 'sig', alg: 'RS256' };

function token(provider: OAuthProvider, overrides: Record<string, unknown> = {}, key = privateKey): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test-key', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({
    iss: provider === 'google' ? 'https://accounts.google.com' : 'https://appleid.apple.com',
    aud: `${provider}-client`, sub: `${provider}-subject`, nonce: 'expected-nonce',
    iat: Math.floor(now / 1_000) - 10, exp: Math.floor(now / 1_000) + 300,
    email: provider === 'apple' ? 'pilot@privaterelay.appleid.com' : 'pilot@example.com', email_verified: true,
    name: provider === 'google' ? 'Cloud Pilot' : undefined,
    picture: provider === 'google' ? 'https://lh3.googleusercontent.com/a/test=s96-c' : undefined,
    ...overrides,
  })).toString('base64url');
  return `${header}.${body}.${sign('RSA-SHA256', Buffer.from(`${header}.${body}`), key).toString('base64url')}`;
}

test('Google OIDC accepts a valid signed token and authorization uses state, nonce, and S256 PKCE', () => {
  const verified = verifyProviderIdToken('google', token('google'), { clientId: 'google-client', nonce: 'expected-nonce', now }, { keys: [jwk] });
  assert.deepEqual(
    { subject: verified.subject, email: verified.email, name: verified.displayName, avatar: verified.avatarUrl },
    { subject: 'google-subject', email: 'pilot@example.com', name: 'Cloud Pilot', avatar: 'https://lh3.googleusercontent.com/a/test=s96-c' },
  );
  const unsafeAvatar = verifyProviderIdToken('google', token('google', { picture: 'https://attacker.example/avatar.png' }), { clientId: 'google-client', nonce: 'expected-nonce', now }, { keys: [jwk] });
  assert.equal(unsafeAvatar.avatarUrl, undefined);
  const verifier = 'v'.repeat(64);
  const url = new URL(createAuthorizationUrl({ provider: 'google', clientId: 'google-client', redirectUri: 'https://game.example/api/auth/oauth/google/callback' }, {
    state: 'state', nonce: 'nonce', codeChallenge: pkceChallenge(verifier),
  }));
  assert.equal(url.searchParams.get('state'), 'state');
  assert.equal(url.searchParams.get('nonce'), 'nonce');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('code_challenge'), pkceChallenge(verifier));
});

test('Google OIDC rejects invalid signature, issuer, audience, expiry, and nonce', () => {
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  const options = { clientId: 'google-client', nonce: 'expected-nonce', now };
  for (const invalid of [
    token('google', {}, other),
    token('google', { iss: 'https://attacker.example' }),
    token('google', { iss: ['https://accounts.google.com'] }),
    token('google', { aud: 'another-client' }),
    token('google', { exp: Math.floor(now / 1_000) - 1 }),
    token('google', { nonce: 'wrong' }),
  ]) assert.throws(() => verifyProviderIdToken('google', invalid, options, { keys: [jwk] }), /Provider authentication failed/);
});

test('Apple OIDC accepts verified private-relay email and works without email on later tokens', () => {
  const first = verifyProviderIdToken('apple', token('apple'), { clientId: 'apple-client', nonce: 'expected-nonce', now }, { keys: [jwk] });
  assert.equal(first.subject, 'apple-subject');
  assert.equal(first.email, 'pilot@privaterelay.appleid.com');
  assert.equal(first.avatarUrl, undefined);
  const later = verifyProviderIdToken('apple', token('apple', { email: undefined, email_verified: undefined }), { clientId: 'apple-client', nonce: 'expected-nonce', now }, { keys: [jwk] });
  assert.equal(later.subject, first.subject);
  assert.equal(later.email, undefined);
  const url = new URL(createAuthorizationUrl({ provider: 'apple', clientId: 'apple-client', redirectUri: 'https://game.example/api/auth/oauth/apple/callback' }, { state: 'state', nonce: 'nonce' }));
  assert.equal(url.searchParams.get('response_mode'), 'form_post');
  assert.equal(url.searchParams.get('scope'), 'name email');
});

test('Apple OIDC rejects wrong issuer, audience, expiry, nonce, and signature', () => {
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  const options = { clientId: 'apple-client', nonce: 'expected-nonce', now };
  for (const invalid of [
    token('apple', { iss: 'https://attacker.example' }), token('apple', { aud: 'wrong' }),
    token('apple', { exp: Math.floor(now / 1_000) - 1 }), token('apple', { nonce: 'wrong' }), token('apple', {}, other),
  ]) assert.throws(() => verifyProviderIdToken('apple', invalid, options, { keys: [jwk] }), /Provider authentication failed/);
});

test('iOS uses the web audience independently of the Android override and retains native Apple sign-in', () => {
  const environment = {
    NODE_ENV: 'development',
    AIRPORT_CHAOS_GOOGLE_CLIENT_ID: 'google-web-client',
    AIRPORT_CHAOS_GOOGLE_IOS_CLIENT_ID: 'google-ios-client',
  } as NodeJS.ProcessEnv;
  assert.deepEqual(nativeProviderConfig('google', 'android', environment), {
    provider: 'google', platform: 'android', audience: 'google-web-client', serverClientId: 'google-web-client',
  });
  assert.deepEqual(nativeProviderConfig('google', 'ios', environment), {
    provider: 'google', platform: 'ios', audience: 'google-web-client', iosClientId: 'google-ios-client', serverClientId: 'google-web-client',
  });
  const android = { ...environment, AIRPORT_CHAOS_GOOGLE_NATIVE_SERVER_CLIENT_ID: 'legacy-android' };
  assert.equal(nativeProviderConfig('google', 'android', android)?.audience, 'legacy-android');
  assert.deepEqual(nativeProviderConfig('google', 'ios', android), nativeProviderConfig('google', 'ios', environment));
  assert.equal(nativeProviderConfig('google', 'ios', { ...android, AIRPORT_CHAOS_GOOGLE_CLIENT_ID: '' }), undefined);
  assert.equal(nativeProviderConfig('google', 'ios', { ...android, AIRPORT_CHAOS_GOOGLE_IOS_CLIENT_ID: environment.AIRPORT_CHAOS_GOOGLE_CLIENT_ID }), undefined);
  assert.deepEqual(nativeProviderConfig('apple', 'ios', environment), {
    provider: 'apple', platform: 'ios', audience: 'com.vadensoftware.airportchaos',
  });
  assert.equal(nativeProviderConfig('apple', 'android', environment), undefined);
  assert.equal(nativeProviderConfig('google', 'ios', { ...environment, AIRPORT_CHAOS_GOOGLE_IOS_CLIENT_ID: undefined }), undefined);
});

test('Google web and native flows accept only their own signed audience in each release environment', () => {
  const audiences = ['production-web', 'production-native', 'staging-web', 'staging-native'];
  for (const stage of ['production', 'staging']) {
    const staging = stage === 'staging';
    const origin = staging ? STAGING_BACKEND_ORIGIN : PRODUCTION_BACKEND_ORIGIN;
    const env = {
      NODE_ENV: 'production', RENDER: 'true', RENDER_GIT_BRANCH: staging ? 'staging' : 'main',
      RENDER_SERVICE_ID: staging ? 'srv-db246fflot8c73dp2p40' : 'srv-dahokh1594qs73ftqjdg',
      AIRPORT_CHAOS_WEB_ORIGIN: origin, AIRPORT_CHAOS_GOOGLE_REDIRECT_URI: origin + '/api/auth/oauth/google/callback',
      AIRPORT_CHAOS_GOOGLE_CLIENT_ID: stage + '-web', AIRPORT_CHAOS_GOOGLE_CLIENT_SECRET: 'fixture',
      AIRPORT_CHAOS_GOOGLE_NATIVE_SERVER_CLIENT_ID: stage + '-native', AIRPORT_CHAOS_GOOGLE_IOS_CLIENT_ID: 'ios-app',
    };
    const web = providerConfig('google', env);
    assert.equal(web?.clientId, stage + '-web');
    assert.equal(web?.dedicatedGoogleProject, false);
    assert.throws(() => checkGoogleDeployment(env), /Google web credentials/, 'unapproved audiences cannot start the server');
    assert.equal(nativeProviderConfig('google', 'ios', env), undefined, 'unapproved iOS pair must not be offered');
    const android = nativeProviderConfig('google', 'android', env);
    assert.equal(android?.serverClientId, stage + '-native');
    assert.equal(android?.audience, stage + '-native');
    assert.equal(android?.iosClientId, undefined);
    assert.equal(nativeProviderConfig('google', 'android', { ...env, AIRPORT_CHAOS_GOOGLE_NATIVE_SERVER_CLIENT_ID: ' ' }), undefined);
    for (const platform of ['ios', 'android'] as const)
      assert.equal(nativeProviderConfig('google', platform, { ...env, IS_PULL_REQUEST: 'true' }), undefined);
    for (const clientId of [web!.clientId, android!.audience]) {
      const verify = (aud: string | string[]) => verifyProviderIdToken('google', token('google', { aud, azp: clientId }),
        { clientId, nonce: 'expected-nonce', now }, { keys: [jwk] });
      assert.equal(verify(clientId).subject, 'google-subject');
      for (const other of audiences.filter(id => id !== clientId)) {
        assert.throws(() => verify(other), /Provider authentication failed/);
        assert.throws(() => verify([clientId, other]), /Provider authentication failed/);
      }
    }
  }
});

test('Google iOS requires its own presenter, exact backend audience and nonce in each environment', async () => {
  const fetcher = (async () => Response.json({ keys: [jwk] })) as typeof fetch;
  const iat = Math.floor(Date.now() / 1000) - 1;
  for (const stage of ['production', 'staging']) {
    const other = stage === 'production' ? 'staging' : 'production';
    const aud = stage + '-web', azp = stage + '-ios';
    const config = nativeProviderConfig('google', 'ios', {
      NODE_ENV: 'test', AIRPORT_CHAOS_GOOGLE_CLIENT_ID: aud, AIRPORT_CHAOS_GOOGLE_IOS_CLIENT_ID: azp,
      AIRPORT_CHAOS_GOOGLE_NATIVE_SERVER_CLIENT_ID: stage + '-android',
    })!;
    const signed = (overrides: Record<string, unknown>) => token('google', { aud, azp, iat, exp: iat + 300, ...overrides });
    const verify = (overrides: Record<string, unknown>) =>
      verifyNativeProviderToken(config, signed(overrides), 'expected-nonce', fetcher);
    assert.equal((await verify({})).subject, 'google-subject');
    for (const invalid of [
      { azp: undefined }, { azp: aud }, { azp: other + '-ios' }, { azp: [azp] },
      { aud: stage + '-android' }, { aud: azp }, { aud: other + '-web' },
      { aud: [aud, other + '-web'] }, { nonce: 'wrong' }, { iss: 'https://invalid.example' }, { exp: iat },
    ]) await assert.rejects(verify(invalid), /Provider authentication failed/);
    await assert.rejects(exchangeAndVerifyProviderCode({
      provider: 'google', clientId: aud, redirectUri: 'https://example.invalid/return',
    }, { code: 'fixture', nonce: 'expected-nonce', codeVerifier: 'fixture' },
    async url => String(url).endsWith('/token') ? Response.json({ id_token: signed({}) }) : Response.json({ keys: [jwk] })),
    /Provider authentication failed/, 'a native token cannot satisfy a web code exchange');
  }
});

test('native Google and Apple credentials are JWKS-verified with exact audience and nonce', async () => {
  const current = Date.now();
  const fetcher = (async () => new Response(JSON.stringify({ keys: [jwk] }), {
    status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=300' },
  })) as typeof fetch;
  const google = await verifyNativeProviderToken(
    { provider: 'google', platform: 'android', audience: 'google-client', serverClientId: 'google-client' },
    token('google', { iat: Math.floor(current / 1_000) - 10, exp: Math.floor(current / 1_000) + 300 }),
    'expected-nonce', fetcher,
  );
  const apple = await verifyNativeProviderToken(
    { provider: 'apple', platform: 'ios', audience: 'apple-client' },
    token('apple', { iat: Math.floor(current / 1_000) - 10, exp: Math.floor(current / 1_000) + 300 }),
    'expected-nonce', fetcher,
  );
  assert.deepEqual([google.subject, apple.subject], ['google-subject', 'apple-subject']);
  await assert.rejects(
    verifyNativeProviderToken(
      { provider: 'apple', platform: 'ios', audience: 'wrong-client' },
      token('apple', { iat: Math.floor(current / 1_000) - 10, exp: Math.floor(current / 1_000) + 300 }),
      'expected-nonce', fetcher,
    ),
    /Provider authentication failed/,
  );
});

test('authorization codes are exchanged server-side before Google identity resolution', async () => {
  const signed = token('google', { iat: Math.floor(Date.now() / 1_000) - 10, exp: Math.floor(Date.now() / 1_000) + 300 });
  let tokenRequest = '';
  const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/token')) {
      tokenRequest = String(init?.body);
      return new Response(JSON.stringify({ id_token: signed }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ keys: [jwk] }), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=300' } });
  }) as typeof fetch;
  const verified = await exchangeAndVerifyProviderCode({
    provider: 'google', clientId: 'google-client', clientSecret: 'server-only-secret', redirectUri: 'https://game.example/api/auth/oauth/google/callback',
  }, { code: 'one-time-code', nonce: 'expected-nonce', codeVerifier: 'pkce-verifier' }, fetcher);
  assert.equal(verified.subject, 'google-subject');
  assert.match(tokenRequest, /code=one-time-code/); assert.match(tokenRequest, /code_verifier=pkce-verifier/); assert.match(tokenRequest, /client_secret=server-only-secret/);
});

test('Apple code exchange creates a short-lived ES256 client assertion on the server', async () => {
  const appleSigningKey = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  const signed = token('apple', { iat: Math.floor(Date.now() / 1_000) - 10, exp: Math.floor(Date.now() / 1_000) + 300 });
  let tokenRequest = '';
  const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/auth/token')) {
      tokenRequest = String(init?.body);
      return new Response(JSON.stringify({ id_token: signed }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ keys: [jwk] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  const verified = await exchangeAndVerifyProviderCode({
    provider: 'apple', clientId: 'apple-client', redirectUri: 'https://game.example/api/auth/oauth/apple/callback',
    teamId: 'TEAM123', keyId: 'KEY123', privateKey: appleSigningKey,
  }, { code: 'apple-code', nonce: 'expected-nonce' }, fetcher);
  assert.equal(verified.subject, 'apple-subject');
  const clientSecret = new URLSearchParams(tokenRequest).get('client_secret');
  assert.equal(clientSecret?.split('.').length, 3); assert.match(tokenRequest, /code=apple-code/);
});

test('Apple callback verification rejects a forged authorization code before account resolution', async () => {
  const appleSigningKey = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  const fetcher = (async () => new Response(JSON.stringify({ error: 'invalid_grant' }), {
    status: 400, headers: { 'Content-Type': 'application/json' },
  })) as typeof fetch;
  await assert.rejects(exchangeAndVerifyProviderCode({
    provider: 'apple', clientId: 'apple-client', redirectUri: 'https://game.example/api/auth/oauth/apple/callback',
    teamId: 'TEAM123', keyId: 'KEY123', privateKey: appleSigningKey,
  }, { code: 'forged-code', nonce: 'expected-nonce' }, fetcher), /Provider authentication failed/);
});

test('provider tokens and server credentials are absent from client-authoritative gameplay source', () => {
  const client = [
    readFileSync(resolve('client/src/main.ts'), 'utf8'),
    readFileSync(resolve('client/src/pilot-menu.ts'), 'utf8'),
  ].join('\n');
  assert.doesNotMatch(client, /\bid_token\b|\baccess_token\b|GOOGLE_CLIENT_SECRET|APPLE_PRIVATE_KEY/);
  assert.match(client, /authorizationUrl/);
});

for (const provider of ['google', 'apple'] as const) {
  test(provider + ' deletion revokes only the matching verified grant and fails closed on provider errors', async () => {
    const config = { provider, clientId: provider + '-client', redirectUri: 'https://example.invalid/return', dedicatedGoogleProject: provider === 'google',
      keyId: 'test-key', teamId: 'test-team',
      privateKey: generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'pem', type: 'pkcs8' }).toString() };
    const code = { code: 'test-only', nonce: 'expected-nonce', codeVerifier: 'fixture' };
    const seconds = Math.floor(Date.now() / 1000);
    const signed = token(provider, { iat: seconds - 2, exp: seconds + 300 });
    let revocations = 0;
    let status = 503;
    let provideToken = true;
    const grants: URLSearchParams[] = [];
    const fetcher = (async (input, init) => {
      const url = String(input);
      if (url.endsWith('/token')) return Response.json({ id_token: signed,
        ...(provideToken ? provider === 'google' ? { access_token: 'mock-access' } : { refresh_token: 'mock-refresh' } : {}) });
      if (url.endsWith('/revoke')) {
        revocations++;
        grants.push(new URLSearchParams(String(init?.body)));
        assert.equal(init?.method, 'POST');
        assert.equal(init?.redirect, 'error');
        assert.equal(url, provider === 'google' ? 'https://oauth2.googleapis.com/revoke' : 'https://appleid.apple.com/auth/revoke');
        return new Response('', { status });
      }
      return Response.json({ keys: [jwk] });
    }) as typeof fetch;
    const accepted = (identity: { subject: string }) => identity.subject === provider + '-subject';
    await assert.rejects(verifyAndRevokeForDeletion(config, { ...code, nonce: 'wrong' }, accepted, fetcher));
    assert.equal(await verifyAndRevokeForDeletion(config, code, () => false, fetcher), 'mismatch');
    if (provider === 'google') {
      let verified = false;
      assert.equal(await verifyAndRevokeForDeletion({ ...config, dedicatedGoogleProject: false }, code,
        identity => verified = accepted(identity), fetcher), 'pending');
      assert.ok(verified, 'legacy deletion still authenticates the owner without revoking the shared project');
    }
    assert.equal(revocations, 0);
    assert.equal(await verifyAndRevokeForDeletion(config, code, accepted, fetcher), 'pending');
    status = 200;
    assert.equal(await verifyAndRevokeForDeletion(config, code, accepted, fetcher), 'revoked');
    provideToken = false;
    assert.equal(await verifyAndRevokeForDeletion(config, code, accepted, fetcher), 'pending');
    assert.equal(revocations, 2);
    for (const body of grants) {
      assert.equal(body.get('token'), provider === 'google' ? 'mock-access' : 'mock-refresh');
      assert.equal(body.has('client_secret'), provider === 'apple');
      assert.equal(body.has('id_token'), false);
    }
  });
}
