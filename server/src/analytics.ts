import { activationReceiptSchema, addColumn, withSavepoint } from './database-schema.js';
import { createHash, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import type { PurchaseMetrics, PurchaseMetricsByMode, StripeMode } from './firehawk-payments.js';
import { clientIntentProperties, legacyEventNames, serverMilestoneEvents, type ClientIntentEvent } from './analytics-catalog.js';
import { businessReport, type BusinessReport } from './analytics-report.js';
import { outcomeSections } from './analytics-outcomes.js';
import type { ReleaseEnvironment } from './release-config.js';
import { PRODUCTION_BACKEND_ORIGIN, STAGING_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';

export type AnalyticsEnvironment = 'production' | 'staging' | 'qa' | 'synthetic' | 'development';
export type AnalyticsEventName =
  | ClientIntentEvent | typeof serverMilestoneEvents[number]
  | 'session_started' | 'game_started' | 'takeoff' | 'successful_landing' | 'crash'
  | 'aircraft_unlocked' | 'credits_earned' | 'mission_completed' | 'territory_captured' | 'session_ended'
  | 'fighter_modal_viewed' | 'fighter_trial_started' | 'fighter_trial_completed' | 'fighter_purchase_clicked'
  | 'fighter_checkout_created' | 'fighter_purchase_completed' | 'fighter_checkout_cancelled'
  | 'fighter_purchase_refunded'
  | 'purchase_recovery_created' | 'purchase_recovery_succeeded'
  | 'daily_streak_claimed' | 'pilot_level_up' | 'pilot_rank_achieved' | 'pilot_xp_earned' | 'pilot_xp_rejected' | 'pilot_xp_daily_total' | 'personal_record_broken' | 'weekly_reward_awarded'
  | 'pvp_challenge_sent' | 'pvp_challenge_accepted' | 'pvp_challenge_completed'
  | 'referral_attached' | 'referral_signup_attributed' | 'referral_qualified' | 'referral_inviter_rewarded' | 'referral_new_player_rewarded' | 'referral_cap_reached'
  | 'chaos_moment_started' | 'chaos_moment_completed' | 'secret_discovered'
  | 'photo_mode_opened' | 'cosmetic_unlocked' | 'cosmetic_equipped' | 'flight_recap_shown' | 'fly_again_clicked'
  | 'daily_flight_plan_viewed' | 'daily_flight_plan_task_completed' | 'daily_flight_plan_completed' | 'daily_flight_plan_reward_claimed'
  | 'landing_scored' | 'perfect_landing_earned'
  | 'season_points_earned' | 'season_level_reached' | 'weekly_event_viewed' | 'weekly_event_progressed' | 'weekly_event_completed' | 'weekly_event_reward_claimed'
  | 'city_entered' | 'city_exited' | 'intercity_route_started' | 'intercity_route_completed' | 'intercity_route_failed' | 'city_discovery_found' | 'city_airport_landed'
  | 'chaos_event_offered' | 'chaos_event_accepted' | 'chaos_event_skipped' | 'chaos_event_completed' | 'chaos_event_failed'
  | 'chaos_weather_zone_entered' | 'chaos_weather_zone_exited' | 'chaos_event_reward_claimed'
  | 'input_mode_detected' | 'touch_controls_enabled' | 'graphics_quality_changed' | 'mobile_layout_used' | 'photo_mode_touch_opened'
  | 'rewarded_ad_requested' | 'rewarded_ad_started' | 'rewarded_ad_dismissed' | 'rewarded_ad_failed' | 'rewarded_ad_pending' | 'rewarded_ad_granted' | 'rewarded_ad_limit_reached'
  | 'tutorial_started' | 'tutorial_step_completed' | 'tutorial_step_skipped' | 'tutorial_completed' | 'tutorial_skipped' | 'tutorial_retried' | 'tutorial_crashed';

export type AnalyticsContext = {
  pilotId: string;
  sessionId?: string;
  journeyId?: string;
  environment: AnalyticsEnvironment;
  host: string;
  cityId?: string;
  aircraftType?: string;
  platform?: 'desktop_web' | 'mobile_web' | 'ios' | 'android' | 'unknown';
};

const retentionMs = 180 * 24 * 60 * 60 * 1_000;
const validEventNames = new Set<AnalyticsEventName>([
  ...(Object.keys(clientIntentProperties) as ClientIntentEvent[]), ...serverMilestoneEvents,
  'session_started', 'game_started', 'takeoff', 'successful_landing', 'crash', 'aircraft_unlocked',
  'credits_earned', 'mission_completed', 'territory_captured', 'session_ended',
  'fighter_modal_viewed', 'fighter_trial_started', 'fighter_trial_completed', 'fighter_purchase_clicked',
  'fighter_checkout_created', 'fighter_purchase_completed', 'fighter_checkout_cancelled',
  'fighter_purchase_refunded',
  'purchase_recovery_created', 'purchase_recovery_succeeded',
  'daily_streak_claimed', 'pilot_level_up', 'pilot_rank_achieved', 'pilot_xp_earned', 'pilot_xp_rejected', 'pilot_xp_daily_total', 'personal_record_broken', 'weekly_reward_awarded',
  'pvp_challenge_sent', 'pvp_challenge_accepted', 'pvp_challenge_completed', 'referral_attached', 'referral_signup_attributed',
  'referral_qualified', 'referral_inviter_rewarded', 'referral_new_player_rewarded', 'referral_cap_reached',
  'chaos_moment_started', 'chaos_moment_completed', 'secret_discovered',
  'photo_mode_opened', 'cosmetic_unlocked', 'cosmetic_equipped', 'flight_recap_shown', 'fly_again_clicked',
  'daily_flight_plan_viewed', 'daily_flight_plan_task_completed', 'daily_flight_plan_completed', 'daily_flight_plan_reward_claimed',
  'landing_scored', 'perfect_landing_earned',
  'season_points_earned', 'season_level_reached', 'weekly_event_viewed', 'weekly_event_progressed', 'weekly_event_completed', 'weekly_event_reward_claimed',
  'city_entered', 'city_exited', 'intercity_route_started', 'intercity_route_completed', 'intercity_route_failed', 'city_discovery_found', 'city_airport_landed',
  'chaos_event_offered', 'chaos_event_accepted', 'chaos_event_skipped', 'chaos_event_completed', 'chaos_event_failed',
  'chaos_weather_zone_entered', 'chaos_weather_zone_exited', 'chaos_event_reward_claimed',
  'input_mode_detected', 'touch_controls_enabled', 'graphics_quality_changed', 'mobile_layout_used', 'photo_mode_touch_opened',
  'rewarded_ad_requested', 'rewarded_ad_started', 'rewarded_ad_dismissed', 'rewarded_ad_failed', 'rewarded_ad_pending', 'rewarded_ad_granted', 'rewarded_ad_limit_reached',
  'tutorial_started', 'tutorial_step_completed', 'tutorial_step_skipped', 'tutorial_completed', 'tutorial_skipped', 'tutorial_retried', 'tutorial_crashed',
]);

function compactText(value: unknown, maximum: number): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, maximum) : undefined;
}

