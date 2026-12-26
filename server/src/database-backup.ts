import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync, closeSync, constants, copyFileSync, fsyncSync, lstatSync, mkdirSync,
  openSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statfsSync, writeFileSync,
} from 'node:fs';
import { open } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { backupId, dailyPeriod, parseManifest, type BackupEntry } from './backup-retention.js';
import { checkIntegrity, checkSchema } from './database-schema.js';
import { hasBackupHeadroom } from './database-schedule.js';

type Archive = (directory: string, entry: BackupEntry) => Promise<void>;
type Status = {
  lastAttempt?: string;
  result?: 'running' | 'failed' | 'verified';
  latest?: { id: string; verifiedAt: string; offsite: boolean };
  lastDaily?: string;
  pendingDaily?: string;
  archivedForCleanup?: string;
};
const snapshot = 'snapshot.sqlite';
const manifest = 'manifest.json';
const client = resolve(fileURLToPath(new URL('../../client/', import.meta.url)));
const stamp = () => new Date().toISOString();
export { dailyPeriod };
const bytes = (path: string) => lstatSync(path, { throwIfNoEntry: false })?.size ?? 0;

export function capacity(path: string) {
  const { bsize, blocks, bavail } = statfsSync(path);
  const available = bsize * bavail;
  const utilization = blocks ? 100 * (1 - bavail / blocks) : 100;
  return { available, utilization: Math.round(utilization * 10) / 10,
    level: utilization >= 85 ? 'critical' : utilization >= 70 ? 'warning' : 'normal' };
}

export function requireSpace(path: string, size: number, available = capacity(path).available): void {
  // Leave room for writers, WAL growth and bookkeeping on the small Render volume.
  if (!Number.isSafeInteger(size) || size < 1 || available < size * 1.1 + 32 * 1024 * 1024)
    throw new Error('Insufficient storage for a safe snapshot.');
}

function privateLocation(path: string) {
  const actual = join(realpathSync(dirname(path)), basename(path));
  if (actual === client || actual.startsWith(client + sep)) throw new Error('Public destination forbidden.');
}

function privateFolder(path: string) {
  privateLocation(path);
  const dir = lstatSync(path);
  if (!dir.isDirectory() || (dir.mode & 0o077) || (process.getuid && dir.uid !== process.getuid()))
    throw new Error('A private, operator-owned directory is required.');
}

