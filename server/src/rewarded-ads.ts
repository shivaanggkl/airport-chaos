import { createPublicKey, randomUUID, verify as verifySignature } from 'node:crypto';
import { dirname } from 'node:path';
import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  REWARDED_AD_ATTEMPT_LIFETIME_MS,
  REWARDED_AD_MAX_REWARDS,
  REWARDED_AD_WINDOW_MS,
  rewardedAdCredits,
  type RewardedAdAttemptStatus,
} from '../../shared/rewarded-ads.mjs';
import { PlayerWallet } from './player-wallet.js';
import { localQaEnabled, releaseEnvironment } from './release-config.js';

export type RewardedAdPlatform = 'ios' | 'android';
export type RewardedAdClientEvent = 'started' | 'qualified' | 'closed' | 'failed';

type PlatformConfiguration = Readonly<{ enabled: boolean; adUnitId?: string; continuationAdUnitId?: string }>;
export type RewardedAdConfiguration = Readonly<{
  enabled: boolean;
  continuationEnabled?: boolean;
  ios: PlatformConfiguration;
  android: PlatformConfiguration;
  webEnabled: false;
  providerRewardAmount: string;
  providerRewardItem?: string;
}>;

export type RewardedAdStatus = Readonly<{
  supported: boolean;
  creditRewardsEnabled: boolean;
  continuationEnabled: boolean;
  provider?: 'ADMOB';
  platform?: RewardedAdPlatform;
  rewardCredits: number;
  rewardCreditsByStep: readonly number[];
  maxRewards: number;
  remaining: number;
  windowStartedAt?: number;
  windowEndsAt?: number;
  activeAttempt?: { attemptId: string; status: RewardedAdAttemptStatus; expiresAt: number; continuation: boolean };
  serverNow: number;
}>;

export type RewardedAdAttempt = Readonly<{
  attemptId: string;
  provider: 'ADMOB';
  platform: RewardedAdPlatform;
  adUnitId: string;
  customData: string;
  expiresAt: number;
  rewardCredits: number;
}>;

export type VerifiedAdMobReward = Readonly<{
  adUnit: string;
  customData: string;
  rewardAmount: string;
  rewardItem: string;
  timestamp: number;
  transactionId: string;
}>;

type AttemptRow = {
  attempt_id: string;
  pilot_id: string;
  provider: 'ADMOB';
  platform: RewardedAdPlatform;
  ad_unit_id: string;
  status: RewardedAdAttemptStatus;
  created_at: number;
  expires_at: number;
  window_started_at?: number;
  provider_transaction_id?: string;
  wallet_transaction_id?: string;
  continuation_key?: string;
};

const activeAttemptStatuses = "'CREATED','AD_STARTED','PENDING_VERIFICATION'";
const referencePattern = /^[A-Za-z0-9][A-Za-z0-9:_.-]{0,159}$/;
const adUnitPattern = /^ca-app-pub-[0-9]{16}\/[0-9]{10}$/;
const admobVerificationKeysUrl = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
const keyCacheLifetimeMs = 23 * 60 * 60 * 1000;
const callbackClockToleranceMs = 5 * 60 * 1000;
const androidTestAdUnit = 'ca-app-pub-3940256099942544/5224354917';
const iosTestAdUnit = 'ca-app-pub-3940256099942544/1712485313';

function enabledFlag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value.trim().toLowerCase() === 'true' || value.trim() === '1';
}

function configuredAdUnit(value: string | undefined, fallback?: string): string | undefined {
  const candidate = value?.trim() || fallback;
  return candidate && adUnitPattern.test(candidate) ? candidate : undefined;
}

