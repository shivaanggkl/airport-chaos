import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { ECONOMY_VERSION } from '../../shared/aircraft-economy.mjs';

// Schema definitions and table names are literals from the store constructors.
export function addColumn(db: DatabaseSync, table: string, definition: string): void {
  const [name, type] = definition.split(' ');
  const column = db.prepare('SELECT type FROM pragma_table_info(?) WHERE name=?').get(table, name);
  if (!column) db.exec(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
  else if (String(column.type).toUpperCase() !== type) throw new Error(`Unexpected column type for ${table}.${name}`);
}

// A store may initialize independently or inside the release migration.
export function withSavepoint<T>(db: DatabaseSync, operation: () => T): T {
  db.exec('SAVEPOINT schema_step');
  try {
    const result = operation();
    db.exec('RELEASE schema_step');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK TO schema_step; RELEASE schema_step');
    throw error;
  }
}

export const schemaVersion = 2;

export const deletionRequestSchema = `CREATE TABLE IF NOT EXISTS account_deletion_requests (
  pilot_id TEXT NOT NULL, account_id TEXT NOT NULL, requested_at INTEGER NOT NULL,
  PRIMARY KEY(pilot_id,account_id)
);`;
export const activationReceiptSchema = 'CREATE TABLE IF NOT EXISTS pilot_activation_receipts (pilot_id TEXT PRIMARY KEY);';

// Called inside the migration transaction only after checking the previous fingerprint.
export function migratePrivacyRecords(db: DatabaseSync): void {
  if (!db.isTransaction || databaseVersion(db) !== 1) throw new Error('Unexpected database migration state.');
  db.exec(deletionRequestSchema + activationReceiptSchema);
  db.exec(`PRAGMA user_version=${schemaVersion}`);
  const result = db.prepare('UPDATE database_release SET version=?,fingerprint=?,migrated_at=? WHERE version=1')
    .run(schemaVersion, schemaDigest(db), new Date().toISOString());
  if (result.changes !== 1) throw new Error('Missing database release.');
  checkSchema(db);
  checkIntegrity(db);
}

function schemaDigest(db: DatabaseSync): string {
  const objects = db.prepare("SELECT type,name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").all();
  return createHash('sha256').update(JSON.stringify(objects)).digest('hex');
}

export function checkIntegrity(db: DatabaseSync): void {
  if (db.prepare('PRAGMA integrity_check(1)').get()?.integrity_check !== 'ok' ||
      db.prepare('PRAGMA foreign_key_check').get()) throw new Error('SQLite integrity or relationship check failed.');
}

export function databaseVersion(db: DatabaseSync): number {
  return Number(db.prepare('PRAGMA user_version').get()!.user_version);
}

// Unversioned databases must match the existing main/QA storage contract.
// Reject incomplete stores before CREATE IF NOT EXISTS could hide lost data.
export function checkSchema(db: DatabaseSync): number {
  const version = databaseVersion(db);
  if (version !== 0 && version !== 1 && version !== schemaVersion) throw new Error('Unsupported database version.');
  const tables = new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(row => row.name));
  const required = [
    'player_profiles', 'pilot_progression', 'pilot_cosmetics', 'pilot_equipped_cosmetics', 'pilot_tutorial_state',
    'accounts', 'auth_identities', 'account_profile_links', 'pilot_sessions', 'aircraft_entitlement_sources',
    'wallet_transactions', 'wallet_idempotency_receipts', 'sky_token_purchases', 'sky_token_revocations',
    'firehawk_purchases', 'firehawk_purchase_ledger', 'pilot_referrals', 'profile_reward_receipts',
    'analytics_events', 'analytics_sessions', 'pilot_daily_rewards', 'weekly_leaderboard',
    'firehawk_mission_failures', 'firehawk_promo_impressions', 'firehawk_purchase_contexts',
    'firehawk_purchase_notifications', 'firehawk_trial_network_usage', 'oauth_flows', 'pilot_chaos_events',
    'pilot_daily_reward_claims', 'pilot_intercity_completions', 'pilot_intercity_routes', 'pilot_network_security',
    'pilot_records', 'pilot_referral_codes', 'pilot_season_claims', 'pilot_season_contributions', 'pilot_seasons',
    'pilot_session_migrations', 'pilot_tutorial_steps', 'pilot_weekly_events', 'profile_store_metadata',
    'provider_token_replays', 'pvp_reward_wins', 'rewarded_ad_attempts', 'rewarded_ad_provider_transactions',
    'rewarded_ad_windows', 'sky_token_purchase_contexts', 'websocket_tickets', 'weekly_reward_claims',
  ];
  if (version === schemaVersion) required.push('account_deletion_requests', 'pilot_activation_receipts');
  if (required.some(table => !tables.has(table)) || (version === 0 && tables.has('database_release')))
    throw new Error('Missing or incomplete player database.');
  db.prepare('SELECT pilot_id,credits,sky_tokens,sky_token_deficit,economy_version,owned_aircraft,aircraft_entitlements FROM player_profiles LIMIT 0').get();
  db.prepare('SELECT provider,provider_subject,account_id FROM auth_identities LIMIT 0').get();
  db.prepare('SELECT transaction_id,pilot_id,idempotency_key,balance_after FROM wallet_transactions LIMIT 0').get();
  const release = version ? db.prepare('SELECT fingerprint,has_players FROM database_release WHERE version=?').get(version) : undefined;
  if (version && release?.fingerprint !== schemaDigest(db)) throw new Error('Schema changed outside migration.');
  if (release?.has_players !== 0 && !db.prepare('SELECT 1 FROM player_profiles LIMIT 1').get())
    throw new Error('Unexpected empty player storage.');
  return version;
}

export function recordMigration(db: DatabaseSync): void {
  if (db.prepare('SELECT 1 FROM player_profiles WHERE economy_version IS NOT ? OR credits<0 OR sky_tokens<0 OR sky_token_deficit<0 LIMIT 1').get(ECONOMY_VERSION))
    throw new Error('Unsupported player economy state.');
  db.exec(`CREATE TABLE database_release(
      version INTEGER PRIMARY KEY, fingerprint TEXT NOT NULL, migrated_at TEXT NOT NULL, has_players INTEGER NOT NULL
    );
    CREATE TRIGGER database_first_player AFTER INSERT ON player_profiles
    WHEN EXISTS(SELECT 1 FROM database_release WHERE has_players=0)
    BEGIN UPDATE database_release SET has_players=1; END;
    PRAGMA user_version=${schemaVersion};`);
  db.prepare('INSERT INTO database_release VALUES(?,?,?,EXISTS(SELECT 1 FROM player_profiles))')
    .run(schemaVersion, schemaDigest(db), new Date().toISOString());
  checkSchema(db);
  checkIntegrity(db);
}