// This scope comes from the server's validated release, never the HTTP Host or a client flag.
export function analyticsDeployment(release: ReleaseEnvironment, nodeEnv?: string): Pick<AnalyticsContext, 'environment' | 'host'> {
  if (release === 'production') return { environment: release, host: new URL(PRODUCTION_BACKEND_ORIGIN).hostname };
  if (release === 'staging') return { environment: release, host: new URL(STAGING_BACKEND_ORIGIN).hostname };
  return { environment: nodeEnv === 'test' ? 'synthetic' : release === 'local' ? 'qa' : 'development', host: 'localhost' };
}

const metadataKeys = new Set([
  'mode', 'rewarded', 'provider', 'environment', 'stripeMode', 'fullRefund', 'currency', 'itemType', 'category', 'day',
  'delaySeconds', 'remaining', 'tutorialVersion', 'cityId', 'reason', 'level', 'title', 'role', 'mammothCargoBonus',
  'cargoBonusApplied', 'recordType', 'value', 'durationSeconds', 'airborneSeconds', 'distanceMeters', 'kills', 'landings',
  'missions', 'score', 'rank', 'type', 'action', 'providerAccepted', 'deliveryConfirmed',
]);

export function validAdminPassword(authorization: string | undefined, expectedHash: string | undefined): boolean {
  if (!expectedHash || !/^[a-f0-9]{64}$/i.test(expectedHash) || !authorization?.startsWith('Basic ')) return false;
  try {
    const decoded = Buffer.from(authorization.slice(6), 'base64').toString('utf8');
    const separator = decoded.indexOf(':');
    if (separator < 0 || separator === decoded.length - 1) return false;
    const password = decoded.slice(separator + 1);
    const supplied = createHash('sha256').update(password).digest();
    const expected = Buffer.from(expectedHash, 'hex');
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  } catch { return false; }
}

