import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { verifyBackup } from './database-backup.js';
import { schemaVersion } from './database-schema.js';

// First adoption pins the verified outgoing releases. Subsequent deployments
// use the most recently committed revision on this disk, never a client value.
const initial = {
  staging: '4be482779cc64b79082308bbb49eb7ba702e9568',
  production: '045e74959206b8f35f6ca21fc66681c15752f6a7',
};
// Only this verified health-only holder can authorize the original v1 disk.
// The previous standby was superseded after its shutdown signal went unconfirmed.
const stagingStandby = '67b2374e02cb43ae7cba784240e2677b5a2a02b3';
type Scope = keyof typeof initial;
const receipt = 'release_cutover';
const revisionPattern = /^[a-f0-9]{40}$/;
export const handoffLifetime = 25 * 60_000;
const quote = (name: string) => '"' + name.replaceAll('"', '""') + '"';

// Run on the verified snapshot and again inside the migration transaction. Hash
// logical rows (including committed WAL), never file headers or freelist bytes.
export function committedStateSha256(db: DatabaseSync): string {
  if (!db.isTransaction) throw new Error('A stable SQLite snapshot is required.');
  const hash = createHash('sha256');
  const real = Buffer.alloc(8);
  for (const key of ['user_version', 'application_id', 'encoding', 'page_size', 'auto_vacuum'])
    hash.update(JSON.stringify(db.prepare('PRAGMA main.' + key).get()) + '\n');

  // Includes sqlite_schema, triggers, indexes, internal sequences and all stores.
  const tables = db.prepare(`SELECT name,type,wr FROM pragma_table_list
    WHERE schema='main' AND type!='view' ORDER BY name COLLATE BINARY`).all();
  for (const { name, type, wr } of tables) {
    if (typeof name !== 'string' || type !== 'table' || wr !== 0)
      throw new Error('Unsupported snapshot table layout.');
    const table = quote(name);
    const columns = db.prepare('PRAGMA main.table_xinfo(' + table + ')').all().map(c => String(c.name));
    if (columns.some(c => c.toLowerCase() === '_rowid_')) throw new Error('Shadowed SQLite rowid.');
    // Fetch text as hex to preserve embedded NULs and arbitrary UTF-8 bytes.
    const fields = columns.map(quote).map(c => `CASE typeof(${c}) WHEN 'text' THEN hex(${c}) ELSE ${c} END`);
    const rows = db.prepare(`SELECT _rowid_,${fields.join(',')} FROM main.${table} ORDER BY _rowid_`);
    rows.setReadBigInts(true);
    rows.setReturnArrays(true);
    hash.update(JSON.stringify(['table', name, columns]) + '\n');
    for (const row of rows.iterate()) {
      hash.update(JSON.stringify(row, (_, value) => {
        // Text hex uses only 0-9A-F. Prefix other storage classes unambiguously.
        if (typeof value === 'bigint') return 'i' + value;
        if (typeof value === 'number') {
          real.writeDoubleBE(value);
          return 'r' + real.toString('hex');
        }
        if (value instanceof Uint8Array) return 'b' + Buffer.from(value).toString('hex');
        return value;
      }) + '\n');
    }
  }
  return hash.digest('hex');
}

function previousRevision(db: DatabaseSync, scope: Scope): string {
  const get = db.prepare('SELECT value FROM profile_store_metadata WHERE key=?');
  const last = get.get(receipt);
  if (last) {
    if (typeof last.value !== 'string' || !last.value.startsWith(scope + ':') ||
        !revisionPattern.test(last.value.slice(scope.length + 1))) throw new Error('Invalid release receipt.');
    return last.value.slice(scope.length + 1);
  }
  const legacy = get.get('staging_cutover_07b2');
  if (legacy && (scope !== 'staging' || legacy.value !== initial.staging)) throw new Error('Unexpected staging receipt.');
  return initial[scope];
}

function validHolder(db: DatabaseSync, scope: Scope, outgoing: string, holder: unknown) {
  if (scope === 'staging' && outgoing === initial.staging &&
      db.prepare('PRAGMA user_version').get()?.user_version === 1) {
    return holder === stagingStandby &&
      db.prepare("SELECT value FROM profile_store_metadata WHERE key='staging_cutover_07b2'").get()?.value === outgoing;
  }
  return holder === outgoing;
}

