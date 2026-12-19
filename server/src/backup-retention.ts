import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { closeSync, constants, createReadStream, lstatSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';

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

// A catch-up before 03:00 UTC belongs to the preceding scheduled day.
export const dailyPeriod = (iso: string) => Math.floor((Date.parse(iso) - 3 * 3600_000) / 86_400_000);

// Use distinct successful generations, so a missed day cannot age out a good backup.
// Manual archives are held for operator review. Weeks start with Monday's run.
export function expiredBackups(verified: readonly BackupEntry[], now = Date.now()): BackupEntry[] {
  for (const entry of verified) validate(entry, now);
  requireValid(new Set(verified.map(entry => entry.id)).size === verified.length);
  const sorted = [...verified].sort((a, b) => b.id.localeCompare(a.id));
  const days = new Set<number>(), weeks = new Set<number>(), months = new Set<string>();
  const predeploy = sorted.find(entry => entry.kind === 'predeploy');
  return sorted.filter(entry => {
    if (entry.kind === 'manual' || entry === predeploy) return false;
    if (entry.kind === 'predeploy') return true;
    const day = dailyPeriod(entry.createdAt);
    const week = Math.floor((day + 3) / 7);
    const month = new Date(day * 86400000).toISOString().slice(0, 7);
    if (days.has(day)) return true;
    if (days.size < 7) { days.add(day); return false; }
    if (weeks.has(week)) return true;
    if (weeks.size < 4) { weeks.add(week); return false; }
    if (months.has(month)) return true;
    if (months.size < 3) { months.add(month); return false; }
    return true;
  });
}

type Request =
  | { op: 'get-public-access-block' | 'get-bucket-ownership-controls' | 'get-bucket-policy-status' }
  | { op: 'list-objects-v2'; prefix: string; token?: string }
  | { op: 'head-object'; key: string }
  | { op: 'get-object' | 'delete-object'; key: string; etag: string }
  | { op: 'put-object'; key: string; path: string; sha256: string };

type S3 = ((request: Request) => Promise<{
  PublicAccessBlockConfiguration?: import('@aws-sdk/client-s3').PublicAccessBlockConfiguration;
  OwnershipControls?: import('@aws-sdk/client-s3').OwnershipControls;
  PolicyStatus?: import('@aws-sdk/client-s3').PolicyStatus;
  Contents?: import('@aws-sdk/client-s3')._Object[];
  IsTruncated?: boolean;
  NextContinuationToken?: string;
  ServerSideEncryption?: string;
  ChecksumSHA256?: string;
  ContentLength?: number;
  ETag?: string;
  manifest?: Buffer;
}>) & { close?: () => void };

const cacheWindow = 8 * 1024 * 1024;

// GNU dd count=0 reads no bytes. On Linux it advises the kernel to discard
// clean pages of this sealed snapshot only. Never pass the live database,
// a path, credentials, or a writable descriptor to the helper.
function releaseSnapshotCache(path: string) {
  if (process.platform !== 'linux') return;
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    spawnSync('/usr/bin/dd', ['iflag=nocache', 'count=0'], {
      env: {}, stdio: [fd, 'ignore', 'ignore'], timeout: 2000, killSignal: 'SIGKILL',
    }); // Advisory only. The scheduler enforces memory limits independently.
  } finally { closeSync(fd); }
}

async function* uploadSnapshot(path: string) {
  let buffered = 0;
  for await (const chunk of createReadStream(path, { highWaterMark: 256 * 1024 })) {
    yield chunk;
    buffered += chunk.length;
    if (buffered >= cacheWindow) {
      releaseSnapshotCache(path);
      buffered = 0;
    }
    // Limit bursts of disk and network work on a shared half CPU.
    await delay(20);
  }
}