export class AnalyticsStore {
  private readonly database: DatabaseSync;
  private failures = 0;

  get failedOperations(): number { return this.failures; }

  private failed(): void {
    if (++this.failures === 1) console.error('[analytics] Operation failed. Check private monitoring.');
  }

  // Optional collection stays off by default, independent of HTTP and socket inputs.
  // Legacy reads, pruning and financial reporting must remain available.
  constructor(filePath: string, migrationDb?: DatabaseSync, readonly collectionEnabled = false) {
    this.database = migrationDb ?? new DatabaseSync(filePath);
    // Allow a short online backup read to finish without changing the migration connection.
    if (!migrationDb) this.database.exec('PRAGMA busy_timeout=10');
    this.database.exec(`
      ${activationReceiptSchema}
      CREATE TABLE IF NOT EXISTS analytics_sessions (
        session_id TEXT PRIMARY KEY, pilot_id TEXT NOT NULL, environment TEXT NOT NULL, host TEXT NOT NULL,
        city_id TEXT, aircraft_type TEXT, platform TEXT, started_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, ended_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS analytics_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, event_name TEXT NOT NULL, pilot_id TEXT NOT NULL, session_id TEXT,
        environment TEXT NOT NULL, host TEXT NOT NULL, city_id TEXT, aircraft_type TEXT, platform TEXT, journey_id TEXT,
        amount INTEGER, source TEXT, metadata TEXT, created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS analytics_sessions_environment_started ON analytics_sessions(environment, started_at);
      CREATE INDEX IF NOT EXISTS analytics_sessions_pilot_started ON analytics_sessions(pilot_id, started_at);
      CREATE INDEX IF NOT EXISTS analytics_events_environment_created ON analytics_events(environment, created_at);
      CREATE INDEX IF NOT EXISTS analytics_events_name_created ON analytics_events(event_name, created_at);
      CREATE INDEX IF NOT EXISTS analytics_events_pilot_name_created ON analytics_events(pilot_id,event_name,created_at);
      CREATE UNIQUE INDEX IF NOT EXISTS analytics_activation_once ON analytics_events(pilot_id) WHERE event_name='flight_activated';
      CREATE UNIQUE INDEX IF NOT EXISTS analytics_daily_available_once ON analytics_events(pilot_id,source)
        WHERE event_name='daily_reward_available';
      CREATE UNIQUE INDEX IF NOT EXISTS analytics_firehawk_restore_once ON analytics_events(pilot_id,source)
        WHERE event_name='firehawk_restore_succeeded' AND source IS NOT NULL;
    `);
    for (const table of ['analytics_sessions', 'analytics_events']) {
      addColumn(this.database, table, 'platform TEXT');
    }
    addColumn(this.database, 'analytics_events', 'journey_id TEXT');
    this.database.exec('CREATE INDEX IF NOT EXISTS analytics_events_journey_created ON analytics_events(journey_id,created_at)');
    // Older versions cut serialized metadata mid-JSON. Discard only malformed optional metadata.
    this.database.exec(`UPDATE analytics_events SET metadata=NULL WHERE event_name IN ('fighter_checkout_created','fighter_purchase_completed') AND metadata IS NOT NULL AND NOT json_valid(metadata)`);
    // Stripe was sandbox-only before event mode metadata existed.
    this.database.prepare(`UPDATE analytics_events SET metadata=json_set(COALESCE(metadata,'{}'),'$.stripeMode','test')
      WHERE event_name IN ('fighter_checkout_created','fighter_purchase_completed')
      AND json_extract(COALESCE(metadata,'{}'),'$.stripeMode') IS NULL`).run();
  }