// Run privately against the off-host copy. Only a verified predeploy snapshot
// can supply the revision, checksum and logical state for the incoming process.
export async function cutoverEvidence(directory: string, scope: string, candidate: string) {
  if ((scope !== 'staging' && scope !== 'production') || !revisionPattern.test(candidate))
    throw new Error('Invalid release identity.');
  const entry = await verifyBackup(directory);
  const createdAt = Date.parse(entry.createdAt);
  const db = new DatabaseSync(join(directory, 'snapshot.sqlite'), { readOnly: true });
  try {
    db.exec('PRAGMA trusted_schema=OFF; BEGIN');
    const outgoing = previousRevision(db, scope);
    if (entry.kind !== 'predeploy' || !validHolder(db, scope, outgoing, entry.revision) ||
        candidate === outgoing || candidate === entry.revision ||
        createdAt > Date.now() || Date.now() - createdAt >= handoffLifetime) throw new Error('Invalid release snapshot.');
    return { scope, outgoing, holder: entry.revision, candidate, createdAt, verifiedAt: Date.now(),
      backupSha256: entry.sha256, committedStateSha256: committedStateSha256(db) };
  } finally { db.close(); }
}

export function releaseRevision(): string {
  const revision = process.env.RENDER === 'true' ? process.env.RENDER_GIT_COMMIT : process.env.AIRPORT_CHAOS_APP_REVISION;
  if (!revision || !revisionPattern.test(revision)) throw new Error('[database] Missing release revision.');
  return revision;
}

export function recordInitialRelease(db: DatabaseSync, scope: Scope): void {
  db.prepare('INSERT INTO profile_store_metadata (key,value) VALUES (?,?)').run(receipt, scope + ':' + releaseRevision());
}

export function verifyReleaseCutover(db: DatabaseSync, path: string, scope: Scope, version: number): void {
  const revision = releaseRevision();
  const outgoing = previousRevision(db, scope);
  if (revision === outgoing) {
    if (version !== schemaVersion || !db.prepare('SELECT 1 FROM profile_store_metadata WHERE key=?').get(receipt))
      throw new Error('Unverified release or incomplete migration.');
    return;
  }
  const prefix = path + '.cutover-' + revision;
  const proof = readPrivate(prefix + '.json');
  const evidence = JSON.parse(proof);
  if (evidence.scope !== scope || evidence.outgoing !== outgoing || evidence.candidate !== revision ||
      !validHolder(db, scope, outgoing, evidence.holder) || evidence.holder === revision)
    throw new Error('Invalid release identity.');
  // Hosted upgrades require the independent signal from the departing holder.
  // The incoming BEGIN IMMEDIATE and digest cover the final process swap.
  if (process.env.RENDER === 'true' && (readPrivate(prefix + '.sealed') !== JSON.stringify(evidence) ||
      readPrivate(path + '.paused-' + evidence.holder) !== revision))
    throw new Error('Missing guarded handoff.');
  const now = Date.now();
  if (!Number.isSafeInteger(evidence.createdAt) || !Number.isSafeInteger(evidence.verifiedAt) ||
      evidence.createdAt > evidence.verifiedAt || evidence.verifiedAt > now || now - evidence.createdAt >= handoffLifetime ||
      typeof evidence.backupSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(evidence.backupSha256) ||
      evidence.committedStateSha256 !== committedStateSha256(db))
    throw new Error('Missing, stale or mismatched release snapshot.');
  db.prepare(`INSERT INTO profile_store_metadata (key,value) VALUES (?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value`).run(receipt, scope + ':' + revision);
}

export function readPrivate(path: string): string {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const file = fstatSync(fd);
    if (!file.isFile() || file.nlink !== 1 || file.uid !== process.getuid?.() ||
        (file.mode & 0o777) !== 0o600 || file.size > 2048) throw new Error('Invalid release evidence file.');
    return readFileSync(fd, 'utf8');
  } finally { closeSync(fd); }
}
