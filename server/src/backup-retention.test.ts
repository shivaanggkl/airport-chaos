import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { archiveBackup, expiredBackups, type BackupEntry } from './backup-retention.js';

const bucket = 'private-archive', prefix = 'airport-chaos/local/';
const snapshot = Buffer.from('synthetic snapshot bytes');
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest();
function backup(day: number, kind: BackupEntry['kind'] = 'daily'): BackupEntry {
  const createdAt = new Date(Date.UTC(2024, 0, day, 12)).toISOString();
  return { id: createdAt.replace(/[:.]/g, '-') + '_' + randomUUID(), createdAt, kind,
    bytes: snapshot.length, sha256: sha(snapshot).toString('hex'), schemaVersion: 1, revision: null };
}

test('seven daily, four weekly and three monthly verified generations survive successive pruning and missed days', () => {
  const before = backup(1, 'predeploy'), current = backup(187, 'predeploy'), manual = backup(2, 'manual');
  let kept = [before, manual];
  for (let day = 1; day <= 200; day++) {
    if (day === 187) kept.push(current);
    if (day % 9 === 0) continue; // Synthetic failed or missed jobs.
    kept.push(backup(day));
    const expired = expiredBackups(kept);
    kept = kept.filter(item => !expired.includes(item));
    assert.ok(kept.includes(manual) && kept.includes(day < 187 ? before : current));
  }
  assert.equal(kept.length, 16);
  assert.ok(!kept.includes(before));
  const daily = kept.filter(entry => entry.kind === 'daily').reverse();
  assert.deepEqual(daily.slice(0, 7).map(item => item.createdAt), [200,199,197,196,195,194,193].map(day=>backup(day).createdAt));
  assert.equal(new Set(daily.slice(7, 11).map(item => Math.floor((Date.parse(item.createdAt) / 86400000 + 3) / 7))).size, 4);
  assert.equal(new Set(daily.slice(11).map(item => item.createdAt.slice(0, 7))).size, 3);
  assert.deepEqual(expiredBackups(kept), []);
  assert.throws(() => expiredBackups([...kept, current]));
  assert.throws(() => expiredBackups([...kept, backup(500)], Date.UTC(2024, 7, 1)));
  assert.throws(() => expiredBackups([{ ...current, id: '../escape' }]));
  assert.throws(() => expiredBackups([{ ...current, createdAt: before.createdAt }]));
});

// In-memory S3 responses exercise publication, pagination, verification and guarded deletion without a network.
function storage() {
  const data = new Map<string, Buffer>();
  const operations: string[] = [];
  const flags = { public: false, corrupt: '', truncate: false };
  const insert = (entry: BackupEntry, base = prefix) => {
    data.set(base + entry.id + '/snapshot.sqlite', snapshot);
    data.set(base + entry.id + '/manifest.json', Buffer.from(JSON.stringify(entry)));
  };
  const run: NonNullable<Parameters<typeof archiveBackup>[4]> = async (op, ...args) => {
    const arg = (name: string) => args.includes(name) ? args[args.indexOf(name) + 1] : undefined;
    const key = arg('--key') ?? '';
    operations.push(op + ':' + key);
    if (op === 'get-public-access-block') return { PublicAccessBlockConfiguration: {
      BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true,
    } };
    if (op === 'get-bucket-ownership-controls') return { OwnershipControls: { Rules: [{ ObjectOwnership: 'BucketOwnerEnforced' }] } };
    if (op === 'get-bucket-policy-status') return { PolicyStatus: { IsPublic: flags.public } };
    if (op === 'list-objects-v2') {
      assert.equal(arg('--prefix'), prefix);
      const offset = Number(arg('--continuation-token') ?? 0);
      const Contents = [...data].slice(offset, offset + 3).map(([Key, value]) => ({ Key, Size: value.length, ETag: sha(value).toString('hex') }));
      return { Contents, IsTruncated: flags.truncate || offset + 3 < data.size,
        NextContinuationToken: flags.truncate ? undefined : String(offset + 3) };
    }
    assert.ok(key.startsWith(prefix));
    if (op === 'put-object') {
      const body = readFileSync(arg('--body')!);
      assert.equal(data.has(key), false);
      assert.equal(arg('--if-none-match'), '*');
      assert.equal(arg('--server-side-encryption'), 'AES256');
      assert.equal(arg('--checksum-sha256'), sha(body).toString('base64'));
      data.set(key, body);
      return {};
    }
    const bytes = data.get(key)!;
    const ETag = sha(bytes).toString('hex');
    if (op !== 'head-object') assert.equal(arg('--if-match'), ETag);
    if (op === 'delete-object') { data.delete(key); return {}; }
    if (op === 'get-object') writeFileSync(args.at(-1)!, bytes);
    assert.equal(arg('--checksum-mode'), 'ENABLED');
    return { ETag, ChecksumSHA256: key === flags.corrupt ? 'broken' : sha(bytes).toString('base64'),
      ServerSideEncryption: 'AES256', ContentLength: bytes.length };
  };
  return { run, data, operations, flags, insert };
}

test('S3 publishes the verified database first, retries safely and prunes only complete, verified pairs under the exact prefix', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'archive-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { run, data, operations, flags, insert } = storage();
  const prior = backup(1, 'predeploy'), current = backup(2, 'predeploy');
  insert(prior);
  insert(prior, 'airport-chaos/production/');
  data.set(prefix + 'other/manifest.json', snapshot);
  data.set(prefix + backup(3).id + '/snapshot.sqlite', snapshot); // Unpublished upload.
  const initial = new Map(data);
  writeFileSync(join(dir, 'snapshot.sqlite'), snapshot);
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(current));
  const publish = () => archiveBackup(dir, current, bucket, prefix, run);
  await assert.rejects(archiveBackup(dir, current, bucket, prefix + '../production/', run));
  await assert.rejects(archiveBackup(dir, current, 'https://arbitrary', prefix, run));
  assert.equal(operations.length, 0);
  flags.public = true;
  await assert.rejects(publish());
  flags.public = false;
  flags.truncate = true;
  await assert.rejects(publish());
  flags.truncate = false;
  assert.deepEqual(data, initial);
  flags.corrupt = prefix + current.id + '/snapshot.sqlite';
  await assert.rejects(publish());
  assert.ok(!data.has(prefix + current.id + '/manifest.json'));
  flags.corrupt = prefix + current.id + '/manifest.json';
  await assert.rejects(publish());
  flags.corrupt = prefix + prior.id + '/snapshot.sqlite';
  await assert.rejects(publish());
  assert.ok(!operations.some(name => name.startsWith('delete-object:')));
  flags.corrupt = '';
  await publish();
  assert.equal(operations.filter(name => name.startsWith('put-object:')).length, 2);
  assert.deepEqual(operations.filter(name => name.startsWith('delete-object:')), [
    'delete-object:' + prefix + prior.id + '/manifest.json', 'delete-object:' + prefix + prior.id + '/snapshot.sqlite',
  ]);
  assert.equal(data.size, initial.size);
  assert.ok(data.has(prefix + current.id + '/manifest.json'));
  assert.deepEqual(readFileSync(join(dir, 'snapshot.sqlite')), snapshot);
});
