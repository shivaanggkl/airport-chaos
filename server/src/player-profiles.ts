import { addColumn, withSavepoint } from './database-schema.js';
import { localQaEnabled, testerCodeHash } from './release-config.js';
import { trialSecretConfigured, type TrialNetworkGuard } from './trial-network-guard.js';
import {portalRules} from '../../shared/intercity-portals.mjs';
import { mkdirSync, statSync } from 'node:fs';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { dirname } from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { capabilitiesForCity } from '../../shared/city-capabilities.mjs';
import { missionForCity } from '../../shared/city-missions.mjs';
import { ECONOMY_VERSION, REDSPEAR_TRIAL_DURATION_MS, aircraftCreditPrice, aircraftCatalogOrder, aircraftDisplayOrder, aircraftEntitlement, firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { aircraftSkyTokenPrice, skyTokenPack, type SkyTokenPackId } from '../../shared/sky-token-economy.mjs';
import { challengeCreditReward } from '../../shared/reward-economy.mjs';
import { challengeForCity } from '../../shared/city-challenges.mjs';
import { isValidPilotNumber, pilotNumberForId } from '../../shared/pilot-number.mjs';
import { earnedRankIdForLevel, pilotLevelForXp, pilotTitleForLevel, pilotXpForLevel, utcDayId, weeklyRewardForRank } from '../../shared/pilot-progression.mjs';
import { DAILY_REWARD_COOLDOWN_MS, dailyRewardCredits, dailyRewardForDay } from '../../shared/daily-rewards.mjs';
import { bluejayRoyalSkyId, cosmeticCatalog, cosmeticUnlockPrice, defaultFirehawkAppearanceId, fallbackLiveryIds, isStandaloneBluejayPaint, isWithdrawnAppearance } from '../../shared/cosmetics.mjs';
import { defaultAvatarFrameId, premiumBadgeIds, premiumFrameIds } from '../../shared/profile-cosmetics.mjs';
import { activeSeasonAt, activeWeeklyEventAt, seasonPointsByActivity, seasonRewardStates, type SeasonActivity } from '../../shared/seasons.mjs';
import { routeDefinition } from '../../shared/city-registry.mjs';
import { cityDiscoveries } from '../../shared/city-discoveries.mjs';
import { tutorialSteps, type TutorialLessonStep, type TutorialStepStatus } from '../../shared/tutorial-flight-rules.mjs';
import { trainingSlideIds } from '../../shared/training-slides.mjs';
import { PlayerWallet, SKY_TOKEN_CAP, type WalletBalances, type WalletTransactionReason } from './player-wallet.js';
import { PilotXpLedger, type XpAward, type XpAwardResult } from './pilot-xp-ledger.js';

export type AircraftType = 'trainer' | 'privateJet' | 'cargo' | 'fighter';
export type CityId = 'milwaukee' | 'dallas';

export type PlayerProfile = {
  pilotId: string;
  pilotName: string;
  credits: number;
  skyTokens: number;
  creditRevision: number;
  score: number;
  economyVersion: number;
  aircraftEntitlements: string[];
  testerCodeEnabled: boolean;
  firehawkTrialEnabled: boolean;
  fighterTrial: FighterTrialState;
  selectedAircraft: AircraftType;
  unlockedAircraft: AircraftType[];
  totalDistance: number;
  successfulLandings: number;
  kills: number;
  deaths: number;
  discoveries: Partial<Record<CityId, string[]>>;
  challengeCompletions: number;
  claimedSkyChallenges: string[];
  eventCompletions: number;
  objectives: Partial<Record<CityId, ObjectiveCycleState>>;
  mastery: Partial<Record<CityId, CityMastery>>;
  missions: Partial<Record<CityId, MissionCityState>>;
  legacyImportPending: boolean;
  pilotProgress: { xp: number; level: number; title: string; rankId: string; nextLevelXp: number };
  dailyStreak: { current: number; longest: number; cycleDay: number; lastClaimDay?: string; nextReward: number };
  dailyReward: DailyRewardState;
  personalRecords: Record<string, { value: number; cityId?: CityId; achievedAt: number }>;
  weeklyReward?: { weekId: string; rank: number; category: string; credits: number; badge: string; badgeExpiresAt: number };
  referral: {
    code: string; status: 'none' | 'pending' | 'qualified' | 'rewarded';
    joinedCount: number; qualifiedCount: number; rewardedCount: number; earnedCredits: number;
    inviterRewardsInWindow: number; inviterRewardsRemaining: number; nextInviterRewardAt?: number;
  };
  cosmetics: { ownedIds: string[]; equipped: Record<string, string> };
  profileCosmetics: { ownedPremiumBadges: string[]; ownedAvatarFrames: string[]; equippedPremiumBadge: string | null; equippedAvatarFrame: string };
  season?: SeasonProgress;
  intercityRoute?: { routeId:string;fromCityId:CityId;toCityId:CityId;startedAt:number };
  tutorial: { version:'tutorial_v1'; status:'new'|'started'|'completed'|'skipped'; completedAt?:number; dallasUnlocked:boolean };
};
export type DailyRewardState = {
  schedule: readonly number[];
  nextDay: number;
  nextAmount: number;
  claimable: boolean;
  claimedDays: number[];
  claimCount: number;
  lastClaimedAt?: number;
  nextEligibleAt: number;
};
export type SeasonProgress = {
  seasonId: string; name: string; theme: string; startsAt: number; endsAt: number; points: number;
  rewards: Array<{ id: string; points: number; label: string; state: 'locked'|'claimable'|'claimed' }>;
  missions: Array<{ id: string; label: string; progress: number; target: number; completed: boolean }>;
  weeklyEvent?: { weeklyEventId: string; title: string; description: string; progress: number; target: number; completed: boolean; rewarded: boolean; weekEnd: number };
};
export type FighterTrialState = { status: 'available' | 'pending' | 'active' | 'consumed'; startedAt?: number; expiresAt?: number; completedReportedAt?: number };

export type MissionAttempt = {
  missionId: string; attemptId: string; startedAt: number; updatedAt: number;
  progress: number; holdStartedAt?: number; flightStartedAt?: number;
  heading?: number; distanceMeters?: number; completedIds: string[];
  targetId?: string; eventId?: string; sequenceIndex?: number; ownedTerritoryIds?: string[];
};
export type MissionCityState = {
  active?: MissionAttempt;
  completions: Record<string, { count: number; lastCompletedAt: number }>;
};

export type ObjectiveActivity = 'stunt' | 'territoryCapture' | 'event' | 'discovery' | 'kill' | 'heat3' | 'challenge' | 'distance' | 'landing';
export type ObjectiveItem = { id: string; label: string; activity: ObjectiveActivity; target: number; progress: number; reward: number; completed: boolean; rewarded: boolean };
export type ObjectiveUpdate = { cycle: ObjectiveCycleState; completed: ObjectiveItem[]; bonusCredits: number };
export type ObjectiveCycleState = { dailyId: string; weeklyId: string; daily: ObjectiveItem[]; weekly: ObjectiveItem[]; landingAirportIds?: string[]; weeklyLandingAirportIds?: string[]; dailyBonusAwarded: boolean; weeklyBonusAwarded: boolean };
export type CityMastery = { xp: number; level: number; unlockedRewards: string[] };

export type LegacyProfileImport = {
  credits?: unknown;
  score?: unknown;
  selectedAircraft?: unknown;
  pilotName?: unknown;
  totalDistance?: unknown;
  successfulLandings?: unknown;
  discoveries?: unknown;
};

export type ProfileProgress = {
  selectedAircraft?: unknown;
  totalDistance?: unknown;
  successfulLandings?: unknown;
  discoveries?: unknown;
};

const aircraftOrder = aircraftCatalogOrder;
const aircraftTypes = new Set<AircraftType>(aircraftOrder);
const testerCodeEnabled = Boolean(testerCodeHash());
const firehawkTrialEnabled = trialSecretConfigured(process.env.AIRPORT_CHAOS_TRIAL_IP_SECRET);
const rewardReceiptFormatVersion = '2';
const rewardReceiptRetentionMs = 7 * 24 * 60 * 60 * 1_000;
const rewardReceiptPerPilotLimit = 2_048;
const rewardReceiptGlobalLimit = 100_000;
const cityIds = new Set<CityId>(['milwaukee', 'dallas']);
const MASTERY_MAX_LEVEL = 25;
export function masteryXpForLevel(level: number): number { const step = Math.max(0, Math.min(MASTERY_MAX_LEVEL, level) - 1); return step * 100 + step * step * 25; }
const masteryRewards: Record<number, string> = { 3: 'City Badge', 5: 'City Livery', 8: 'Garage Cosmetic', 10: 'City Pilot Title', 15: 'Premium Livery Effect', 20: 'Elite Title', 25: 'City Master Badge' };
function emptyMastery(): CityMastery { return { xp: 0, level: 1, unlockedRewards: [] }; }

type ProfileRow = {
  pilot_id: string;
  pilot_name: string;
  credits: number;
  sky_tokens: number;
  credit_revision: number;
  score: number;
  selected_aircraft: string;
  total_distance: number;
  successful_landings: number;
  kills: number;
  deaths: number;
  discoveries: string;
  challenge_completions: number;
  event_completions: number;
  legacy_imported: number;
  owned_aircraft: string;
  objectives: string;
  mastery: string;
  economy_version: number;
  aircraft_entitlements: string;
  missions: string;
  fighter_trial: string;
};

function parseFighterTrial(value: unknown): FighterTrialState {
  let source: Partial<FighterTrialState> = {};
  try { source = typeof value === 'string' ? JSON.parse(value) : (value as Partial<FighterTrialState>); } catch { /* legacy/default */ }
  if (source.status === 'pending') return { status: 'pending' };
  if (source.status === 'active' && Number.isFinite(source.startedAt) && Number.isFinite(source.expiresAt)) {
    return { status: 'active', startedAt: Number(source.startedAt), expiresAt: Number(source.expiresAt), completedReportedAt: Number.isFinite(source.completedReportedAt) ? Number(source.completedReportedAt) : undefined };
  }
  if (source.status === 'consumed') return { status: 'consumed', startedAt: source.startedAt, expiresAt: source.expiresAt };
  return { status: 'available' };
}

function parseMissionStates(value: unknown): Partial<Record<CityId, MissionCityState>> {
  let raw: Record<string, unknown> = {};
  try { raw = typeof value === 'string' ? JSON.parse(value) : (value as Record<string, unknown>); } catch { /* invalid legacy state */ }
  const result: Partial<Record<CityId, MissionCityState>> = {};
  for (const cityId of cityIds) {
    const source = raw?.[cityId] as Partial<MissionCityState> | undefined;
    const completions: MissionCityState['completions'] = {};
    for (const [id, item] of Object.entries(source?.completions ?? {}).slice(0, 128)) {
      if (!missionForCity(cityId, id)) continue;
      completions[id] = { count: boundedInteger(item?.count, 1_000_000), lastCompletedAt: boundedInteger(item?.lastCompletedAt, Number.MAX_SAFE_INTEGER) };
    }
    const attempt = source?.active;
    const activeMission = attempt ? missionForCity(cityId, attempt.missionId) : undefined;
    const active = attempt && activeMission && !activeMission.retired && typeof attempt.attemptId === 'string' && /^[a-f0-9-]{36}$/i.test(attempt.attemptId)
      ? { ...attempt, completedIds: [...new Set(Array.isArray(attempt.completedIds) ? attempt.completedIds.filter((id): id is string => typeof id === 'string').slice(0, 32) : [])] }
      : undefined;
    result[cityId] = { active, completions };
  }
  return result;
}

function boundedInteger(value: unknown, maximum: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(maximum, Math.floor(value)) : 0;
}

function boundedNumber(value: unknown, maximum: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(maximum, value) : 0;
}

function parseMastery(value: unknown): Partial<Record<CityId, CityMastery>> {
  let raw: unknown = value;
  try { if (typeof value === 'string') raw = JSON.parse(value); } catch { raw = {}; }
  const result: Partial<Record<CityId, CityMastery>> = {};
  for (const cityId of cityIds) {
    const entry = (raw as Record<string, unknown>)?.[cityId] as Partial<CityMastery> | undefined;
    const xp = boundedInteger(entry?.xp, 10_000_000);
    let level = 1; while (level < MASTERY_MAX_LEVEL && xp >= masteryXpForLevel(level + 1)) level += 1;
    result[cityId] = { xp, level, unlockedRewards: Array.isArray(entry?.unlockedRewards) ? entry.unlockedRewards.filter((reward): reward is string => typeof reward === 'string').slice(0, 32) : [] };
  }
  return result;
}

const pilotNameSegments = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function normalizePilotName(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 256) return undefined;
  if (/[\p{Cc}\p{Cf}]/u.test(value)) return undefined;
  const name = value.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const visibleLength = [...pilotNameSegments.segment(name)].length;
  if (visibleLength < 3 || visibleLength > 20) return undefined;
  return /^[\p{L}\p{N}][\p{L}\p{N}\p{M} _-]*[\p{L}\p{N}\p{M}]$/u.test(name) ? name : undefined;
}

function assignedPilotName(value: unknown, pilotId: string): string {
  const name = normalizePilotName(value) ?? 'Pilot';
  const automatic = /^Pilot-(\d{3})$/i.exec(name);
  if (automatic) return isValidPilotNumber(Number(automatic[1])) ? name : `Pilot-${pilotNumberForId(pilotId)}`;
  return name.toLowerCase() === 'pilot' ? `Pilot-${pilotNumberForId(pilotId)}` : name;
}

function identityKey(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/[\s._-]/g, '');
}

function parseEntitlements(value: unknown): string[] {
  let raw: unknown = value;
  try { if (typeof value === 'string') raw = JSON.parse(value); } catch { raw = []; }
  return Array.isArray(raw)
    ? [...new Set(raw
      .filter((item): item is string => typeof item === 'string' && /^[a-z0-9:_-]{3,80}$/i.test(item))
      .map((item) => item === 'aircraft:fighter' ? aircraftEntitlement('fighter')! : item))].slice(0, 64)
    : [];
}

function parseOwnedAircraft(value: unknown, entitlements: readonly string[] = []): AircraftType[] {
  let stored: unknown;
  try { stored = typeof value === 'string' ? JSON.parse(value) : value; } catch { stored = []; }
  const owned = new Set<AircraftType>(['trainer']);
  if (Array.isArray(stored)) {
    for (const type of stored) {
      if (typeof type !== 'string' || !aircraftTypes.has(type as AircraftType)) continue;
      // Premium aircraft ownership is entitlement-derived. Keeping it in the
      // legacy credit-owned list would allow a refunded purchase to remain
      // unlocked after its final entitlement source is removed.
      if (aircraftEntitlement(type as AircraftType)) continue;
      owned.add(type as AircraftType);
    }
  }
  for (const type of aircraftOrder) {
    const entitlement = aircraftEntitlement(type);
    if (entitlement && entitlements.includes(entitlement)) owned.add(type);
  }
  return aircraftOrder.filter((type) => owned.has(type));
}

function selectedOwnedAircraft(value: unknown, owned: readonly AircraftType[]): AircraftType {
  return typeof value === 'string' && owned.includes(value as AircraftType) ? value as AircraftType : 'trainer';
}

function usableAircraftForRow(row: ProfileRow): AircraftType[] {
  const usable = new Set(parseOwnedAircraft(row.owned_aircraft, parseEntitlements(row.aircraft_entitlements)));
  const fighterTrial = parseFighterTrial(row.fighter_trial);
  // Pending/active trials are temporary access, not ownership. An expired
  // active trial deliberately remains usable until a controlled boundary
  // consumes it, so routine profile writes cannot force an in-flight swap.
  if (fighterTrial.status === 'pending' || fighterTrial.status === 'active') usable.add('fighter');
  return aircraftDisplayOrder.filter((type) => usable.has(type));
}

function parseDiscoveries(value: unknown): Partial<Record<CityId, string[]>> {
  const result: Partial<Record<CityId, string[]>> = {};
  if (!value || typeof value !== 'object') return result;
  for (const cityId of cityIds) {
    const ids = (value as Partial<Record<CityId, unknown>>)[cityId];
    if (!Array.isArray(ids)) continue;
    result[cityId] = [...new Set(ids.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 96))].slice(0, 512);
  }
  return result;
}

function rowDiscoveries(row: ProfileRow): Partial<Record<CityId, string[]>> {
  try { return parseDiscoveries(JSON.parse(row.discoveries)); } catch { return {}; }
}

const objectiveDefinitions: Record<ObjectiveActivity, { label: string; dailyTarget: number; weeklyTarget: number }> = {
  stunt: { label: 'Complete stunt actions', dailyTarget: 2, weeklyTarget: 8 },
  territoryCapture: { label: 'Capture territories', dailyTarget: 1, weeklyTarget: 5 },
  event: { label: 'Complete Chaos Events', dailyTarget: 1, weeklyTarget: 3 },
  discovery: { label: 'Discover new locations', dailyTarget: 1, weeklyTarget: 5 },
  kill: { label: 'Destroy real players', dailyTarget: 1, weeklyTarget: 3 },
  heat3: { label: 'Reach Heat 3', dailyTarget: 1, weeklyTarget: 3 },
  challenge: { label: 'Complete Sky Challenges', dailyTarget: 1, weeklyTarget: 5 },
  distance: { label: 'Fly meaningful distance', dailyTarget: 12_000, weeklyTarget: 75_000 },
  landing: { label: 'Land at different airports', dailyTarget: 2, weeklyTarget: 4 },
};

function dayId(now = new Date()): string { return now.toISOString().slice(0, 10); }
export function weekId(now = new Date()): string { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); }
export type WeeklyLeaderboardCategory = 'stunt' | 'kills' | 'wantedSurvival' | 'events' | 'territories' | 'precisionLanding' | 'mastery';
function objectiveItem(activity: ObjectiveActivity, weekly: boolean, cityId?: CityId): ObjectiveItem {
  const definition = objectiveDefinitions[activity];
  const target = activity === 'landing' && weekly && cityId ? capabilitiesForCity(cityId).airportCount : weekly ? definition.weeklyTarget : definition.dailyTarget;
  return { id: `${weekly ? 'weekly' : 'daily'}-${activity}`, label: definition.label, activity, target, progress: 0, reward: 0, completed: false, rewarded: false };
}
function freshObjectives(cityId: CityId, discoveredCount = 0, now = new Date()): ObjectiveCycleState {
  const capabilities = capabilitiesForCity(cityId);
  const supported = new Set(capabilities.objectiveSupportedTypes as ObjectiveActivity[]);
  if (discoveredCount >= capabilities.discoveryTotal) supported.delete('discovery');
  if (capabilities.airportCount >= 2) supported.add('landing');
  // Keep daily plans achievable in a quiet solo city; PvP remains weekly.
  const dailyPool = ['stunt', 'territoryCapture', 'event', 'discovery', 'heat3', 'distance', 'landing'].filter((activity): activity is ObjectiveActivity => supported.has(activity as ObjectiveActivity));
  const weeklyPool = ['territoryCapture', 'stunt', 'event', 'discovery', 'kill', 'heat3', 'distance', 'landing'].filter((activity): activity is ObjectiveActivity => supported.has(activity as ObjectiveActivity));
  const salt = (value: string) => value.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const rotate = <T>(items: T[], key: string, count: number) => items.slice(salt(key) % items.length).concat(items.slice(0, salt(key) % items.length)).slice(0, count);
  return { dailyId: dayId(now), weeklyId: weekId(now), daily: rotate(dailyPool, dayId(now), 3).map((activity) => objectiveItem(activity, false, cityId)), weekly: rotate(weeklyPool, weekId(now), 4).map((activity) => objectiveItem(activity, true, cityId)), landingAirportIds: [], weeklyLandingAirportIds: [], dailyBonusAwarded: false, weeklyBonusAwarded: false };
}
function parseObjectives(value: unknown, cityId: CityId, discoveredCount = 0): ObjectiveCycleState {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    const state = (parsed?.[cityId] ?? parsed) as ObjectiveCycleState | undefined;
    const now = new Date();
    if (state && state.weeklyId === weekId(now) && Array.isArray(state.weekly)) {
      // Older saves used a single airport list for both periods.
      state.weeklyLandingAirportIds ??= state.landingAirportIds ?? [];
      if (state.dailyId !== dayId(now) || !Array.isArray(state.daily)) {
        const fresh = freshObjectives(cityId, discoveredCount, now);
        state.landingAirportIds = [];
        state.dailyId = fresh.dailyId;
        state.daily = fresh.daily;
        state.dailyBonusAwarded = false;
      }
      const capabilities = capabilitiesForCity(cityId);
      for (const item of [...state.daily, ...state.weekly]) item.reward = 0;
      if (discoveredCount < capabilities.discoveryTotal) return state;
      const supported = capabilities.objectiveSupportedTypes.filter((activity) => activity !== 'discovery') as ObjectiveActivity[];
      const replace = (items: ObjectiveItem[], weekly: boolean) => items.map((item, index) => {
        if (item.activity !== 'discovery') return item;
        const used = new Set(items.filter((candidate) => candidate !== item).map((candidate) => candidate.activity));
        const replacement = supported.find((activity) => !used.has(activity)) ?? 'distance';
        return objectiveItem(replacement, weekly);
      });
      state.daily = replace(state.daily, false);
      state.weekly = replace(state.weekly, true);
      return state;
    }
  } catch { /* regenerate */ }
  return freshObjectives(cityId, discoveredCount);
}