function durable(path: string) {
  const fd = openSync(path, 'r');
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

function readStatus(root: string): Status {
  const path = join(root, 'status.json');
  if (!lstatSync(path, { throwIfNoEntry: false })) return {};
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeStatus(root: string, status: Status) {
  const tmp = join(root, '.status.tmp');
  rmSync(tmp, { force: true });
  writeFileSync(tmp, JSON.stringify(status), { flag: 'wx', mode: 0o600, flush: true });
  renameSync(tmp, join(root, 'status.json'));
  durable(root);
}

// Only a successful, verified transfer records this marker. Finish an interrupted
// removal even if this period is already covered and no new backup is due.
function finishCleanup(root: string, status: Status) {
  const id = status.archivedForCleanup;
  if (!id) return;
  if (!backupId.test(id) || id === status.pendingDaily) throw new Error('Invalid archive cleanup status.');
  rmSync(join(root, id), { recursive: true, force: true });
  delete status.archivedForCleanup;
  writeStatus(root, status);
}

// This separate lock database holds no player data. Process exit releases the
// SQLite lock even after a crash. No lock is held on the game database here.
async function withJob<T>(database: string, job: (root: string, status: Status) => Promise<T>): Promise<T> {
  const root = resolve(database) + '.backups';
  privateLocation(root);
  mkdirSync(root, { mode: 0o700, recursive: true });
  privateFolder(root);
  const lockFile = join(root, 'job.sqlite');
  const prior = lstatSync(lockFile, { throwIfNoEntry: false });
  if (prior && !prior.isFile()) throw new Error('Invalid backup lock.');
  const lock = new DatabaseSync(lockFile);
  try {
    try { lock.exec('PRAGMA busy_timeout=0; BEGIN EXCLUSIVE'); }
    catch { throw new Error('Backup job already running or lock unavailable.'); }
    const status = readStatus(root);
    finishCleanup(root, status);
    for (const name of readdirSync(root)) {
      if (!name.startsWith('.pending-') || !backupId.test(name.slice(9))) continue;
      if (name.slice(9) === status.pendingDaily) {
        // The copy was sealed before the durable retry marker, but publication
        // was interrupted. Recheck it below before allowing any upload.
        renameSync(join(root, name), join(root, status.pendingDaily));
        durable(root);
      } else rmSync(join(root, name), { recursive: true, force: true });
    }
    return await job(root, status);
  } finally { lock.close(); }
}

async function checksum(path: string) {
  const hash = createHash('sha256');
  // Hash consumes the bytes synchronously. Reuse one native buffer instead
  // of leaving a stream of external allocations for V8 to collect.
  const buffer = Buffer.allocUnsafe(256 * 1024);
  const file = await open(path, 'r');
  try {
    for (;;) {
      const { bytesRead } = await file.read(buffer);
      if (!bytesRead) return hash.digest('hex');
      hash.update(buffer.subarray(0, bytesRead));
    }
  } finally { await file.close(); }
}

function inspectSnapshot(path: string) {
  if (!lstatSync(path).isFile() || ['-wal', '-shm', '-journal'].some(s => lstatSync(path + s, { throwIfNoEntry: false })))
    throw new Error('Expected a standalone SQLite snapshot.');
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec('PRAGMA trusted_schema=OFF');
    const version = checkSchema(db);
    checkIntegrity(db);
    return version;
  } finally { db.close(); }
}

async function checkFile(path: string, entry: BackupEntry) {
  const file = lstatSync(path);
  if (!file.isFile() || file.size !== entry.bytes || await checksum(path) !== entry.sha256 ||
      inspectSnapshot(path) !== entry.schemaVersion) throw new Error('Backup validation failed.');
}

export async function verifyBackup(directory: string): Promise<BackupEntry> {
  privateFolder(directory);
  const { entry } = parseManifest(join(directory, manifest));
  if (basename(directory) !== entry.id) throw new Error('Backup identifier mismatch.');
  await checkFile(join(directory, snapshot), entry);
  return entry;
}

async function capture(database: string, destination: string, scheduled: boolean) {
  const source = new DatabaseSync(database, { readOnly: true });
  try {
    source.exec('PRAGMA busy_timeout=1000');
    const pages = Number(source.prepare('PRAGMA page_count').get()!.page_count);
    const size = Number(source.prepare('PRAGMA page_size').get()!.page_size);
    requireSpace(dirname(destination), pages * size);
    // Use SQLite's online backup API. The copy includes committed WAL pages.
    // A cold source can charge file pages much faster than the parent timer.
    // Stop between bounded batches instead of waiting for the full copy.
    let steps = 0;
    const progress = () => {
      if (steps++ % 4 === 0 && !hasBackupHeadroom(undefined, 0, true))
        throw new Error('[database] Daily snapshot deferred for memory pressure.');
    };
    await backup(source, destination, scheduled
      ? { rate: Math.min(128, Math.floor(512 * 1024 / size)), progress }
      : { rate: 128 });
  } finally { source.close(); }
  chmodSync(destination, 0o600);
  // Make the snapshot self-contained without changing the source journal mode.
  const copy = new DatabaseSync(destination);
  try {
    if (copy.prepare('PRAGMA journal_mode=DELETE').get()?.journal_mode !== 'delete')
      throw new Error('Could not finalize the snapshot.');
  } finally { copy.close(); }
  durable(destination);
}

function success(root: string, status: Status, entry: BackupEntry, offsite: boolean) {
  const verifiedAt = stamp();
  status.result = 'verified';
  if (!status.latest || status.latest.id <= entry.id) status.latest = { id: entry.id, verifiedAt, offsite };
  if (offsite && status.pendingDaily === entry.id) delete status.pendingDaily;
  if (entry.kind === 'daily' && offsite && (!status.lastDaily || status.lastDaily < entry.createdAt))
    status.lastDaily = entry.createdAt;
  if (offsite) status.archivedForCleanup = entry.id;
  writeStatus(root, status);
  finishCleanup(root, status);
}

export async function createBackup(database: string, kind: BackupEntry['kind'], archive?: Archive, ifDue = false) {
  return withJob(database, async (root, status) => {
    const createdAt = stamp();
    if (ifDue && !status.pendingDaily && status.lastDaily && dailyPeriod(status.lastDaily) === dailyPeriod(createdAt)) return;
    const id = createdAt.replace(/[:.]/g, '-') + '_' + randomUUID();
    const tmp = join(root, '.pending-' + id);
    const final = join(root, id);
    const path = join(tmp, snapshot);
    status.lastAttempt = createdAt;
    status.result = 'running';
    writeStatus(root, status);
    try {
      // Retry a failed daily copy first, so a provider outage cannot fill the disk.
      if (kind === 'daily' && archive && status.pendingDaily) {
        if (!backupId.test(status.pendingDaily)) throw new Error('Invalid daily backup status.');
        const pending = join(root, status.pendingDaily);
        const previous = await verifyBackup(pending);
        if (previous.kind !== 'daily') throw new Error('Unexpected pending backup.');
        await archive(pending, previous);
        success(root, status, previous, true);
        if (status.lastDaily && dailyPeriod(status.lastDaily) === dailyPeriod(createdAt)) return previous;
        status.result = 'running';
        writeStatus(root, status);
      }
      mkdirSync(tmp, { mode: 0o700 });
      await capture(database, path, ifDue);
      const revision = process.env.RENDER_GIT_COMMIT ?? process.env.AIRPORT_CHAOS_APP_REVISION ?? '';
      const entry: BackupEntry = {
        id, kind, createdAt, bytes: bytes(path), schemaVersion: inspectSnapshot(path),
        sha256: await checksum(path), revision: /^[a-f0-9]{7,64}$/i.test(revision) ? revision : null,
      };
      writeFileSync(join(tmp, manifest), JSON.stringify(entry), { flag: 'wx', mode: 0o600, flush: true });
      durable(tmp);
      if (archive && kind === 'daily') {
        status.pendingDaily = entry.id;
        writeStatus(root, status);
      }
      renameSync(tmp, final);
      durable(root);
      if (archive) await archive(final, entry);
      success(root, status, entry, Boolean(archive));
      return entry;
    } catch (error) {
      status.result = 'failed';
      writeStatus(root, status);
      throw error;
    } finally {
      if (status.pendingDaily !== id) rmSync(tmp, { recursive: true, force: true });
    }
  });
}

export async function retryArchive(database: string, id: string, archive: Archive) {
  if (!backupId.test(id)) throw new Error('Invalid backup identifier.');
  return withJob(database, async (root, status) => {
    const directory = join(root, id);
    status.lastAttempt = stamp();
    try {
      const entry = await verifyBackup(directory);
      await archive(directory, entry);
      success(root, status, entry, true);
    } catch (error) {
      status.result = 'failed';
      writeStatus(root, status);
      throw error;
    }
  });
}

// This command never writes to an existing directory. Production cutover is
// a separate, offline operator decision after reconciliation.
export async function restoreBackup(directory: string, destination: string, active: string) {
  const entry = await verifyBackup(directory);
  privateLocation(destination);
  const target = join(destination, 'profiles.sqlite');
  const actual = join(realpathSync(dirname(destination)), basename(destination));
  const live = join(realpathSync(dirname(active)), basename(active));
  const reserved = [realpathSync(directory), live + '.backups'];
  if (['', '-wal', '-shm', '-journal'].some(suffix => actual === live + suffix) ||
      join(actual, 'profiles.sqlite') === live ||
      reserved.some(root => actual === root || actual.startsWith(root + sep)))
    throw new Error('Cannot restore onto active storage.');
  requireSpace(dirname(destination), entry.bytes);
  mkdirSync(destination, { mode: 0o700 });
  try {
    copyFileSync(join(directory, snapshot), target, constants.COPYFILE_EXCL);
    chmodSync(target, 0o600);
    await checkFile(target, entry);
    durable(target);
    durable(destination);
    durable(dirname(destination));
    return entry;
  } catch (error) {
    rmSync(target, { force: true });
    throw error;
  }
}

export function backupHealth(database: string, scheduled: boolean, now = Date.now()) {
  const root = resolve(database) + '.backups';
  let status: Status = {};
  if (lstatSync(root, { throwIfNoEntry: false })) {
    privateFolder(root);
    status = readStatus(root);
  }
  // A separate manual snapshot must not mask a failed scheduled transfer.
  if (status.pendingDaily && status.result === 'verified') status.result = 'failed';
  return {
    ...status, scheduled, stale: scheduled && (!status.lastDaily || now - Date.parse(status.lastDaily) > 26 * 3600_000),
    databaseBytes: bytes(database), walBytes: bytes(database + '-wal'), disk: capacity(dirname(database)),
  };
}
