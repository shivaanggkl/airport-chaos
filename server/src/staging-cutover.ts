import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';

const outgoing = {
  legacy: '744621ebc213d2e16ee650a3e78ba2d670760d4f',
  current: 'de24b0d9c0a352cd8917edf051dbd7edac83c421',
};
const receipt = 'staging_cutover_07b2';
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
      throw new Error('Unsupported staging table layout.');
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

export function verifyStagingCutover(db: DatabaseSync, path: string, source: keyof typeof outgoing): void {
  const revision = process.env.RENDER_GIT_COMMIT;
  if (!revision || !/^[a-f0-9]{40}$/.test(revision)) throw new Error('Missing staging revision.');
  // This release also cuts over an already migrated database. Only a committed
  // handoff allows subsequent starts without the short-lived evidence file.
  const done = db.prepare('SELECT value FROM profile_store_metadata WHERE key=?').get(receipt);
  if (done) {
    if (source !== 'current' || typeof done.value !== 'string' || !/^[a-f0-9]{40}$/.test(done.value))
      throw new Error('Invalid staging cutover receipt.');
    return;
  }
  const fd = openSync(path + '.07b-' + revision + '.json', constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const file = fstatSync(fd);
    if (!file.isFile() || file.nlink !== 1 || file.uid !== process.getuid?.() ||
        (file.mode & 0o777) !== 0o600 || file.size > 2048) throw new Error('Invalid staging evidence file.');
    const evidence = JSON.parse(readFileSync(fd, 'utf8'));
    const age = Date.now() - evidence.verifiedAt;
    if (evidence.outgoing !== outgoing[source] || evidence.candidate !== revision ||
        !Number.isSafeInteger(evidence.verifiedAt) || age < 0 || age > 30 * 60_000 ||
        typeof evidence.backupSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(evidence.backupSha256) ||
        evidence.committedStateSha256 !== committedStateSha256(db))
      throw new Error('Missing, stale or mismatched staging snapshot.');
    db.prepare('INSERT INTO profile_store_metadata (key,value) VALUES (?,?)').run(receipt, revision);
  } finally {
    closeSync(fd);
  }
}