export function rewardedAdConfiguration(environment: NodeJS.ProcessEnv = process.env): RewardedAdConfiguration {
  const release = releaseEnvironment(environment);
  const requested = enabledFlag(environment.AIRPORT_CHAOS_REWARDED_ADS_ENABLED, false);
  const qa = localQaEnabled(environment) && requested;
  const demo = requested && release === 'staging' && environment.AIRPORT_CHAOS_REWARDED_ADS_TEST_ENABLED === '1';
  const iosRequested = requested && enabledFlag(environment.AIRPORT_CHAOS_REWARDED_ADS_IOS_ENABLED, qa);
  const wantsContinuation = enabledFlag(environment.AIRPORT_CHAOS_REWARDED_ADS_CONTINUATION_ENABLED, false);
  const iosAdUnit = configuredAdUnit(environment.AIRPORT_CHAOS_ADMOB_IOS_REWARDED_AD_UNIT_ID, iosTestAdUnit);
  const androidAdUnit = configuredAdUnit(environment.AIRPORT_CHAOS_ADMOB_ANDROID_REWARDED_AD_UNIT_ID, qa ? androidTestAdUnit : undefined);
  const iosTest = (qa || demo) && iosRequested && iosAdUnit === iosTestAdUnit;
  const liveApp = /^(ca-app-pub-\d{16})~\d{10}$/.exec(environment.AIRPORT_CHAOS_ADMOB_IOS_APP_ID?.trim() ?? '');
  const liveUnit = configuredAdUnit(environment.AIRPORT_CHAOS_ADMOB_IOS_CONTINUATION_AD_UNIT_ID);
  const item = environment.AIRPORT_CHAOS_ADMOB_REWARD_ITEM?.trim() || undefined;
  const amount = environment.AIRPORT_CHAOS_ADMOB_REWARD_AMOUNT?.trim() || '1';
  const liveContinuation = release === 'production' && environment.RENDER === 'true' && iosRequested && wantsContinuation &&
    environment.AIRPORT_CHAOS_REWARDED_ADS_TEST_ENABLED !== '1' && environment.AIRPORT_CHAOS_ADMOB_IOS_LIVE_APPROVED === '1' &&
    item && amount === '1' && liveApp && liveApp[1] !== 'ca-app-pub-3940256099942544' &&
    liveUnit?.startsWith(liveApp[1] + '/') && liveUnit !== iosAdUnit ? liveUnit : undefined;
  // Ad Credits can currently enter the transferable Sky Duel prize pool. Never
  // offer them on a live unit unless the provider clears this shared balance.
  const iosEnabled = iosTest || !!liveContinuation;
  const androidEnabled = qa && enabledFlag(environment.AIRPORT_CHAOS_REWARDED_ADS_ANDROID_ENABLED, true) && androidAdUnit === androidTestAdUnit;
  const enabled = iosEnabled || androidEnabled;
  return {
    enabled,
    continuationEnabled: enabled && wantsContinuation,
    ios: { enabled: iosEnabled, adUnitId: iosTest ? iosAdUnit : undefined, continuationAdUnitId: liveContinuation },
    android: { enabled: androidEnabled, adUnitId: androidEnabled ? androidAdUnit : undefined },
    webEnabled: false,
    providerRewardAmount: amount,
    providerRewardItem: item,
  };
}

function providerAdUnitMatches(configured: string, callbackValue: string): boolean {
  return callbackValue === configured || callbackValue === configured.slice(configured.lastIndexOf('/') + 1);
}

function normalizeProviderTimestamp(value: number): number {
  return value > 100_000_000_000_000 ? Math.floor(value / 1_000) : value;
}

export class RewardedAdStore {
  private readonly database: DatabaseSync;
  private readonly wallet: PlayerWallet;

