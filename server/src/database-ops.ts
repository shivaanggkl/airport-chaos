import { lstatSync } from 'node:fs';
import { pausePath } from './release-snapshot.js';
import { DatabaseSync } from 'node:sqlite';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { archiveBackup, type BackupEntry } from './backup-retention.js';
import { backupHealth, createBackup, restoreBackup, retryArchive, verifyBackup } from './database-backup.js';
import { checkIntegrity, checkSchema, schemaVersion } from './database-schema.js';
import { cutoverEvidence } from './staging-cutover.js';
import { serverConfiguration } from './release-config.js';

async function run([command, arg, extra, ...rest]: string[]) {
  if (command === 'cutover-evidence' && arg && extra && rest.length === 1)
    return cutoverEvidence(arg, extra, rest[0]!);
  if (rest.length) throw new Error();
  if (command === 'verify' && arg && !extra) return verifyBackup(arg);
  // Recovery must work even when the active file has disappeared. This option
  // still enforces the pinned release, absolute path, and Render mount.
  const offline = command === 'init' || command === 'restore';
  const { database, environment } = serverConfiguration(process.env, offline ? 'initialize' : 'open');
  if (process.env.RENDER === 'true' && !['check', 'status', 'tester-count', 'deletion-review', 'deletion-check'].includes(command) &&
      lstatSync(pausePath(database, process.env.RENDER_GIT_COMMIT!), { throwIfNoEntry: false }))
    throw new Error('[database] Operation unavailable during protected maintenance.');
  if (command === 'deletion-review' || command === 'deletion-apply' || command === 'deletion-check') {
    const apply = command === 'deletion-apply';
    if (extra !== undefined || (apply ? arg !== '--verified-offline' : arg !== undefined) ||
      !process.env.AIRPORT_CHAOS_PROFILE_DB || process.stdin.isTTY) throw new Error();
    // Read sensitive case data from a private file, never argv or logs.
    let body = '';
    for await (const chunk of process.stdin.setEncoding('utf8')) {
      body += chunk;
      if (body.length > (command === 'deletion-check' ? 4 * 1024 * 1024 : 4096)) throw new Error();
    }
    const { processDeletion, checkPrivacyRestore } = await import('./account-deletion.js');
    if (command === 'deletion-check') return checkPrivacyRestore(database, environment, JSON.parse(body));
    return processDeletion(database, environment, JSON.parse(body), apply);
  }
  const scheduled = process.env.AIRPORT_CHAOS_BACKUP_DAILY === 'true';
  const bucket = process.env.AIRPORT_CHAOS_BACKUP_BUCKET;
  const archive = (dir: string, entry: BackupEntry) => {
    if (!bucket || environment === 'unknown') throw new Error();
    return archiveBackup(dir, entry, bucket, 'airport-chaos/' + environment + '/');
  };
  // Keep the store constructors and payment SDKs out of the daily worker.
  if (command === 'init' && arg === '--authorize-empty' && !extra) {
    const { initializeDatabase } = await import('./database-migration.js');
    initializeDatabase(database);
    return { initialized: true, schemaVersion };
  }
  if (command === 'migrate' && !arg) {
    const { migrateDatabase } = await import('./database-migration.js');
    migrateDatabase(database);
    return { migrated: true, schemaVersion };
  }
  if (command === 'restore' && arg && extra) return restoreBackup(arg, extra, database);
  if (command === 'backup' && (arg === 'manual' || arg === 'predeploy') && (!extra || extra === '--archive'))
    return createBackup(database, arg, extra ? archive : undefined);
  if (command === 'archive' && arg && !extra) {
    await retryArchive(database, arg, archive);
    return { archived: true };
  }
  if (command === 'daily' && scheduled && bucket && !arg)
    return (await createBackup(database, 'daily', archive, true)) ?? { alreadyVerifiedToday: true };
  if (arg || !['status', 'tester-count', 'check'].includes(command)) throw new Error();

  const db = new DatabaseSync(database, { readOnly: true });
  try {
    // An online check can race a short commit on a rollback-journal database.
    // Wait only on this operator connection. Never retry an integrity failure.
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=1000');
    const version = checkSchema(db);
    if (command === 'tester-count') {
      return db.prepare(`SELECT COUNT(*) AS pilotsWithTesterEvidence FROM (
        SELECT pilot_id FROM aircraft_entitlement_sources WHERE source='tester' AND entitlement=?
        UNION SELECT pilot_id FROM analytics_events WHERE event_name='aircraft_unlocked' AND source='tester_code'
      )`).get(firehawkProduct.entitlement);
    }
    if (command === 'check') checkIntegrity(db);
    return { schemaVersion: version, migration: version === schemaVersion ? 'current' : 'pending',
      ...(command === 'check' ? { integrity: 'verified' } : {}), ...backupHealth(database, scheduled) };
  } finally { db.close(); }
}

process.umask(0o077);
run(process.argv.slice(2)).then(result => console.log(JSON.stringify(result)), error => {
  // Avoid forwarding database paths, row details, environment values or CLI stderr.
  const reason = error instanceof Error && /^(?:\[config\]|\[deletion\]|\[database\]|Insufficient storage|Backup job already|Private backup transfer|Backup validation failed)/.test(error.message)
    ? error.message : 'Check arguments, storage, database integrity and archive settings.';
  console.error('[database] Operation failed.', reason);
  process.exitCode = 1;
});