// Only the archive worker loads the SDK. Never inherit profiles, bucket owners
// or custom endpoints. One bounded stream per upload, no whole-database buffer.
async function awsStorage(bucket: string): Promise<S3> {
  const { AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN, AWS_REGION, AWS_EXPECTED_BUCKET_OWNER } = process.env;
  requireValid(AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY && AWS_REGION && /^[a-z]{2}(-gov)?-[a-z]+-\d$/.test(AWS_REGION) &&
    AWS_EXPECTED_BUCKET_OWNER && /^\d{12}$/.test(AWS_EXPECTED_BUCKET_OWNER) &&
    !Object.keys(process.env).some(name => name.startsWith('AWS_ENDPOINT_URL')));
  const { S3 } = await import('@aws-sdk/client-s3');
  const client = new S3({
    region: AWS_REGION, endpoint: 'https://s3.' + AWS_REGION + '.amazonaws.com',
    credentials: { accessKeyId: AWS_ACCESS_KEY_ID, secretAccessKey: AWS_SECRET_ACCESS_KEY, sessionToken: AWS_SESSION_TOKEN },
    followRegionRedirects: false, maxAttempts: 1, requestHandler: { connectionTimeout: 10_000, socketTimeout: 60_000 },
  });
  const base = { Bucket: bucket, ExpectedBucketOwner: AWS_EXPECTED_BUCKET_OWNER };
  const request: S3 = async input => {
    switch (input.op) {
      case 'get-public-access-block': return client.getPublicAccessBlock(base);
      case 'get-bucket-ownership-controls': return client.getBucketOwnershipControls(base);
      case 'get-bucket-policy-status': return client.getBucketPolicyStatus(base);
      case 'list-objects-v2': return client.listObjectsV2({ ...base, Prefix: input.prefix, ContinuationToken: input.token });
      case 'head-object': return client.headObject({ ...base, Key: input.key, ChecksumMode: 'ENABLED' });
      case 'delete-object':
        await client.deleteObject({ ...base, Key: input.key, IfMatch: input.etag });
        return {};
      case 'get-object': {
        const result = await client.getObject({ ...base, Key: input.key, IfMatch: input.etag, ChecksumMode: 'ENABLED' });
        requireValid(result.Body && result.ContentLength && result.ContentLength <= maxManifest);
        return { ...result, manifest: Buffer.from(await result.Body.transformToByteArray()) };
      }
      case 'put-object': {
        const body = input.path.endsWith('/snapshot.sqlite')
          ? Readable.from(uploadSnapshot(input.path), { objectMode: false })
          : createReadStream(input.path);
        try {
          return await client.putObject({ ...base, Key: input.key, Body: body, ContentLength: lstatSync(input.path).size,
            IfNoneMatch: '*', ServerSideEncryption: 'AES256', ChecksumAlgorithm: 'SHA256', ChecksumSHA256: input.sha256 });
        } finally { body.destroy(); }
      }
    }
  };
  request.close = () => client.destroy();
  return request;
}

const checksum = (bytes: Buffer) => createHash('sha256').update(bytes).digest('base64');
const digest = (entry: BackupEntry) => Buffer.from(entry.sha256, 'hex').toString('base64');
const maxManifest = 2048;

export function parseManifest(file: string) {
  try {
    const stat = lstatSync(file);
    requireValid(stat.isFile() && stat.size <= maxManifest);
    return decodeManifest(readFileSync(file));
  } catch {
    throw new Error('Missing or invalid backup manifest.');
  }
}

function decodeManifest(body: Buffer) {
  requireValid(body.length <= maxManifest);
  const entry: BackupEntry = JSON.parse(body.toString('utf8'));
  validate(entry, Date.now());
  requireValid(Object.keys(entry).sort().join() === 'bytes,createdAt,id,kind,revision,schemaVersion,sha256');
  return { entry, hash: checksum(body) };
}

async function verifyStored(s3: S3, key: string, bytes: number, hash: string): Promise<string> {
  const head = await s3({ op: 'head-object', key });
  requireValid(head.ChecksumSHA256 === hash && head.ContentLength === bytes && head.ServerSideEncryption === 'AES256' && head.ETag);
  return head.ETag;
}

async function privateBucket(s3: S3) {
  const block = (await s3({ op: 'get-public-access-block' })).PublicAccessBlockConfiguration;
  requireValid(block?.BlockPublicAcls && block.IgnorePublicAcls && block.BlockPublicPolicy && block.RestrictPublicBuckets);
  requireValid((await s3({ op: 'get-bucket-ownership-controls' })).OwnershipControls?.Rules?.[0]?.ObjectOwnership === 'BucketOwnerEnforced');
  requireValid((await s3({ op: 'get-bucket-policy-status' })).PolicyStatus?.IsPublic === false);
}