export class PlayerProfileStore {
  private readonly database: DatabaseSync;
  private readonly databasePath: string;
  private readonly wallet: PlayerWallet;
  private readonly xpLedger: PilotXpLedger;
  private readonly qaDallasUnlocked: boolean;
  private readonly localQaAircraftUnlocked: boolean;
  private readonly localQaAircraftSeeded = new Set<string>();
  // Reuse only the fixed SQL below on this connection. Parameters and rows
  // are always fresh, including after another session commits or a rollback.
  private readonly flightStatements = new Map<string, StatementSync>();
  private flightStatement(sql: string): StatementSync {
    let statement = this.flightStatements.get(sql);
    if (!statement) {
      statement = this.database.prepare(sql);
      this.flightStatements.set(sql, statement);
    }
    return statement;
  }

  private lastReceiptPruneAt = 0;
  private lastReceiptPruneCount = 0;

  constructor(filePath: string, qaDallasUnlocked = false, localQaAircraftUnlocked = false, migrationDb?: DatabaseSync) {
    this.qaDallasUnlocked = qaDallasUnlocked;
    this.localQaAircraftUnlocked = localQaAircraftUnlocked;
    mkdirSync(dirname(filePath), { recursive: true });
    this.databasePath = filePath;
    this.database = migrationDb ?? new DatabaseSync(filePath);
    this.database.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS player_profiles (
        pilot_id TEXT PRIMARY KEY,
        pilot_name TEXT NOT NULL,
        credits INTEGER NOT NULL DEFAULT 0 CHECK(credits >= 0),
        sky_tokens INTEGER NOT NULL DEFAULT 0 CHECK(sky_tokens >= 0),
        credit_revision INTEGER NOT NULL DEFAULT 0,
        score INTEGER NOT NULL DEFAULT 0,
        selected_aircraft TEXT NOT NULL DEFAULT 'trainer',
        total_distance REAL NOT NULL DEFAULT 0,
        successful_landings INTEGER NOT NULL DEFAULT 0,
        kills INTEGER NOT NULL DEFAULT 0,
        deaths INTEGER NOT NULL DEFAULT 0,
        discoveries TEXT NOT NULL DEFAULT '{}',
        challenge_completions INTEGER NOT NULL DEFAULT 0,
        event_completions INTEGER NOT NULL DEFAULT 0,
        legacy_imported INTEGER NOT NULL DEFAULT 0,
        owned_aircraft TEXT NOT NULL DEFAULT '["trainer"]',
        objectives TEXT NOT NULL DEFAULT '{}',
        mastery TEXT NOT NULL DEFAULT '{}',
        economy_version INTEGER NOT NULL DEFAULT 0,
        aircraft_entitlements TEXT NOT NULL DEFAULT '[]'
        ,missions TEXT NOT NULL DEFAULT '{}',
        fighter_trial TEXT NOT NULL DEFAULT '{"status":"available"}'
      );
      CREATE TABLE IF NOT EXISTS profile_reward_receipts (
        pilot_id TEXT NOT NULL,
        reward_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (pilot_id, reward_id)
      );
      CREATE TABLE IF NOT EXISTS firehawk_mission_failures (
        pilot_id TEXT NOT NULL,
        mission_id TEXT NOT NULL,
        failed_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS firehawk_mission_failures_lookup ON firehawk_mission_failures (pilot_id, mission_id, failed_at);
      CREATE TABLE IF NOT EXISTS firehawk_promo_impressions (
        pilot_id TEXT NOT NULL,
        shown_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS firehawk_promo_impressions_lookup ON firehawk_promo_impressions (pilot_id, shown_at);
      CREATE TABLE IF NOT EXISTS profile_store_metadata (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS aircraft_entitlement_sources (
        pilot_id TEXT NOT NULL,
        entitlement TEXT NOT NULL,
        source TEXT NOT NULL,
        granted_at INTEGER NOT NULL,
        PRIMARY KEY (pilot_id, entitlement, source)
      );
      CREATE TABLE IF NOT EXISTS weekly_leaderboard (
        city_id TEXT NOT NULL, week_id TEXT NOT NULL, category TEXT NOT NULL, pilot_id TEXT NOT NULL,
        pilot_name TEXT NOT NULL, value REAL NOT NULL DEFAULT 0, achieved_at INTEGER NOT NULL,
        PRIMARY KEY (city_id, week_id, category, pilot_id)
      );
      CREATE TABLE IF NOT EXISTS pilot_progression (
        pilot_id TEXT PRIMARY KEY, xp INTEGER NOT NULL DEFAULT 0, seeded INTEGER NOT NULL DEFAULT 0,
        current_streak INTEGER NOT NULL DEFAULT 0, longest_streak INTEGER NOT NULL DEFAULT 0,
        cycle_day INTEGER NOT NULL DEFAULT 0, last_claim_day TEXT
      );
      CREATE TABLE IF NOT EXISTS pilot_daily_rewards (
        pilot_id TEXT PRIMARY KEY,
        next_day INTEGER NOT NULL DEFAULT 1 CHECK(next_day BETWEEN 1 AND 7),
        claim_count INTEGER NOT NULL DEFAULT 0 CHECK(claim_count >= 0),
        last_claimed_at INTEGER,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY(pilot_id) REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT
      );
      CREATE TABLE IF NOT EXISTS pilot_daily_reward_claims (
        pilot_id TEXT NOT NULL,
        claim_number INTEGER NOT NULL CHECK(claim_number > 0),
        reward_day INTEGER NOT NULL CHECK(reward_day BETWEEN 1 AND 7),
        credits INTEGER NOT NULL CHECK(credits > 0),
        claimed_at INTEGER NOT NULL,
        wallet_transaction_id TEXT NOT NULL UNIQUE,
        PRIMARY KEY (pilot_id, claim_number),
        FOREIGN KEY(pilot_id) REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT,
        FOREIGN KEY(wallet_transaction_id) REFERENCES wallet_transactions(transaction_id) ON DELETE RESTRICT
      );
      CREATE TABLE IF NOT EXISTS pilot_records (
        pilot_id TEXT NOT NULL, record_type TEXT NOT NULL, value REAL NOT NULL,
        city_id TEXT, achieved_at INTEGER NOT NULL, PRIMARY KEY (pilot_id, record_type)
      );
      CREATE TABLE IF NOT EXISTS weekly_reward_claims (
        pilot_id TEXT NOT NULL, week_id TEXT NOT NULL, rank INTEGER NOT NULL, category TEXT NOT NULL,
        credits INTEGER NOT NULL, badge TEXT NOT NULL, badge_expires_at INTEGER NOT NULL, awarded_at INTEGER NOT NULL,
        PRIMARY KEY (pilot_id, week_id)
      );
      CREATE TABLE IF NOT EXISTS pilot_referrals (
        referred_pilot_id TEXT PRIMARY KEY, referrer_pilot_id TEXT NOT NULL, status TEXT NOT NULL,
        referred_network_id TEXT, referrer_network_id TEXT, gameplay_ms INTEGER NOT NULL DEFAULT 0,
        qualified_action INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, qualified_at INTEGER, rewarded_at INTEGER,
        inviter_rewarded_at INTEGER, inviter_wallet_transaction_id TEXT, referred_wallet_transaction_id TEXT,
        attribution_version INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY(referred_pilot_id) REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT,
        FOREIGN KEY(referrer_pilot_id) REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT
      );
      CREATE TABLE IF NOT EXISTS pilot_referral_codes (
        pilot_id TEXT PRIMARY KEY, referral_code TEXT NOT NULL UNIQUE
      );
      CREATE TABLE IF NOT EXISTS pvp_reward_wins (
        challenge_id TEXT PRIMARY KEY, winner_pilot_id TEXT NOT NULL, opponent_pilot_id TEXT NOT NULL,
        rewarded INTEGER NOT NULL, created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS pilot_network_security (
        pilot_id TEXT PRIMARY KEY, network_id TEXT NOT NULL, updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS pilot_cosmetics (
        pilot_id TEXT NOT NULL, cosmetic_id TEXT NOT NULL, acquired_at INTEGER NOT NULL,
        PRIMARY KEY (pilot_id, cosmetic_id)
      );
      CREATE TABLE IF NOT EXISTS pilot_equipped_cosmetics (
        pilot_id TEXT NOT NULL, category TEXT NOT NULL, cosmetic_id TEXT NOT NULL,
        PRIMARY KEY (pilot_id, category)
      );
      CREATE TABLE IF NOT EXISTS pilot_chaos_events (
        pilot_id TEXT PRIMARY KEY, event_id TEXT NOT NULL, event_type TEXT NOT NULL, city_id TEXT NOT NULL,
        state TEXT NOT NULL, started_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
        completed_at INTEGER, reward_claimed_at INTEGER, target_json TEXT NOT NULL DEFAULT '{}', result_json TEXT NOT NULL DEFAULT '{}'
      );
      CREATE TABLE IF NOT EXISTS pilot_seasons (
        pilot_id TEXT NOT NULL, season_id TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0,
        mission_json TEXT NOT NULL DEFAULT '{}', updated_at INTEGER NOT NULL,
        PRIMARY KEY (pilot_id, season_id)
      );
      CREATE TABLE IF NOT EXISTS pilot_season_contributions (
        pilot_id TEXT NOT NULL, season_id TEXT NOT NULL, contribution_id TEXT NOT NULL,
        points INTEGER NOT NULL, created_at INTEGER NOT NULL,
        PRIMARY KEY (pilot_id, season_id, contribution_id)
      );
      CREATE TABLE IF NOT EXISTS pilot_season_claims (
        pilot_id TEXT NOT NULL, season_id TEXT NOT NULL, reward_id TEXT NOT NULL, claimed_at INTEGER NOT NULL,
        PRIMARY KEY (pilot_id, season_id, reward_id)
      );
      CREATE TABLE IF NOT EXISTS pilot_weekly_events (
        pilot_id TEXT NOT NULL, weekly_event_id TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0,
        completed_at INTEGER, rewarded_at INTEGER,
        PRIMARY KEY (pilot_id, weekly_event_id)
      );
      CREATE TABLE IF NOT EXISTS pilot_intercity_routes (
        pilot_id TEXT PRIMARY KEY, route_id TEXT NOT NULL, from_city_id TEXT NOT NULL, to_city_id TEXT NOT NULL,
        started_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS pilot_intercity_completions (
        pilot_id TEXT NOT NULL, route_id TEXT NOT NULL, attempt_started_at INTEGER NOT NULL,
        completed_at INTEGER NOT NULL, credits INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (pilot_id, route_id, attempt_started_at)
      );
      CREATE TABLE IF NOT EXISTS pilot_tutorial_state (
        pilot_id TEXT PRIMARY KEY, version TEXT NOT NULL, status TEXT NOT NULL,
        updated_at INTEGER NOT NULL, completed_at INTEGER, required INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS pilot_training_film (
        pilot_id TEXT PRIMARY KEY, started_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS pilot_training_slides (
        pilot_id TEXT PRIMARY KEY, slide_index INTEGER NOT NULL, updated_at INTEGER NOT NULL,
        sequence_version INTEGER NOT NULL DEFAULT 2
      );
      CREATE TABLE IF NOT EXISTS pilot_tutorial_steps (
        pilot_id TEXT NOT NULL, step TEXT NOT NULL, status TEXT NOT NULL, updated_at INTEGER NOT NULL,
        PRIMARY KEY (pilot_id, step)
      );
    `);
    // Existing screenplay runs included AIM at index 9. Move later saved
    // positions back one slot exactly once so FIRE and LANDING resume correctly.
    addColumn(this.database, 'pilot_training_slides', 'sequence_version INTEGER NOT NULL DEFAULT 1');
    this.database.exec('UPDATE pilot_training_slides SET slide_index=CASE WHEN slide_index>9 THEN slide_index-1 ELSE slide_index END,sequence_version=2 WHERE sequence_version=1');
    addColumn(this.database, 'player_profiles', `owned_aircraft TEXT NOT NULL DEFAULT '["trainer"]'`);
    addColumn(this.database, 'player_profiles', `objectives TEXT NOT NULL DEFAULT '{}'`);
    addColumn(this.database, 'player_profiles', `mastery TEXT NOT NULL DEFAULT '{}'`);
    addColumn(this.database, 'player_profiles', `economy_version INTEGER NOT NULL DEFAULT 0`);
    addColumn(this.database, 'player_profiles', `aircraft_entitlements TEXT NOT NULL DEFAULT '[]'`);
    addColumn(this.database, 'player_profiles', `missions TEXT NOT NULL DEFAULT '{}'`);
    addColumn(this.database, 'player_profiles', `fighter_trial TEXT NOT NULL DEFAULT '{"status":"available"}'`);
    addColumn(this.database, 'player_profiles', 'score INTEGER NOT NULL DEFAULT 0');
    addColumn(this.database, 'player_profiles', 'credit_revision INTEGER NOT NULL DEFAULT 0');
    addColumn(this.database, 'pilot_referrals', 'inviter_rewarded_at INTEGER');
    addColumn(this.database, 'pilot_referrals', 'inviter_wallet_transaction_id TEXT');
    addColumn(this.database, 'pilot_referrals', 'referred_wallet_transaction_id TEXT');
    addColumn(this.database, 'pilot_referrals', 'attribution_version INTEGER NOT NULL DEFAULT 0');
    // Historical rewarded referrals already paid both pilots; preserve those
    // payouts when enforcing the new rolling inviter limit.
    this.database.exec("UPDATE pilot_referrals SET inviter_rewarded_at=rewarded_at WHERE status='rewarded' AND inviter_rewarded_at IS NULL AND referred_wallet_transaction_id IS NULL");
    this.database.exec(`
      CREATE INDEX IF NOT EXISTS pilot_referrals_referrer_created ON pilot_referrals(referrer_pilot_id, created_at);
      CREATE INDEX IF NOT EXISTS pilot_referrals_referrer_rewarded ON pilot_referrals(referrer_pilot_id, inviter_rewarded_at);
    `);
    this.wallet = new PlayerWallet(this.database);
    this.xpLedger = new PilotXpLedger(this.database);
    this.database.exec(`CREATE TABLE IF NOT EXISTS pilot_profile_cosmetic_ownership (
      pilot_id TEXT NOT NULL REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT,
      category TEXT NOT NULL CHECK(category IN ('premium_badge','avatar_frame')),
      cosmetic_id TEXT NOT NULL, acquired_at INTEGER NOT NULL, verified_receipt TEXT NOT NULL UNIQUE,
      PRIMARY KEY(pilot_id,category,cosmetic_id)
    );
    CREATE TABLE IF NOT EXISTS pilot_profile_cosmetic_equipment (
      pilot_id TEXT NOT NULL REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT,
      category TEXT NOT NULL CHECK(category IN ('premium_badge','avatar_frame')),
      cosmetic_id TEXT NOT NULL, PRIMARY KEY(pilot_id,category)
    );
    CREATE TABLE IF NOT EXISTS pilot_verified_distance_progress (
      pilot_id TEXT PRIMARY KEY REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT,
      meters REAL NOT NULL DEFAULT 0 CHECK(meters>=0),
      batches_consumed INTEGER NOT NULL DEFAULT 0 CHECK(batches_consumed>=0)
    );`);
    addColumn(this.database, 'player_profiles', 'sky_token_deficit INTEGER NOT NULL DEFAULT 0 CHECK(sky_token_deficit >= 0)');
    this.database.exec(`CREATE TABLE IF NOT EXISTS sky_token_purchases (
      provider TEXT NOT NULL CHECK(provider IN ('stripe','apple','google')),
      provider_transaction_id TEXT NOT NULL,
      pilot_id TEXT NOT NULL REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT,
      account_id TEXT NOT NULL,
      pack_id TEXT NOT NULL,
      payment_intent_id TEXT,
      product_id TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      amount_cents INTEGER,
      currency TEXT,
      environment TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'paid' CHECK(status IN ('paid','partially_refunded','refunded')),
      refunded_quantity INTEGER NOT NULL DEFAULT 0 CHECK(refunded_quantity >= 0),
      wallet_transaction_id TEXT REFERENCES wallet_transactions(transaction_id),
      purchased_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY(provider,provider_transaction_id)
    );
    CREATE INDEX IF NOT EXISTS sky_token_purchases_pilot ON sky_token_purchases(pilot_id,purchased_at DESC);
    CREATE TABLE IF NOT EXISTS sky_token_revocations (
      provider TEXT NOT NULL CHECK(provider IN ('apple','google')),
      provider_transaction_id TEXT NOT NULL,
      recorded_at INTEGER NOT NULL,
      PRIMARY KEY(provider,provider_transaction_id)
    );
    CREATE TABLE IF NOT EXISTS sky_token_purchase_contexts (
      context_id TEXT PRIMARY KEY,
      store_account_id TEXT NOT NULL UNIQUE,
      pilot_id TEXT NOT NULL REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT,
      account_id TEXT NOT NULL,
      provider TEXT NOT NULL CHECK(provider IN ('apple','google')),
      pack_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      consumed_at INTEGER
    );`);
    addColumn(this.database, 'sky_token_purchases', 'payment_intent_id TEXT');
    this.database.exec('CREATE INDEX IF NOT EXISTS sky_token_purchases_payment_intent ON sky_token_purchases(payment_intent_id)');
    // Only pre-v2 saves used the owned list as proof of Firehawk access.
    // A later cached entry may survive a refund. Never derive grants from it.
    if (migrationDb && this.database.prepare(`SELECT 1 FROM player_profiles WHERE
        typeof(economy_version) <> 'integer' OR economy_version NOT BETWEEN 0 AND ?
        OR json_type(owned_aircraft) IS NOT 'array' OR json_type(aircraft_entitlements) IS NOT 'array' LIMIT 1`)
        .get(ECONOMY_VERSION)) throw new Error('Unexpected economy version or ownership data');
    this.database.prepare(`UPDATE player_profiles SET economy_version = ?,
      aircraft_entitlements = CASE WHEN economy_version < 2
        AND EXISTS (SELECT 1 FROM json_each(owned_aircraft) WHERE value='fighter')
        AND NOT EXISTS (SELECT 1 FROM json_each(aircraft_entitlements) WHERE value IN (?, 'aircraft:fighter'))
        THEN json_insert(aircraft_entitlements, '$[#]', ?) ELSE aircraft_entitlements END
      WHERE economy_version < ?`).run(ECONOMY_VERSION, firehawkProduct.entitlement, firehawkProduct.entitlement, ECONOMY_VERSION);

    // Existing aircraft owners keep a usable appearance without a new charge.
    // Historical paint ownership alone does not grant a previously unowned aircraft.
    if (this.metadata('aircraft_appearance_bundle_v1') !== 'complete') this.wallet.transaction(() => {
      const profiles = this.database.prepare('SELECT pilot_id,owned_aircraft,aircraft_entitlements FROM player_profiles').iterate() as
        Iterable<Pick<ProfileRow, 'pilot_id' | 'owned_aircraft' | 'aircraft_entitlements'>>;
      const ownedPaints = this.database.prepare('SELECT cosmetic_id FROM pilot_cosmetics WHERE pilot_id=?');
      const grantPaint = this.database.prepare('INSERT OR IGNORE INTO pilot_cosmetics VALUES(?,?,?)');
      for (const profile of profiles) {
        const owned = parseOwnedAircraft(profile.owned_aircraft, parseEntitlements(profile.aircraft_entitlements));
        const paints = new Set((ownedPaints.all(profile.pilot_id) as Array<{ cosmetic_id: string }>).map(row => row.cosmetic_id));
        for (const [type, firstPaint] of [['cargo', 'mammoth-sand'], ['fighter', 'firehawk-inferno']] as const) {
          if (owned.includes(type) && !cosmeticCatalog.some(item => item.aircraftRestriction === type && paints.has(item.id)))
            grantPaint.run(profile.pilot_id, firstPaint, Date.now());
        }
      }
      this.setMetadata('aircraft_appearance_bundle_v1', 'complete');
    });
    // These appearances were automatically included before fixed pricing.
    // Preserve that entitlement for profiles that already existed, once only.
    if (this.metadata('priced_existing_paints_v1') !== 'complete') this.wallet.transaction(() => {
      const now = Date.now();
      const grant = this.database.prepare('INSERT OR IGNORE INTO pilot_cosmetics VALUES(?,?,?)');
      const profiles = this.database.prepare('SELECT pilot_id,aircraft_entitlements FROM player_profiles').iterate() as
        Iterable<Pick<ProfileRow, 'pilot_id' | 'aircraft_entitlements'>>;
      for (const profile of profiles) {
        if (parseEntitlements(profile.aircraft_entitlements).includes(aircraftEntitlement('fighter')!))
          grant.run(profile.pilot_id, 'firehawk-inferno', now);
      }
      this.setMetadata('priced_existing_paints_v1', 'complete');
    });
    // A single durable revision covers every existing credit award and spend
    // path without trusting any client-supplied reward amount.
    this.database.exec(`CREATE TRIGGER IF NOT EXISTS player_profiles_credit_revision
      AFTER UPDATE OF credits ON player_profiles WHEN NEW.credits != OLD.credits
      BEGIN UPDATE player_profiles SET credit_revision = OLD.credit_revision + 1 WHERE pilot_id = NEW.pilot_id; END`);
    addColumn(this.database, 'pilot_tutorial_state', 'evidence INTEGER NOT NULL DEFAULT 0');
    addColumn(this.database, 'pilot_tutorial_state', 'required INTEGER NOT NULL DEFAULT 0');
    if (!migrationDb) this.pruneRewardReceipts();
    this.database.exec(`
      CREATE INDEX IF NOT EXISTS profile_reward_receipts_pilot_created ON profile_reward_receipts (pilot_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS profile_reward_receipts_created ON profile_reward_receipts (created_at DESC);
    `);
    if (!migrationDb && localQaEnabled()) this.compactRewardReceiptsOnce(process.env.AIRPORT_CHAOS_PROFILE_DB_COMPACT_ONCE);
  }

  setTutorialState(pilotId:string,status:'started'|'completed'|'skipped',now=Date.now()):PlayerProfile|undefined{
    const row=this.getRow(pilotId);if(!row)return undefined;
    if(status==='completed'&&!this.dallasUnlocked(pilotId)&&!this.trainingCompletionVerified(pilotId))return undefined;
    if(status==='started'&&this.toProfile(row).tutorial.status==='completed')this.resetTutorialRun(pilotId);
    const next=status;
    this.database.prepare(`INSERT INTO pilot_tutorial_state(pilot_id,version,status,updated_at,completed_at) VALUES (?,?,?,?,?)
      ON CONFLICT(pilot_id) DO UPDATE SET version=excluded.version,status=excluded.status,updated_at=excluded.updated_at,completed_at=COALESCE(pilot_tutorial_state.completed_at,excluded.completed_at)`)
      .run(pilotId,'tutorial_v1',next,now,next==='completed'?now:null);
    return this.toProfile(this.getRow(pilotId)!);
  }

  // Only called from validated server takeoff, lock, hit and landing paths.
  recordTrainingEvidence(pilotId:string,bit:1|2|4|8):void{
    this.database.prepare('UPDATE pilot_tutorial_state SET evidence=evidence|? WHERE pilot_id=? AND status=?').run(bit,pilotId,'started');
  }
  trainingEvidence(pilotId:string):number{
    return (this.database.prepare('SELECT evidence FROM pilot_tutorial_state WHERE pilot_id=?').get(pilotId) as {evidence:number}|undefined)?.evidence??0;
  }
  resetTrainingEvidence(pilotId:string):void{
    this.database.prepare('UPDATE pilot_tutorial_state SET evidence=0 WHERE pilot_id=?').run(pilotId);
  }

  tutorialStepStates(pilotId:string):Record<TutorialLessonStep,TutorialStepStatus>{
    const states=Object.fromEntries(tutorialSteps.map(step=>[step,'pending'])) as Record<TutorialLessonStep,TutorialStepStatus>;
    const rows=this.database.prepare('SELECT step,status FROM pilot_tutorial_steps WHERE pilot_id=?').all(pilotId) as Array<{step:string;status:string}>;
    for(const row of rows)if(tutorialSteps.includes(row.step as TutorialLessonStep)&&(row.status==='completed'||row.status==='skipped'))states[row.step as TutorialLessonStep]=row.status;
    return states;
  }

  nextPendingTutorialStep(pilotId:string):TutorialLessonStep|undefined{
    const states=this.tutorialStepStates(pilotId);
    return tutorialSteps.find(step=>states[step]==='pending');
  }

  tutorialStepsResolved(pilotId:string):boolean{return this.nextPendingTutorialStep(pilotId)===undefined;}

  dallasUnlocked(pilotId:string):boolean{
    if (this.qaDallasUnlocked) return true;
    const state=this.database.prepare('SELECT completed_at FROM pilot_tutorial_state WHERE pilot_id=?').get(pilotId) as {completed_at:number|null}|undefined;
    // Completion is the unlock receipt, including for profiles created before this gate shipped.
    return Number.isFinite(state?.completed_at);
  }

  trainingCompletionVerified(pilotId:string):boolean{
    return this.tutorialStepsResolved(pilotId) && this.tutorialStepStates(pilotId).landing==='completed' && (this.trainingEvidence(pilotId)&8)!==0;
  }

  startTrainingSlides(pilotId:string,now=Date.now()):boolean{
    const state=this.database.prepare('SELECT status FROM pilot_tutorial_state WHERE pilot_id=?').get(pilotId) as {status:string}|undefined;
    if(state?.status!=='started')return false;
    this.database.prepare('INSERT INTO pilot_training_slides(pilot_id,slide_index,updated_at,sequence_version) VALUES (?,0,?,2) ON CONFLICT(pilot_id) DO UPDATE SET slide_index=0,updated_at=excluded.updated_at,sequence_version=2').run(pilotId,now);
    return true;
  }

  trainingSlideIndex(pilotId:string):number|undefined{
    const row=this.database.prepare('SELECT slide_index FROM pilot_training_slides WHERE pilot_id=?').get(pilotId) as {slide_index:number}|undefined;
    return row?.slide_index;
  }

  trainingTargetFireAllowed(pilotId:string):boolean{
    const slideIndex=this.trainingSlideIndex(pilotId);
    return slideIndex===undefined
      ? this.nextPendingTutorialStep(pilotId)==='fire'
      : slideIndex===trainingSlideIds.indexOf('fire');
  }

  advanceTrainingSlide(pilotId:string,slideIndex:number,slideId:string,now=Date.now()):boolean{
    if(!Number.isInteger(slideIndex)||slideIndex<0||slideIndex>=trainingSlideIds.length-1||trainingSlideIds[slideIndex]!==slideId)return false;
    // Older fresh starts could leave a paused first lesson without its slide row.
    // Starting that row here lets the player's completed first action save normally.
    if(slideIndex===0&&this.trainingSlideIndex(pilotId)===undefined)this.startTrainingSlides(pilotId,now);
    const result=this.database.prepare(`UPDATE pilot_training_slides SET slide_index=slide_index+1,updated_at=?
      WHERE pilot_id=? AND slide_index=? AND EXISTS (
        SELECT 1 FROM pilot_tutorial_state WHERE pilot_id=? AND status='started'
      )`).run(now,pilotId,slideIndex,pilotId);
    if(result.changes>0)return true;
    const saved=this.database.prepare(`SELECT t.slide_index,s.status FROM pilot_training_slides t
      JOIN pilot_tutorial_state s ON s.pilot_id=t.pilot_id WHERE t.pilot_id=?`).get(pilotId) as {slide_index:number;status:string}|undefined;
    return saved?.status==='started'&&saved.slide_index>slideIndex;
  }

  completeTrainingSlides(pilotId:string,now=Date.now()):PlayerProfile|undefined{
    const lastIndex=trainingSlideIds.length-1;
    const result=this.database.prepare(`UPDATE pilot_tutorial_state
      SET status='completed',updated_at=?,completed_at=COALESCE(completed_at,?)
      WHERE pilot_id=? AND status='started' AND EXISTS (
        SELECT 1 FROM pilot_training_slides WHERE pilot_id=? AND slide_index=?
      ) AND (evidence & 8)!=0`).run(now,now,pilotId,pilotId,lastIndex);
    if(result.changes===0){
      const state=this.database.prepare(`SELECT s.status,t.slide_index FROM pilot_tutorial_state s
        JOIN pilot_training_slides t ON t.pilot_id=s.pilot_id WHERE s.pilot_id=?`).get(pilotId) as {status:string;slide_index:number}|undefined;
      if(state?.status!=='completed'||state.slide_index!==trainingSlideIds.length)return undefined;
    }else this.database.prepare('UPDATE pilot_training_slides SET slide_index=?,updated_at=? WHERE pilot_id=?').run(trainingSlideIds.length,now,pilotId);
    return this.toProfile(this.getRow(pilotId)!);
  }

  recordTutorialStepStatus(pilotId:string,step:TutorialLessonStep,status:Exclude<TutorialStepStatus,'pending'>,now=Date.now(),enforceOrder=true):{ok:boolean;changed:boolean;reason?:string;nextStep?:TutorialLessonStep;steps:Record<TutorialLessonStep,TutorialStepStatus>}{
    const states=this.tutorialStepStates(pilotId);
    if(!tutorialSteps.includes(step)||(status!=='completed'&&status!=='skipped'))return{ok:false,changed:false,reason:'INVALID TUTORIAL STEP',nextStep:this.nextPendingTutorialStep(pilotId),steps:states};
    const existing=states[step];
    if(existing!=='pending')return existing===status?{ok:true,changed:false,nextStep:this.nextPendingTutorialStep(pilotId),steps:states}:{ok:false,changed:false,reason:'TUTORIAL STEP ALREADY RESOLVED',nextStep:this.nextPendingTutorialStep(pilotId),steps:states};
    const expected=tutorialSteps.find(candidate=>states[candidate]==='pending');
    if(enforceOrder&&expected!==step)return{ok:false,changed:false,reason:'TUTORIAL STEP OUT OF ORDER',nextStep:expected,steps:states};
    this.database.prepare('INSERT INTO pilot_tutorial_steps(pilot_id,step,status,updated_at) VALUES (?,?,?,?)').run(pilotId,step,status,now);
    const updated=this.tutorialStepStates(pilotId);
    return{ok:true,changed:true,nextStep:tutorialSteps.find(candidate=>updated[candidate]==='pending'),steps:updated};
  }

  resetTutorialRun(pilotId:string,preserveSlides=false):void{
    this.database.exec('BEGIN IMMEDIATE');
    try{this.database.prepare('DELETE FROM pilot_tutorial_steps WHERE pilot_id=?').run(pilotId);this.database.prepare('DELETE FROM pilot_training_film WHERE pilot_id=?').run(pilotId);if(!preserveSlides)this.database.prepare('DELETE FROM pilot_training_slides WHERE pilot_id=?').run(pilotId);this.database.prepare('UPDATE pilot_tutorial_state SET evidence=0 WHERE pilot_id=?').run(pilotId);this.database.exec('COMMIT');}
    catch(error){this.database.exec('ROLLBACK');throw error;}
  }

  activeIntercityRoute(pilotId:string):PlayerProfile['intercityRoute']|undefined{
    const row=this.database.prepare('SELECT route_id,from_city_id,to_city_id,started_at FROM pilot_intercity_routes WHERE pilot_id=?').get(pilotId) as {route_id:string;from_city_id:CityId;to_city_id:CityId;started_at:number}|undefined;
    const route=row&&routeDefinition(row.route_id);return route&&route.fromCityId===row.from_city_id&&route.toCityId===row.to_city_id?{routeId:row.route_id,fromCityId:row.from_city_id,toCityId:row.to_city_id,startedAt:row.started_at}:undefined;
  }

  intercityRewardClaimed(pilotId:string,routeId:string):boolean {
    return Boolean(this.database.prepare('SELECT 1 FROM pilot_intercity_completions WHERE pilot_id=? AND route_id=? AND credits>0 LIMIT 1').get(pilotId,routeId)) ||
      Boolean(this.database.prepare("SELECT 1 FROM wallet_transactions WHERE pilot_id=? AND reason='INTERCITY_REWARD' AND reference_id=? AND direction='CREDIT' LIMIT 1").get(pilotId,routeId))||
      Boolean(this.database.prepare('SELECT 1 FROM wallet_idempotency_receipts WHERE pilot_id=? AND idempotency_key=?').get(pilotId,`portal-route:${routeId}`));
  }

  // Legacy URL/airport travel can neither begin nor settle a paid route.
  startIntercityRoute(pilotId:string,_routeId:string,_cityId:CityId,_now=Date.now()){return {ok:false,reason:'FLY THROUGH THE INTERCITY GATE',profile:this.getOrCreate(pilotId,'Pilot')};}
  completeIntercityArrival(pilotId:string,_cityId:CityId,_now=Date.now()){return {completed:false,credits:0,routeId:undefined as string|undefined,profile:this.getOrCreate(pilotId,'Pilot')};}

  commitPortalArrival(pilotId:string,routeId:string,transitionId:string,stateJson:string,now=Date.now()):number {
    return this.wallet.transaction(wallet=>{
      const pilot=this.getRow(pilotId);if(!pilot)throw new Error('Unknown pilot');
      const saved=this.database.prepare('SELECT state FROM pilot_portal_flights WHERE pilot_id=?').get(pilotId) as {state:string}|undefined;
      const prior=saved?JSON.parse(saved.state):undefined;
      const state=JSON.parse(stateJson),route=routeDefinition(routeId);
      if(!prior||prior.id!==transitionId||state.id!==transitionId||state.pilotId!==pilotId||!route||
        route.fromCityId!==prior.from||route.toCityId!==prior.to||prior.routeId!==routeId||state.session!==prior.session||state.from!==prior.from||state.to!==prior.to||state.routeId!==prior.routeId||state.phase!=='COMMITTED')throw new Error('Invalid portal settlement');
      if(prior.phase==='COMMITTED'||prior.phase==='ARRIVED')return prior.reward;
      if(prior.phase!=='DESTINATION_READY'||!prior.ready||now-prior.startedAt<portalRules.tunnelMinMs||now-prior.startedAt>portalRules.timeoutMs)throw new Error('Portal is not ready');
      const credited=0;
      this.database.prepare('INSERT OR IGNORE INTO pilot_intercity_completions(pilot_id,route_id,attempt_started_at,completed_at,credits) VALUES(?,?,?,?,?)').run(pilotId,routeId,now,now,0);
      this.database.prepare('UPDATE pilot_portal_flights SET state=? WHERE pilot_id=?').run(JSON.stringify({...state,reward:credited}),pilotId);
      this.database.prepare('DELETE FROM pilot_intercity_routes WHERE pilot_id=?').run(pilotId);
      return credited;
    });
  }

  seasonProgress(pilotId: string, cityId: CityId, now = Date.now()): SeasonProgress | undefined {
    const season = activeSeasonAt(now, cityId);
    if (!season) return undefined;
    const row = this.flightStatement('SELECT points,mission_json FROM pilot_seasons WHERE pilot_id=? AND season_id=?').get(pilotId, season.seasonId) as { points:number; mission_json:string } | undefined;
    const points = boundedInteger(row?.points, 100_000_000);
    let missionProgress: Record<string, number> = {}; try { missionProgress = JSON.parse(row?.mission_json ?? '{}'); } catch { /* safe empty migration */ }
    const claims = (this.flightStatement('SELECT reward_id FROM pilot_season_claims WHERE pilot_id=? AND season_id=?').all(pilotId, season.seasonId) as Array<{ reward_id:string }>).map(item=>item.reward_id);
    const weekly = activeWeeklyEventAt(season, now);
    const weeklyRow = weekly ? this.flightStatement('SELECT progress,completed_at,rewarded_at FROM pilot_weekly_events WHERE pilot_id=? AND weekly_event_id=?').get(pilotId, weekly.weeklyEventId) as { progress:number; completed_at?:number; rewarded_at?:number } | undefined : undefined;
    return { seasonId:season.seasonId,name:season.name,theme:season.theme,startsAt:season.startsAt,endsAt:season.endsAt,points,
      rewards:seasonRewardStates(season,points,claims).map(({id,points,label,state})=>({id,points,label,state})),
      missions:season.missions.map(mission=>({id:mission.id,label:mission.label,progress:Math.min(mission.target,boundedInteger(missionProgress[mission.id],mission.target)),target:mission.target,completed:boundedInteger(missionProgress[mission.id],mission.target)>=mission.target})),
      weeklyEvent:weekly?{weeklyEventId:weekly.weeklyEventId,title:weekly.title,description:weekly.description,progress:Math.min(weekly.target,boundedInteger(weeklyRow?.progress,weekly.target)),target:weekly.target,completed:Boolean(weeklyRow?.completed_at),rewarded:Boolean(weeklyRow?.rewarded_at),weekEnd:weekly.weekEnd}:undefined };
  }

  recordSeasonActivity(pilotId:string, cityId:CityId, activity:SeasonActivity, contributionId:string, amount=1, now=Date.now()): { awarded:boolean; points:number; profile?:PlayerProfile } {
    const season=activeSeasonAt(now,cityId); const row=this.getRow(pilotId);
    const compact=contributionId.replace(/[^a-zA-Z0-9:_-]/g,'').slice(0,160);
    if(!season||!row||!compact||amount<=0) return {awarded:false,points:0,profile:row?this.toProfile(row):undefined};
    const base=seasonPointsByActivity[activity]??0; if(!base) return {awarded:false,points:0,profile:this.toProfile(row)};
    this.database.exec('BEGIN IMMEDIATE');
    try {
      const receipt=this.database.prepare('INSERT OR IGNORE INTO pilot_season_contributions (pilot_id,season_id,contribution_id,points,created_at) VALUES (?,?,?,?,?)').run(pilotId,season.seasonId,compact,base,now);
      if(!receipt.changes){this.database.exec('COMMIT');return {awarded:false,points:0,profile:this.toProfile(row)};}
      const current=this.database.prepare('SELECT mission_json FROM pilot_seasons WHERE pilot_id=? AND season_id=?').get(pilotId,season.seasonId) as {mission_json:string}|undefined;
      let missions:Record<string,number>={};try{missions=JSON.parse(current?.mission_json??'{}');}catch{/* empty */}
      let bonus=0;
      for(const mission of season.missions.filter(item=>item.activity===activity)){const before=boundedInteger(missions[mission.id],mission.target);const after=Math.min(mission.target,before+Math.floor(amount));missions[mission.id]=after;if(before<mission.target&&after>=mission.target)bonus+=mission.points;}
      this.database.prepare(`INSERT INTO pilot_seasons (pilot_id,season_id,points,mission_json,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(pilot_id,season_id) DO UPDATE SET points=MIN(100000000,pilot_seasons.points+excluded.points),mission_json=excluded.mission_json,updated_at=excluded.updated_at`).run(pilotId,season.seasonId,base+bonus,JSON.stringify(missions),now);
      const weekly=activeWeeklyEventAt(season,now);
      if(weekly?.activity===activity){const existing=this.database.prepare('SELECT progress FROM pilot_weekly_events WHERE pilot_id=? AND weekly_event_id=?').get(pilotId,weekly.weeklyEventId) as {progress:number}|undefined;const progress=Math.min(weekly.target,boundedInteger(existing?.progress,weekly.target)+Math.floor(amount));this.database.prepare(`INSERT INTO pilot_weekly_events (pilot_id,weekly_event_id,progress,completed_at) VALUES (?,?,?,?) ON CONFLICT(pilot_id,weekly_event_id) DO UPDATE SET progress=excluded.progress,completed_at=COALESCE(pilot_weekly_events.completed_at,excluded.completed_at)`).run(pilotId,weekly.weeklyEventId,progress,progress>=weekly.target?now:null);}
      this.database.exec('COMMIT');return {awarded:true,points:base+bonus,profile:this.toProfile(this.getRow(pilotId)!)};
    }catch(error){this.database.exec('ROLLBACK');throw error;}
  }

  claimSeasonReward(pilotId: string, cityId: CityId, rewardId: string, now = Date.now()): { ok: boolean; reason?: string; profile?: PlayerProfile } {
    const season = activeSeasonAt(now, cityId);
    if (!season) return { ok: false, reason: 'NO ACTIVE SEASON' };
    return this.wallet.transaction(wallet => {
      const row = this.getRow(pilotId);
      const reward = season.rewards.find(item => item.id === rewardId);
      const state = this.seasonProgress(pilotId, cityId, now)?.rewards.find(item => item.id === rewardId)?.state;
      if (!row || !reward || !state) return { ok: false, reason: 'REWARD UNAVAILABLE' };
      if (state === 'locked') return { ok: false, reason: 'EARN MORE SEASON POINTS', profile: this.toProfile(row) };
      if (state === 'claimed') return { ok: true, profile: this.toProfile(row) };
      if (reward.type === 'credits') {
        const result = wallet.credit({ pilotId, currency: 'CREDITS', amount: reward.amount!, reason: 'SEASON_REWARD',
          idempotencyKey: `season:${season.seasonId}:${rewardId}`, referenceId: rewardId, createdAt: now });
        if (!result.ok || !result.applied) return { ok: false, reason: 'CREDIT REWARD UNAVAILABLE', profile: this.toProfile(row) };
      } else if (reward.type === 'cosmetic' && reward.value && cosmeticCatalog.some(item => item.id === reward.value)) {
        this.database.prepare('INSERT OR IGNORE INTO pilot_cosmetics (pilot_id,cosmetic_id,acquired_at) VALUES (?,?,?)').run(pilotId, reward.value, now);
      } else return { ok: false, reason: 'REWARD UNAVAILABLE' };
      this.database.prepare('INSERT INTO pilot_season_claims (pilot_id,season_id,reward_id,claimed_at) VALUES (?,?,?,?)')
        .run(pilotId, season.seasonId, rewardId, now);
      return { ok: true, profile: this.toProfile(this.getRow(pilotId)!) };
    });
  }

  claimWeeklyEventReward(pilotId: string, cityId: CityId, weeklyEventId: string, now = Date.now()): { ok: boolean; reason?: string; profile?: PlayerProfile } {
    const season = activeSeasonAt(now, cityId);
    const weekly = activeWeeklyEventAt(season, now);
    if (!season || !weekly || weekly.weeklyEventId !== weeklyEventId) return { ok: false, reason: 'WEEKLY EVENT UNAVAILABLE' };
    return this.wallet.transaction(wallet => {
      const row = this.getRow(pilotId);
      if (!row) return { ok: false, reason: 'PROFILE NOT FOUND' };
      const state = this.database.prepare('SELECT progress,rewarded_at FROM pilot_weekly_events WHERE pilot_id=? AND weekly_event_id=?')
        .get(pilotId, weeklyEventId) as { progress: number; rewarded_at: number | null } | undefined;
      if (!state || state.progress < weekly.target) return { ok: false, reason: 'WEEKLY OBJECTIVE INCOMPLETE', profile: this.toProfile(row) };
      if (state.rewarded_at !== null) return { ok: true, profile: this.toProfile(row) };
      if (weekly.credits > 0) {
        const result = wallet.credit({ pilotId, currency: 'CREDITS', amount: weekly.credits, reason: 'WEEKLY_REWARD',
          idempotencyKey: `weekly-event:${weeklyEventId}`, referenceId: weeklyEventId, createdAt: now });
        if (!result.ok || !result.applied) return { ok: false, reason: 'CREDIT REWARD UNAVAILABLE', profile: this.toProfile(row) };
      }
      this.database.prepare('UPDATE pilot_weekly_events SET rewarded_at=? WHERE pilot_id=? AND weekly_event_id=?').run(now, pilotId, weeklyEventId);
      this.database.prepare('UPDATE pilot_seasons SET points=MIN(100000000,points+?),updated_at=? WHERE pilot_id=? AND season_id=?')
        .run(weekly.points, now, pilotId, season.seasonId);
      return { ok: true, profile: this.toProfile(this.getRow(pilotId)!) };
    });
  }

  pruneRewardReceipts(now = Date.now()): { deleted: number; at: number } {
    let deleted = 0;
    this.database.exec('BEGIN IMMEDIATE');
    try {
      const format = this.metadata('reward_receipt_format_version');
      if (format !== rewardReceiptFormatVersion) {
        // Old client IDs cannot be replayed. Server-issued receipts are durable.
        deleted += Number(this.database.prepare("DELETE FROM profile_reward_receipts WHERE reward_id NOT LIKE 'contract:%' AND reward_id NOT LIKE 'server:%'").run().changes);
        this.setMetadata('reward_receipt_format_version', rewardReceiptFormatVersion);
      }
      deleted += Number(this.database.prepare("DELETE FROM profile_reward_receipts WHERE reward_id NOT LIKE 'server:%' AND created_at < ?").run(now - rewardReceiptRetentionMs).changes);
      deleted += Number(this.database.prepare(`DELETE FROM profile_reward_receipts WHERE rowid IN (
        SELECT rowid FROM (
          SELECT rowid, ROW_NUMBER() OVER (PARTITION BY pilot_id ORDER BY created_at DESC, rowid DESC) AS receipt_rank
          FROM profile_reward_receipts WHERE reward_id NOT LIKE 'server:%'
        ) WHERE receipt_rank > ?
      )`).run(rewardReceiptPerPilotLimit).changes);
      deleted += Number(this.database.prepare(`DELETE FROM profile_reward_receipts WHERE rowid IN (
        SELECT rowid FROM profile_reward_receipts WHERE reward_id NOT LIKE 'server:%' ORDER BY created_at DESC, rowid DESC LIMIT -1 OFFSET ?
      )`).run(rewardReceiptGlobalLimit).changes);
      this.lastReceiptPruneAt = now;
      this.lastReceiptPruneCount = deleted;
      this.setMetadata('reward_receipt_last_prune_at', String(now));
      this.setMetadata('reward_receipt_last_prune_count', String(deleted));
      this.database.exec('COMMIT');
      return { deleted, at: now };
    } catch (error) {
      try { this.database.exec('ROLLBACK'); } catch { /* transaction already closed */ }
      throw error;
    }
  }

  rewardReceiptDiagnostics(): { rows: number; databaseBytes: number; lastPruneAt: number; lastPruneCount: number } {
    const row = this.database.prepare('SELECT COUNT(*) AS count FROM profile_reward_receipts').get() as { count: number };
    let databaseBytes = 0;
    try { databaseBytes = statSync(this.databasePath).size; } catch { /* database may not be materialized yet */ }
    return {
      rows: Number(row.count) || 0,
      databaseBytes,
      lastPruneAt: this.lastReceiptPruneAt || Number(this.metadata('reward_receipt_last_prune_at')) || 0,
      lastPruneCount: this.lastReceiptPruneCount || Number(this.metadata('reward_receipt_last_prune_count')) || 0,
    };
  }

  private metadata(key: string): string | undefined {
    return (this.database.prepare('SELECT value FROM profile_store_metadata WHERE key = ?').get(key) as { value?: string } | undefined)?.value;
  }

  private setMetadata(key: string, value: string): void {
    this.database.prepare(`INSERT INTO profile_store_metadata (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(key, value);
  }

  private compactRewardReceiptsOnce(token: string | undefined): void {
    const normalized = token?.trim();
    if (!normalized || normalized.length > 64 || this.metadata('reward_receipt_compaction_token') === normalized) return;
    this.database.exec('VACUUM');
    this.setMetadata('reward_receipt_compaction_token', normalized);
  }

  private normalizeActiveCosmetics(pilotId: string, ownedAircraft: readonly AircraftType[]): PlayerProfile['cosmetics'] {
    const insertOwned = this.flightStatement('INSERT OR IGNORE INTO pilot_cosmetics VALUES(?,?,?)');
    const now = Date.now();

    const activeIds = new Set(cosmeticCatalog.map(item => item.id));
    const ownedIds = new Set((this.flightStatement('SELECT cosmetic_id FROM pilot_cosmetics WHERE pilot_id=?').all(pilotId) as Array<{ cosmetic_id: string }>)
      .map(item => item.cosmetic_id).filter(id => activeIds.has(id)));
    if (!ownedIds.has(bluejayRoyalSkyId)) {
      insertOwned.run(pilotId, bluejayRoyalSkyId, now);
      ownedIds.add(bluejayRoyalSkyId);
    }
    if (ownedAircraft.includes('fighter') && !ownedIds.has(defaultFirehawkAppearanceId)) {
      insertOwned.run(pilotId, defaultFirehawkAppearanceId, now);
      ownedIds.add(defaultFirehawkAppearanceId);
    }
    // Hide unavailable equipment in the live profile, retaining historical
    // selections on disk until the owner deliberately picks a replacement.
    const equipped: Record<string, string> = {};
    const currentBySlot = new Map(this.flightStatement('SELECT category,cosmetic_id FROM pilot_equipped_cosmetics WHERE pilot_id=?')
      .all(pilotId).map(row => [String(row.category), String(row.cosmetic_id)]));
    const equip = this.flightStatement('INSERT OR IGNORE INTO pilot_equipped_cosmetics VALUES(?,?,?)');
    const legacyIncludedPaint: Partial<Record<AircraftType, string>> = {
      cargo: 'mammoth-sand',
    };
    for (const type of aircraftOrder) {
      const slot = `livery:${type}`;
      const current = currentBySlot.get(slot);
      const currentItem = cosmeticCatalog.find(item => item.id === current);
      const aircraftAvailable = type === 'trainer' || ownedAircraft.includes(type);
      if (aircraftAvailable && !cosmeticCatalog.some(item => item.aircraftRestriction === type && ownedIds.has(item.id))) {
        const included = legacyIncludedPaint[type];
        if (included) { insertOwned.run(pilotId, included, now); ownedIds.add(included); }
      }
      if (!aircraftAvailable) continue;
      if (currentItem?.aircraftRestriction === type && !isWithdrawnAppearance(currentItem.id) && ownedIds.has(currentItem.id)) {
        equipped[slot] = currentItem.id;
        continue;
      }
      const fallback = fallbackLiveryIds[type] ??
        cosmeticCatalog.find(item => item.aircraftRestriction === type && !isWithdrawnAppearance(item.id) && ownedIds.has(item.id))?.id;
      if (fallback && ownedIds.has(fallback)) {
        equipped[slot] = fallback;
        if (!current) equip.run(pilotId, slot, fallback);
      }
    }
    return { ownedIds: [...ownedIds].sort(), equipped };
  }

  getOrCreate(pilotId: string, pilotName: string): PlayerProfile {
    let row = this.getRow(pilotId);
    if (!row) {
      this.wallet.transaction((wallet) => {
        this.database.prepare('INSERT INTO player_profiles (pilot_id, pilot_name, credits, sky_tokens, economy_version) VALUES (?, ?, 0, 0, ?)')
          .run(pilotId, assignedPilotName(pilotName, pilotId), ECONOMY_VERSION);
        this.database.prepare("INSERT INTO pilot_tutorial_state (pilot_id, version, status, updated_at, required) VALUES (?, 'tutorial_v1', 'new', ?, 1)")
          .run(pilotId, Date.now());

      });
      row = this.getRow(pilotId)!;
    } else {
      const automaticName = /^Pilot(?:-\d{3})?$/i.test(row.pilot_name.trim());
      const assigned = automaticName ? assignedPilotName(row.pilot_name, pilotId) : row.pilot_name;
      if (automaticName && assigned !== row.pilot_name) {
        this.database.prepare('UPDATE player_profiles SET pilot_name = ? WHERE pilot_id = ?').run(assigned, pilotId);
        row = this.getRow(pilotId)!;
      }
    }
    if (this.localQaAircraftUnlocked && !this.localQaAircraftSeeded.has(pilotId)) {
      this.wallet.transaction(() => {
        const entitlements = new Set(parseEntitlements(row!.aircraft_entitlements));
        entitlements.add(aircraftEntitlement('fighter')!);
        this.database.prepare('UPDATE player_profiles SET owned_aircraft = ?, aircraft_entitlements = ? WHERE pilot_id = ?')
          .run(JSON.stringify(aircraftOrder), JSON.stringify([...entitlements]), pilotId);
        this.database.prepare(`INSERT OR IGNORE INTO aircraft_entitlement_sources (pilot_id,entitlement,source,granted_at) VALUES (?,?,?,?)`)
          .run(pilotId, aircraftEntitlement('fighter')!, 'local-qa', Date.now());
        const grantPaint = this.database.prepare('INSERT OR IGNORE INTO pilot_cosmetics (pilot_id,cosmetic_id,acquired_at) VALUES (?,?,?)');
        for (const cosmetic of cosmeticCatalog) {
          if (cosmetic.category === 'livery' && !cosmetic.retired) {
            grantPaint.run(pilotId, cosmetic.id, Date.now());
          }
        }
      });
      this.localQaAircraftSeeded.add(pilotId);
      row = this.getRow(pilotId)!;
    }
    return this.toProfile(row);
  }

  // Purchases, trial reservations and ownership must commit on the same connection.
  get purchaseDatabase(): DatabaseSync { return this.database; }

  purchaseTransaction<T>(operation: () => T): T {
    return this.wallet.transaction(operation);
  }

  walletBalances(pilotId: string): WalletBalances | undefined {
    return this.wallet.balances(pilotId);
  }

  // Prevent starting a sale that cannot fit. A delayed payment still has to
  // pass the atomic wallet limit when it actually settles.
  canStartTokenPurchase(pilotId: string, accountId: string, packId: string): boolean {
    const pack = skyTokenPack(packId);
    return Boolean(pack && this.database.prepare(`SELECT 1 FROM player_profiles p
      JOIN account_profile_links l ON l.pilot_id=p.pilot_id WHERE p.pilot_id=? AND l.account_id=?
      AND p.sky_tokens + MAX(0, ? - p.sky_token_deficit) <= ?`).get(pilotId, accountId, pack.tokens, SKY_TOKEN_CAP));
  }

  createSkyTokenPurchaseContext(pilotId: string, accountId: string, provider: 'apple' | 'google', packId: SkyTokenPackId):
    { contextId: string; storeAccountId: string; productId: string } | undefined {
    const pack = skyTokenPack(packId);
    if (!pack || !this.canStartTokenPurchase(pilotId, accountId, packId)) return undefined;
    const contextId = randomUUID();
    const storeAccountId = createHash('sha256').update(`airport-chaos:tokens:${contextId}`).digest('base64url');
    const now = Date.now();
    this.database.prepare(`INSERT INTO sky_token_purchase_contexts
      (context_id,store_account_id,pilot_id,account_id,provider,pack_id,created_at,expires_at)
      VALUES (?,?,?,?,?,?,?,?)`).run(contextId, storeAccountId, pilotId, accountId, provider, packId, now, now + 30 * 60_000);
    return { contextId, storeAccountId, productId: provider === 'apple' ? pack.appleProductId : pack.googleProductId };
  }

  recordVerifiedSkyTokenPurchase(input: {
    pilotId: string; accountId: string; provider: 'stripe' | 'apple' | 'google'; transactionId: string;
    packId: SkyTokenPackId; productId: string; paymentIntentId?: string; amountCents?: number; currency?: string;
    environment: string; purchasedAt?: number; contextId?: string; accountBinding?: string; initialRefundedQuantity?: number;
  }): { applied: boolean; profile: PlayerProfile; reference: string } {
    const pack = skyTokenPack(input.packId);
    if (!pack || !/^[A-Za-z0-9._:-]{8,512}$/.test(input.transactionId) || !input.accountId ||
        (input.provider === 'apple' && input.productId !== pack.appleProductId) ||
        (input.provider === 'google' && input.productId !== pack.googleProductId) ||
        !Number.isSafeInteger(input.initialRefundedQuantity ?? 0) || (input.initialRefundedQuantity ?? 0) < 0 ||
        (input.initialRefundedQuantity ?? 0) > pack.tokens ||
        (input.provider === 'google' && input.initialRefundedQuantity)) throw new Error('INVALID_TOKEN_PURCHASE');
    return this.wallet.transaction((wallet) => {
      const existing = this.database.prepare('SELECT pilot_id,account_id,pack_id,status,environment FROM sky_token_purchases WHERE provider=? AND provider_transaction_id=?')
        .get(input.provider, input.transactionId) as { pilot_id: string; account_id: string; pack_id: string; status: string; environment: string } | undefined;
      if (existing) {
        if (existing.pilot_id !== input.pilotId || existing.account_id !== input.accountId ||
            existing.pack_id !== input.packId || existing.environment !== input.environment) throw new Error('TOKEN_PURCHASE_ACCOUNT_MISMATCH');
        if (existing.status === 'refunded' && input.provider !== 'stripe') throw new Error('TOKEN_PURCHASE_REFUNDED');
        return { applied: false, profile: this.toProfile(this.getRow(input.pilotId)!), reference: input.transactionId.slice(-12) };
      }
      const row = this.getRow(input.pilotId);
      if (!row) throw new Error('PROFILE_NOT_FOUND');
      if (!this.database.prepare('SELECT 1 FROM account_profile_links WHERE pilot_id=? AND account_id=?').get(input.pilotId, input.accountId))
        throw new Error('TOKEN_PURCHASE_ACCOUNT_MISMATCH');
      if (input.provider === 'stripe') {
        if (!input.paymentIntentId || input.amountCents !== pack.usdCents || input.currency !== 'usd' ||
            (input.environment !== 'test' && input.environment !== 'live')) throw new Error('INVALID_TOKEN_PAYMENT');
        if (this.skyTokenPurchaseForPaymentIntent(input.paymentIntentId)) throw new Error('TOKEN_PAYMENT_REUSED');
      } else {
        if (this.database.prepare('SELECT 1 FROM sky_token_revocations WHERE provider=? AND provider_transaction_id=?')
          .get(input.provider, input.transactionId)) throw new Error('TOKEN_PURCHASE_REVOKED');
        const context = this.database.prepare(`SELECT context_id,store_account_id,pilot_id,account_id,provider,pack_id,created_at,expires_at,consumed_at
          FROM sky_token_purchase_contexts WHERE ${input.provider === 'apple' ? 'context_id' : 'store_account_id'}=?`)
          .get(input.accountBinding ?? '') as
          { context_id: string; store_account_id: string; pilot_id: string; account_id: string; provider: string; pack_id: string; created_at: number; expires_at: number; consumed_at: number | null } | undefined;
        if (!context || context.consumed_at !== null || (input.contextId && context.context_id !== input.contextId) ||
            (input.purchasedAt !== undefined && input.purchasedAt < context.created_at - 60_000) ||
            context.pilot_id !== input.pilotId ||
            context.account_id !== input.accountId || context.provider !== input.provider || context.pack_id !== input.packId ||
            input.accountBinding !== (input.provider === 'apple' ? context.context_id : context.store_account_id)) throw new Error('TOKEN_PURCHASE_CONTEXT_INVALID');
        input.contextId = context.context_id;
      }
      const deficit = (this.database.prepare('SELECT sky_token_deficit FROM player_profiles WHERE pilot_id=?').get(input.pilotId) as { sky_token_deficit: number }).sky_token_deficit;
      const refunded = input.initialRefundedQuantity ?? 0;
      const netTokens = pack.tokens - refunded;
      const settled = Math.min(deficit, netTokens);
      const granted = netTokens - settled;
      let transactionId: string | null = null;
      if (granted > 0) {
        const before = wallet.balances(input.pilotId)?.skyTokens;
        const purchaseKey = createHash('sha256').update(`${input.provider}:${input.transactionId}`).digest('hex');
        const credit = wallet.credit({ pilotId: input.pilotId, currency: 'SKY_TOKENS', amount: granted, reason: 'SKY_TOKEN_PURCHASE',
          idempotencyKey: `token:${purchaseKey}`, referenceId: input.transactionId.slice(0, 160),
          context: { packId: input.packId, provider: input.provider, deficitSettled: settled } });
        if (!credit.ok || !credit.applied || !credit.transactionId || before === undefined || credit.balance !== before + granted)
          throw new Error('TOKEN_WALLET_GRANT_FAILED');
        transactionId = credit.transactionId;
      }
      if (settled) this.database.prepare('UPDATE player_profiles SET sky_token_deficit=sky_token_deficit-? WHERE pilot_id=?').run(settled, input.pilotId);
      this.database.prepare(`INSERT INTO sky_token_purchases
        (provider,provider_transaction_id,pilot_id,account_id,pack_id,payment_intent_id,product_id,quantity,amount_cents,currency,environment,wallet_transaction_id,purchased_at,updated_at,refunded_quantity,status)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(input.provider, input.transactionId, input.pilotId, input.accountId, input.packId, input.paymentIntentId ?? null,
          input.productId, pack.tokens, input.amountCents ?? null, input.currency ?? null, input.environment,
          transactionId, input.purchasedAt ?? Date.now(), Date.now(), refunded,
          refunded === pack.tokens ? 'refunded' : refunded > 0 ? 'partially_refunded' : 'paid');
      if (input.provider !== 'stripe') this.database.prepare('UPDATE sky_token_purchase_contexts SET consumed_at=? WHERE context_id=? AND consumed_at IS NULL')
        .run(Date.now(), input.contextId!);
      return { applied: true, profile: this.toProfile(this.getRow(input.pilotId)!), reference: input.transactionId.slice(-12) };
    });
  }

  refundVerifiedSkyTokenPurchase(provider: 'stripe' | 'apple' | 'google', transactionId: string, refundedQuantity: number, appleAdjustmentAt?: number): { applied: boolean; profile?: PlayerProfile; delta?: number } {
    return this.wallet.transaction((wallet) => {
      const purchase = this.database.prepare('SELECT pilot_id,quantity,refunded_quantity FROM sky_token_purchases WHERE provider=? AND provider_transaction_id=?')
        .get(provider, transactionId) as { pilot_id: string; quantity: number; refunded_quantity: number } | undefined;
      if (!purchase) {
        if (provider !== 'stripe' && /^[A-Za-z0-9._:-]{8,512}$/.test(transactionId))
          this.database.prepare('INSERT OR IGNORE INTO sky_token_revocations(provider,provider_transaction_id,recorded_at) VALUES (?,?,?)')
            .run(provider, transactionId, Date.now());
        return { applied: false };
      }
      if (!Number.isSafeInteger(refundedQuantity) || refundedQuantity < 0 || refundedQuantity > purchase.quantity) return { applied: false };
      if (refundedQuantity <= purchase.refunded_quantity) return { applied: false, profile: this.toProfile(this.getRow(purchase.pilot_id)!) };
      const delta = refundedQuantity - purchase.refunded_quantity;
      const balance = wallet.balances(purchase.pilot_id)?.skyTokens ?? 0;
      const removed = Math.min(balance, delta);
      if (removed > 0) {
        const adjustment = provider === 'apple' && appleAdjustmentAt ? `:${appleAdjustmentAt}` : '';
        const refundKey = createHash('sha256').update(`${provider}:${transactionId}:${refundedQuantity}${adjustment}`).digest('hex');
        const debit = wallet.debit({ pilotId: purchase.pilot_id, currency: 'SKY_TOKENS', amount: removed, reason: 'SKY_TOKEN_REFUND',
          idempotencyKey: `refund:${refundKey}`, referenceId: transactionId.slice(0, 160) });
        if (!debit.ok || !debit.applied) throw new Error('TOKEN_REFUND_WALLET_FAILED');
      }
      if (delta > removed) this.database.prepare('UPDATE player_profiles SET sky_token_deficit=sky_token_deficit+? WHERE pilot_id=?').run(delta - removed, purchase.pilot_id);
      this.database.prepare(`UPDATE sky_token_purchases SET refunded_quantity=?,status=?,updated_at=? WHERE provider=? AND provider_transaction_id=?`)
        .run(refundedQuantity, refundedQuantity === purchase.quantity ? 'refunded' : 'partially_refunded', Date.now(), provider, transactionId);
      return { applied: true, profile: this.toProfile(this.getRow(purchase.pilot_id)!), delta };
    });
  }

  // A signed Apple REFUND_REVERSED reactivates only the already reversed
  // amount. Retired debt must be settled before any Tokens become spendable.
  reverseAppleTokenRefund(transactionId: string, signedAt: number): string | undefined {
    return this.wallet.transaction(wallet => {
      const receipt = this.database.prepare(`SELECT pilot_id,refunded_quantity,sky_token_deficit FROM sky_token_purchases
        JOIN player_profiles USING (pilot_id) WHERE provider='apple' AND provider_transaction_id=?`)
        .get(transactionId) as { pilot_id: string; refunded_quantity: number; sky_token_deficit: number } | undefined;
      if (!receipt?.refunded_quantity) return;
      const settled = Math.min(receipt.refunded_quantity, receipt.sky_token_deficit);
      const amount = receipt.refunded_quantity - settled;
      if (amount > 0) {
        const key = createHash('sha256').update(`apple:${transactionId}:${signedAt}`).digest('hex');
        const grant = wallet.credit({ pilotId: receipt.pilot_id, currency: 'SKY_TOKENS', amount, reason: 'SKY_TOKEN_PURCHASE',
          idempotencyKey: `reversal:${key}`, referenceId: transactionId, context: { provider: 'apple', refundReversed: true, deficitSettled: settled } });
        if (!grant.ok || !grant.applied || grant.committedAmount !== amount) throw new Error('APPLE_REFUND_REVERSAL_FAILED');
      }
      if (settled) this.database.prepare('UPDATE player_profiles SET sky_token_deficit=sky_token_deficit-? WHERE pilot_id=?')
        .run(settled, receipt.pilot_id);
      this.database.prepare(`UPDATE sky_token_purchases SET refunded_quantity=0,status='paid',updated_at=?
        WHERE provider='apple' AND provider_transaction_id=?`).run(Date.now(), transactionId);
      return receipt.pilot_id;
    });
  }

  skyTokenPurchaseForPaymentIntent(paymentIntentId: string) {
    const rows = this.database.prepare(`SELECT provider_transaction_id AS transactionId,quantity,amount_cents AS amountCents,
        pilot_id AS pilotId,account_id AS accountId,pack_id AS packId,environment
      FROM sky_token_purchases WHERE provider='stripe' AND payment_intent_id=? LIMIT 2`).all(paymentIntentId) as Array<{
        transactionId: string; quantity: number; amountCents: number | null; pilotId: string; accountId: string; packId: string; environment: string;
      }>;
    if (rows.length > 1) throw new Error('TOKEN_PAYMENT_AMBIGUOUS');
    return rows[0];
  }

  skyTokenPurchaseQuantity(provider: 'apple' | 'google', transactionId: string): number | undefined {
    const row = this.database.prepare('SELECT quantity FROM sky_token_purchases WHERE provider=? AND provider_transaction_id=?')
      .get(provider, transactionId) as { quantity: number } | undefined;
    return row?.quantity;
  }

  skyTokenPurchaseStatus(pilotId: string, transactionId: string): 'paid' | 'partially_refunded' | 'refunded' | 'pending' {
    const row = this.database.prepare(`SELECT status FROM sky_token_purchases WHERE pilot_id=? AND provider='stripe' AND provider_transaction_id=?`)
      .get(pilotId, transactionId) as { status: 'paid' | 'partially_refunded' | 'refunded' } | undefined;
    return row?.status ?? 'pending';
  }

  purchaseAircraftWithSkyTokens(pilotId: string, requestedAircraft: unknown): { ok: boolean; reason?: string; profile?: PlayerProfile } {
    if (typeof requestedAircraft !== 'string') return { ok: false, reason: 'UNKNOWN AIRCRAFT' };
    if (!aircraftDisplayOrder.includes(requestedAircraft as AircraftType)) return { ok: false, reason: 'AIRCRAFT UNAVAILABLE' };
    if (requestedAircraft === 'privateJet') return { ok: false, reason: 'CHOOSE AN APPEARANCE FIRST' };
    const price = aircraftSkyTokenPrice(requestedAircraft);
    if (!price) return { ok: false, reason: 'NOT AVAILABLE FOR SKY TOKENS' };
    return this.wallet.transaction((wallet) => {
      const row = this.getRow(pilotId);
      if (!row) return { ok: false, reason: 'PROFILE NOT FOUND' };
      const entitlements = parseEntitlements(row.aircraft_entitlements);
      const owned = parseOwnedAircraft(row.owned_aircraft, entitlements);
      if (owned.includes(requestedAircraft as AircraftType)) return { ok: false, reason: 'AIRCRAFT ALREADY OWNED', profile: this.toProfile(row) };
      const deficit = (this.database.prepare('SELECT sky_token_deficit FROM player_profiles WHERE pilot_id=?').get(pilotId) as { sky_token_deficit: number }).sky_token_deficit;
      if (deficit > 0) return { ok: false, reason: 'REFUNDED SKY TOKENS MUST BE REPLACED FIRST', profile: this.toProfile(row) };
      const debit = wallet.debit({ pilotId, currency: 'SKY_TOKENS', amount: price, reason: 'SKY_TOKEN_SPEND', idempotencyKey: `aircraft:${requestedAircraft}`,
        referenceId: `aircraft:${requestedAircraft}`, context: { aircraft: requestedAircraft } });
      if (!debit.ok || !debit.applied || debit.duplicate) return { ok: false, reason: 'AIRCRAFT PURCHASE NOT APPLIED', profile: this.toProfile(row) };
      if (requestedAircraft === 'fighter') {
        const entitlement = aircraftEntitlement('fighter')!;
        this.database.prepare('INSERT OR IGNORE INTO aircraft_entitlement_sources(pilot_id,entitlement,source,granted_at) VALUES (?,?,?,?)')
          .run(pilotId, entitlement, 'sky_tokens', Date.now());
        this.database.prepare('UPDATE player_profiles SET aircraft_entitlements=? WHERE pilot_id=?')
          .run(JSON.stringify([...new Set([...entitlements, entitlement])]), pilotId);
        this.database.prepare('INSERT OR IGNORE INTO pilot_cosmetics VALUES(?,?,?)').run(pilotId, defaultFirehawkAppearanceId, Date.now());
        this.database.prepare(`INSERT INTO pilot_equipped_cosmetics VALUES(?,?,?)
          ON CONFLICT(pilot_id,category) DO UPDATE SET cosmetic_id=excluded.cosmetic_id`)
          .run(pilotId, 'livery:fighter', defaultFirehawkAppearanceId);
      } else {
        owned.push(requestedAircraft as AircraftType);
        this.database.prepare('UPDATE player_profiles SET owned_aircraft=? WHERE pilot_id=?')
          .run(JSON.stringify(aircraftOrder.filter(type => owned.includes(type))), pilotId);
      }
      return { ok: true, profile: this.toProfile(this.getRow(pilotId)!) };
    });
  }

  createFreshGuest(pilotId: string): PlayerProfile {
    if (this.hasProfile(pilotId)) throw new Error('Guest identifier already in use');
    this.getOrCreate(pilotId, 'Pilot');
    this.database.prepare('UPDATE player_profiles SET legacy_imported = 1 WHERE pilot_id = ?').run(pilotId);
    return this.toProfile(this.getRow(pilotId)!);
  }

  purchaseCosmetic(pilotId: string, cosmeticId: string, currency: unknown = 'CREDITS', now = Date.now()): { ok: boolean; purchased?: boolean; firehawkTokensSpent?: number; reason?: string; profile?: PlayerProfile } {
    return this.wallet.transaction((wallet) => {
      const row = this.getRow(pilotId); const item = cosmeticCatalog.find(entry => entry.id === cosmeticId);
      if (!row || !item || !aircraftDisplayOrder.includes(item.aircraftRestriction as AircraftType) || isWithdrawnAppearance(item.id)) return { ok: false, reason: 'COSMETIC UNAVAILABLE' };
      if (currency !== 'CREDITS' && currency !== 'SKY_TOKENS') return { ok: false, reason: 'CURRENCY UNAVAILABLE' };
      const ownedAircraft = parseOwnedAircraft(row.owned_aircraft, parseEntitlements(row.aircraft_entitlements));
      const ownsAircraft = ownedAircraft.includes(item.aircraftRestriction as AircraftType);
      const ownsPaint = !!this.database.prepare('SELECT 1 FROM pilot_cosmetics WHERE pilot_id=? AND cosmetic_id=?').get(pilotId, cosmeticId);
      if (ownsAircraft && (ownsPaint || item.id === defaultFirehawkAppearanceId))
        return { ok: false, reason: 'ALREADY OWNED', profile: this.toProfile(row) };
      if (item.retired || item.unlockType !== 'credits' && item.unlockType !== 'tokens') return { ok: false, reason: 'COSMETIC NOT PURCHASABLE' };
      if (!ownsAircraft && item.aircraftRestriction === 'trainer')
        return { ok: false, reason: 'OWN AIRCRAFT FIRST', profile: this.toProfile(row) };
      const price = cosmeticUnlockPrice(item, currency);
      if (price === undefined) return { ok: false, reason: 'CURRENCY NOT SUPPORTED FOR PAINT', profile: this.toProfile(row) };
      {
        if (currency === 'SKY_TOKENS') {
          const deficit = (this.database.prepare('SELECT sky_token_deficit FROM player_profiles WHERE pilot_id=?').get(pilotId) as { sky_token_deficit: number }).sky_token_deficit;
          if (deficit > 0) return { ok: false, reason: 'REFUNDED SKY TOKENS MUST BE REPLACED FIRST' };
        }
        const debit = wallet.debit({
          pilotId, currency, amount: price, reason: currency === 'CREDITS' ? 'COSMETIC_PURCHASE' : 'SKY_TOKEN_SPEND',
          idempotencyKey: `cosmetic:${cosmeticId}`, referenceId: `cosmetic:${cosmeticId}`,
          context: { cosmeticId, aircraft: item.aircraftRestriction }, createdAt: now,
        });
        if (!debit.ok || !debit.applied || debit.duplicate) return { ok: false, reason: debit.code === 'INSUFFICIENT_FUNDS' ? `NEED ${Math.max(0, price - (currency === 'CREDITS' ? row.credits : row.sky_tokens)).toLocaleString()} MORE ${currency === 'CREDITS' ? 'CREDITS' : 'SKY TOKENS'}` : 'PAINT PURCHASE NOT APPLIED' };
      }
      if (!ownsAircraft) {
        if (item.aircraftRestriction === 'fighter') {
          const entitlement = aircraftEntitlement('fighter')!;
          this.database.prepare('INSERT OR IGNORE INTO aircraft_entitlement_sources(pilot_id,entitlement,source,granted_at) VALUES (?,?,?,?)')
            .run(pilotId, entitlement, 'sky_tokens', now);
          this.database.prepare('UPDATE player_profiles SET aircraft_entitlements=? WHERE pilot_id=?')
            .run(JSON.stringify([...new Set([...parseEntitlements(row.aircraft_entitlements), entitlement])]), pilotId);
        } else {
          ownedAircraft.push(item.aircraftRestriction as AircraftType);
          this.database.prepare('UPDATE player_profiles SET owned_aircraft=? WHERE pilot_id=?')
            .run(JSON.stringify(aircraftOrder.filter(type => ownedAircraft.includes(type))), pilotId);
        }
      }
      this.database.prepare('INSERT OR IGNORE INTO pilot_cosmetics VALUES(?,?,?)').run(pilotId, cosmeticId, now);
      if (!isStandaloneBluejayPaint(item.id)) {
        this.database.prepare(`INSERT INTO pilot_equipped_cosmetics VALUES(?,?,?)
          ON CONFLICT(pilot_id,category) DO UPDATE SET cosmetic_id=excluded.cosmetic_id`)
          .run(pilotId, `livery:${item.aircraftRestriction}`, cosmeticId);
      }
      // Only a committed bundle that grants permanent ownership is an aircraft sale.
      return { ok: true, purchased: true, profile: this.toProfile(this.getRow(pilotId)!),
        ...(!ownsAircraft && item.aircraftRestriction === 'fighter' && currency === 'SKY_TOKENS' ? { firehawkTokensSpent: price } : {}) };
    });
  }

  equipCosmetic(pilotId: string, cosmeticId: string): { ok: boolean; reason?: string; profile?: PlayerProfile } {
    return this.wallet.transaction(() => {
      const row = this.getRow(pilotId);
      const item = cosmeticCatalog.find(entry => entry.id === cosmeticId);
      if (!row || !item || !aircraftDisplayOrder.includes(item.aircraftRestriction as AircraftType) || isWithdrawnAppearance(item.id) ||
          !this.database.prepare('SELECT 1 FROM pilot_cosmetics WHERE pilot_id=? AND cosmetic_id=?').get(pilotId, cosmeticId))
        return { ok: false, reason: 'COSMETIC NOT OWNED' };
      if (!parseOwnedAircraft(row.owned_aircraft, parseEntitlements(row.aircraft_entitlements)).includes(item.aircraftRestriction as AircraftType))
        return { ok: false, reason: 'OWN AIRCRAFT FIRST' };
      const slot = `livery:${item.aircraftRestriction}`;
      this.database.prepare(`INSERT INTO pilot_equipped_cosmetics VALUES(?,?,?) ON CONFLICT(pilot_id,category) DO UPDATE SET cosmetic_id=excluded.cosmetic_id`).run(pilotId, slot, cosmeticId);
      return { ok: true, profile: this.toProfile(row) };
    });
  }

  equipProfileCosmetic(pilotId: string, category: 'premium_badge' | 'avatar_frame', cosmeticId: string | null): { ok: boolean; profile?: PlayerProfile } {
    const row = this.getRow(pilotId);
    if (!row || category !== 'premium_badge' && category !== 'avatar_frame') return { ok: false };
    if (cosmeticId === null || category === 'avatar_frame' && cosmeticId === defaultAvatarFrameId) {
      this.database.prepare('DELETE FROM pilot_profile_cosmetic_equipment WHERE pilot_id=? AND category=?').run(pilotId, category);
      return { ok: true, profile: this.toProfile(row) };
    }
    const known = category === 'premium_badge' ? premiumBadgeIds : premiumFrameIds;
    if (!known.includes(cosmeticId) || !this.database.prepare('SELECT 1 FROM pilot_profile_cosmetic_ownership WHERE pilot_id=? AND category=? AND cosmetic_id=?')
      .get(pilotId, category, cosmeticId)) return { ok: false };
    this.database.prepare(`INSERT INTO pilot_profile_cosmetic_equipment(pilot_id,category,cosmetic_id) VALUES(?,?,?)
      ON CONFLICT(pilot_id,category) DO UPDATE SET cosmetic_id=excluded.cosmetic_id`).run(pilotId, category, cosmeticId);
    return { ok: true, profile: this.toProfile(row) };
  }

  dailyRewardState(pilotId: string, now = Date.now()): DailyRewardState | undefined {
    const profile = this.getRow(pilotId); if (!profile) return undefined;
    this.ensurePilotProgression(profile);
    return this.dailyRewardForProfile(pilotId, now);
  }

  private dailyRewardForProfile(pilotId: string, now: number): DailyRewardState {
    const read = this.flightStatement('SELECT next_day,claim_count,last_claimed_at FROM pilot_daily_rewards WHERE pilot_id=?');
    let row = read.get(pilotId);
    if (!row) {
      const legacy = this.database.prepare('SELECT cycle_day,last_claim_day FROM pilot_progression WHERE pilot_id=?').get(pilotId) as { cycle_day?: number; last_claim_day?: string } | undefined;
      const legacyDay = boundedInteger(legacy?.cycle_day, 7);
      const legacyClaimedAt = legacy?.last_claim_day ? Date.parse(`${legacy.last_claim_day}T00:00:00.000Z`) : Number.NaN;
      this.database.prepare(`INSERT OR IGNORE INTO pilot_daily_rewards(pilot_id,next_day,claim_count,last_claimed_at,updated_at)
        VALUES(?,?,?,?,?)`).run(
          pilotId,
          legacyDay > 0 ? legacyDay % dailyRewardCredits.length + 1 : 1,
          legacyDay,
          Number.isFinite(legacyClaimedAt) ? legacyClaimedAt : null,
          now,
        );
      row = read.get(pilotId);
      if (!row) throw Error('Daily reward initialization failed');
    }
    const reward = row as { next_day: number; claim_count: number; last_claimed_at?: number };
    const nextDay = Math.max(1, Math.min(dailyRewardCredits.length, Math.floor(reward.next_day)));
    const lastClaimedAt = Number.isSafeInteger(reward.last_claimed_at) ? reward.last_claimed_at : undefined;
    const nextEligibleAt = lastClaimedAt === undefined ? 0 : lastClaimedAt + DAILY_REWARD_COOLDOWN_MS;
    return {
      schedule: [...dailyRewardCredits],
      nextDay,
      nextAmount: dailyRewardForDay(nextDay)!,
      claimable: lastClaimedAt === undefined || now >= nextEligibleAt,
      claimedDays: nextDay === 1 ? [] : Array.from({ length: nextDay - 1 }, (_, index) => index + 1),
      claimCount: boundedInteger(reward.claim_count, Number.MAX_SAFE_INTEGER),
      lastClaimedAt,
      nextEligibleAt,
    };
  }

  claimDailyReward(pilotId: string, now = Date.now()): { profile: PlayerProfile; credits: number; day: number; claimed: boolean; state: DailyRewardState } | undefined {
    if (!Number.isSafeInteger(now) || now < 0 || !this.getRow(pilotId)) return undefined;
    return this.wallet.transaction((wallet) => {
      const before = this.dailyRewardState(pilotId, now)!;
      if (!before.claimable) return { profile: this.toProfile(this.getRow(pilotId)!), credits: 0, day: before.nextDay, claimed: false, state: before };
      const day = before.nextDay;
      const credits = dailyRewardForDay(day)!;
      const claimNumber = before.claimCount + 1;
      const walletResult = wallet.credit({
        pilotId,
        currency: 'CREDITS',
        amount: credits,
        reason: 'DAILY_REWARD',
        idempotencyKey: `daily-reward:${claimNumber}`,
        referenceId: `daily-reward:${claimNumber}`,
        context: { rewardDay: day },
        createdAt: now,
      });
      if (walletResult.code === 'BALANCE_LIMIT')
        return { profile: this.toProfile(this.getRow(pilotId)!), credits: 0, day, claimed: false, state: before };
      if (!walletResult.ok || !walletResult.applied || walletResult.duplicate || !walletResult.transactionId)
        throw new Error('Daily reward wallet credit failed');
      const nextDay = day % dailyRewardCredits.length + 1;
      const advanced = this.database.prepare(`UPDATE pilot_daily_rewards SET next_day=?,claim_count=?,last_claimed_at=?,updated_at=?
        WHERE pilot_id=? AND claim_count=?`).run(nextDay, claimNumber, now, now, pilotId, before.claimCount);
      if (advanced.changes !== 1) throw new Error('Daily reward claim was not serialized');
      this.database.prepare(`INSERT INTO pilot_daily_reward_claims
        (pilot_id,claim_number,reward_day,credits,claimed_at,wallet_transaction_id) VALUES(?,?,?,?,?,?)`)
        .run(pilotId, claimNumber, day, credits, now, walletResult.transactionId);
      const state = this.dailyRewardState(pilotId, now)!;
      return { profile: this.toProfile(this.getRow(pilotId)!), credits, day, claimed: true, state };
    });
  }

  awardVerifiedXp(input: XpAward): { profile: PlayerProfile; result: XpAwardResult } | undefined {
    const row = this.getRow(input.pilotId);
    if (!row) return undefined;
    this.ensurePilotProgression(row);
    const result = this.xpLedger.award(input);
    return { profile: this.toProfile(this.getRow(input.pilotId)!), result };
  }

  xpDailyTotal(pilotId: string, now = Date.now()): number {
    return (this.database.prepare('SELECT COALESCE(SUM(amount),0) AS total FROM pilot_xp_ledger WHERE pilot_id=? AND day_id=?')
      .get(pilotId, utcDayId(now)) as { total: number }).total;
  }

  awardScore(pilotId: string, amount: number): PlayerProfile | undefined {
    if (!Number.isFinite(amount) || amount <= 0 || !this.getRow(pilotId)) return undefined;
    this.database.prepare('UPDATE player_profiles SET score=MIN(100000000,score+?) WHERE pilot_id=?').run(Math.floor(amount), pilotId);
    return this.toProfile(this.getRow(pilotId)!);
  }

  updatePersonalRecord(pilotId: string, type: string, value: number, cityId?: CityId, now = Date.now()): boolean {
    if (!/^[a-z][a-z0-9_]{2,40}$/.test(type) || !Number.isFinite(value) || value < 0) return false;
    const result = this.database.prepare(`INSERT INTO pilot_records(pilot_id,record_type,value,city_id,achieved_at) VALUES(?,?,?,?,?)
      ON CONFLICT(pilot_id,record_type) DO UPDATE SET value=excluded.value,city_id=excluded.city_id,achieved_at=excluded.achieved_at WHERE excluded.value>pilot_records.value`).run(pilotId, type, value, cityId ?? null, now);
    return result.changes > 0;
  }

  referralCode(pilotId: string): string {
    const existing = this.database.prepare('SELECT referral_code FROM pilot_referral_codes WHERE pilot_id=?').get(pilotId) as { referral_code?: string } | undefined;
    if (existing?.referral_code) return existing.referral_code;
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const entropy = randomBytes(10);
      const compact = Array.from(entropy, value => alphabet[value % alphabet.length]).join('');
      const code = `${compact.slice(0, 5)}-${compact.slice(5)}`;
      try {
        this.database.prepare('INSERT INTO pilot_referral_codes(pilot_id,referral_code) VALUES(?,?)').run(pilotId, code);
        return code;
      } catch (error) {
        if (!String(error).includes('UNIQUE constraint failed')) throw error;
        const concurrent = this.database.prepare('SELECT referral_code FROM pilot_referral_codes WHERE pilot_id=?').get(pilotId) as { referral_code?: string } | undefined;
        if (concurrent?.referral_code) return concurrent.referral_code;
      }
    }
    throw new Error('Unable to allocate a referral code');
  }

  validReferralCode(code: unknown): boolean {
    if (typeof code !== 'string' || !/^(?:[A-Z0-9]{4}-[A-Z0-9]{4}|[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5})$/i.test(code)) return false;
    return Boolean(this.database.prepare(`SELECT 1 FROM pilot_referral_codes AS codes
      JOIN account_profile_links AS links ON links.pilot_id=codes.pilot_id WHERE codes.referral_code=?`)
      .get(code.toUpperCase()));
  }

  hasPendingReferral(pilotId: string): boolean {
    return Boolean(this.database.prepare("SELECT 1 FROM pilot_referrals WHERE referred_pilot_id=? AND status='pending' AND attribution_version=1").get(pilotId));
  }

  qualifyReferral(pilotId: string, now = Date.now()): { rewarded: boolean; inviterRewarded: boolean; inviterId?: string; profile?: PlayerProfile } {
    const row = this.database.prepare('SELECT referrer_pilot_id,status FROM pilot_referrals WHERE referred_pilot_id=? AND attribution_version=1').get(pilotId) as { referrer_pilot_id: string; status: string } | undefined;
    if (!row || row.status === 'rewarded') return { rewarded: false, inviterRewarded: false };
    return this.wallet.transaction((wallet) => {
      const current = this.database.prepare('SELECT referrer_pilot_id,status FROM pilot_referrals WHERE referred_pilot_id=? AND attribution_version=1').get(pilotId) as { referrer_pilot_id: string; status: string } | undefined;
      if (!current || current.status !== 'pending' || current.referrer_pilot_id === pilotId ||
          !this.database.prepare(`SELECT 1 FROM account_profile_links a JOIN account_profile_links b
            ON a.account_id <> b.account_id WHERE a.pilot_id=? AND b.pilot_id=?`).get(pilotId, current.referrer_pilot_id))
        return { rewarded: false, inviterRewarded: false };
      const recent = this.database.prepare('SELECT COUNT(*) AS count FROM pilot_referrals WHERE referrer_pilot_id=? AND inviter_rewarded_at>?')
        .get(current.referrer_pilot_id, now - 30 * 86_400_000) as { count: number };
      const referredBefore = wallet.balances(pilotId)?.credits;
      const referredCredit = wallet.credit({
        pilotId, currency:'CREDITS', amount:500, reason:'REFERRAL_NEW_PLAYER',
        idempotencyKey:`referral:new:${pilotId}`, referenceId:pilotId, context:{ referrerPilotId: current.referrer_pilot_id }, createdAt:now,
      });
      if (!referredCredit.ok || referredCredit.duplicate || !referredCredit.transactionId || referredCredit.balance !== (referredBefore ?? -1) + 500) {
        throw new Error('Referred-player wallet credit failed');
      }
      const inviterRewarded = recent.count < 10;
      const inviterBefore = inviterRewarded ? wallet.balances(current.referrer_pilot_id)?.credits : undefined;
      const inviterCredit = inviterRewarded ? wallet.credit({
        pilotId:current.referrer_pilot_id, currency:'CREDITS', amount:750, reason:'REFERRAL_INVITER',
        idempotencyKey:`referral:inviter:${pilotId}`, referenceId:pilotId, context:{ referredPilotId: pilotId }, createdAt:now,
      }) : undefined;
      if (inviterRewarded && (!inviterCredit?.ok || inviterCredit.duplicate || !inviterCredit.transactionId || inviterCredit.balance !== (inviterBefore ?? -1) + 750)) {
        throw new Error('Referral inviter wallet credit failed');
      }
      const changed = this.database.prepare(`UPDATE pilot_referrals SET status='rewarded',qualified_at=?,rewarded_at=?,inviter_rewarded_at=?,
        inviter_wallet_transaction_id=?,referred_wallet_transaction_id=? WHERE referred_pilot_id=? AND status!='rewarded'`)
        .run(now, now, inviterRewarded ? now : null, inviterCredit?.transactionId ?? null, referredCredit.transactionId, pilotId).changes;
      if (!changed) throw new Error('Referral qualification was not serialized');
      return { rewarded: true, inviterRewarded, inviterId: current.referrer_pilot_id, profile: this.toProfile(this.getRow(pilotId)!) };
    });
  }

  awardPvpWin(challengeId: string, winnerId: string, opponentId: string, credits: number, now = Date.now()): { rewarded: boolean; profile?: PlayerProfile } {
    if (!/^[a-f0-9-]{36}$/i.test(challengeId) || winnerId === opponentId) return { rewarded: false };
    return this.wallet.transaction((wallet) => {
      const pairSince = this.database.prepare('SELECT MAX(created_at) AS at FROM pvp_reward_wins WHERE rewarded=1 AND ((winner_pilot_id=? AND opponent_pilot_id=?) OR (winner_pilot_id=? AND opponent_pilot_id=?))').get(winnerId, opponentId, opponentId, winnerId) as { at?: number };
      const day = utcDayId(now);
      const daily = this.database.prepare("SELECT COUNT(*) AS count FROM pvp_reward_wins WHERE winner_pilot_id=? AND rewarded=1 AND created_at>=?").get(winnerId, Date.parse(`${day}T00:00:00.000Z`)) as { count: number };
      const rewarded = !(pairSince.at && now - pairSince.at < 30 * 60_000) && daily.count < 5;
      const inserted = this.database.prepare('INSERT OR IGNORE INTO pvp_reward_wins VALUES(?,?,?,?,?)').run(challengeId, winnerId, opponentId, rewarded ? 1 : 0, now).changes;
      if (!inserted) return { rewarded: false };
      return { rewarded, profile: this.toProfile(this.getRow(winnerId)!) };
    });
  }

  hasProfile(pilotId: string): boolean {
    return Boolean(this.getRow(pilotId));
  }

  importLegacy(pilotId: string, legacy: LegacyProfileImport): PlayerProfile {
    if (!this.getRow(pilotId)) return this.getOrCreate(pilotId, 'Pilot');
    return this.wallet.transaction((wallet) => {
      const row = this.getRow(pilotId);
      if (!row) throw new Error('Profile disappeared during legacy import');
      if (row.legacy_imported) return this.toProfile(row);
      this.ensurePilotProgression(row);
      const usableAircraft = usableAircraftForRow(row);
      const trial = parseFighterTrial(row.fighter_trial);
      const requestedAircraft = trial.status === 'pending' || trial.status === 'active'
        ? row.selected_aircraft
        : legacy.selectedAircraft;
      const selectedAircraft = selectedOwnedAircraft(requestedAircraft, usableAircraft);
      this.database.prepare(`UPDATE player_profiles SET pilot_name = ?, selected_aircraft = ?, legacy_imported = 1 WHERE pilot_id = ?`)
        .run(
          assignedPilotName(legacy.pilotName ?? row.pilot_name, pilotId), selectedAircraft, pilotId,
        );

      return this.toProfile(this.getRow(pilotId)!);
    });
  }

  // Protect legacy aliases as well as new edits without rewriting profiles,
  // leaderboard scores or private account metadata.
  private hasIdentityStore(): boolean {
    // Standalone stores can be opened before the auth schema is initialized.
    return this.identityStoreReady ||= Boolean(this.flightStatement("SELECT 1 FROM sqlite_master WHERE type='table' AND name='auth_identities'").get());
  }
  private identityStoreReady = false;

  private publicPilotName(pilotId: string, value: string, identities?: Array<Record<string, unknown>>): string {
    if (/^Pilot-\d{3}$/.test(value)) return value;
    const fallback = `Pilot-${pilotNumberForId(pilotId)}`;
    const name = normalizePilotName(value);
    if (!name) return fallback;
    const key = identityKey(name);
    if (key === identityKey(pilotId)) return fallback;
    if (!this.hasIdentityStore()) return name;
    identities ??= this.flightStatement(`SELECT provider_display_name, normalized_email, provider_subject
      FROM account_profile_links JOIN auth_identities USING(account_id) WHERE pilot_id=?`).all(pilotId);
    for (const row of identities) {
      const localPart = String(row.normalized_email ?? '').split('@')[0].split('+')[0];
      if (key === identityKey(String(row.provider_display_name ?? '')) ||
          key === identityKey(String(row.provider_subject ?? '')) || key === identityKey(localPart)) return fallback;
    }
    return name;
  }

  setPilotName(pilotId: string, pilotName: string): PlayerProfile | undefined {
    const row = this.getRow(pilotId);
    if (!row) return undefined;
    const normalized = normalizePilotName(pilotName);
    if (!normalized || this.publicPilotName(pilotId, normalized) !== normalized) return undefined;
    this.database.prepare('UPDATE player_profiles SET pilot_name = ? WHERE pilot_id = ?').run(normalized, pilotId);
    return this.toProfile(this.getRow(pilotId)!);
  }

  updateProgress(pilotId: string, _progress: ProfileProgress): PlayerProfile | undefined {
    // Legacy client snapshots are never evidence of distance, landings, or discoveries.
    const row = this.getRow(pilotId);
    return row ? this.toProfile(row) : undefined;
  }

  recordVerifiedDiscovery(pilotId: string, cityId: CityId, locationId: string, now = Date.now()): { profile: PlayerProfile; xp: XpAwardResult } | undefined {
    const definition = cityDiscoveries[cityId].find(item => item.id === locationId);
    if (!definition) return undefined;
    return this.wallet.transaction(wallet => {
      const row = this.getRow(pilotId);
      if (!row) return undefined;
      this.ensurePilotProgression(row);
      const discoveries = rowDiscoveries(row);
      if ((discoveries[cityId] ?? []).includes(locationId)) return undefined;
      discoveries[cityId] = [...(discoveries[cityId] ?? []), locationId];
      this.database.prepare('UPDATE player_profiles SET discoveries=? WHERE pilot_id=?').run(JSON.stringify(discoveries), pilotId);
      const xp = this.xpLedger.awardInTransaction({ pilotId, source: 'DISCOVERY', eventId: `${cityId}:${locationId}`, cityId, now });
      return { profile: this.toProfile(this.getRow(pilotId)!), xp };
    });
  }

  recordAcceptedFlightDistance(pilotId: string, meters: number, now = Date.now()): XpAwardResult[] {
    return this.recordFlightProgress(pilotId, meters, now).awards;
  }

  recordFlightProgress(pilotId: string, meters: number, now: number, cityId?: CityId):
      { awards: XpAwardResult[]; objective?: ObjectiveUpdate } {
    if (!Number.isFinite(meters) || meters <= 0 || meters > 50_000 || !Number.isSafeInteger(now)) return { awards: [] };
    return this.wallet.transaction(() => {
      const row = this.getRow(pilotId);
      if (!row) return { awards: [] };
      this.ensurePilotProgression(row);
      this.flightStatement('UPDATE player_profiles SET total_distance=MIN(100000000,total_distance+?) WHERE pilot_id=?')
        .run(meters, pilotId);
      this.flightStatement(`INSERT INTO pilot_verified_distance_progress(pilot_id,meters) VALUES(?,?)
        ON CONFLICT(pilot_id) DO UPDATE SET meters=meters+excluded.meters`).run(pilotId, meters);
      const progress = this.flightStatement('SELECT meters,batches_consumed FROM pilot_verified_distance_progress WHERE pilot_id=?')
        .get(pilotId) as { meters: number; batches_consumed: number };
      const reached = Math.floor(progress.meters / 5_000);
      const awards: XpAwardResult[] = [];
      for (let batch = progress.batches_consumed + 1; batch <= reached; batch += 1)
        awards.push(this.xpLedger.awardInTransaction({ pilotId, source: 'DISTANCE', eventId: `distance:${batch}`, now }));
      if (reached > progress.batches_consumed)
        this.flightStatement('UPDATE pilot_verified_distance_progress SET batches_consumed=? WHERE pilot_id=?').run(reached, pilotId);
      // In ordinary flight both updates use the same row and commit. On an
      // XP boundary keep the intermediate profile and XP notifications first.
      const objective = cityId && !awards.length ? this.advanceObjectives(row, cityId, 'distance', meters) : undefined;
      return { awards, objective };
    });
  }

  recordScoredLanding(pilotId: string): void {
    this.database.prepare('UPDATE player_profiles SET successful_landings=MIN(1000000,successful_landings+1) WHERE pilot_id=?')
      .run(pilotId);
  }

  recordAcceptedPracticeDistance(pilotId: string, meters: number): void {
    if (!Number.isFinite(meters) || meters <= 0 || meters > 50_000) return;
    this.flightStatement('UPDATE player_profiles SET total_distance=MIN(100000000,total_distance+?) WHERE pilot_id=?')
      .run(meters, pilotId);
  }

  equipAircraft(pilotId: string, requestedAircraft: unknown): PlayerProfile | undefined {
    return this.wallet.transaction(() => {
      const row = this.getRow(pilotId);
      if (!row) return undefined;
      const profile = this.toProfile(row);
      if (typeof requestedAircraft !== 'string' || !profile.unlockedAircraft.includes(requestedAircraft as AircraftType)) return profile;
      this.database.prepare('UPDATE player_profiles SET selected_aircraft = ? WHERE pilot_id = ?').run(requestedAircraft, pilotId);
      return this.toProfile(this.getRow(pilotId)!);
    });
  }

  requestFighterTrial(pilotId: string, network?: { guard: TrialNetworkGuard; id: string | undefined }): { ok: boolean; reason?: string; profile?: PlayerProfile } {
    return this.wallet.transaction(() => {
      const row = this.getRow(pilotId);
      if (!row) return { ok: false, reason: 'PROFILE NOT FOUND' };
      const profile = this.toProfile(row);
      if (profile.aircraftEntitlements.includes(firehawkProduct.entitlement))
        return network ? { ok: false, profile, reason: 'FIREHAWK ALREADY OWNED' } : { ok: true, profile };
      if (profile.fighterTrial.status === 'pending') return { ok: true, profile };
      if (profile.fighterTrial.status !== 'available') return { ok: false, reason: 'FREE TEST FLIGHT ALREADY USED', profile };
      if (network) {
        const decision = network.guard.authorizeNewTrial(profile.fighterTrial.status, false, network.id, Date.now(), this.database);
        if (!decision.allowed) return { ok: false, profile, reason: decision.reason === 'used'
          ? 'FREE TEST FLIGHT ALREADY USED ON THIS NETWORK\nTry again later or unlock Firehawk for 2,400 Sky Tokens.'
          : 'FREE TEST FLIGHT TEMPORARILY UNAVAILABLE' };
      }
      const reserved = this.database.prepare('UPDATE player_profiles SET fighter_trial = ? WHERE pilot_id = ?')
        .run(JSON.stringify({ status: 'pending' }), pilotId);
      if (reserved.changes !== 1) throw new Error('Trial reservation failed');
      return { ok: true, profile: this.toProfile(this.getRow(pilotId)!) };
    });
  }

  activateFighterTrial(pilotId: string, now = Date.now()): PlayerProfile | undefined {
    const row = this.getRow(pilotId); if (!row) return undefined;
    const trial = parseFighterTrial(row.fighter_trial);
    if (trial.status !== 'pending' || parseEntitlements(row.aircraft_entitlements).includes(firehawkProduct.entitlement)) return this.toProfile(row);
    const active: FighterTrialState = { status: 'active', startedAt: now, expiresAt: now + REDSPEAR_TRIAL_DURATION_MS };
    this.database.prepare('UPDATE player_profiles SET fighter_trial = ?, selected_aircraft = ? WHERE pilot_id = ? AND fighter_trial = ?')
      .run(JSON.stringify(active), 'fighter', pilotId, row.fighter_trial);
    return this.toProfile(this.getRow(pilotId)!);
  }

  consumeExpiredFighterTrial(pilotId: string, now = Date.now()): PlayerProfile | undefined {
    const row = this.getRow(pilotId); if (!row) return undefined;
    const trial = parseFighterTrial(row.fighter_trial);
    if (trial.status !== 'active' || (trial.expiresAt ?? Infinity) > now) return this.toProfile(row);
    const consumed = { ...trial, status: 'consumed' } satisfies FighterTrialState;
    const permanentlyOwnsFighter = parseOwnedAircraft(row.owned_aircraft, parseEntitlements(row.aircraft_entitlements)).includes('fighter');
    this.database.prepare(`UPDATE player_profiles SET fighter_trial = ?,
      selected_aircraft = CASE WHEN ? = 0 AND selected_aircraft = ? THEN ? ELSE selected_aircraft END
      WHERE pilot_id = ? AND fighter_trial = ?`)
      .run(JSON.stringify(consumed), permanentlyOwnsFighter ? 1 : 0, 'fighter', 'trainer', pilotId, row.fighter_trial);
    return this.toProfile(this.getRow(pilotId)!);
  }

  markFighterTrialCompleted(pilotId: string, now = Date.now()): boolean {
    const row = this.getRow(pilotId); if (!row) return false;
    const trial = parseFighterTrial(row.fighter_trial);
    if (trial.status !== 'active' || (trial.expiresAt ?? Infinity) > now || trial.completedReportedAt) return false;
    return this.database.prepare('UPDATE player_profiles SET fighter_trial = ? WHERE pilot_id = ? AND fighter_trial = ?')
      .run(JSON.stringify({ ...trial, completedReportedAt: now }), pilotId, row.fighter_trial).changes === 1;
  }

  purchaseAircraft(pilotId: string, requestedAircraft: unknown): { ok: boolean; reason?: string; profile?: PlayerProfile } {
    if (typeof requestedAircraft !== 'string' || !aircraftTypes.has(requestedAircraft as AircraftType)) return { ok: false, reason: 'UNKNOWN AIRCRAFT' };
    const aircraft = requestedAircraft as AircraftType;
    if (!aircraftDisplayOrder.includes(aircraft)) return { ok: false, reason: 'AIRCRAFT UNAVAILABLE' };
    if (aircraft === 'privateJet') return { ok: false, reason: 'CHOOSE AN APPEARANCE FIRST' };
    const price = aircraftCreditPrice(aircraft);
    if (price === undefined) return { ok: false, reason: aircraft === 'fighter' ? 'PREMIUM AIRCRAFT — NOT AVAILABLE FOR CREDITS' : 'NOT AVAILABLE FOR CREDITS' };
    return this.wallet.transaction((wallet) => {
      const row = this.getRow(pilotId);
      if (!row) return { ok: false, reason: 'PROFILE NOT FOUND' };
      const entitlements = parseEntitlements(row.aircraft_entitlements);
      const owned = parseOwnedAircraft(row.owned_aircraft, entitlements);
      if (owned.includes(aircraft)) return { ok: false, reason: 'AIRCRAFT ALREADY OWNED', profile: this.toProfile(row) };
      const debit = wallet.debit({
        pilotId, currency: 'CREDITS', amount: price, reason: 'AIRCRAFT_PURCHASE', idempotencyKey: `aircraft:${aircraft}`,
        referenceId: `aircraft:${aircraft}`, context: { aircraft },
      });
      if (!debit.ok || !debit.applied || debit.duplicate) return { ok: false, reason: debit.code === 'INSUFFICIENT_FUNDS' ? `NEED ${Math.max(0, price - row.credits).toLocaleString()} MORE CREDITS` : 'AIRCRAFT PURCHASE NOT APPLIED', profile: this.toProfile(row) };
      owned.push(aircraft);
      const granted = this.database.prepare('UPDATE player_profiles SET owned_aircraft = ? WHERE pilot_id = ?')
        .run(JSON.stringify(aircraftOrder.filter((type) => owned.includes(type))), pilotId);
      if (granted.changes !== 1) throw new Error('Aircraft grant failed after wallet debit');
      return { ok: true, profile: this.toProfile(this.getRow(pilotId)!) };
    });
  }

  grantAircraftEntitlements(pilotId: string, requestedAircraft: readonly AircraftType[], source = 'legacy'): PlayerProfile | undefined {
    return this.wallet.transaction(() => {
      const row = this.getRow(pilotId);
      if (!row) return undefined;
      const entitlements = new Set(parseEntitlements(row.aircraft_entitlements));
      for (const aircraft of requestedAircraft) {
        const entitlement = aircraftEntitlement(aircraft);
        if (entitlement) {
          entitlements.add(entitlement);
          this.database.prepare(`INSERT OR IGNORE INTO aircraft_entitlement_sources (pilot_id,entitlement,source,granted_at) VALUES (?,?,?,?)`)
            .run(pilotId, entitlement, source.slice(0, 80), Date.now());
          if (aircraft === 'fighter') {
            this.database.prepare('INSERT OR IGNORE INTO pilot_cosmetics VALUES(?,?,?)').run(pilotId, defaultFirehawkAppearanceId, Date.now());
            this.database.prepare('INSERT OR IGNORE INTO pilot_equipped_cosmetics VALUES(?,?,?)')
              .run(pilotId, 'livery:fighter', defaultFirehawkAppearanceId);
          }
        }
      }
      this.database.prepare('UPDATE player_profiles SET aircraft_entitlements = ? WHERE pilot_id = ?')
        .run(JSON.stringify([...entitlements]), pilotId);
      return this.toProfile(this.getRow(pilotId)!);
    });
  }

  revokeAircraftEntitlementSource(pilotId: string, aircraft: AircraftType, source: string): PlayerProfile | undefined {
    return this.wallet.transaction(() => {
      const row = this.getRow(pilotId);
      const entitlement = aircraftEntitlement(aircraft);
      if (!row || !entitlement) return row ? this.toProfile(row) : undefined;
      this.database.prepare('DELETE FROM aircraft_entitlement_sources WHERE pilot_id=? AND entitlement=? AND source=?')
        .run(pilotId, entitlement, source.slice(0, 80));
      const remaining = this.database.prepare('SELECT 1 FROM aircraft_entitlement_sources WHERE pilot_id=? AND entitlement=? LIMIT 1')
        .get(pilotId, entitlement);
      if (!remaining) {
        const entitlements = parseEntitlements(row.aircraft_entitlements).filter(value => value !== entitlement);
        this.database.prepare(`UPDATE player_profiles SET aircraft_entitlements=?,selected_aircraft=CASE WHEN selected_aircraft=? THEN ? ELSE selected_aircraft END WHERE pilot_id=?`)
          .run(JSON.stringify(entitlements), aircraft, 'trainer', pilotId);
      }
      return this.toProfile(this.getRow(pilotId)!);
    });
  }

  migrateFighterEntitlementSources(paid: ReadonlyArray<{ pilotId: string; stripeMode: 'test' | 'live' }>, testerPilotIds: readonly string[]): void {
    const entitlement = aircraftEntitlement('fighter')!;
    const insert = this.database.prepare(`INSERT OR IGNORE INTO aircraft_entitlement_sources (pilot_id,entitlement,source,granted_at) VALUES (?,?,?,?)`);
    withSavepoint(this.database, () => {
      for (const grant of paid) insert.run(grant.pilotId, entitlement, `stripe:${grant.stripeMode}`, Date.now());
      for (const pilotId of testerPilotIds) insert.run(pilotId, entitlement, 'tester', Date.now());
      this.database.prepare(`INSERT INTO aircraft_entitlement_sources(pilot_id,entitlement,source,granted_at)
        SELECT pilot_id,?, 'legacy', ? FROM player_profiles WHERE EXISTS (
          SELECT 1 FROM json_each(player_profiles.aircraft_entitlements) WHERE value IN (?, 'aircraft:fighter')
        ) AND NOT EXISTS (
          SELECT 1 FROM aircraft_entitlement_sources sources WHERE sources.pilot_id=player_profiles.pilot_id AND sources.entitlement=?
        )`).run(entitlement, Date.now(), entitlement, entitlement);
    });
  }

  // Compatibility for old callers: client-created contracts can never mint Credits.
  applyClientReward(_pilotId: string, _rewardId: string, _source: unknown): undefined { return undefined; }

  claimedSkyChallenges(pilotId: string): string[] {
    const paid = (this.flightStatement("SELECT DISTINCT reference_id FROM wallet_transactions WHERE pilot_id=? AND currency='CREDITS' AND direction='CREDIT' AND reason='CHALLENGE_REWARD' AND reference_id IS NOT NULL")
      .all(pilotId) as Array<{ reference_id: string }>).map(row => row.reference_id);
    const claims = (this.flightStatement("SELECT idempotency_key FROM wallet_idempotency_receipts WHERE pilot_id=? AND idempotency_key LIKE 'sky-challenge:%'")
      .all(pilotId) as Array<{ idempotency_key: string }>).map(row => row.idempotency_key.split(':').slice(2).join(':'));
    return [...new Set([...paid, ...claims])];
  }

  completeSkyChallenge(pilotId: string, cityId: CityId, challengeId: string, now = Date.now()): { profile?: PlayerProfile; credits: number } {
    const challenge = challengeForCity(cityId, challengeId);
    if (!challenge) return { credits: 0 };
    return this.wallet.transaction(wallet => {
      const row = this.getRow(pilotId);
      if (!row) return { credits: 0 };
      // Historical payouts also count, so existing pilots cannot claim a paid challenge again.
      const claimed = this.database.prepare("SELECT 1 FROM wallet_transactions WHERE pilot_id=? AND reason='CHALLENGE_REWARD' AND direction='CREDIT' AND reference_id=? LIMIT 1").get(pilotId, challengeId);
      let credits = 0;
      if (!claimed) {
        const paid = wallet.credit({ pilotId, currency: 'CREDITS', amount: challengeCreditReward(challenge.reward),
          reason: 'CHALLENGE_REWARD', referenceId: challengeId, idempotencyKey: `sky-challenge:${cityId}:${challengeId}`, createdAt: now });
        if (!paid.ok) throw new Error('Challenge reward settlement failed');
        if (paid.applied && !paid.duplicate) credits = Math.max(0, (paid.balance ?? row.credits) - row.credits);
      }
      this.database.prepare('UPDATE player_profiles SET challenge_completions=MIN(1000000,challenge_completions+1) WHERE pilot_id=?').run(pilotId);
      return { profile: this.toProfile(this.getRow(pilotId)!), credits };
    });
  }

  recordFirehawkMissionFailure(pilotId: string, missionId: string, now = Date.now()): boolean {
    if (!this.getRow(pilotId) || !/^[a-z0-9-]{1,80}$/.test(missionId)) return false;
    this.database.prepare('DELETE FROM firehawk_mission_failures WHERE failed_at < ?').run(now - 7 * 24 * 60 * 60_000);
    this.database.prepare('INSERT INTO firehawk_mission_failures (pilot_id, mission_id, failed_at) VALUES (?, ?, ?)').run(pilotId, missionId, now);
    const since = now - 7 * 24 * 60 * 60_000;
    const count = this.database.prepare('SELECT COUNT(*) AS total FROM firehawk_mission_failures WHERE pilot_id = ? AND mission_id = ? AND failed_at >= ? AND failed_at <= ?')
      .get(pilotId, missionId, since, now) as { total: number };
    return count.total >= 2;
  }

  claimFirehawkPromotion(pilotId: string, missionId: string, now = Date.now()): { trialEligible: boolean } | undefined {
    if (!/^[a-z0-9-]{1,80}$/.test(missionId)) return undefined;
    const since = now - 7 * 24 * 60 * 60_000;
    this.database.exec('BEGIN IMMEDIATE');
    try {
      this.database.prepare('DELETE FROM firehawk_promo_impressions WHERE shown_at < ?').run(since);
      const profile = this.getRow(pilotId);
      if (!profile) { this.database.exec('ROLLBACK'); return undefined; }
      const failed = this.database.prepare('SELECT COUNT(*) AS total FROM firehawk_mission_failures WHERE pilot_id = ? AND mission_id = ? AND failed_at >= ? AND failed_at <= ?')
        .get(pilotId, missionId, since, now) as { total: number };
      const shown = this.database.prepare('SELECT COUNT(*) AS total FROM firehawk_promo_impressions WHERE pilot_id = ? AND shown_at >= ? AND shown_at <= ?')
        .get(pilotId, since, now) as { total: number };
      const current = this.toProfile(profile);
      if (failed.total < 2 || shown.total >= 2 || current.aircraftEntitlements.includes(firehawkProduct.entitlement)) {
        this.database.exec('ROLLBACK'); return undefined;
      }
      this.database.prepare('INSERT INTO firehawk_promo_impressions (pilot_id, shown_at) VALUES (?, ?)').run(pilotId, now);
      this.database.exec('COMMIT');
      return { trialEligible: current.fighterTrial.status === 'available' };
    } catch (error) { this.database.exec('ROLLBACK'); throw error; }
  }

  awardServerReward(
    pilotId: string,
    credits: number,
    stats?: Partial<Pick<PlayerProfile, 'kills' | 'deaths' | 'challengeCompletions' | 'eventCompletions'>>,
    reason: WalletTransactionReason = 'FLIGHT_REWARD',
    referenceId?: string,
  ): PlayerProfile | undefined {
    return this.awardServerRewardAndXp(pilotId, credits, stats, reason, referenceId).profile;
  }

  awardServerRewardAndXp(
    pilotId: string,
    credits: number,
    stats?: Partial<Pick<PlayerProfile, 'kills' | 'deaths' | 'challengeCompletions' | 'eventCompletions'>>,
    reason: WalletTransactionReason = 'FLIGHT_REWARD',
    referenceId?: string,
    xpAward?: Omit<XpAward, 'pilotId'>,
  ): { profile?: PlayerProfile; xp?: XpAwardResult } {
    const row = this.getRow(pilotId);
    if (!row) return {};
    const xp = this.wallet.transaction((wallet) => {
      // Gameplay helpers retain stats/XP; approved rewards use dedicated claim methods.
      if (reason === 'ADMIN_ADJUSTMENT') {
        if (!Number.isSafeInteger(credits) || credits <= 0 || credits > 100_000) throw new Error('Invalid Credit adjustment');
        const adjustment = wallet.credit({ pilotId, currency: 'CREDITS', amount: credits, reason, referenceId, idempotencyKey: referenceId });
        if (!adjustment.ok) throw new Error('Credit adjustment rejected');
        if (adjustment.duplicate) return undefined;
      }
      this.database.prepare(`UPDATE player_profiles SET kills = kills + ?, deaths = deaths + ?, challenge_completions = challenge_completions + ?, event_completions = event_completions + ? WHERE pilot_id = ?`)
        .run(
          boundedInteger(stats?.kills, 1_000_000), boundedInteger(stats?.deaths, 1_000_000),
          boundedInteger(stats?.challengeCompletions, 1_000_000), boundedInteger(stats?.eventCompletions, 1_000_000), pilotId,
        );
      if (xpAward) {
        this.ensurePilotProgression(row);
        return this.xpLedger.awardInTransaction({ ...xpAward, pilotId });
      }
      return undefined;
    });
    return { profile: this.toProfile(this.getRow(pilotId)!), xp };
  }

  awardServerRewardOnce(
    pilotId: string,
    rewardId: string,
    credits: number,
    stats?: Partial<Pick<PlayerProfile, 'kills' | 'deaths' | 'challengeCompletions' | 'eventCompletions'>>,
    reason: WalletTransactionReason = 'EVENT_REWARD',
    xpAward?: Omit<XpAward, 'pilotId'>,
  ): { profile?: PlayerProfile; awarded: boolean; xp?: XpAwardResult } {
    const row = this.getRow(pilotId);
    const compactId = rewardId.replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 160);
    if (!row || !compactId) return { awarded: false };
    const now = Date.now();
    return this.wallet.transaction((wallet) => {
      const receipt = this.database.prepare('INSERT OR IGNORE INTO profile_reward_receipts (pilot_id, reward_id, created_at) VALUES (?, ?, ?)')
        .run(pilotId, `server:${compactId}`, now);
      if (receipt.changes > 0) {
        this.database.prepare(`UPDATE player_profiles SET kills = kills + ?, deaths = deaths + ?, challenge_completions = challenge_completions + ?, event_completions = event_completions + ? WHERE pilot_id = ?`)
          .run(
            boundedInteger(stats?.kills, 1_000_000), boundedInteger(stats?.deaths, 1_000_000),
            boundedInteger(stats?.challengeCompletions, 1_000_000), boundedInteger(stats?.eventCompletions, 1_000_000), pilotId,
          );
      }
      let xp: XpAwardResult | undefined;
      if (receipt.changes > 0 && xpAward) {
        this.ensurePilotProgression(row);
        xp = this.xpLedger.awardInTransaction({ ...xpAward, pilotId });
      }
      return { profile: this.toProfile(this.getRow(pilotId)!), awarded: receipt.changes > 0, xp };
    });
  }

  saveActiveChaosEvent(pilotId: string, event: { id:string; type:string; cityId:string; startedAt:number; expiresAt:number; target?:unknown }): void {
    this.database.prepare(`INSERT INTO pilot_chaos_events (pilot_id,event_id,event_type,city_id,state,started_at,expires_at,target_json,result_json)
      VALUES (?,?,?,?, 'active',?,?,?, '{}') ON CONFLICT(pilot_id) DO UPDATE SET event_id=excluded.event_id,event_type=excluded.event_type,city_id=excluded.city_id,state='active',started_at=excluded.started_at,expires_at=excluded.expires_at,completed_at=NULL,reward_claimed_at=NULL,target_json=excluded.target_json,result_json='{}'`)
      .run(pilotId, event.id, event.type.slice(0,48), event.cityId.slice(0,32), event.startedAt, event.expiresAt, JSON.stringify(event.target ?? {}).slice(0,2_000));
  }

  activeChaosEvent(pilotId: string, now = Date.now()): { eventId:string; eventType:string; cityId:string; expiresAt:number; progress:number } | undefined {
    const row = this.database.prepare(`SELECT event_id,event_type,city_id,expires_at,result_json FROM pilot_chaos_events WHERE pilot_id=? AND state='active' AND expires_at>?`)
      .get(pilotId, now) as { event_id:string; event_type:string; city_id:string; expires_at:number; result_json:string } | undefined;
    if (!row) return undefined;
    let progress = 0; try { progress = Number(JSON.parse(row.result_json)?.progress) || 0; } catch { /* keep zero */ }
    return { eventId:row.event_id, eventType:row.event_type, cityId:row.city_id, expiresAt:row.expires_at, progress };
  }

  updateChaosEventProgress(pilotId:string, eventId:string, progress:number):void {
    this.database.prepare(`UPDATE pilot_chaos_events SET result_json=? WHERE pilot_id=? AND event_id=? AND state='active'`)
      .run(JSON.stringify({ progress:Math.max(0, Math.min(1_000_000, progress)) }), pilotId, eventId);
  }

  finishChaosEvent(pilotId: string, eventId: string, state: 'completed'|'failed', result: unknown = {}, now = Date.now()): void {
    this.database.prepare(`UPDATE pilot_chaos_events SET state=?,completed_at=?,result_json=? WHERE pilot_id=? AND event_id=? AND state='active'`)
      .run(state, now, JSON.stringify(result).slice(0,2_000), pilotId, eventId);
  }

  objectivesForCity(pilotId: string, cityId: CityId): PlayerProfile | undefined {
    const row = this.getRow(pilotId);
    if (!row) return undefined;
    const state = parseObjectives(row.objectives, cityId, (rowDiscoveries(row)[cityId] ?? []).length);
    const all = this.objectiveStates(row);
    all[cityId] = state;
    this.database.prepare('UPDATE player_profiles SET objectives = ? WHERE pilot_id = ?').run(JSON.stringify(all), pilotId);
    return this.toProfile(this.getRow(pilotId)!);
  }

  recordObjectiveActivity(pilotId: string, cityId: CityId, activity: ObjectiveActivity, amount = 1, airportId?: string): ObjectiveUpdate | undefined {
    if (amount <= 0 || !Number.isFinite(amount)) return undefined;
    return this.wallet.transaction(() => {
      const row = this.getRow(pilotId);
      return row && this.advanceObjectives(row, cityId, activity, amount, airportId);
    });
  }

  private advanceObjectives(row: ProfileRow, cityId: CityId, activity: ObjectiveActivity, amount: number, airportId?: string): ObjectiveUpdate {
    const pilotId = row.pilot_id;
    const all = this.objectiveStates(row);
    const state = parseObjectives(all[cityId], cityId, (rowDiscoveries(row)[cityId] ?? []).length);
    all[cityId] = state;
    let repeatWeeklyAirport = false;
    if (activity === 'landing') {
      const capabilities = capabilitiesForCity(cityId);
      if (!airportId || !capabilities.landableAirportIds.includes(airportId)) return { cycle: state, completed: [], bonusCredits: 0 };
      const landed = new Set(state.landingAirportIds ?? []);
      if (landed.has(airportId)) return { cycle: state, completed: [], bonusCredits: 0 };
      const weekly = new Set(state.weeklyLandingAirportIds ?? state.landingAirportIds);
      repeatWeeklyAirport = weekly.has(airportId);
      state.landingAirportIds = [...landed.add(airportId)];
      state.weeklyLandingAirportIds = [...weekly.add(airportId)];
      amount = 1;
    }
    const completed: ObjectiveItem[] = [];
    for (const item of repeatWeeklyAirport ? state.daily : [...state.daily, ...state.weekly]) {
      if (item.activity !== activity || item.completed) continue;
      item.progress = Math.min(item.target, item.progress + Math.floor(amount));
      if (item.progress >= item.target) {
        item.completed = true;
        if (!item.rewarded) { item.rewarded = true; completed.push(item); }
      }
    }
    const bonusCredits = 0;
    if (!state.dailyBonusAwarded && state.daily.every((item) => item.completed)) state.dailyBonusAwarded = true;
    if (!state.weeklyBonusAwarded && state.weekly.every((item) => item.completed)) state.weeklyBonusAwarded = true;
    const objectives = JSON.stringify(all);
    if (objectives !== row.objectives) {
      this.flightStatement('UPDATE player_profiles SET objectives = ? WHERE pilot_id = ?').run(objectives, pilotId);
    }
    return { cycle: state, completed, bonusCredits };
  }

  awardMasteryXp(pilotId: string, cityId: CityId, amount: number): { profile: PlayerProfile; gained: number; levelUp?: number; rewards: string[] } | undefined {
    const row = this.getRow(pilotId);
    if (!row || !Number.isFinite(amount) || amount <= 0) return undefined;
    const mastery = parseMastery(row.mastery);
    const state = mastery[cityId] ?? emptyMastery();
    const previousLevel = state.level;
    state.xp = Math.min(10_000_000, state.xp + Math.floor(amount));
    while (state.level < MASTERY_MAX_LEVEL && state.xp >= masteryXpForLevel(state.level + 1)) state.level += 1;
    const rewards: string[] = [];
    for (let level = previousLevel + 1; level <= state.level; level += 1) {
      const reward = masteryRewards[level];
      if (reward && !state.unlockedRewards.includes(reward)) { state.unlockedRewards.push(reward); rewards.push(reward); }
    }
    mastery[cityId] = state;
    this.database.prepare('UPDATE player_profiles SET mastery = ? WHERE pilot_id = ?').run(JSON.stringify(mastery), pilotId);
    return { profile: this.toProfile(this.getRow(pilotId)!), gained: Math.floor(amount), levelUp: state.level > previousLevel ? state.level : undefined, rewards };
  }

  recordWeeklyLeaderboard(pilotId: string, cityId: CityId, category: WeeklyLeaderboardCategory, amount: number, highest = false): void {
    const profile = this.getRow(pilotId); if (!profile || amount <= 0) return;
    const now = Date.now(); const week = weekId();
    this.database.prepare(`INSERT INTO weekly_leaderboard (city_id, week_id, category, pilot_id, pilot_name, value, achieved_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(city_id, week_id, category, pilot_id) DO UPDATE SET value = ${highest ? 'MAX(value, excluded.value)' : 'value + excluded.value'}, achieved_at = CASE WHEN excluded.value >= value THEN excluded.achieved_at ELSE achieved_at END, pilot_name = excluded.pilot_name`)
      .run(cityId, week, category, pilotId, profile.pilot_name, amount, now);
  }

  // A single synchronous broadcast sees the same standings. Only retain the
  // top ten and rank lookup until the last recipient has been served.
  weeklyLeaderboardSnapshot(cityId: CityId, aliasForPilot?: (pilotId: string) => string) {
    const week = weekId();
    const query = this.flightStatement(`SELECT pilot_id, value FROM weekly_leaderboard
      WHERE city_id = ? AND week_id = ? AND category = ? ORDER BY value DESC, achieved_at ASC, pilot_name ASC`);
    const categories = ['stunt', 'kills', 'wantedSurvival', 'events', 'territories', 'precisionLanding', 'mastery'] as const;
    const visible = new Set<string>();
    const boards = categories.map(category => {
      const rows = query.all(cityId, week, category) as Array<{ pilot_id: string; value: number }>;
      const ranks = new Map<string, number>();
      rows.forEach((row, index) => ranks.set(row.pilot_id, index + 1));
      const top = rows.slice(0, 10);
      for (const row of top) visible.add(row.pilot_id);
      return { category, ranks, top };
    });
    // Resolve current aliases once for the visible pilots across all boards.
    // Historical names still break score ties but are never sent to peers.
    const names = new Map<string, string>();
    if (aliasForPilot) {
      for (const id of visible) names.set(id, aliasForPilot(id));
    } else if (visible.size) {
      const withAuth = this.hasIdentityStore();
      const rows = this.flightStatement(`SELECT p.pilot_id, p.pilot_name
        ${withAuth ? ', provider_display_name, normalized_email, provider_subject' : ''}
        FROM player_profiles p
        ${withAuth ? 'LEFT JOIN account_profile_links USING(pilot_id) LEFT JOIN auth_identities USING(account_id)' : ''}
        WHERE p.pilot_id IN (SELECT value FROM json_each(?))`).all(JSON.stringify([...visible]));
      const identities = new Map<string, typeof rows>();
      for (const row of rows) {
        const id = String(row.pilot_id);
        if (!identities.has(id)) identities.set(id, []);
        identities.get(id)!.push(row);
      }
      for (const [id, records] of identities)
        names.set(id, this.publicPilotName(id, String(records[0].pilot_name), records));
    }
    return (pilotId: string, playerId: string) => boards.map(({ category, ranks, top }) => ({
      category, weekId: week, localRank: ranks.get(pilotId),
      top: top.map((row, index) => ({
        pilotId: row.pilot_id === pilotId ? playerId : 'rank-' + (index + 1),
        pilotName: names.get(row.pilot_id) ?? 'Pilot', value: row.value,
      })),
    }));
  }

  finalizePreviousWeeklyReward(pilotId: string, now = Date.now()): PlayerProfile['weeklyReward'] | undefined {
    const currentWeek = weekId(new Date(now));
    const previousDate = new Date(`${currentWeek}T00:00:00.000Z`); previousDate.setUTCDate(previousDate.getUTCDate() - 7);
    const previousWeek = weekId(previousDate);
    const existing = this.database.prepare('SELECT * FROM weekly_reward_claims WHERE pilot_id=? AND week_id=?').get(pilotId, previousWeek) as { week_id: string; rank: number; category: string; credits: number; badge: string; badge_expires_at: number } | undefined;
    if (existing) return { weekId: existing.week_id, rank: existing.rank, category: existing.category, credits: existing.credits, badge: existing.badge, badgeExpiresAt: existing.badge_expires_at };
    const placements: Array<{ category: string; rank: number }> = [];
    for (const city of cityIds) for (const category of ['stunt', 'kills', 'wantedSurvival', 'events', 'territories', 'precisionLanding', 'mastery'] as const) {
      const rows = this.database.prepare('SELECT pilot_id FROM weekly_leaderboard WHERE city_id=? AND week_id=? AND category=? ORDER BY value DESC,achieved_at ASC,pilot_name ASC').all(city, previousWeek, category) as Array<{ pilot_id: string }>;
      const rank = rows.findIndex(item => item.pilot_id === pilotId) + 1;
      if (rank) placements.push({ category, rank });
    }
    const best = placements.sort((a, b) => a.rank - b.rank || a.category.localeCompare(b.category))[0];
    const reward = best && weeklyRewardForRank(best.rank);
    if (!best || !reward) return undefined;
    const badgeExpiresAt = Date.parse(`${currentWeek}T00:00:00.000Z`) + 7 * 86_400_000;
    return this.wallet.transaction((wallet) => {
      const paid = wallet.credit({
        pilotId, currency: 'CREDITS', amount: reward.credits, reason: 'WEEKLY_REWARD',
        idempotencyKey: `weekly-rank:${previousWeek}`, referenceId: previousWeek, createdAt: now,
      });
      if (!paid.ok || !paid.applied || paid.duplicate) return undefined;
      this.database.prepare('INSERT INTO weekly_reward_claims VALUES(?,?,?,?,?,?,?,?)')
        .run(pilotId, previousWeek, best.rank, best.category, reward.credits, reward.badge, badgeExpiresAt, now);
      return { weekId: previousWeek, rank: best.rank, category: best.category, credits: reward.credits, badge: reward.badge, badgeExpiresAt };
    });
  }

  missionState(pilotId: string, cityId: CityId): MissionCityState | undefined {
    const row = this.getRow(pilotId);
    return row ? parseMissionStates(row.missions)[cityId] : undefined;
  }

  acceptMission(pilotId: string, cityId: CityId, missionId: string, replace: boolean, expectedAttemptId?: string, now = Date.now()): { ok: boolean; reason?: string; confirmationRequired?: boolean; profile?: PlayerProfile } {
    const row = this.getRow(pilotId);
    const mission = missionForCity(cityId, missionId);
    if (!row || !mission) return { ok: false, reason: 'MISSION UNAVAILABLE' };
    if (mission.retired) return { ok: false, reason: 'MISSION RETIRED' };
    const all = parseMissionStates(row.missions);
    const state = all[cityId]!;
    const current = [...cityIds].find((id) => all[id]?.active);
    const currentAttempt = current ? all[current]?.active : undefined;
    if (replace && (!currentAttempt || currentAttempt.attemptId !== expectedAttemptId)) return { ok: false, reason: 'MISSION CHANGED — PLEASE TRY AGAIN' };
    if (currentAttempt && !replace) return { ok: false, confirmationRequired: true, reason: 'LEAVE CURRENT MISSION?' };
    if (current === cityId && currentAttempt?.missionId === missionId) return { ok: false, reason: 'MISSION ALREADY ACTIVE' };
    const lastCompleted = state.completions[missionId]?.lastCompletedAt ?? 0;
    if (lastCompleted && now < lastCompleted + mission.replayCooldownMs) return { ok: false, reason: 'REPLAY COOLDOWN ACTIVE' };
    if (current) all[current]!.active = undefined;
    state.active = { missionId, attemptId: randomUUID(), startedAt: now, updatedAt: now, progress: 0, completedIds: [] };
    this.database.prepare('UPDATE player_profiles SET missions = ? WHERE pilot_id = ?').run(JSON.stringify(all), pilotId);
    return { ok: true, profile: this.toProfile(this.getRow(pilotId)!) };
  }

  abandonMission(pilotId: string, cityId: CityId, expectedAttemptId?: string): PlayerProfile | undefined {
    const row = this.getRow(pilotId);
    if (!row) return undefined;
    const all = parseMissionStates(row.missions);
    if (!all[cityId]?.active || all[cityId]!.active!.attemptId !== expectedAttemptId) return undefined;
    all[cityId]!.active = undefined;
    this.database.prepare('UPDATE player_profiles SET missions = ? WHERE pilot_id = ?').run(JSON.stringify(all), pilotId);
    return this.toProfile(this.getRow(pilotId)!);
  }

  updateMissionAttempt(pilotId: string, cityId: CityId, attempt: MissionAttempt): PlayerProfile | undefined {
    const row = this.getRow(pilotId);
    if (!row) return undefined;
    const all = parseMissionStates(row.missions);
    if (all[cityId]?.active?.attemptId !== attempt.attemptId) return undefined;
    all[cityId]!.active = attempt;
    this.database.prepare('UPDATE player_profiles SET missions = ? WHERE pilot_id = ?').run(JSON.stringify(all), pilotId);
    return this.toProfile(this.getRow(pilotId)!);
  }

  completeMission(pilotId: string, cityId: CityId, attemptId: string, now = Date.now()): { profile: PlayerProfile; credits: number; score: number; missionId: string; cargoBonusCredits: number; xp: XpAwardResult; xpSource: 'MISSION_FIRST' | 'MISSION_REPLAY' | null } | undefined {
    return this.wallet.transaction((wallet) => {
      const row = this.getRow(pilotId);
      if (!row) return undefined;
      const all = parseMissionStates(row.missions);
      const active = all[cityId]?.active;
      if (!active || active.attemptId !== attemptId) return undefined;
      const mission = missionForCity(cityId, active.missionId);
      if (!mission) return undefined;
      const previous = all[cityId]!.completions[mission.id];
      all[cityId]!.completions[mission.id] = { count: Math.min(1_000_000, (previous?.count ?? 0) + 1), lastCompletedAt: now };
      all[cityId]!.active = undefined;
      this.database.prepare('UPDATE player_profiles SET missions = ?, score = MIN(100000000, score + ?) WHERE pilot_id = ?')
        .run(JSON.stringify(all), mission.scoreReward, pilotId);
      this.ensurePilotProgression(row);
      const xp = mission.difficulty === 'PRACTICE'
        ? { awarded: false, amount: 0, beforeLevel: this.pilotProgression(pilotId).level,
          afterLevel: this.pilotProgression(pilotId).level, reason: 'INELIGIBLE' as const }
        : this.xpLedger.awardInTransaction({ pilotId, source: previous ? 'MISSION_REPLAY' : 'MISSION_FIRST',
          eventId: previous ? `${cityId}:${mission.id}:${utcDayId(now)}` : `${cityId}:${mission.id}`,
          cityId, missionId: mission.id, difficulty: mission.difficulty, now });
      return { profile: this.toProfile(this.getRow(pilotId)!), credits: 0, score: mission.scoreReward,
        missionId: mission.id, cargoBonusCredits: 0, xp,
        xpSource: mission.difficulty === 'PRACTICE' ? null : previous ? 'MISSION_REPLAY' : 'MISSION_FIRST' };
    });
  }

  private getRow(pilotId: string): ProfileRow | undefined {
    return this.flightStatement('SELECT * FROM player_profiles WHERE pilot_id = ?').get(pilotId) as ProfileRow | undefined;
  }

  private ensurePilotProgression(row: ProfileRow): void {
    const existing = this.flightStatement('SELECT 1 FROM pilot_progression WHERE pilot_id=?').get(row.pilot_id);
    if (existing) return;
    const discoveryCount = Object.values(rowDiscoveries(row)).reduce((sum, ids) => sum + (ids?.length ?? 0), 0);
    const missionCount = Object.values(parseMissionStates(row.missions)).reduce((sum, state) => sum + Object.values(state?.completions ?? {}).reduce((count, item) => count + item.count, 0), 0);
    const seededXp = Math.min(100_000_000,
      Math.floor(row.total_distance / 5_000) * 5 + row.successful_landings * 25 + discoveryCount * 15 +
      row.kills * 15 + row.challenge_completions * 50 + row.event_completions * 50 + missionCount * 40);
    this.flightStatement('INSERT OR IGNORE INTO pilot_progression(pilot_id,xp,seeded) VALUES(?,?,1)').run(row.pilot_id, seededXp);
    this.flightStatement(`INSERT OR IGNORE INTO pilot_xp_ledger(pilot_id,source,event_id,amount,day_id,awarded_at)
      VALUES(?,'MIGRATION_BASELINE','baseline',?,'migration',0)`).run(row.pilot_id, seededXp);
  }

  private pilotProgression(pilotId: string): PlayerProfile['pilotProgress'] {
    const row = this.flightStatement('SELECT xp FROM pilot_progression WHERE pilot_id=?').get(pilotId) as { xp?: number } | undefined;
    const xp = boundedInteger(row?.xp, 100_000_000);
    const level = pilotLevelForXp(xp);
    return { xp, level, title: pilotTitleForLevel(level), rankId: earnedRankIdForLevel(level), nextLevelXp: level >= 50 ? pilotXpForLevel(50) : pilotXpForLevel(level + 1) };
  }

  private streakState(pilotId: string): PlayerProfile['dailyStreak'] {
    const row = this.flightStatement('SELECT current_streak,longest_streak,cycle_day,last_claim_day FROM pilot_progression WHERE pilot_id=?').get(pilotId) as { current_streak?: number; longest_streak?: number; cycle_day?: number; last_claim_day?: string } | undefined;
    const cycleDay = boundedInteger(row?.cycle_day, 7);
    return { current: boundedInteger(row?.current_streak, 100_000), longest: boundedInteger(row?.longest_streak, 100_000), cycleDay, lastClaimDay: row?.last_claim_day, nextReward: dailyRewardCredits[cycleDay % 7] };
  }

  private records(pilotId: string): PlayerProfile['personalRecords'] {
    const rows = this.flightStatement('SELECT record_type,value,city_id,achieved_at FROM pilot_records WHERE pilot_id=?').all(pilotId) as Array<{ record_type: string; value: number; city_id?: CityId; achieved_at: number }>;
    return Object.fromEntries(rows.map(item => [item.record_type, { value: item.value, cityId: item.city_id, achievedAt: item.achieved_at }]));
  }

  private referralState(pilotId: string): PlayerProfile['referral'] {
    const row = this.flightStatement('SELECT status FROM pilot_referrals WHERE referred_pilot_id=?').get(pilotId) as { status?: PlayerProfile['referral']['status'] } | undefined;
    const now = Date.now();
    const totals = this.flightStatement(`SELECT COUNT(*) AS joined,
      SUM(CASE WHEN status='rewarded' THEN 1 ELSE 0 END) AS qualified,
      SUM(CASE WHEN inviter_rewarded_at IS NOT NULL THEN 1 ELSE 0 END) AS rewarded
      FROM pilot_referrals WHERE referrer_pilot_id=?`).get(pilotId) as { joined: number; qualified: number | null; rewarded: number | null };
    const rolling = this.flightStatement('SELECT COUNT(*) AS count,MIN(inviter_rewarded_at) AS oldest FROM pilot_referrals WHERE referrer_pilot_id=? AND inviter_rewarded_at>?')
      .get(pilotId, now - 30 * 86_400_000) as { count: number; oldest: number | null };
    const inviterRewardsInWindow = Math.min(10, rolling.count);
    return {
      code: this.referralCode(pilotId), status: row?.status ?? 'none',
      joinedCount: totals.joined, qualifiedCount: totals.qualified ?? 0, rewardedCount: totals.rewarded ?? 0,
      earnedCredits: (totals.rewarded ?? 0) * 750,
      inviterRewardsInWindow, inviterRewardsRemaining: Math.max(0, 10 - inviterRewardsInWindow),
      nextInviterRewardAt: inviterRewardsInWindow >= 10 && rolling.oldest ? rolling.oldest + 30 * 86_400_000 : undefined,
    };
  }

  private toProfile(row: ProfileRow): PlayerProfile {
    const credits = boundedInteger(row.credits, 1_000_000);
    const aircraftEntitlements = parseEntitlements(row.aircraft_entitlements);
    let fighterTrial = parseFighterTrial(row.fighter_trial);
    const permanentlyUnlocked = parseOwnedAircraft(row.owned_aircraft, aircraftEntitlements);
    // A verified purchase or grant supersedes temporary access immediately.
    // Leave the selection and the live flight untouched.
    if (permanentlyUnlocked.includes('fighter') && (fighterTrial.status === 'pending' || fighterTrial.status === 'active')) {
      fighterTrial = { ...fighterTrial, status: 'consumed' };
      this.flightStatement('UPDATE player_profiles SET fighter_trial = ? WHERE pilot_id = ? AND fighter_trial = ?')
        .run(JSON.stringify(fighterTrial), row.pilot_id, row.fighter_trial);
    }
    const unlockedAircraft = usableAircraftForRow(row);
    const selectedAircraft = selectedOwnedAircraft(row.selected_aircraft, unlockedAircraft);
    const encodedOwnedAircraft = JSON.stringify(permanentlyUnlocked);
    if (row.owned_aircraft !== encodedOwnedAircraft || row.selected_aircraft !== selectedAircraft) {
      // A stale profile read must not undo a purchase or an equip on a second connection.
      this.flightStatement(`UPDATE player_profiles SET owned_aircraft = ?, selected_aircraft = ?
        WHERE pilot_id = ? AND owned_aircraft = ? AND selected_aircraft = ? AND aircraft_entitlements = ?`)
        .run(encodedOwnedAircraft, selectedAircraft, row.pilot_id, row.owned_aircraft, row.selected_aircraft, row.aircraft_entitlements);
    }
    const cosmetics = this.normalizeActiveCosmetics(row.pilot_id, permanentlyUnlocked);
    const objectives = this.objectiveStates(row);
    const mastery = parseMastery(row.mastery);
    this.ensurePilotProgression(row);
    return {
      pilotId: row.pilot_id,
      pilotName: this.publicPilotName(row.pilot_id, row.pilot_name),
      credits,
      skyTokens: boundedInteger(row.sky_tokens, SKY_TOKEN_CAP),
      creditRevision: boundedInteger(row.credit_revision, Number.MAX_SAFE_INTEGER),
      score: boundedInteger(row.score, 100_000_000),
      economyVersion: ECONOMY_VERSION,
      aircraftEntitlements,
      testerCodeEnabled,
      firehawkTrialEnabled,
      fighterTrial,
      selectedAircraft,
      unlockedAircraft,
      totalDistance: boundedNumber(row.total_distance, 10_000_000),
      successfulLandings: boundedInteger(row.successful_landings, 100_000),
      kills: boundedInteger(row.kills, 1_000_000),
      deaths: boundedInteger(row.deaths, 1_000_000),
      discoveries: rowDiscoveries(row),
      challengeCompletions: boundedInteger(row.challenge_completions, 1_000_000),
      claimedSkyChallenges: this.claimedSkyChallenges(row.pilot_id),
      eventCompletions: boundedInteger(row.event_completions, 1_000_000),
      objectives,
      mastery,
      missions: parseMissionStates(row.missions),
      legacyImportPending: row.legacy_imported === 0,
      pilotProgress: this.pilotProgression(row.pilot_id),
      dailyStreak: this.streakState(row.pilot_id),
      dailyReward: this.dailyRewardForProfile(row.pilot_id, Date.now()),
      personalRecords: this.records(row.pilot_id),
      weeklyReward: (() => {
        const reward = this.flightStatement('SELECT * FROM weekly_reward_claims WHERE pilot_id=? ORDER BY awarded_at DESC LIMIT 1').get(row.pilot_id) as { week_id: string; rank: number; category: string; credits: number; badge: string; badge_expires_at: number } | undefined;
        return reward ? { weekId: reward.week_id, rank: reward.rank, category: reward.category, credits: reward.credits, badge: reward.badge, badgeExpiresAt: reward.badge_expires_at } : undefined;
      })(),
      referral: this.referralState(row.pilot_id),
      cosmetics,
      profileCosmetics: (() => {
        const owned = this.flightStatement('SELECT category,cosmetic_id FROM pilot_profile_cosmetic_ownership WHERE pilot_id=?').all(row.pilot_id) as Array<{ category: string; cosmetic_id: string }>;
        const equipped = this.flightStatement('SELECT category,cosmetic_id FROM pilot_profile_cosmetic_equipment WHERE pilot_id=?').all(row.pilot_id) as Array<{ category: string; cosmetic_id: string }>;
        const badge = equipped.find(item => item.category === 'premium_badge')?.cosmetic_id;
        const frame = equipped.find(item => item.category === 'avatar_frame')?.cosmetic_id;
        return {
          ownedPremiumBadges: owned.filter(item => item.category === 'premium_badge').map(item => item.cosmetic_id),
          ownedAvatarFrames: owned.filter(item => item.category === 'avatar_frame').map(item => item.cosmetic_id),
          equippedPremiumBadge: badge && owned.some(item => item.category === 'premium_badge' && item.cosmetic_id === badge) ? badge : null,
          equippedAvatarFrame: frame && owned.some(item => item.category === 'avatar_frame' && item.cosmetic_id === frame) ? frame : defaultAvatarFrameId,
        };
      })(),
      season: this.seasonProgress(row.pilot_id, 'dallas'),
      intercityRoute: this.activeIntercityRoute(row.pilot_id),
      tutorial: (()=>{const state=this.flightStatement('SELECT version,status,completed_at FROM pilot_tutorial_state WHERE pilot_id=?').get(row.pilot_id) as {version?:string;status?:string;completed_at?:number}|undefined;const status=state?.status==='started'||state?.status==='completed'||state?.status==='skipped'?state.status:'new';return{version:'tutorial_v1' as const,status,completedAt:Number.isFinite(state?.completed_at)?state!.completed_at:undefined,dallasUnlocked:this.qaDallasUnlocked||Number.isFinite(state?.completed_at)};})(),
};
  }

  private objectiveStates(row: ProfileRow): Partial<Record<CityId, ObjectiveCycleState>> {
    let parsed: unknown = {};
    try { parsed = JSON.parse(row.objectives); } catch { /* recover */ }
    const states: Partial<Record<CityId, ObjectiveCycleState>> = {};
    const discoveries = rowDiscoveries(row);
    for (const cityId of cityIds) states[cityId] = parseObjectives((parsed as Record<string, unknown>)[cityId], cityId, (discoveries[cityId] ?? []).length);
    return states;
  }
}
