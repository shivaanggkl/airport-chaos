import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

export type BackupEntry = {
  id: string;
  createdAt: string;
  kind: 'manual' | 'daily' | 'predeploy';
  bytes: number;
  sha256: string;
  schemaVersion: number;
  revision: string | null;
};

export const backupId = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z_[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
function requireValid(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid backup archive or configuration.');
}

function validate(entry: BackupEntry, now: number) {
  const date = new Date(entry.createdAt);
  requireValid(typeof entry.id === 'string' && backupId.test(entry.id) && date.getTime() <= now + 300_000 &&
    date.toISOString() === entry.createdAt && entry.id.startsWith(entry.createdAt.replace(/[:.]/g, '-') + '_') &&
    ['manual', 'daily', 'predeploy'].includes(entry.kind) && Number.isSafeInteger(entry.bytes) && entry.bytes > 0 &&
    typeof entry.sha256 === 'string' && /^[a-f0-9]{64}$/.test(entry.sha256) &&
    Number.isSafeInteger(entry.schemaVersion) && entry.schemaVersion >= 0 &&
    (entry.revision === null || typeof entry.revision === 'string' && /^[0-9a-f]{7,64}$/i.test(entry.revision)));
}

// Use distinct successful generations, so a missed day cannot age out a good backup.
// Manual archives are held for operator review. Week boundaries are Monday UTC.
export function expiredBackups(verified: readonly BackupEntry[], now = Date.now()): BackupEntry[] {
  for (const entry of verified) validate(entry, now);
  requireValid(new Set(verified.map(entry => entry.id)).size === verified.length);
  const sorted = [...verified].sort((a, b) => b.id.localeCompare(a.id));
  const days = new Set<string>(), weeks = new Set<number>(), months = new Set<string>();
  const predeploy = sorted.find(entry => entry.kind === 'predeploy');
  return sorted.filter(entry => {
    if (entry.kind === 'manual' || entry === predeploy) return false;
    if (entry.kind === 'predeploy') return true;
    const day = entry.createdAt.slice(0, 10);
    const week = Math.floor((Date.parse(day) / 86400000 + 3) / 7);
    const month = day.slice(0, 7);
    if (days.has(day)) return true;
    if (days.size < 7) { days.add(day); return false; }
    if (weeks.has(week)) return true;
    if (weeks.size < 4) { weeks.add(week); return false; }
    if (months.has(month)) return true;
    if (months.size < 3) { months.add(month); return false; }
    return true;
  });
}

type S3Response = {
  PublicAccessBlockConfiguration?: Record<string, boolean>;
  OwnershipControls?: { Rules: { ObjectOwnership: string }[] };
  PolicyStatus?: { IsPublic: boolean };
  Contents?: { Key: string; Size: number; ETag: string }[];
  IsTruncated?: boolean;
  NextContinuationToken?: string;
  ServerSideEncryption?: string;
  ChecksumSHA256?: string;
  ContentLength?: number;
  ETag?: string;
};
type S3 = (operation: string, ...args: string[]) => Promise<S3Response>;
const exec = promisify(execFile);

function awsStorage(bucket: string): S3 {
  const { AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN, AWS_REGION, AWS_EXPECTED_BUCKET_OWNER } = process.env;
  if (!AWS_ACCESS_KEY_ID || !AWS_SECRET_ACCESS_KEY || !AWS_REGION || !/^[a-z]{2}(-gov)?-[a-z]+-\d$/.test(AWS_REGION) ||
      !AWS_EXPECTED_BUCKET_OWNER || !/^\d{12}$/.test(AWS_EXPECTED_BUCKET_OWNER) ||
      Object.keys(process.env).some(name => name.startsWith('AWS_ENDPOINT_URL'))) {
    throw new Error('Check the private backup owner, credentials and AWS region. Custom endpoints are forbidden.');
  }
  // No inherited profiles, endpoints, proxy overrides or unrelated server secrets.
  const env = {
    PATH: process.env.PATH, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN, AWS_REGION,
    AWS_CONFIG_FILE: '/dev/null', AWS_SHARED_CREDENTIALS_FILE: '/dev/null', AWS_IGNORE_CONFIGURED_ENDPOINT_URLS: 'true',
    AWS_EC2_METADATA_DISABLED: 'true', AWS_PAGER: '',
  };
  return async (operation, ...args) => {
    const { stdout } = await exec('aws', ['s3api', operation, '--bucket', bucket, '--expected-bucket-owner',
      AWS_EXPECTED_BUCKET_OWNER, '--output', 'json', ...args], { env, timeout: 600_000 });
    return stdout.trim() ? JSON.parse(stdout) : {};
  };
}

const checksum = (bytes: Buffer) => createHash('sha256').update(bytes).digest('base64');
const digest = (entry: BackupEntry) => Buffer.from(entry.sha256, 'hex').toString('base64');
const maxManifest = 2048;

export function parseManifest(file: string) {
  try {
    const stat = lstatSync(file);
    requireValid(stat.isFile() && stat.size <= maxManifest);
    const body = readFileSync(file);
    const entry: BackupEntry = JSON.parse(body.toString('utf8'));
    validate(entry, Date.now());
    requireValid(Object.keys(entry).sort().join() === 'bytes,createdAt,id,kind,revision,schemaVersion,sha256');
    return { entry, hash: checksum(body) };
  } catch {
    throw new Error('Missing or invalid backup manifest.');
  }
}

async function verifyStored(s3: S3, key: string, bytes: number, hash: string): Promise<string> {
  const head = await s3('head-object', '--key', key, '--checksum-mode', 'ENABLED');
  requireValid(head.ChecksumSHA256 === hash && head.ContentLength === bytes && head.ServerSideEncryption === 'AES256' && head.ETag);
  return head.ETag;
}

async function privateBucket(s3: S3) {
  const block = (await s3('get-public-access-block')).PublicAccessBlockConfiguration;
  requireValid(block?.BlockPublicAcls && block.IgnorePublicAcls && block.BlockPublicPolicy && block.RestrictPublicBuckets);
  requireValid((await s3('get-bucket-ownership-controls')).OwnershipControls?.Rules[0]?.ObjectOwnership === 'BucketOwnerEnforced');
  requireValid((await s3('get-bucket-policy-status')).PolicyStatus?.IsPublic === false);
}

async function inventory(s3: S3, prefix: string) {
  const files = new Map<string, { Size: number; ETag: string }>();
  const tokens = new Set<string>();
  let token: string | undefined;
  do {
    const page = await s3('list-objects-v2', '--prefix', prefix, '--no-paginate', ...(token ? ['--continuation-token', token] : []));
    for (const file of page.Contents ?? []) {
      if (!file.Key.startsWith(prefix)) continue;
      const [id, name, ...extra] = file.Key.slice(prefix.length).split('/');
      if (!backupId.test(id) || extra.length || (name !== 'manifest.json' && name !== 'snapshot.sqlite')) continue;
      requireValid(!files.has(file.Key) && file.ETag && file.Size > 0);
      files.set(file.Key, file);
    }
    if (page.IsTruncated === false) break;
    token = page.NextContinuationToken;
    if (!token || tokens.has(token)) throw new Error('Incomplete backup inventory.');
    tokens.add(token);
  } while (token);
  return files;
}

// An unchecked or incomplete upload never participates in retention.
export async function archiveBackup(directory: string, entry: BackupEntry, bucket: string, prefix: string, adapter?: S3): Promise<void> {
  requireValid(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) && /^airport-chaos\/(production|staging|local)\/$/.test(prefix));
  const s3 = adapter ?? awsStorage(bucket);
  const temp = mkdtempSync(join(tmpdir(), 'airport-chaos-archive-'));
  try {
    const snapshot = join(directory, 'snapshot.sqlite'), manifest = join(directory, 'manifest.json');
    const stat = lstatSync(snapshot);
    const local = parseManifest(manifest);
    requireValid(stat.isFile() && stat.size === entry.bytes &&
      Object.keys(local.entry).every(key => local.entry[key as keyof BackupEntry] === entry[key as keyof BackupEntry]));
    await privateBucket(s3);
    const files = await inventory(s3, prefix);
    const put = async (name: string, path: string, hash: string) => {
      const key = prefix + entry.id + '/' + name;
      if (!files.has(key)) {
        await s3('put-object', '--key', key, '--body', path, '--if-none-match', '*',
          '--server-side-encryption', 'AES256', '--checksum-algorithm', 'SHA256', '--checksum-sha256', hash);
      }
      await verifyStored(s3, key, lstatSync(path).size, hash);
    };
    await put('snapshot.sqlite', snapshot, digest(entry));
    await put('manifest.json', manifest, local.hash);

    // Only process exact manifest/database pairs in this service's prefix.
    // Recheck stored checksums and encryption before deciding on any deletions.
    const entries = [entry];
    const download = join(temp, 'manifest.json');
    for (const [key, file] of files) {
      if (!key.endsWith('/manifest.json')) continue;
      const id = key.slice(prefix.length).split('/')[0];
      if (id === entry.id) continue;
      const dbKey = prefix + id + '/snapshot.sqlite';
      const db = files.get(dbKey);
      requireValid(db && file.Size <= maxManifest);
      const marker = await s3('get-object', '--key', key, '--if-match', file.ETag, '--checksum-mode', 'ENABLED', download);
      const prior = parseManifest(download);
      requireValid(prior.entry.id === id && marker.ChecksumSHA256 === prior.hash && marker.ServerSideEncryption === 'AES256');
      requireValid(await verifyStored(s3, dbKey, prior.entry.bytes, digest(prior.entry)) === db.ETag);
      entries.push(prior.entry);
    }
    for (const old of expiredBackups(entries)) {
      if (old.id === entry.id) continue;
      for (const name of ['manifest.json', 'snapshot.sqlite']) {
        const key = prefix + old.id + '/' + name;
        await s3('delete-object', '--key', key, '--if-match', files.get(key)!.ETag);
      }
    }
  } catch {
    // execFile errors can contain object names, paths, CLI output and credentials.
    throw new Error('Private backup transfer, verification or retention failed. Keep the local copy.');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