async function inventory(s3: S3, prefix: string) {
  const files = new Map<string, { Size: number; ETag: string }>();
  const tokens = new Set<string>();
  let token: string | undefined;
  do {
    const page = await s3({ op: 'list-objects-v2', prefix, token });
    for (const file of page.Contents ?? []) {
      requireValid(file.Key);
      if (!file.Key.startsWith(prefix)) continue;
      const [id, name, ...extra] = file.Key.slice(prefix.length).split('/');
      if (!backupId.test(id) || extra.length || (name !== 'manifest.json' && name !== 'snapshot.sqlite')) continue;
      requireValid(!files.has(file.Key) && file.ETag && file.Size && file.Size > 0);
      files.set(file.Key, { Size: file.Size, ETag: file.ETag });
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
  let store: S3 | undefined;
  try {
    const snapshot = join(directory, 'snapshot.sqlite'), manifest = join(directory, 'manifest.json');
    const stat = lstatSync(snapshot);
    const local = parseManifest(manifest);
    requireValid(stat.isFile() && stat.size === entry.bytes &&
      Object.keys(local.entry).every(key => local.entry[key as keyof BackupEntry] === entry[key as keyof BackupEntry]));
    if (!adapter && entry.bytes >= cacheWindow) releaseSnapshotCache(snapshot);
    const s3 = store = adapter ?? await awsStorage(bucket);
    await privateBucket(s3);
    const files = await inventory(s3, prefix);
    const put = async (name: string, path: string, hash: string) => {
      const key = prefix + entry.id + '/' + name;
      if (!files.has(key)) {
        await s3({ op: 'put-object', key, path, sha256: hash });
      }
      await verifyStored(s3, key, lstatSync(path).size, hash);
    };
    await put('snapshot.sqlite', snapshot, digest(entry));
    await put('manifest.json', manifest, local.hash);

    // Only process exact manifest/database pairs in this service's prefix.
    // Recheck stored checksums and encryption before deciding on any deletions.
    const entries = [entry];
    for (const [key, file] of files) {
      if (!key.endsWith('/manifest.json')) continue;
      const id = key.slice(prefix.length).split('/')[0];
      if (id === entry.id) continue;
      const dbKey = prefix + id + '/snapshot.sqlite';
      const db = files.get(dbKey);
      requireValid(db && file.Size <= maxManifest);
      const marker = await s3({ op: 'get-object', key, etag: file.ETag });
      requireValid(marker.manifest?.length === file.Size);
      const prior = decodeManifest(marker.manifest);
      requireValid(prior.entry.id === id && marker.ChecksumSHA256 === prior.hash && marker.ServerSideEncryption === 'AES256');
      requireValid(await verifyStored(s3, dbKey, prior.entry.bytes, digest(prior.entry)) === db.ETag);
      entries.push(prior.entry);
    }
    // Each expired pair takes two conditional deletes. Only resume an orphaned
    // second delete with this job's private, destination-specific evidence.
    const scope = createHash('sha256').update(bucket + '/' + prefix).digest('hex');
    const pruning = join(directory, '.prune-' + scope);
    if (lstatSync(pruning, { throwIfNoEntry: false })) {
      const { entry: previous } = parseManifest(pruning);
      const base = prefix + previous.id + '/';
      const key = base + 'snapshot.sqlite';
      const db = files.get(key);
      if (db && !files.has(base + 'manifest.json')) {
        requireValid(previous.id !== entry.id && expiredBackups([...entries, previous]).includes(previous));
        requireValid(await verifyStored(s3, key, previous.bytes, digest(previous)) === db.ETag);
        await s3({ op: 'delete-object', key, etag: db.ETag });
      }
      rmSync(pruning);
    }
    for (const old of expiredBackups(entries)) {
      if (old.id === entry.id) continue;
      rmSync(pruning + '.tmp', { force: true });
      writeFileSync(pruning + '.tmp', JSON.stringify(old), { flag: 'wx', mode: 0o600, flush: true });
      renameSync(pruning + '.tmp', pruning);
      for (const name of ['manifest.json', 'snapshot.sqlite']) {
        const key = prefix + old.id + '/' + name;
        await s3({ op: 'delete-object', key, etag: files.get(key)!.ETag });
      }
      rmSync(pruning);
    }
  } catch {
    // Keep provider and filesystem details out of operational logs.
    throw new Error('Private backup transfer, verification or retention failed. Keep the local copy.');
  } finally {
    store?.close?.();
  }
}