  constructor(filePath: string, readonly configuration = rewardedAdConfiguration(), migrationDb?: DatabaseSync) {
    mkdirSync(dirname(filePath), { recursive: true });
    this.database = migrationDb ?? new DatabaseSync(filePath);
    this.database.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
    this.wallet = new PlayerWallet(this.database);
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS rewarded_ad_windows (
        pilot_id TEXT PRIMARY KEY,
        window_started_at INTEGER,
        successful_count INTEGER NOT NULL DEFAULT 0 CHECK(successful_count BETWEEN 0 AND ${REWARDED_AD_MAX_REWARDS}),
        updated_at INTEGER NOT NULL,
        FOREIGN KEY(pilot_id) REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT
      );
      CREATE TABLE IF NOT EXISTS rewarded_ad_attempts (
        attempt_id TEXT PRIMARY KEY,
        pilot_id TEXT NOT NULL,
        provider TEXT NOT NULL CHECK(provider = 'ADMOB'),
        platform TEXT NOT NULL CHECK(platform IN ('ios','android')),
        ad_unit_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('CREATED','AD_STARTED','PENDING_VERIFICATION','REWARDED','CLOSED_WITHOUT_REWARD','FAILED','EXPIRED')),
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        window_started_at INTEGER,
        provider_transaction_id TEXT UNIQUE,
        wallet_transaction_id TEXT UNIQUE,
        verified_at INTEGER,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY(pilot_id) REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT,
        FOREIGN KEY(wallet_transaction_id) REFERENCES wallet_transactions(transaction_id) ON DELETE RESTRICT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS rewarded_ad_one_active_attempt
        ON rewarded_ad_attempts(pilot_id) WHERE status IN (${activeAttemptStatuses});
      CREATE INDEX IF NOT EXISTS rewarded_ad_attempts_pilot_created
        ON rewarded_ad_attempts(pilot_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS rewarded_ad_provider_transactions (
        provider TEXT NOT NULL CHECK(provider = 'ADMOB'),
        transaction_id TEXT NOT NULL,
        attempt_id TEXT NOT NULL UNIQUE,
        received_at INTEGER NOT NULL,
        PRIMARY KEY(provider, transaction_id),
        FOREIGN KEY(attempt_id) REFERENCES rewarded_ad_attempts(attempt_id) ON DELETE RESTRICT
      );
    `);
    this.ensureContinuationColumns();
  }

  private ensureContinuationColumns(): void {
    const columns = this.database.prepare('PRAGMA table_info(rewarded_ad_attempts)').all() as { name: string }[];
    if (!columns.some(column => column.name === 'continuation_key')) this.database.exec('ALTER TABLE rewarded_ad_attempts ADD COLUMN continuation_key TEXT');
    if (!columns.some(column => column.name === 'continuation_consumed_at')) this.database.exec('ALTER TABLE rewarded_ad_attempts ADD COLUMN continuation_consumed_at INTEGER');
  }

  continuationEnabled(platform: RewardedAdPlatform): boolean {
    return !!this.unitFor(platform, true);
  }

  private unitFor(platform: RewardedAdPlatform, continuation: boolean): string | undefined {
    const config = this.platformConfiguration(platform);
    if (!config?.enabled) return;
    if (!continuation) return config.adUnitId;
    if (this.configuration.continuationEnabled) return config.continuationAdUnitId ?? config.adUnitId;
  }

  status(pilotId: string, platform: RewardedAdPlatform, now = Date.now()): RewardedAdStatus {
    if (!this.platformConfiguration(platform)?.enabled || !this.profileExists(pilotId)) return this.unsupported(platform, now);
    return this.wallet.transaction(() => this.statusWithinTransaction(pilotId, platform, now));
  }

  private checkpointExpiry(pilotId: string, key: string, now: number): number | undefined {
    const checkpoint = this.database.prepare(`SELECT c.expires_at FROM journey_continuations c JOIN journey_attempts j ON j.attempt_id=c.attempt_id
      WHERE c.pilot_id=? AND j.pilot_id=c.pilot_id AND c.attempt_id || ':' || c.failed_at=? AND c.consumed_at IS NULL AND c.expires_at>?
      AND j.status='FAILED' AND j.finished_at=c.failed_at
      AND NOT EXISTS (SELECT 1 FROM journey_attempts other WHERE other.pilot_id=c.pilot_id
        AND other.attempt_id<>c.attempt_id AND other.status IN ('READY','APPROACH','RACING'))`).get(pilotId, key, now) as { expires_at: number } | undefined;
    return checkpoint?.expires_at;
  }

  createAttempt(pilotId: string, platform: RewardedAdPlatform, now = Date.now(), continuationKey?: string): { ok: true; attempt: RewardedAdAttempt; status: RewardedAdStatus } | { ok: false; code: 'UNSUPPORTED' | 'CLAIM_REQUIRED' | 'LIMIT_REACHED' | 'BALANCE_LIMIT' | 'ACTIVE_ATTEMPT' | 'CHECKPOINT_UNAVAILABLE'; status: RewardedAdStatus } {
    const adUnitId = this.unitFor(platform, continuationKey !== undefined);
    if (!adUnitId || !this.profileExists(pilotId)) {
      return { ok: false, code: 'UNSUPPORTED', status: this.unsupported(platform, now) };
    }
    return this.wallet.transaction(wallet => {
      const current = this.statusWithinTransaction(pilotId, platform, now);
      let expiresAt = now + REWARDED_AD_ATTEMPT_LIFETIME_MS;
      if (continuationKey !== undefined) {
        const expiry = this.checkpointExpiry(pilotId, continuationKey, now);
        if (!expiry) return { ok: false as const, code: 'CHECKPOINT_UNAVAILABLE' as const, status: current };
        expiresAt = Math.min(expiresAt, expiry);
        const prior = this.database.prepare(`SELECT * FROM rewarded_ad_attempts WHERE pilot_id=? AND continuation_key=?
          AND platform=? AND ad_unit_id=? AND status IN ('CREATED','AD_STARTED','PENDING_VERIFICATION','REWARDED')
          AND expires_at>? AND continuation_consumed_at IS NULL ORDER BY created_at DESC LIMIT 1`)
          .get(pilotId, continuationKey, platform, adUnitId, now) as AttemptRow | undefined;
        if (prior) return { ok: true as const, attempt: { attemptId: prior.attempt_id, provider: 'ADMOB' as const,
          platform, adUnitId, customData: prior.attempt_id, expiresAt: prior.expires_at, rewardCredits: 0 }, status: current };
      }
      if (!continuationKey && current.windowStartedAt === undefined) return { ok: false as const, code: 'CLAIM_REQUIRED' as const, status: current };
      if (!continuationKey && current.remaining <= 0) return { ok: false as const, code: 'LIMIT_REACHED' as const, status: current };
      if (current.activeAttempt) return { ok: false as const, code: 'ACTIVE_ATTEMPT' as const, status: current };
      if (!continuationKey) {
        const balance = wallet.balances(pilotId)?.credits;
        if (balance === undefined || balance + current.rewardCredits > wallet.creditLimit(pilotId, balance + current.rewardCredits))
          return { ok: false as const, code: 'BALANCE_LIMIT' as const, status: current };
      }
      const attemptId = randomUUID();
      this.database.prepare(`INSERT INTO rewarded_ad_attempts
        (attempt_id,pilot_id,provider,platform,ad_unit_id,status,created_at,expires_at,window_started_at,updated_at,continuation_key)
        VALUES(?,?,'ADMOB',?,?,'CREATED',?,?,?,?,?)`).run(
          attemptId, pilotId, platform, adUnitId, now, expiresAt, continuationKey ? null : current.windowStartedAt ?? null, now, continuationKey ?? null,
        );
      const status = this.statusWithinTransaction(pilotId, platform, now);
      return {
        ok: true as const,
        attempt: { attemptId, provider: 'ADMOB' as const, platform, adUnitId, customData: attemptId, expiresAt, rewardCredits: continuationKey ? 0 : current.rewardCredits },
        status,
      };
    });
  }

  recordClientEvent(pilotId: string, attemptId: string, event: RewardedAdClientEvent, now = Date.now()): RewardedAdStatus | undefined {
    if (!referencePattern.test(attemptId)) return undefined;
    return this.wallet.transaction(() => {
      const attempt = this.attempt(attemptId);
      if (!attempt || attempt.pilot_id !== pilotId) return undefined;
      this.expireAttempts(pilotId, now);
      const current = this.attempt(attemptId)!;
      const next = this.clientTransition(current.status, event);
      if (next !== current.status) {
        this.database.prepare('UPDATE rewarded_ad_attempts SET status=?,updated_at=? WHERE attempt_id=? AND pilot_id=?')
          .run(next, now, attemptId, pilotId);
      }
      return this.statusWithinTransaction(pilotId, current.platform, now);
    });
  }

  attemptStatus(pilotId: string, attemptId: string, now = Date.now()): { attemptStatus: RewardedAdAttemptStatus; rewardCredits?: number; status: RewardedAdStatus } | undefined {
    if (!referencePattern.test(attemptId)) return undefined;
    return this.wallet.transaction(() => {
      const attempt = this.attempt(attemptId);
      if (!attempt || attempt.pilot_id !== pilotId) return undefined;
      this.expireAttempts(pilotId, now);
      const current = this.attempt(attemptId)!;
      const reward = current.wallet_transaction_id
        ? this.database.prepare("SELECT amount FROM wallet_transactions WHERE transaction_id=? AND pilot_id=? AND reference_id=? AND reason='REWARDED_AD'")
          .get(current.wallet_transaction_id, pilotId, attemptId) as { amount: number } | undefined
        : undefined;
      return { attemptStatus: current.status, rewardCredits: current.continuation_key ? 0 : reward?.amount, status: this.statusWithinTransaction(pilotId, current.platform, now) };
    });
  }

  grantVerifiedReward(reward: VerifiedAdMobReward, now = Date.now()): { ok: boolean; duplicate: boolean; rewarded: boolean; pilotId?: string; attemptId?: string; platform?: RewardedAdPlatform; rewardCredits?: number; code?: string } {
    const timestamp = normalizeProviderTimestamp(reward.timestamp);
    if (!referencePattern.test(reward.customData) || !referencePattern.test(reward.transactionId) ||
        !referencePattern.test(`rewarded-ad:${reward.transactionId}`) || !Number.isSafeInteger(timestamp) || timestamp <= 0) {
      return { ok: false, duplicate: false, rewarded: false, code: 'INVALID_CALLBACK' };
    }
    return this.wallet.transaction((wallet) => {
      const prior = this.database.prepare(`SELECT transaction_id,attempt_id FROM rewarded_ad_provider_transactions
        WHERE provider='ADMOB' AND transaction_id=?`).get(reward.transactionId) as { transaction_id: string; attempt_id: string } | undefined;
      if (prior) {
        const existing = this.attempt(prior.attempt_id);
        const matches = existing?.attempt_id === reward.customData && existing.provider_transaction_id === reward.transactionId;
        if (!matches) return { ok: false, duplicate: true, rewarded: false, code: 'TRANSACTION_MISMATCH' };
        return { ok: true, duplicate: true, rewarded: existing.status === 'REWARDED', pilotId: existing.pilot_id, attemptId: existing.attempt_id, platform: existing.platform };
      }

      const attempt = this.attempt(reward.customData);
      if (!attempt || attempt.provider !== 'ADMOB') return { ok: false, duplicate: false, rewarded: false, code: 'UNKNOWN_ATTEMPT' };
      if (attempt.ad_unit_id !== this.unitFor(attempt.platform, !!attempt.continuation_key) ||
          !providerAdUnitMatches(attempt.ad_unit_id, reward.adUnit) ||
          reward.rewardAmount !== this.configuration.providerRewardAmount ||
          (this.configuration.providerRewardItem && reward.rewardItem !== this.configuration.providerRewardItem)) {
        return { ok: false, duplicate: false, rewarded: false, pilotId: attempt.pilot_id, attemptId: attempt.attempt_id, code: 'PROVIDER_MISMATCH' };
      }
      if (!['CREATED', 'AD_STARTED', 'PENDING_VERIFICATION'].includes(attempt.status) || now >= attempt.expires_at ||
          timestamp < attempt.created_at - callbackClockToleranceMs || timestamp >= attempt.expires_at || timestamp > now + callbackClockToleranceMs) {
        return { ok: false, duplicate: false, rewarded: false, pilotId: attempt.pilot_id, attemptId: attempt.attempt_id, code: 'ATTEMPT_NOT_ELIGIBLE' };
      }

      if (attempt.continuation_key) {
        if (!this.checkpointExpiry(attempt.pilot_id, attempt.continuation_key, now))
          return { ok: false, duplicate: false, rewarded: false, code: 'CHECKPOINT_UNAVAILABLE' };
        this.database.prepare(`INSERT INTO rewarded_ad_provider_transactions(provider,transaction_id,attempt_id,received_at) VALUES('ADMOB',?,?,?)`)
          .run(reward.transactionId, attempt.attempt_id, now);
        this.database.prepare("UPDATE rewarded_ad_attempts SET status='REWARDED',provider_transaction_id=?,verified_at=?,updated_at=? WHERE attempt_id=?")
          .run(reward.transactionId, now, now, attempt.attempt_id);
        return { ok: true, duplicate: false, rewarded: true, pilotId: attempt.pilot_id, attemptId: attempt.attempt_id, platform: attempt.platform, rewardCredits: 0 };
      }

      const cycleStartedAt = attempt.window_started_at;
      const validCycle = cycleStartedAt !== undefined && Number.isSafeInteger(cycleStartedAt) &&
        attempt.created_at >= cycleStartedAt && attempt.created_at < cycleStartedAt + REWARDED_AD_WINDOW_MS &&
        timestamp < cycleStartedAt + REWARDED_AD_WINDOW_MS &&
        Boolean(this.database.prepare('SELECT 1 FROM pilot_daily_reward_claims WHERE pilot_id=? AND claimed_at=?').get(attempt.pilot_id, cycleStartedAt));
      if (!validCycle) return { ok: false, duplicate: false, rewarded: false, pilotId: attempt.pilot_id, attemptId: attempt.attempt_id, code: 'CLAIM_REQUIRED' };
      const completed = this.completedCount(attempt.pilot_id, cycleStartedAt);
      if (completed >= REWARDED_AD_MAX_REWARDS) {
        return { ok: false, duplicate: false, rewarded: false, pilotId: attempt.pilot_id, attemptId: attempt.attempt_id, code: 'LIMIT_REACHED' };
      }
      const credits = rewardedAdCredits[completed]!;
      const walletResult = wallet.credit({
        pilotId: attempt.pilot_id,
        currency: 'CREDITS',
        amount: credits,
        reason: 'REWARDED_AD',
        idempotencyKey: `rewarded-ad:${reward.transactionId}`,
        referenceId: attempt.attempt_id,
        context: { provider: 'ADMOB', platform: attempt.platform, adUnit: attempt.ad_unit_id },
        createdAt: now,
      });
      if (walletResult.code === 'BALANCE_LIMIT') return { ok: false, duplicate: false, rewarded: false, code: 'BALANCE_LIMIT' };
      if (!walletResult.ok || !walletResult.applied || !walletResult.transactionId || walletResult.committedAmount !== credits)
        throw new Error('Rewarded ad wallet grant failed');

      this.database.prepare(`INSERT INTO rewarded_ad_provider_transactions(provider,transaction_id,attempt_id,received_at)
        VALUES('ADMOB',?,?,?)`).run(reward.transactionId, attempt.attempt_id, now);
      this.database.prepare(`UPDATE rewarded_ad_attempts SET status='REWARDED',provider_transaction_id=?,wallet_transaction_id=?,verified_at=?,updated_at=?
        WHERE attempt_id=? AND status IN (${activeAttemptStatuses})`).run(reward.transactionId, walletResult.transactionId, now, now, attempt.attempt_id);
      return { ok: true, duplicate: false, rewarded: true, pilotId: attempt.pilot_id, attemptId: attempt.attempt_id, platform: attempt.platform, rewardCredits: credits };
    });
  }

  private clientTransition(status: RewardedAdAttemptStatus, event: RewardedAdClientEvent): RewardedAdAttemptStatus {
    if (status === 'REWARDED' || status === 'EXPIRED' || status === 'CLOSED_WITHOUT_REWARD' || status === 'FAILED') return status;
    if (event === 'qualified') return 'PENDING_VERIFICATION';
    if (event === 'started' && status === 'CREATED') return 'AD_STARTED';
    if (event === 'closed' && status !== 'PENDING_VERIFICATION') return 'CLOSED_WITHOUT_REWARD';
    if (event === 'failed' && status !== 'PENDING_VERIFICATION') return 'FAILED';
    return status;
  }

  private platformConfiguration(platform: RewardedAdPlatform): PlatformConfiguration | undefined {
    if (!this.configuration.enabled) return undefined;
    return platform === 'ios' ? this.configuration.ios : platform === 'android' ? this.configuration.android : undefined;
  }

  private unsupported(platform: RewardedAdPlatform, now: number): RewardedAdStatus {
    return { supported: false, creditRewardsEnabled: false, continuationEnabled: false, platform, rewardCredits: rewardedAdCredits[0]!, rewardCreditsByStep: rewardedAdCredits, maxRewards: REWARDED_AD_MAX_REWARDS, remaining: 0, serverNow: now };
  }

  private profileExists(pilotId: string): boolean {
    return Boolean(this.database.prepare('SELECT 1 FROM player_profiles WHERE pilot_id=?').get(pilotId));
  }

  private attempt(attemptId: string): AttemptRow | undefined {
    return this.database.prepare('SELECT * FROM rewarded_ad_attempts WHERE attempt_id=?').get(attemptId) as AttemptRow | undefined;
  }

  private expireAttempts(pilotId: string, now: number): void {
    this.database.prepare(`UPDATE rewarded_ad_attempts SET status='EXPIRED',updated_at=?
      WHERE pilot_id=? AND status IN (${activeAttemptStatuses}) AND expires_at<=?`).run(now, pilotId, now);
  }

  private completedCount(pilotId: string, cycleStartedAt: number): number {
    const row = this.database.prepare("SELECT COUNT(*) AS count FROM rewarded_ad_attempts WHERE pilot_id=? AND window_started_at=? AND status='REWARDED'")
      .get(pilotId, cycleStartedAt) as { count: number };
    return row.count;
  }

  private windowState(pilotId: string, now: number): { startedAt?: number; count: number } {
    const row = this.database.prepare(`SELECT r.last_claimed_at FROM pilot_daily_rewards r JOIN pilot_daily_reward_claims c
      ON c.pilot_id=r.pilot_id AND c.claimed_at=r.last_claimed_at WHERE r.pilot_id=?`).get(pilotId) as { last_claimed_at?: number } | undefined;
    const startedAt = row?.last_claimed_at;
    if (!Number.isSafeInteger(startedAt) || now < startedAt! || now >= startedAt! + REWARDED_AD_WINDOW_MS) return { count: 0 };
    return { startedAt, count: this.completedCount(pilotId, startedAt!) };
  }

  private statusWithinTransaction(pilotId: string, platform: RewardedAdPlatform, now: number): RewardedAdStatus {
    if (!this.platformConfiguration(platform)?.enabled) return this.unsupported(platform, now);
    this.expireAttempts(pilotId, now);
    const creditRewardsEnabled = !!this.unitFor(platform, false);
    const window = creditRewardsEnabled ? this.windowState(pilotId, now) : { count: 0 };
    const active = this.database.prepare(`SELECT attempt_id,status,expires_at,continuation_key FROM rewarded_ad_attempts
      WHERE pilot_id=? AND status IN (${activeAttemptStatuses}) ORDER BY created_at DESC LIMIT 1`).get(pilotId) as AttemptRow | undefined;
    return {
      supported: true,
      creditRewardsEnabled,
      continuationEnabled: this.continuationEnabled(platform),
      provider: 'ADMOB',
      platform,
      rewardCredits: creditRewardsEnabled ? rewardedAdCredits[window.count] ?? 0 : 0,
      rewardCreditsByStep: rewardedAdCredits,
      maxRewards: REWARDED_AD_MAX_REWARDS,
      remaining: window.startedAt === undefined ? 0 : Math.max(0, REWARDED_AD_MAX_REWARDS - window.count),
      windowStartedAt: window.startedAt,
      windowEndsAt: window.startedAt === undefined ? undefined : window.startedAt + REWARDED_AD_WINDOW_MS,
      activeAttempt: active ? { attemptId: active.attempt_id, status: active.status, expiresAt: active.expires_at, continuation: !!active.continuation_key } : undefined,
      serverNow: now,
    };
  }
}

type AdMobKey = { keyId: number; pem: string };
type AdMobKeysPayload = { keys?: AdMobKey[] };
type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

function decodeBase64Url(value: string): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid callback signature encoding');
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='), 'base64');
}

export class AdMobSsvVerifier {
  private cachedKeys?: { fetchedAt: number; keys: Map<number, string> };

  constructor(private readonly fetcher: FetchLike = fetch) {}

  async verify(rawRequestUrl: string, now = Date.now()): Promise<VerifiedAdMobReward> {
    const queryStart = rawRequestUrl.indexOf('?');
    if (queryStart < 0) throw new Error('Missing callback query');
    const rawQuery = rawRequestUrl.slice(queryStart + 1);
    const signatureMarker = '&signature=';
    const signatureIndex = rawQuery.indexOf(signatureMarker);
    if (signatureIndex <= 0) throw new Error('Missing callback signature');
    const keyMarker = '&key_id=';
    const keyIndex = rawQuery.indexOf(keyMarker, signatureIndex + signatureMarker.length);
    if (keyIndex < 0 || rawQuery.indexOf('&', keyIndex + keyMarker.length) >= 0) throw new Error('Invalid callback signature fields');
    const content = rawQuery.slice(0, signatureIndex);
    const encodedSignature = rawQuery.slice(signatureIndex + signatureMarker.length, keyIndex);
    const keyIdText = rawQuery.slice(keyIndex + keyMarker.length);
    if (!/^\d{1,20}$/.test(keyIdText)) throw new Error('Invalid callback key');
    const keyId = Number(keyIdText);
    if (!Number.isSafeInteger(keyId)) throw new Error('Invalid callback key');

    let keys = await this.keys(now, false);
    if (!keys.has(keyId)) keys = await this.keys(now, true);
    const pem = keys.get(keyId);
    if (!pem) throw new Error('Unknown callback key');
    const valid = verifySignature('sha256', Buffer.from(content, 'utf8'), createPublicKey(pem), decodeBase64Url(encodedSignature));
    if (!valid) throw new Error('Invalid callback signature');

    const parameters = new URLSearchParams(content);
    const adUnit = parameters.get('ad_unit') ?? '';
    const customData = parameters.get('custom_data') ?? '';
    const rewardAmount = parameters.get('reward_amount') ?? '';
    const rewardItem = parameters.get('reward_item') ?? '';
    const timestampText = parameters.get('timestamp') ?? '';
    const transactionId = parameters.get('transaction_id') ?? '';
    if (!adUnit || !customData || !rewardAmount || !rewardItem || !timestampText || !transactionId || !/^\d+$/.test(timestampText)) throw new Error('Incomplete callback');
    const timestamp = Number(timestampText);
    if (!Number.isSafeInteger(timestamp)) throw new Error('Invalid callback timestamp');
    return { adUnit, customData, rewardAmount, rewardItem, timestamp, transactionId };
  }

  private async keys(now: number, force: boolean): Promise<Map<number, string>> {
    if (!force && this.cachedKeys && now - this.cachedKeys.fetchedAt < keyCacheLifetimeMs) return this.cachedKeys.keys;
    const response = await this.fetcher(admobVerificationKeysUrl, { signal: AbortSignal.timeout(5_000), headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Unable to retrieve callback keys');
    const payload = await response.json() as AdMobKeysPayload;
    const keys = new Map<number, string>();
    for (const key of payload.keys ?? []) {
      if (Number.isSafeInteger(key.keyId) && typeof key.pem === 'string' && key.pem.includes('BEGIN PUBLIC KEY')) keys.set(key.keyId, key.pem);
    }
    if (keys.size === 0) throw new Error('No callback keys available');
    this.cachedKeys = { fetchedAt: now, keys };
    return keys;
  }
}
