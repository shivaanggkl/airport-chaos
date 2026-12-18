import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { initializeDatabase } from './database-migration.js';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { PRODUCTION_BACKEND_ORIGIN, STAGING_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';
import { validAdminPassword } from './analytics.js';
import { providerConfig } from './oauth-providers.js';
import { localQaEnabled, releaseEnvironment, serverConfiguration, testerCodeHash } from './release-config.js';
import { localJourneyQaUnlockEnabled, stagingJourneyQaPilotUnlockEnabled, stagingJourneyQaUnlockEnabled } from './staging-journey-qa.js';

const production = { NODE_ENV: 'production', AIRPORT_CHAOS_WEB_ORIGIN: PRODUCTION_BACKEND_ORIGIN };
const staging = { ...production, AIRPORT_CHAOS_WEB_ORIGIN: STAGING_BACKEND_ORIGIN, RENDER: 'true',
  RENDER_SERVICE_ID: 'srv-db246fflot8c73dp2p40', RENDER_GIT_BRANCH: 'staging' };
const flags = {
  AIRPORT_CHAOS_DEV_QA: '1', AIRPORT_CHAOS_LOCAL_QA_UNLOCK_ALL: 'true', JOURNEY_STAGING_UNLOCK_ALL: 'true',
  AIRPORT_CHAOS_PROFILE_DB: '/tmp/airport-chaos-isolation.sqlite',
  REDSPEAR_TESTER_CODE_HASH: createHash('sha256').update('synthetic').digest('hex'),
};

test('development, isolated local QA and staging have separate capabilities', () => {
  const dev = { NODE_ENV: 'development', AIRPORT_CHAOS_WEB_ORIGIN: 'http://localhost:5173' };
  assert.equal(releaseEnvironment(dev), 'local');
  assert.equal(localQaEnabled(dev), false);
  assert.equal(testerCodeHash({ ...dev, REDSPEAR_TESTER_CODE_HASH: flags.REDSPEAR_TESTER_CODE_HASH }), undefined);
  const local = { ...dev, ...flags };
  assert.equal(localJourneyQaUnlockEnabled(local), true);
  assert.equal(stagingJourneyQaPilotUnlockEnabled(local), false);
  assert.ok(testerCodeHash(local));
  assert.equal(testerCodeHash({ ...local, REDSPEAR_TESTER_CODE_HASH: 'broken' }), undefined);
  assert.equal(localQaEnabled({ ...staging, ...flags }), false);
  assert.equal(stagingJourneyQaUnlockEnabled({ ...staging, ...flags }), true);
  assert.ok(testerCodeHash({ ...staging, ...flags }));
});

test('no QA privileges on production, previews, mixed hosts or incomplete configuration', () => {
  const hosted = { ...production, RENDER: 'true', RENDER_SERVICE_ID: 'srv-dahokh1594qs73ftqjdg', RENDER_GIT_BRANCH: 'main' };
  assert.equal(releaseEnvironment(hosted), 'production');
  for (const overrides of [{}, production, hosted, { NODE_ENV: 'test', RENDER: 'true' },
    { ...staging, IS_PULL_REQUEST: 'true' }, { ...staging, RENDER: undefined }, { ...staging, RENDER_GIT_BRANCH: 'main' },
    { ...staging, AIRPORT_CHAOS_WEB_ORIGIN: PRODUCTION_BACKEND_ORIGIN }, { ...production, NODE_ENV: 'development' }]) {
    const env = { ...flags, ...overrides };
    assert.equal(localQaEnabled(env), false);
    assert.equal(stagingJourneyQaPilotUnlockEnabled(env), false);
    assert.equal(stagingJourneyQaUnlockEnabled(env), false);
    assert.equal(testerCodeHash(env), undefined);
  }
});

test('production requires explicit storage and a valid origin, stakes require the exact switch', t => {
  for (const path of [undefined, '', ':memory:', 'profiles.sqlite', '/tmp/../data.sqlite']) {
    assert.throws(() => serverConfiguration({ ...production, AIRPORT_CHAOS_PROFILE_DB: path }), /AIRPORT_CHAOS_PROFILE_DB/);
  }
  assert.throws(() => serverConfiguration({ ...staging, AIRPORT_CHAOS_PROFILE_DB: '/var/data/player-profiles.sqlite' }), /persistent Render disk/);
  const dir = mkdtempSync(join(tmpdir(), 'airport-config-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...production, ...flags, AIRPORT_CHAOS_PROFILE_DB: join(dir, 'profiles.sqlite') };
  assert.throws(() => serverConfiguration(env), /Missing or empty/);
  initializeDatabase(serverConfiguration(env, 'initialize').database);
  assert.throws(() => serverConfiguration({ ...env, AIRPORT_CHAOS_WEB_ORIGIN: STAGING_BACKEND_ORIGIN }), /AIRPORT_CHAOS_WEB_ORIGIN/);
  assert.equal(serverConfiguration(env).skyDuelStakes, false);
  assert.equal(serverConfiguration({ ...env, AIRPORT_CHAOS_SKY_DUEL_STAKES_ENABLED: 'true' }).skyDuelStakes, false);
  assert.equal(serverConfiguration({ ...env, AIRPORT_CHAOS_SKY_DUEL_STAKES_ENABLED: '1' }).skyDuelStakes, true);
});

test('OAuth callbacks belong to this host and incomplete credentials disable just that provider', () => {
  const env = { ...production, AIRPORT_CHAOS_GOOGLE_CLIENT_ID: 'synthetic', AIRPORT_CHAOS_GOOGLE_CLIENT_SECRET: 'synthetic',
    AIRPORT_CHAOS_GOOGLE_REDIRECT_URI: PRODUCTION_BACKEND_ORIGIN + '/api/auth/oauth/google/callback',
    AIRPORT_CHAOS_APPLE_CLIENT_ID: 'synthetic', AIRPORT_CHAOS_APPLE_KEY_ID: 'id', AIRPORT_CHAOS_APPLE_TEAM_ID: 'team',
    AIRPORT_CHAOS_APPLE_REDIRECT_URI: PRODUCTION_BACKEND_ORIGIN + '/api/auth/oauth/apple/callback',
    AIRPORT_CHAOS_APPLE_PRIVATE_KEY: generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
  assert.ok(providerConfig('google', env));
  assert.ok(providerConfig('apple', env));
  assert.equal(providerConfig('google', { ...env, AIRPORT_CHAOS_GOOGLE_CLIENT_SECRET: '' }), undefined);
  assert.equal(providerConfig('apple', { ...env, AIRPORT_CHAOS_APPLE_PRIVATE_KEY: 'invalid' }), undefined);
  for (const provider of ['google', 'apple'] as const) assert.equal(providerConfig(provider, { ...env, ...staging }), undefined);
});

test('administration requires a configured hash and nonempty Basic credentials', () => {
  const basic = (value: string) => 'Basic ' + Buffer.from(value).toString('base64');
  const digest = (value: string) => createHash('sha256').update(value).digest('hex');
  assert.equal(validAdminPassword(basic('admin:synthetic'), undefined), false);
  assert.equal(validAdminPassword(basic('admin:'), digest('')), false);
  assert.equal(validAdminPassword(basic('synthetic'), digest('synthetic')), false);
  assert.equal(validAdminPassword(basic('admin:synthetic'), digest('synthetic')), true);
});
