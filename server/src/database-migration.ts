import { closeSync, existsSync, lstatSync, mkdirSync, openSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { AnalyticsStore } from './analytics.js';
import { checkIntegrity, checkSchema, databaseVersion, migratePrivacyRecords, recordMigration, schemaVersion } from './database-schema.js';
import { FirehawkPayments } from './firehawk-payments.js';
import { JourneyAttemptStore } from './journey-attempts.js';
import { NativePurchaseLedger } from './native-purchases.js';
import { PilotProfileSummaryStore } from './pilot-profile-summary.js';
import { PlayerProfileStore } from './player-profiles.js';
import { PortalTransitionStore } from './portal-transitions.js';
import { PushStore } from './push-store.js';
import { releaseEnvironment } from './release-config.js';
import { RewardedAdStore } from './rewarded-ads.js';
import { PilotSessionStore } from './session-auth.js';
import { SkyDuelStore } from './sky-duel-store.js';
import { SponsorshipReportStore } from './sponsorship-delivery.js';
import { SponsorshipInquiryStore } from './sponsorship-inquiries.js';
import { SponsorshipManagementStore } from './sponsorship-management.js';
import { SponsorshipMeasurementStore } from './sponsorship-measurement.js';
import { recordInitialRelease, releaseRevision, verifyReleaseCutover } from './staging-cutover.js';
import { TrialNetworkGuard } from './trial-network-guard.js';

export const sqliteSuffixes = ['', '-shm', '-wal', '-journal'] as const;

// Only the local dev server and the deliberate operator init command may create storage.
export function initializeDatabase(path: string): void {
  const scope = releaseEnvironment();
  if (scope === 'production' || scope === 'staging') releaseRevision();
  mkdirSync(dirname(path), { recursive: true });
  if (sqliteSuffixes.some(suffix => lstatSync(path + suffix, { throwIfNoEntry: false })))
    throw new Error('[database] Initialization refused. Storage already exists.');
  closeSync(openSync(path, 'wx', 0o600));
  upgrade(path, true);
}

export function migrateDatabase(path: string, allowLocalCreation = false): void {
  if (!existsSync(path) && allowLocalCreation) return initializeDatabase(path);
  const file = lstatSync(path, { throwIfNoEntry: false });
  if (!file?.isFile() || !file.size) throw new Error('[database] Missing or empty player storage. Verify the disk and recover before starting.');
  upgrade(path, false, allowLocalCreation);
}

function upgrade(path: string, fresh: boolean, local = false): void {
  let db: DatabaseSync | undefined;
  let stage = 'opening storage';
  try {
    db = new DatabaseSync(path);
    db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE');
    stage = 'checking the existing schema and player storage';
    // Local test fixtures can consist of just one store. Never accept a partial
    // database in staging or production, or bypass a recorded schema version.
    const partialFixture = local && !databaseVersion(db) &&
      !db.prepare("SELECT 1 FROM sqlite_schema WHERE name='database_release'").get();
    const version = fresh || partialFixture ? 0 : checkSchema(db);
    const scope = releaseEnvironment();
    if (!fresh && (scope === 'staging' || scope === 'production')) {
      stage = 'verifying the ' + scope + ' cutover snapshot';
      verifyReleaseCutover(db, path, scope, version);
    }
    if (version === 1 || version === schemaVersion) {
      if (version === 1) {
        stage = 'adding privacy request and activation records';
        migratePrivacyRecords(db);
      }
      db.exec('COMMIT');
      return;
    }
    if (databaseVersion(db) !== 0) throw new Error('Unsupported migration.');
    if (!fresh) checkIntegrity(db);
    // Reuse store DDL on one connection. Runtime stores keep their own connections.
    stage = 'profiles, economy and accounts';
    const profiles = new PlayerProfileStore(path, false, false, db);
    new PilotSessionStore(path, db);
    stage = 'payments and historical grants';
    const analytics = new AnalyticsStore(path, db);
    const firehawk = new FirehawkPayments(path, undefined, process.env, db);
    new NativePurchaseLedger(path, process.env, db);
    profiles.migrateFighterEntitlementSources(firehawk.activeEntitlementOwners(), analytics.testerEntitlementPilots());
    new TrialNetworkGuard(path, undefined, db);
    stage = 'progress, missions and rewards';
    new PortalTransitionStore(path, db);
    new SkyDuelStore(path, db);
    new JourneyAttemptStore(path, false, false, db);
    new PilotProfileSummaryStore(path, db);
    new RewardedAdStore(path, undefined, db);
    stage = 'sponsorship and notification history';
    new SponsorshipInquiryStore(path, db);
    new SponsorshipManagementStore(path, {}, db);
    new SponsorshipReportStore(path, db);
    new SponsorshipMeasurementStore(path, db);
    new PushStore(path, undefined, db);
    stage = 'checking integrity and recording migration';
    recordMigration(db);
    if (fresh && (scope === 'production' || scope === 'staging')) recordInitialRelease(db, scope);
    db.exec('COMMIT');
  } catch (error) {
    if (db?.isTransaction) db.exec('ROLLBACK');
    const code = (error as { errcode?: number }).errcode;
    throw new Error(`[database] Startup stopped during ${stage}${code ? ' (SQLite ' + code + ')' : ''}. Verify storage and backup before retrying.`);
  } finally {
    db?.close();
  }
}