  startSession(context: AnalyticsContext, now = Date.now(), mode?: string): void {
    if (!this.collectionEnabled || !context.sessionId) return;
    const sessionId = context.sessionId;
    this.safe(() => {
      const inserted = this.database.prepare(`INSERT OR IGNORE INTO analytics_sessions
        (session_id,pilot_id,environment,host,city_id,aircraft_type,platform,started_at,last_seen_at)
        VALUES (?,?,?,?,?,?,?,?,?)`).run(sessionId, context.pilotId, context.environment, context.host,
          compactText(context.cityId, 40) ?? null, compactText(context.aircraftType, 40) ?? null, context.platform ?? 'unknown', now, now);
      if (!inserted.changes) return;
      this.recordEvent(context, 'session_started', mode ? { metadata: { mode } } : {}, now);
      if (mode && mode !== 'training') {
        this.recordEvent(context, 'flight_started', { metadata: { mode } }, now);
        this.recordEvent(context, 'game_started', {}, now);
      }
    });
  }

  heartbeat(sessionId: string, aircraftType?: string, now = Date.now()): void {
    if (!this.collectionEnabled) return;
    this.safe(() => this.database.prepare('UPDATE analytics_sessions SET last_seen_at = ?, aircraft_type = COALESCE(?, aircraft_type) WHERE session_id = ? AND ended_at IS NULL')
      .run(now, compactText(aircraftType, 40) ?? null, sessionId));
  }

  endSession(context: AnalyticsContext, now = Date.now()): void {
    if (!this.collectionEnabled || !context.sessionId) return;
    const sessionId = context.sessionId;
    this.safe(() => {
      const ended = this.database.prepare('UPDATE analytics_sessions SET last_seen_at = ?, ended_at = ? WHERE session_id = ? AND ended_at IS NULL').run(now, now, sessionId);
      if (ended.changes) this.recordEvent(context, 'session_ended', {}, now);
    });
  }

