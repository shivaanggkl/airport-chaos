import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { SponsorshipInquiryStore, validateSponsorshipInquiry } from './sponsorship-inquiries.js';
import {advertisingWaitlistConsent,advertisingEmailWaitlistConsent} from '../../shared/advertising-packages.mjs';

const valid = {
  companyName: 'Example Flight Co', contactName: 'Test Operator', workEmail: 'pilot@example.com',
  website: 'https://example.com', interest: 'HUB', message: 'We would like to discuss a Hub placement.',
};

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>(resolveWait => server.listen(0, '127.0.0.1', resolveWait));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  await new Promise<void>(resolveWait => server.close(() => resolveWait()));
  return address.port;
}

async function runServer(db: string, enabled: boolean, perform: (url: string) => Promise<void>): Promise<void> {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['--import', 'tsx', 'server/src/index.ts'], {
    cwd: resolve(import.meta.dirname, '../..'),
    env: { ...process.env, PORT: String(port), AIRPORT_CHAOS_PROFILE_DB: db, AIRPORT_CHAOS_DEV_QA: '1', AIRPORT_CHAOS_WEB_ORIGIN: origin,
      SPONSORSHIP_PUBLIC_INQUIRIES_ENABLED: enabled ? 'true' : 'false', NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', chunk => { output += String(chunk); });
  child.stderr.on('data', chunk => { output += String(chunk); });
  try {
    const deadline = Date.now() + 15_000;
    while (!output.includes('listening') && Date.now() < deadline && child.exitCode === null)
      await new Promise(resolveWait => setTimeout(resolveWait, 50));
    assert.equal(child.exitCode, null, output);
    assert.match(output, /listening/);
    await perform(origin);
    assert.equal(output.includes('pilot@example.com'), false, 'Contact information must not reach general logs');
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise(resolveWait => child.once('exit', resolveWait));
      child.kill('SIGTERM');
      await exited;
    }
  }
}

// Inject the write failure only after startup has validated the unmodified test schema.
function rejectInquiryWrites(path: string): void {
  const db = new DatabaseSync(path);
  try {
    db.exec("CREATE TRIGGER sponsorship_write_fail BEFORE INSERT ON sponsorship_inquiries BEGIN SELECT RAISE(FAIL, 'storage unavailable'); END;");
  } finally { db.close(); }
}

function post(origin: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${origin}/api/sponsorship/inquiries`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

test('validates fields, HTTPS host, enums and unknown values', () => {
  assert.equal(validateSponsorshipInquiry(valid)?.workEmail, 'pilot@example.com');
  for (const patch of [
    { companyName: 'x' }, { companyName: '<script>' }, { companyName: 'Bad\nName' }, { workEmail: 'bad' },
    { website: 'http://example.com' }, { website: 'https://localhost' },
    { website: 'https://127.0.0.1' }, { website: 'https://user:secret@example.com' },
    { website: 'https://host.local' }, { website: 'https://admin.localhost' }, { website: 'https://router.home.arpa' },
    { interest: 'OTHER' }, { message: 'short' },
  ]) {
    const sample = { ...valid, ...patch };
    if (patch.companyName === '<script>') assert.ok(validateSponsorshipInquiry(sample));
    else assert.equal(validateSponsorshipInquiry(sample), undefined, JSON.stringify(patch));
  }
  assert.equal(validateSponsorshipInquiry({ ...valid, arbitrary: true }), undefined);
});

test('SQLite inquiries survive reopening and enforce one per email per hour', () => {
  const dir = mkdtempSync(join(tmpdir(), 'airport-sponsor-unit-'));
  const db = join(dir, 'test.sqlite');
  try {
    const input = validateSponsorshipInquiry(valid)!;
    const store = new SponsorshipInquiryStore(db);
    const created = store.create(input, new Date('2026-10-28T12:00:00Z'));
    assert.ok('id' in created);
    assert.equal(store.list().length, 1);
    assert.ok('limited' in store.create(input, new Date('2026-10-28T12:00:02Z')));
    store.close();
    const reopened = new SponsorshipInquiryStore(db);
    assert.equal(reopened.get(created.id)?.status, 'NEW');
    assert.equal(reopened.updateStatus(created.id, 'CONTACTED'), true);
    assert.equal(reopened.get(created.id)?.status, 'CONTACTED');
    assert.ok('id' in reopened.create(input, new Date('2026-10-28T13:00:01Z')));
    const hostileText = validateSponsorshipInquiry({ ...valid, companyName: "Test'); DROP TABLE sponsorship_inquiries;--", workEmail: 'other@example.com', message: '<script>alert(1)</script>' })!;
    const hostileRecord = reopened.create(hostileText);
    assert.ok('id' in hostileRecord);
    assert.equal(reopened.get(hostileRecord.id)?.message, '<script>alert(1)</script>');
    assert.equal(reopened.list().length, 3);
    reopened.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('public API enforces gate, origin, validation, cap, rate and durable response', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'airport-sponsor-api-'));
  const db = join(dir, 'test.sqlite');
  try {
    await runServer(db, false, async origin => {
      assert.deepEqual(await (await fetch(`${origin}/api/sponsorship/inquiries`)).json(), { available: false });
      assert.equal((await post(origin, valid)).status, 503);
    });
    await runServer(db, true, async origin => {
      assert.match(await (await fetch(`${origin}/advertise`)).text(), /Advertise in Airport Chaos/);
      assert.match(await (await fetch(`${origin}/sponsors`)).text(), /Advertise in Airport Chaos/);
      assert.deepEqual(await (await fetch(`${origin}/api/sponsorship/inquiries`)).json(), { available: true });
      assert.equal((await post(origin, valid, { Origin: 'https://evil.example' })).status, 403);
      assert.equal((await post(origin, valid, { Origin: '' })).status, 403);
      assert.equal((await post(origin, valid, { 'Content-Type': 'text/plain' })).status, 415);
      assert.equal((await post(origin, { ...valid, interest: 'INVALID' })).status, 400);
      assert.equal((await post(origin, { ...valid, website: 'https://127.0.0.1' })).status, 400);
      assert.equal((await post(origin, '{broken')).status, 400);
      assert.equal((await post(origin, 'a'.repeat(5_000))).status, 413);
      const oversizedStream = new ReadableStream<Uint8Array>({
        start(controller) { controller.enqueue(new TextEncoder().encode('a'.repeat(5_000))); controller.close(); },
      });
      assert.equal((await fetch(`${origin}/api/sponsorship/inquiries`, {
        method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
        body: oversizedStream, duplex: 'half',
      } as RequestInit & { duplex: 'half' })).status, 413);
      const first = await post(origin, valid);
      assert.equal(first.status, 201);
      const result = await first.json() as { requestId?: string; status?: string };
      assert.match(result.requestId ?? '', /^[0-9a-f-]{36}$/);
      assert.equal(result.status, 'RECEIVED');
      assert.equal((await post(origin, valid)).status, 429);
      assert.equal((await post(origin, { ...valid, workEmail: 'second@example.com' })).status, 201);
      assert.equal((await post(origin, { ...valid, workEmail: 'third@example.com' })).status, 429);
      assert.equal((await fetch(`${origin}/api/sponsorship/inquiries`, { headers: { Origin: origin } })).status, 200);
      assert.equal((await fetch(`${origin}/api/sponsorship/inquiries/${result.requestId}`)).status, 404);
    });
    const store = new SponsorshipInquiryStore(db);
    assert.equal(store.list().length, 2);
    store.close();
    await runServer(db, true, async origin => {
      rejectInquiryWrites(db);
      const response = await post(origin, { ...valid, workEmail: 'failure@example.com' });
      assert.equal(response.status, 503);
      assert.equal(JSON.stringify(await response.json()).includes('failure@example.com'), false);
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

const waitlist = {requestKind:'WAITLIST',packageId:'HUB_SPOTLIGHT',emailConsent:true,companyName:'Waitlist Company',workEmail:'waitlist@example.com'};

test('waitlist permits only the two canonical packages, explicit consent and valid business fields',()=>{
  const hub=validateSponsorshipInquiry(waitlist)!;
  assert.equal(hub.interest,'HUB');assert.equal(hub.message,'');
  const dallas=validateSponsorshipInquiry({...waitlist,packageId:'DALLAS_NETWORK',message:'Hi'})!;
  assert.equal(dallas.interest,'DALLAS');assert.equal(dallas.message,'Hi');
  for(const patch of [{packageId:'CITY_PARTNER'},{packageId:'HUB'},{packageId:199},{packageId:{id:'HUB_SPOTLIGHT'}},
    {emailConsent:false},{emailConsent:undefined},{emailConsent:'true'},{companyName:'x'},{workEmail:'invalid'},
    {website:'http://example.com'},{website:'https://localhost'},{website:'https://127.0.0.1'},
    {message:1},{message:'x'.repeat(1001)},{price:1},{durationDays:365},{interest:'DALLAS'},
    {consentedAt:'2000-01-01T00:00:00.000Z'},{consentText:'Different consent'},{requestKind:'PURCHASE'}])
      assert.equal(validateSponsorshipInquiry({...waitlist,...patch}),undefined,JSON.stringify(patch));
});

test('additive migration preserves historical inquiries and stores server consent for operators',()=>{
  const dir=mkdtempSync(join(tmpdir(),'airport-waitlist-migrate-')),db=join(dir,'test.sqlite');
  try {
    const legacy=new DatabaseSync(db);
    legacy.exec(`CREATE TABLE sponsorship_inquiries (id TEXT PRIMARY KEY,company_name TEXT NOT NULL,contact_name TEXT,work_email TEXT NOT NULL,website TEXT,interest TEXT NOT NULL CHECK(interest IN ('HUB','DALLAS','CITY_PARTNER','UNSURE')),message TEXT NOT NULL,created_at TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'NEW');
      INSERT INTO sponsorship_inquiries VALUES ('historical','Old Company',NULL,'old@example.com',NULL,'CITY_PARTNER','Historical request','2026-01-01T00:00:00.000Z','CONTACTED');`);
    legacy.close();
    const store=new SponsorshipInquiryStore(db),old=store.get('historical')!;
    assert.equal(old.interest,'CITY_PARTNER');assert.equal(old.status,'CONTACTED');assert.equal(old.message,'Historical request');
    assert.equal(old.requestKind,'INQUIRY');assert.equal(old.packageId,null);assert.equal(old.emailConsent,null);assert.equal(old.consentedAt,null);assert.equal(old.consentText,null);
    const now=new Date('2026-11-25T12:00:00.000Z'),created=store.create(validateSponsorshipInquiry(waitlist)!,now);
    assert.ok('id' in created);const saved=store.get(created.id)!;
    assert.equal(saved.requestKind,'WAITLIST');assert.equal(saved.packageId,'HUB_SPOTLIGHT');assert.equal(saved.emailConsent,true);
    assert.equal(saved.consentedAt,now.toISOString());assert.equal(saved.consentText,advertisingWaitlistConsent);
    assert.ok('limited' in store.create(validateSponsorshipInquiry({...waitlist,packageId:'DALLAS_NETWORK'})!,now));
    assert.equal(store.updateStatus(created.id,'CONTACTED'),true);store.close();
    const reopened=new SponsorshipInquiryStore(db);assert.equal(reopened.list().length,2);assert.equal(reopened.get(created.id)?.status,'CONTACTED');assert.equal(reopened.get(created.id)?.emailConsent,true);reopened.close();
    const view=awaitOperator(db,'view',created.id);assert.equal(JSON.parse(view).packageId,'HUB_SPOTLIGHT');assert.equal(JSON.parse(view).consentText,advertisingWaitlistConsent);
    assert.match(awaitOperator(db,'list'),/WAITLIST/);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
function awaitOperator(db:string,...args:string[]):string {
  const result=spawnSync(process.execPath,['--import','tsx','server/src/sponsorship-inquiries-cli.ts',...args],{env:{...process.env,AIRPORT_CHAOS_PROFILE_DB:db},encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);return result.stdout;
}

test('waitlist API keeps the collection gate, validation and rate limits and confirms durable storage only',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'airport-waitlist-api-')),db=join(dir,'test.sqlite');
  try {
    await runServer(db,false,async origin=>{assert.equal((await post(origin,waitlist)).status,503);});
    await runServer(db,true,async origin=>{
      assert.equal((await post(origin,{...waitlist,emailConsent:false})).status,400);
      assert.equal((await post(origin,{...waitlist,packageId:'CITY_PARTNER'})).status,400);
      assert.equal((await post(origin,{...waitlist,price:1})).status,400);
      assert.equal((await post(origin,waitlist,{Origin:'https://evil.example'})).status,403);
      const response=await post(origin,waitlist);assert.equal(response.status,201);
      const result=await response.json() as {requestId:string;status:string};assert.equal(result.status,'RECEIVED');
      const store=new SponsorshipInquiryStore(db);assert.equal(store.get(result.requestId)?.packageId,'HUB_SPOTLIGHT');assert.equal(store.get(result.requestId)?.emailConsent,true);store.close();
      assert.equal((await post(origin,waitlist)).status,429);
      assert.equal((await post(origin,{...waitlist,packageId:'DALLAS_NETWORK',workEmail:'dallas@example.com'})).status,201);
      assert.equal((await post(origin,{...waitlist,workEmail:'third@example.com'})).status,429);
    });
    await runServer(db,true,async origin=>{
      rejectInquiryWrites(db);
      assert.equal((await post(origin,{...waitlist,workEmail:'failure@example.com'})).status,503);
    });
    const store=new SponsorshipInquiryStore(db);assert.equal(store.list().length,2);store.close();
  } finally {rmSync(dir,{recursive:true,force:true});}
});

const emailSignup = {requestKind:'WAITLIST',emailOnly:true,workEmail:' Interested@Example.com ',emailConsent:true};

test('email-only signup accepts general and selected package interest without business fields',()=>{
  const value=validateSponsorshipInquiry(emailSignup)!;
  assert.equal(value.workEmail,'interested@example.com');assert.equal(value.companyName,'');assert.equal(value.packageId,null);assert.equal(value.interest,'UNSURE');
  assert.equal(validateSponsorshipInquiry({...emailSignup,packageId:'DALLAS_NETWORK'})?.interest,'DALLAS');
  for(const patch of [{workEmail:'bad'},{emailConsent:false},{packageId:'CITY_PARTNER'},{companyName:'Do not collect'},
    {contactName:'Do not collect'},{website:'https://example.com'},{message:'Do not collect'},{price:199},{emailOnly:'true'}])
    assert.equal(validateSponsorshipInquiry({...emailSignup,...patch}),undefined,JSON.stringify(patch));
});

test('email-only endpoint stores consent and remains separate from disabled business inquiries',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'airport-email-waitlist-')),db=join(dir,'test.sqlite');
  try {
    await runServer(db,false,async origin=>{
      const send=(body:unknown,headers={})=>fetch(origin+'/api/sponsorship/waitlist',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
      assert.deepEqual(await (await fetch(origin+'/api/sponsorship/waitlist')).json(),{available:true});
      assert.equal((await post(origin,valid)).status,503);
      assert.equal((await send(valid)).status,400);assert.equal((await send(waitlist)).status,400);
      assert.equal((await send({...emailSignup,emailConsent:false})).status,400);
      assert.equal((await send(emailSignup,{Origin:'https://evil.example'})).status,403);
      const before=new Date().toISOString(),response=await send(emailSignup);assert.equal(response.status,201);
      const result=await response.json() as {requestId:string;status:string};assert.equal(result.status,'RECEIVED');
      const store=new SponsorshipInquiryStore(db),record=store.get(result.requestId)!;
      assert.equal(record.workEmail,'interested@example.com');assert.equal(record.packageId,null);assert.equal(record.companyName,'');assert.equal(record.contactName,null);assert.equal(record.website,null);assert.equal(record.message,'');
      assert.equal(record.emailConsent,true);assert.ok(record.consentedAt!>=before);assert.equal(record.consentText,advertisingEmailWaitlistConsent);store.close();
      assert.equal((await send(emailSignup)).status,429);
      assert.equal((await send({...emailSignup,workEmail:'package@example.com',packageId:'HUB_SPOTLIGHT'})).status,201);
      assert.equal((await send({...emailSignup,workEmail:'third@example.com'})).status,429);
    });
    const store=new SponsorshipInquiryStore(db);assert.equal(store.list().length,2);store.close();
    await runServer(db,false,async origin=>{
      rejectInquiryWrites(db);
      const response=await fetch(origin+'/api/sponsorship/waitlist',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({...emailSignup,workEmail:'failure@example.com'})});assert.equal(response.status,503);
    });
  } finally {rmSync(dir,{recursive:true,force:true});}
});
