import { fileURLToPath } from 'node:url';
import { lstatSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { PRODUCTION_BACKEND_ORIGIN, STAGING_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';

export const stagingWebOrigin = STAGING_BACKEND_ORIGIN;
export type ReleaseEnvironment = 'local' | 'staging' | 'production' | 'unknown';

function hosted(env: NodeJS.ProcessEnv): boolean {
  return env.RENDER !== undefined || env.RENDER_SERVICE_ID !== undefined || env.RENDER_GIT_BRANCH !== undefined ||
    env.RENDER_EXTERNAL_URL !== undefined || env.RENDER_SERVICE_NAME !== undefined;
}

function localOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return url.origin === value && /^(localhost|127\.0\.0\.1)$/.test(url.hostname) &&
      (url.protocol === 'http:' || url.protocol === 'https:');
  } catch { return false; }
}

// Only deployment-owned configuration can authorize a release. Never use Host,
// Origin, request parameters or a client-supplied platform to choose one.
export function releaseEnvironment(env: NodeJS.ProcessEnv = process.env): ReleaseEnvironment {
  const origin = env.AIRPORT_CHAOS_WEB_ORIGIN;
  if (hosted(env)) {
    if (env.RENDER !== 'true' || env.NODE_ENV !== 'production' || (env.IS_PULL_REQUEST !== undefined && env.IS_PULL_REQUEST !== 'false')) return 'unknown';
    if (env.RENDER_SERVICE_ID === 'srv-db246fflot8c73dp2p40' && env.RENDER_GIT_BRANCH === 'staging' &&
        origin === STAGING_BACKEND_ORIGIN) return 'staging';
    if (env.RENDER_SERVICE_ID === 'srv-dahokh1594qs73ftqjdg' && env.RENDER_GIT_BRANCH === 'main' &&
        origin === PRODUCTION_BACKEND_ORIGIN) return 'production';
    return 'unknown';
  }
  if (env.NODE_ENV === 'production' && origin === PRODUCTION_BACKEND_ORIGIN) return 'production';
  if ((env.NODE_ENV === 'development' || env.NODE_ENV === 'test') &&
      (origin === undefined || localOrigin(origin))) return 'local';
  return 'unknown';
}

export function localQaEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.AIRPORT_CHAOS_DEV_QA === '1' && releaseEnvironment(env) === 'local';
}

export function testerCodeHash(env: NodeJS.ProcessEnv = process.env): Buffer | undefined {
  const hash = env.REDSPEAR_TESTER_CODE_HASH;
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) return undefined;
  return localQaEnabled(env) || releaseEnvironment(env) === 'staging' ? Buffer.from(hash, 'hex') : undefined;
}

// Validate before any SQLite constructor can create an empty database. A
// directory left behind by a missing Render disk is not persistent storage.
function persistentRenderDatabase(path: string): boolean {
  try {
    const entry = lstatSync(path, { throwIfNoEntry: false });
    return realpathSync('/var/data') === '/var/data' && statSync('/var/data').dev !== statSync('/var').dev &&
      (!entry || entry.isFile());
  } catch { return false; }
}

export function serverConfiguration(env: NodeJS.ProcessEnv = process.env, operation: 'open' | 'initialize' = 'open') {
  const environment = releaseEnvironment(env);
  const database = env.AIRPORT_CHAOS_PROFILE_DB;
  if (hosted(env) || env.NODE_ENV === 'production' || (env.AIRPORT_CHAOS_WEB_ORIGIN && !localOrigin(env.AIRPORT_CHAOS_WEB_ORIGIN))) {
    if (!database || !isAbsolute(database) || database !== resolve(database))
      throw new Error('[config] AIRPORT_CHAOS_PROFILE_DB must specify an absolute persistent database path.');
    if (environment === 'unknown')
      throw new Error('[config] Verify AIRPORT_CHAOS_WEB_ORIGIN, NODE_ENV and the Render service and branch.');
    if (hosted(env)) {
      const expected = environment === 'staging' ? '/var/data/staging-player-profiles.sqlite' : '/var/data/player-profiles.sqlite';
      if (database !== expected || !persistentRenderDatabase(database))
        throw new Error('[config] Verify AIRPORT_CHAOS_PROFILE_DB and the persistent Render disk mounted at /var/data.');
    }
    const file = lstatSync(database, { throwIfNoEntry: false });
    if (operation !== 'initialize' && (!file?.isFile() || !file.size))
      throw new Error('[config] Missing or empty AIRPORT_CHAOS_PROFILE_DB. Verify the disk or restore before starting.');
  }
  return {
    environment,
    database: database || fileURLToPath(new URL('../data/player-profiles.sqlite', import.meta.url)),
    webOrigin: environment === 'unknown' ? '' : env.AIRPORT_CHAOS_WEB_ORIGIN ?? '',
    skyDuelStakes: environment !== 'unknown' && env.AIRPORT_CHAOS_SKY_DUEL_STAKES_ENABLED === '1',
  };
}