  recordEvent(context: AnalyticsContext, eventName: AnalyticsEventName, details: { amount?: number; source?: string; metadata?: Record<string, string | number | boolean> } = {}, now = Date.now()): void {
    if (!this.collectionEnabled || !validEventNames.has(eventName)) return;
    const storedName = Object.hasOwn(legacyEventNames, eventName) ? legacyEventNames[eventName as keyof typeof legacyEventNames] : eventName;
    if (eventName === 'flight_activated') { this.recordActivation(context, now); return; }
    this.safe(() => {
      const amount = Number.isSafeInteger(details.amount) ? Math.max(-1_000_000, Math.min(1_000_000, details.amount!)) : null;
      const encoded = details.metadata ? JSON.stringify(Object.fromEntries(Object.entries(details.metadata)
        .filter(([key, value]) => metadataKeys.has(key) &&
          (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)) ||
            (typeof value === 'string' && /^[a-z0-9_ .-]{1,80}$/i.test(value))))
        .slice(0, 10))) : null;
      const metadata = encoded && encoded.length <= 512 ? encoded : null;
      // Before hashing was introduced, recovery references were stored directly.
      if (storedName === 'firehawk_restore_succeeded' && details.source && this.database.prepare(
        "SELECT 1 FROM analytics_events WHERE pilot_id=? AND source=? AND event_name IN ('firehawk_restore_succeeded','purchase_recovery_succeeded')"
      ).get(context.pilotId, compactText(details.source, 80) ?? null)) return;
      const source = storedName === 'firehawk_restore_succeeded' && details.source
        ? createHash('sha256').update(details.source).digest('hex') : compactText(details.source, 80);
      this.database.prepare(`INSERT OR IGNORE INTO analytics_events
        (event_name,pilot_id,session_id,environment,host,city_id,aircraft_type,platform,journey_id,amount,source,metadata,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(storedName, context.pilotId, context.sessionId ?? null, context.environment, context.host,
          compactText(context.cityId, 40) ?? null, compactText(context.aircraftType, 40) ?? null, context.platform ?? 'unknown', context.journeyId ?? null, amount,
          source && /^[a-z0-9_.:-]+$/i.test(source) ? source : null, metadata, now);
    });
  }

  /** One durable activation per pilot; retries and concurrent flights cannot inflate it. */
  recordActivation(context: AnalyticsContext, now = Date.now()): boolean {
    if (!this.collectionEnabled) return false;
    try {
      return this.database.prepare(`INSERT OR IGNORE INTO analytics_events
        (event_name,pilot_id,session_id,environment,host,city_id,aircraft_type,platform,journey_id,created_at)
        SELECT 'flight_activated',?,?,?,?,?,?,?,?,?
        WHERE NOT EXISTS (SELECT 1 FROM pilot_activation_receipts WHERE pilot_id=?)`).run(
          context.pilotId, context.sessionId ?? null, context.environment, context.host,
          context.cityId ?? null, context.aircraftType ?? null, context.platform ?? 'unknown', context.journeyId ?? null, now, context.pilotId,
        ).changes === 1;
    } catch { this.failed(); return false; }
  }

  flightCreditsEarned(pilotId: string, startedAt: number, endedAt: number): number {
    try {
      const row = this.database.prepare(`SELECT COALESCE(SUM(amount),0) AS credits FROM wallet_transactions
        WHERE pilot_id=? AND currency='CREDITS' AND direction='CREDIT' AND created_at>=? AND created_at<=?
        AND reason IN ('FLIGHT_REWARD','MISSION_REWARD','LANDING_REWARD','COMBAT_REWARD','CHALLENGE_REWARD',
          'EVENT_REWARD','TERRITORY_REWARD','OBJECTIVE_REWARD','DISCOVERY_REWARD','INTERCITY_REWARD')`)
        .get(pilotId, startedAt, endedAt) as { credits: number };
      return row.credits;
    } catch { this.failed(); return 0; }
  }

  prune(now = Date.now()): void {
    this.safe(() => {
      const cutoff = now - retentionMs;
      withSavepoint(this.database, () => {
        // Preserve lifetime deduplication without retaining event times, sessions or device details.
        this.database.prepare(`INSERT OR IGNORE INTO pilot_activation_receipts(pilot_id)
          SELECT pilot_id FROM analytics_events WHERE event_name='flight_activated' AND created_at < ?`).run(cutoff);
        this.database.prepare('DELETE FROM analytics_events WHERE created_at < ?').run(cutoff);
        this.database.prepare('DELETE FROM analytics_sessions WHERE COALESCE(ended_at,last_seen_at) < ?').run(cutoff);
      });
    });
  }

  testerEntitlementPilots(): string[] {
    return (this.database.prepare(`SELECT DISTINCT pilot_id FROM analytics_events WHERE event_name='aircraft_unlocked' AND source='tester_code'`).all() as Array<{ pilot_id: string }>)
      .map(row => row.pilot_id);
  }

  businessReport(now = Date.now(), since = now - 30 * 86_400_000, environment?: AnalyticsEnvironment): BusinessReport {
    return businessReport(this.database, now, since, environment);
  }

  dashboardHtml(scope: AnalyticsEnvironment | boolean = true, now = Date.now(), purchases?: PurchaseMetricsByMode, stripeMode: StripeMode = 'test'): string {
    const environment = typeof scope === 'string' ? scope : scope ? 'production' : undefined;
    const windows = [['LAST 24 HOURS', 24 * 60 * 60_000], ['LAST 7 DAYS', 7 * 24 * 60 * 60_000], ['LAST 30 DAYS', 30 * 24 * 60 * 60_000]] as const;
    const cards = this.collectionEnabled ? windows.map(([label, duration]) => this.summary(label, now - duration, environment, now)).join('')
      : '<p>Optional analytics paused. Flight sessions, player activity, retention and sponsor measurements are unavailable. Totals below come from saved game and transaction records.</p>';
    const filter = environment ? 'AND environment = ?' : '';
    const args = environment ? [now - 30 * 24 * 60 * 60_000, environment] : [now - 30 * 24 * 60 * 60_000];
    const unlocks = !this.collectionEnabled ? [] : this.database.prepare(`SELECT COALESCE(aircraft_type,'Unknown') aircraft, COUNT(*) count FROM analytics_events WHERE event_name='aircraft_unlocked' AND created_at >= ? ${filter} GROUP BY aircraft_type ORDER BY count DESC`).all(...args) as Array<{ aircraft: string; count: number }>;
    const unlockRows = unlocks.length ? unlocks.map(row => `<tr><td>${escapeHtml(row.aircraft)}</td><td>${row.count}</td></tr>`).join('') : '<tr><td colspan="2">No unlocks yet</td></tr>';
    const purchaseCard = (mode: StripeMode, metrics: PurchaseMetrics | undefined) => {
      return `<div class="card" style="margin-top:16px"><h2>${mode.toUpperCase()} · Firehawk purchases</h2><div class="metrics">${metricHtml('Active paid purchases', metrics?.purchases ?? 0)}${metricHtml(mode === 'live' ? 'Gross sales' : 'Sandbox gross', formatFirehawkAmount(metrics?.grossRevenue ?? 0))}${metricHtml('Refunded purchases', metrics?.refundedPurchases ?? 0)}${metricHtml('Refunds', formatFirehawkAmount(metrics?.refundedAmount ?? 0))}${metricHtml(mode === 'live' ? 'Net revenue' : 'Sandbox net', formatFirehawkAmount(metrics?.netRevenue ?? 0))}${this.collectionEnabled ? metricHtml('Checkout starts', this.stripeEventCount('fighter_checkout_created', mode, environment)) : ''}${mode === stripeMode ? metricHtml('Configured Stripe mode', mode.toUpperCase()) : ''}</div></div>`;
    };
    const purchaseCards = purchaseCard('live', purchases?.live) + purchaseCard('test', purchases?.test);
    const modeLabel = stripeMode === 'test' ? 'STRIPE TEST MODE / SANDBOX' : 'STRIPE LIVE MODE';
    let businessCards = '';
    try {
      const report = this.businessReport(now, now - 30 * 86_400_000, environment);
      const card = (title: string, values: Array<[string, string | number]>) => `<section class="card"><h2>${escapeHtml(title)}</h2><div class="metrics">${values.map(([name, value]) => metricHtml(name, value)).join('')}</div></section>`;
      const percent = (part: number, whole: number) => whole ? `${(part / whole * 100).toFixed(1)}%` : '—';
      const credits = (value: number) => value.toLocaleString();
      const reasonRows = (rows: Array<{ reason: string; credits: number }>) => rows.map(row => `<tr><td>${escapeHtml(row.reason)}</td><td>${credits(row.credits)}</td></tr>`).join('') || '<tr><td colspan="2">No transactions yet</td></tr>';
      const outcomes = outcomeSections(this.database, now, environment, this.collectionEnabled)
        .map(([title, values]) => card(title, values.length ? values : [['No observations', '—']])).join('');
      const telemetryCard = this.collectionEnabled ? card : () => '';
      const core = !this.collectionEnabled ? card('Accounts and rewards · 30 days', [
        ['New accounts', report.accounts], ['Referral signups / qualified', `${report.referralSignups} / ${report.referralQualifications}`],
        ['Daily claims', report.dailyClaims], ['Repeat claimers', report.dailyRepeatClaimers],
        ['Day 1–7 claims', report.dailyByDay.map(row => `${row.day}:${row.claims}`).join(' · ') || '—'],
      ]) : '';
      businessCards = `<div class="grid" style="margin-top:16px">${outcomes}${core}${telemetryCard('Active players · 30 days', [
        ['New accounts', report.accounts], ['DAU / WAU / MAU', `${report.dau} / ${report.wau} / ${report.mau}`],
        ['First seen / returning (180-day history)', `${report.firstSeen} / ${report.returning}`], ['Activated', report.activations],
        ['D30 return (mature cohort)', `${report.d30}/${report.d30Eligible} (${percent(report.d30, report.d30Eligible)})`],
        ['D1 return', `${report.d1}/${report.d1Eligible} (${percent(report.d1, report.d1Eligible)})`],
        ['D7 return', `${report.d7}/${report.d7Eligible} (${percent(report.d7, report.d7Eligible)})`],
        ['Gameplay D1 / D7', `${report.gameplayD1} / ${report.gameplayD7}`], ['Days active', report.daysActive],
        ['Sessions / flights per player', `${report.sessionsPerPlayer.toFixed(1)} / ${report.flightsPerPlayer.toFixed(1)}`],
        ['Active days per player', report.daysActivePerPlayer.toFixed(1)],
        ['Referral / other signups', `${report.referralAccounts} / ${report.organicOrUnknownAccounts}`],
      ])}${telemetryCard('Gameplay · 30 days', [
        ['Flights', report.flights], ['Flight minutes', report.activeMinutes], ['Airborne minutes', report.airborneMinutes],
        ['Landings', report.landings], ['City missions completed', report.missions],
      ])}${telemetryCard('Retention · 30 days', [
        ['Daily available / clicks / claims', `${report.dailyAvailable} / ${report.dailyClaimClicks} / ${report.dailyClaims}`],
        ['Repeat daily claimers', report.dailyRepeatClaimers],
        ['Day 1–7 claims', report.dailyByDay.map(row => `${row.day}:${row.claims}`).join(' · ') || '—'],
        ['Ad request / start events', `${report.adRequests} / ${report.adStarts}`],
        ['Ad verification / grant events', `${report.adVerified} / ${report.rewardedAdGrants}`], ['Ad limit reached', report.adLimitReached],
        ['Ad dismiss / no-fill / fail', `${report.adDismissals} / ${report.adNoFill} / ${report.adFailures}`],
        ['Invite views / shares', `${report.inviteViews} / ${report.inviteShares}`],
        ['Referral signups / qualifications', `${report.referralSignups} / ${report.referralQualifications}`],
        ['Signup → qualification', percent(report.referralQualifications, report.referralSignups)],
        ['Referral D1 / D7', `${report.referredD1}/${report.referredD1Eligible} · ${report.referredD7}/${report.referredD7Eligible}`],
        ['Avg days to qualify', report.averageReferralQualificationDays.toFixed(1)],
        ['Referred Credits spent', credits(report.referredCreditsSpent)],
      ])}${card('Credit economy · 30 days', [
        ['Credits created', credits(report.creditsCreated)], ['Credits spent', credits(report.creditsSpent)],
        ['Net change', credits(report.netCredits)], ['Gameplay Earn Share', `${(report.gameplayEarnShare * 100).toFixed(1)}%`],
        ['Average / median balance', `${Math.round(report.averageBalance).toLocaleString()} / ${Math.round(report.medianBalance).toLocaleString()}`],
        ['Can afford Nightowl', `${report.nightowlAffordablePercent.toFixed(1)}%`],
        ['Avg days to Credit aircraft unlock', report.averageUnlockDays.toFixed(1)],
      ])}${telemetryCard('FIREHAWK funnel · 30 days', [
        ['Views / trials', `${report.firehawkViews} / ${report.firehawkTrials}`],
        ['Trial completions', report.firehawkTrialCompletions],
        ['Purchase starts / first acquisitions', `${report.firehawkPurchaseStarts} / ${report.firehawkPurchases}`],
        ['Trial → purchase', percent(report.firehawkTrialPurchaseConversions, report.firehawkTrialPilots)],
        ['Matched trial → purchase', `${report.firehawkTrialPurchaseConversions} pilots`],
        ['Fighter flights after purchase', report.flightsAfterFirehawkPurchase],
        ['Restore successes', report.firehawkRestoreSuccesses],
      ])}${card('Data quality', [
        ['Negative wallets', report.diagnostics.negativeBalances], ['Wallet balance mismatches', report.diagnostics.walletMismatches],
        ['Duplicate referral payouts', report.diagnostics.duplicateReferralPayouts],
        ['Firehawk entitlement without source', report.diagnostics.firehawkEntitlementWithoutSource],
        ['Ad grants exceed verification', this.collectionEnabled ? (report.diagnostics.adGrantsWithoutVerification ? 'YES' : 'NO') : '—'],
      ])}</div><div class="grid" style="margin-top:16px"><section class="card"><h2>Credit sources</h2><table>${reasonRows(report.creditSources)}</table></section><section class="card"><h2>Credit sinks</h2><table>${reasonRows(report.creditSinks)}</table></section>${this.collectionEnabled ? `<section class="card"><h2>Aircraft · views / selections / equips / flights / airborne min / unlocks</h2><table>${report.aircraft.map(row => `<tr><td>${escapeHtml(row.aircraft)}</td><td>${row.views} / ${row.selections} / ${row.equips} / ${row.flights} / ${row.airborneMinutes} / ${row.unlocks}</td></tr>`).join('')}</table></section><section class="card"><h2>Cities · flights / airborne min / landings</h2><table>${report.cities.map(row => `<tr><td>${escapeHtml(row.city)}</td><td>${row.flights} / ${row.airborneMinutes} / ${row.landings}</td></tr>`).join('')}</table></section><section class="card"><h2>Platforms · accounts / activations</h2><table>${report.platforms.map(row => `<tr><td>${escapeHtml(row.platform)}</td><td>${row.accounts} / ${row.activations}</td></tr>`).join('')}</table></section>` : ''}</div>`;
    } catch { this.failed(); businessCards = '<p>Business metrics unavailable. Check database schema and reporting access.</p>'; }
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Airport Chaos Analytics</title><style>body{margin:0;background:#07111f;color:#e8f4ff;font:14px system-ui;padding:28px}h1{margin:0 0 6px;color:#65cfff}.sub{color:#8da6ba;margin-bottom:24px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}.card{background:#0d2032;border:1px solid #274b63;border-radius:12px;padding:18px}.metrics{display:grid;grid-template-columns:1fr auto;gap:8px 18px}.metrics b{color:#fff}.metrics span{color:#9eb5c7}table{width:100%;border-collapse:collapse}td{padding:8px;border-bottom:1px solid #20394b}a{color:#65cfff}</style></head><body><h1>Airport Chaos Analytics</h1><div class="sub">${modeLabel} · ${escapeHtml(environment ?? 'All environments')} · Events use the selected server scope. Account and ledger totals cover this deployment’s database.</div><div class="grid">${cards}</div>${businessCards}${this.collectionEnabled ? `<div class="card" style="margin-top:16px"><h2>Aircraft unlocks · 30 days</h2><table>${unlockRows}</table></div>` : ''}${purchaseCards}</body></html>`;
  }

  private stripeEventCount(name: 'fighter_checkout_created' | 'fighter_purchase_completed', mode: StripeMode, environment?: string): number {
    const row = this.database.prepare(`SELECT COUNT(*) count FROM analytics_events WHERE event_name IN (?,?) AND json_extract(CASE WHEN json_valid(metadata) THEN metadata END,'$.stripeMode')=? ${environment ? 'AND environment=?' : ''}`)
      .get(name, legacyEventNames[name], mode, ...(environment ? [environment] : [])) as { count: number };
    return row.count;
  }

  private summary(label: string, since: number, environment: string | undefined, now: number): string {
    const envSession = environment ? 'AND environment = ?' : '';
    const envEvent = environment ? 'AND environment = ?' : '';
    const args = environment ? [since, now, environment] : [since, now];
    const sessions = this.database.prepare(`SELECT COUNT(*) sessions, COUNT(DISTINCT pilot_id) players,
      COALESCE(AVG(MAX(0,COALESCE(ended_at,last_seen_at)-started_at)),0) avg_ms FROM analytics_sessions
      WHERE started_at BETWEEN ? AND ? AND city_id IS NOT NULL AND aircraft_type IS NOT NULL ${envSession}`).get(...args) as { sessions: number; players: number; avg_ms: number };
    const rows = this.database.prepare(`SELECT event_name, COUNT(*) count FROM analytics_events WHERE created_at BETWEEN ? AND ? ${envEvent} GROUP BY event_name`).all(...args) as Array<{ event_name: string; count: number }>;
    const values = new Map(rows.map(row => [row.event_name, row]));
    const count = (name: string) => values.get(name)?.count ?? 0;
    const newPlayers = count('account_created');
    const metric = (name: string, value: string | number) => `<span>${name}</span><b>${value}</b>`;
    return `<section class="card"><h2>${label}</h2><div class="metrics">${metric('Gameplay pilots', sessions.players)}${metric('New Accounts', newPlayers)}${metric('Sessions', sessions.sessions)}${metric('Game Starts', count('game_started'))}${metric('Avg gameplay session', formatDuration(sessions.avg_ms))}${metric('Successful Landings', count('successful_landing'))}${metric('Reported flight crashes', count('crash'))}${metric('Aircraft Unlocks', count('aircraft_unlocked'))}${metric('City missions completed', count('mission_completed'))}${metric('Territory Captures', count('territory_captured'))}</div></section>`;
  }

  private safe(action: () => void): void { try { action(); } catch { this.failed(); } }
}

function escapeHtml(value: string): string { return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!); }
function formatFirehawkAmount(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: firehawkProduct.currency.toUpperCase() }).format(cents / 100);
}
function formatDuration(milliseconds: number): string { const seconds = Math.max(0, Math.round(milliseconds / 1000)); return `${Math.floor(seconds / 60)}m ${seconds % 60}s`; }
function metricHtml(name: string, value: string | number): string { return `<span>${escapeHtml(name)}</span><b>${escapeHtml(String(value))}</b>`; }
