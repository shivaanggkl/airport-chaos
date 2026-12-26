import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { S3 } from '@aws-sdk/client-s3';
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

test('a catch-up before 03:00 and the scheduled run that morning keep distinct daily slots', () => {
  const catchup = backup(6);
  catchup.createdAt = catchup.createdAt.replace('T12:', 'T02:');
  catchup.id = catchup.id.replace('T12-', 'T02-');
  assert.deepEqual(expiredBackups([catchup, backup(6)]), []);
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
  const run: NonNullable<Parameters<typeof archiveBackup>[4]> = async input => {
    const op = input.op;
    const key = 'key' in input ? input.key : '';
    operations.push(op + ':' + key);
    if (op === 'get-public-access-block') return { PublicAccessBlockConfiguration: {
      BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true,
    } };
    if (op === 'get-bucket-ownership-controls') return { OwnershipControls: { Rules: [{ ObjectOwnership: 'BucketOwnerEnforced' }] } };
    if (op === 'get-bucket-policy-status') return { PolicyStatus: { IsPublic: flags.public } };
    if (op === 'list-objects-v2') {
      assert.equal(input.prefix, prefix);
      const offset = Number(input.token ?? 0);
      const Contents = [...data].slice(offset, offset + 3).map(([Key, value]) => ({ Key, Size: value.length, ETag: sha(value).toString('hex') }));
      return { Contents, IsTruncated: flags.truncate || offset + 3 < data.size,
        NextContinuationToken: flags.truncate ? undefined : String(offset + 3) };
    }
    assert.ok(key.startsWith(prefix));
    if (op === 'put-object') {
      const body = readFileSync(input.path);
      assert.equal(data.has(key), false);
      assert.equal(input.sha256, sha(body).toString('base64'));
      data.set(key, body);
      return {};
    }
    const bytes = data.get(key)!;
    const ETag = sha(bytes).toString('hex');
    if (op !== 'head-object') { assert.ok('etag' in input); assert.equal(input.etag, ETag); }
    if (op === 'delete-object') { data.delete(key); return {}; }
    return { ETag, manifest: op === 'get-object' ? bytes : undefined, ChecksumSHA256: key === flags.corrupt ? 'broken' : sha(bytes).toString('base64'),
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

test('a lost upload acknowledgement and interrupted rotation resume without deleting unrelated partial uploads', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'archive-retry-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { run, data, operations, flags, insert } = storage();
  const previous = backup(1, 'predeploy'), current = backup(2, 'predeploy');
  insert(previous);
  const oldKey = prefix + previous.id + '/snapshot.sqlite';
  const newKey = prefix + current.id + '/snapshot.sqlite';
  const unrelated = prefix + backup(3).id + '/snapshot.sqlite';
  data.set(unrelated, snapshot);
  writeFileSync(join(dir, 'snapshot.sqlite'), snapshot);
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(current));

  await assert.rejects(archiveBackup(dir, current, bucket, prefix, async input => {
    const response = await run(input);
    if (input.op === 'put-object') throw new Error('lost acknowledgement');
    return response;
  }), /Private backup transfer/);
  assert.ok(data.has(newKey) && data.has(oldKey) && data.has(prefix + previous.id + '/manifest.json'));
  await assert.rejects(archiveBackup(dir, current, bucket, prefix, async input => {
    if (input.op === 'delete-object' && input.key === oldKey) throw new Error('worker stopped');
    return run(input);
  }), /Private backup transfer/);
  assert.ok(data.has(oldKey) && !data.has(prefix + previous.id + '/manifest.json'));
  assert.ok(data.has(newKey) && data.has(prefix + current.id + '/manifest.json'));

  flags.corrupt = oldKey;
  await assert.rejects(archiveBackup(dir, current, bucket, prefix, run));
  assert.ok(data.has(oldKey));
  flags.corrupt = '';
  await archiveBackup(dir, current, bucket, prefix, run);
  assert.equal(operations.filter(op => op.startsWith('put-object:')).length, 2);
  assert.deepEqual([...data.keys()].sort(), [unrelated, newKey, prefix + current.id + '/manifest.json'].sort());
});

test('the SDK streams signed, conditional, encrypted uploads to the pinned AWS region and owner', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'archive-sdk-'));
  const env = process.env;
  process.env = { AWS_REGION: 'us-west-2', AWS_EXPECTED_BUCKET_OWNER: '000000000000',
    AWS_ACCESS_KEY_ID: 'synthetic', AWS_SECRET_ACCESS_KEY: 'synthetic' };
  const client = new S3({ region: 'us-west-2' });
  t.after(() => { process.env = env; client.destroy(); rmSync(dir, { recursive: true, force: true }); });
  // Cross the cache window and end mid-block. Distinct blocks also catch
  // premature buffer reuse by the stream or the transport.
  const snapshot = Buffer.alloc(8 * 1024 * 1024 + 113);
  for (let offset = 0; offset < snapshot.length; offset += 65536) snapshot.writeUInt32LE(offset, offset);
  const entry = { ...backup(1), bytes: snapshot.length, sha256: sha(snapshot).toString('hex') };
  writeFileSync(join(dir, 'snapshot.sqlite'), snapshot);
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(entry));
  const uploads = new Map<string, Buffer>();
  const checked: string[] = [];
  const transport = Object.getPrototypeOf(client.config.requestHandler);
  // Stop at the HTTP boundary. Exercise SDK request signing and response parsing.
  t.mock.method(transport, 'handle', async (request: import('node:http').ClientRequest & {
    hostname: string; protocol: string; headers: Record<string, string>; query: Record<string, string>; body: Readable;
  }) => {
    const { method, headers, query, path } = request;
    assert.equal(request.protocol, 'https:');
    assert.equal(request.hostname, bucket + '.s3.us-west-2.amazonaws.com');
    assert.equal(headers['x-amz-expected-bucket-owner'], '000000000000');
    assert.ok(headers.authorization?.startsWith('AWS4-HMAC-SHA256 '));
    const result: Record<string, string> = {};
    let xml = '';
    if ('publicAccessBlock' in query) xml = '<PublicAccessBlockConfiguration><BlockPublicAcls>true</BlockPublicAcls><BlockPublicPolicy>true</BlockPublicPolicy><IgnorePublicAcls>true</IgnorePublicAcls><RestrictPublicBuckets>true</RestrictPublicBuckets></PublicAccessBlockConfiguration>';
    else if ('ownershipControls' in query) xml = '<OwnershipControls><Rule><ObjectOwnership>BucketOwnerEnforced</ObjectOwnership></Rule></OwnershipControls>';
    else if ('policyStatus' in query) xml = '<PolicyStatus><IsPublic>false</IsPublic></PolicyStatus>';
    else if (query['list-type'] === '2') {
      assert.equal(query.prefix, prefix);
      xml = '<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>';
    } else if (method === 'PUT') {
      assert.equal(headers['if-none-match'], '*');
      assert.equal(headers['x-amz-server-side-encryption'], 'AES256');
      assert.ok(request.body instanceof Readable);
      const data = await buffer(request.body);
      assert.equal(headers['x-amz-checksum-sha256'], sha(data).toString('base64'));
      uploads.set(path, data);
    } else {
      assert.equal(method, 'HEAD');
      assert.equal(headers['x-amz-checksum-mode'], 'ENABLED');
      const data = uploads.get(path)!;
      Object.assign(result, { 'content-length': String(data.length), etag: 'fixture',
        'x-amz-checksum-sha256': sha(data).toString('base64'), 'x-amz-server-side-encryption': 'AES256' });
      checked.push(path);
    }
    return { response: { statusCode: 200, headers: result, body: Readable.from([Buffer.from(xml)]) } };
  });
  process.env.AWS_ENDPOINT_URL = 'https://example.invalid';
  await assert.rejects(archiveBackup(dir, entry, bucket, prefix));
  delete process.env.AWS_ENDPOINT_URL;
  await archiveBackup(dir, entry, bucket, prefix);
  const base = '/' + prefix + entry.id + '/';
  assert.deepEqual(checked, [base + 'snapshot.sqlite', base + 'manifest.json']);
  assert.deepEqual(uploads.get(checked[0]), snapshot);
});
