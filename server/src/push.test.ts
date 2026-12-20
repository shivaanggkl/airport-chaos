import assert from 'node:assert/strict';
import test from 'node:test';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { PRODUCTION_BACKEND_ORIGIN, STAGING_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PlayerProfileStore, weekId } from './player-profiles.js';
import { PilotSessionStore } from './session-auth.js';
import { clock, hour, day, screens } from './push-policy.js';
import { PushStore } from './push-store.js';
import { configuredFcmProvider, fcmProvider, type Delivery, type Provider, type ProviderResult } from './push-provider.js';

test('public push stays paused even with otherwise valid production delivery credentials', () => {
  // Only construct the provider. No OAuth, worker, or message delivery.
  const project = 'test-project';
  const account = {
    type: 'service_account', project_id: project, client_email: `sample@${project}.iam.gserviceaccount.com`,
    private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
  const env = {
    NODE_ENV: 'production', AIRPORT_CHAOS_WEB_ORIGIN: PRODUCTION_BACKEND_ORIGIN,
    AIRPORT_CHAOS_PUSH_ENABLED: 'true', AIRPORT_CHAOS_FCM_PROJECT: project, AIRPORT_CHAOS_FCM_CREDENTIALS: JSON.stringify(account),
  };
  assert.ok(configuredFcmProvider(env));
  assert.equal(fcmProvider(env), undefined);
  for (const overrides of [
    { AIRPORT_CHAOS_PUSH_ENABLED: undefined },
    { NODE_ENV: 'test', AIRPORT_CHAOS_DEV_QA: '1', AIRPORT_CHAOS_WEB_ORIGIN: undefined },
    { RENDER: 'true', RENDER_SERVICE_ID: 'srv-db246fflot8c73dp2p40', RENDER_GIT_BRANCH: 'staging', AIRPORT_CHAOS_WEB_ORIGIN: STAGING_BACKEND_ORIGIN },
    { AIRPORT_CHAOS_FCM_PROJECT: 'different-project' },
    { AIRPORT_CHAOS_FCM_CREDENTIALS: undefined },
    { AIRPORT_CHAOS_FCM_CREDENTIALS: 'malformed JSON' },
    { AIRPORT_CHAOS_FCM_CREDENTIALS: JSON.stringify({ ...account, private_key: 'invalid' }) },
  ]) assert.equal(configuredFcmProvider({ ...env, ...overrides }), undefined);
});

const noon = Date.parse('2027-01-05T12:00:00Z');
function fixture(start = noon,zone = 'UTC') {
  const path = join(mkdtempSync(join(tmpdir(),'airport-push-')),'profiles.sqlite');
  const profiles = new PlayerProfileStore(path);
  const sessions = new PilotSessionStore(path);
  const session = sessions.issue(undefined,false,start);
  const pilot = session.pilotId;
  profiles.getOrCreate(pilot,'Pilot');
  const metrics: string[][] = [];
  const store = new PushStore(path,(...args)=>metrics.push(args));
  const db = store.db;
  const installation = randomUUID(), token = randomUUID();
  const request = (now:number,extra:Record<string,unknown>={})=>store.request(session,
    {action:'sync',pilot,installation,foreground:false,zone,...extra},now);
  request(start,{action:'enroll',event:randomUUID(),token,cities:['dallas']});
  const received: Delivery[] = [];
  let result: ProviderResult = 'accepted';
  const provider: Provider = {prepare:async()=>async message=>{received.push(message);return result;}};
  const run = (now:number,worker=store)=>worker.run(provider,()=>now);
  const open = (now:number,delivery=received.at(-1)!)=>request(now,{action:'open',event:delivery.event})?.destination;
  return { profiles,sessions,pilot,session,token,installation,request,store,path,db,run,received,metrics,open,
    result:(value:ProviderResult)=>{result=value;} };
}

test('N01 uses the active cooldown, cancels the claimed cycle and attributes a collection once',async()=>{
  const f = fixture();
  const first = f.profiles.claimDailyReward(f.pilot,noon)!;
  assert.equal(first.credits,25);
  assert.equal(first.state.nextEligibleAt,noon+hour);
  await f.run(noon+hour-1);
  assert.equal(f.received.length,0);
  f.profiles.claimDailyReward(f.pilot,noon+hour);
  await f.run(noon+hour);
  assert.equal(f.received.length,0);
  const restart = new PushStore(f.path);
  await Promise.all([f.run(noon+2*hour),f.run(noon+2*hour,restart)]);
  assert.deepEqual(f.received.map(d=>d.type),['N01']);
  assert.equal(f.received[0].body,'Your 25 FREE Credits are ready to collect!');
  assert.equal(f.open(noon+2*hour),'rewards');
  f.profiles.claimDailyReward(f.pilot,noon+2*hour+1);
  await f.run(noon+3*hour+1);
  assert.equal(f.metrics.filter(m=>m[1]==='collected').length,1);
  assert.equal(f.received.length,1);
  await f.run(noon+8*hour);
  assert.equal(f.received.length,2);
  assert.equal(f.open(noon+8*hour,f.received[0]),'home');
});

test('N02 fires at local 10, skips visited and completed cycles, follows travel and DST',async()=>{
  const f = fixture(noon,'America/Chicago');
  await f.run(noon+4*hour-1);
  assert.equal(f.received.length,0);
  await f.run(noon+4*hour);
  assert.equal(f.received[0].type,'N02');
  assert.equal(f.open(noon+4*hour),'daily');
  f.store.viewed(f.pilot,true,false,noon+day);
  await f.run(noon+day+4*hour);
  f.db.prepare('UPDATE player_profiles SET objectives=? WHERE pilot_id=?')
    .run(JSON.stringify({dallas:{dailyId:'2027-01-07',daily:[{completed:true}]}}),f.pilot);
  await f.run(noon+2*day+4*hour);
  assert.equal(f.received.length,1);
  const g = fixture(noon,'America/Chicago');
  g.request(noon+hour,{zone:'America/New_York'});
  await g.run(noon+3*hour);
  assert.equal(g.received[0].type,'N02');
  for (const [date,expected] of [['2027-03-14T04:00Z','2027-03-14T14:00Z'],['2027-11-07T03:00Z','2027-11-07T15:00Z']])
    assert.equal(clock('America/Chicago',Date.parse(date)).quietUntil,Date.parse(expected));
});

test('N03 begins at activation, skips participation and expires',async()=>{
  const start = Date.UTC(2026,8,1);
  const f = fixture(start-hour);
  await f.run(start);
  assert.equal(f.received.length,0);
  await f.run(start+9*hour);
  assert.equal(f.received[0].type,'N03');
  assert.equal(f.open(start+9*hour),'weekly');
  assert.equal(f.open(start+7*day),'home');
  const g = fixture(start-hour);
  g.db.prepare("INSERT INTO pilot_weekly_events(pilot_id,weekly_event_id,progress) SELECT pilot,cycle,1 FROM push_jobs WHERE kind='N03'").run();
  await g.run(start+9*hour);
  assert.equal(g.received.length,0);
});

test('N04 and N05 use settled wallet amounts, aggregate referrals and respect quiet hours',async()=>{
  const start = noon+10*hour;
  const f = fixture(start);
  const link = (pilot: string) => {
    const account = randomUUID();
    f.db.prepare('INSERT INTO accounts VALUES(?,?,?)').run(account, start, start);
    f.db.prepare('INSERT INTO account_profile_links VALUES(?,?,?)').run(account, pilot, start);
  };
  link(f.pilot);
  const prior = weekId(new Date(start-7*day));
  f.db.prepare("INSERT INTO weekly_leaderboard VALUES('dallas',?,'kills',?,'Pilot',10,?)").run(prior,f.pilot,start-7*day);
  const award = f.profiles.finalizePreviousWeeklyReward(f.pilot,start)!;
  f.profiles.finalizePreviousWeeklyReward(f.pilot,start);
  for (let i=0;i<3;i++) {
    const friend = randomUUID();
    f.profiles.getOrCreate(friend,'Friend');
    f.db.prepare("INSERT INTO pilot_referrals(referred_pilot_id,referrer_pilot_id,status,created_at,attribution_version) VALUES(?,?,'pending',?,1)")
      .run(friend,f.pilot,start);
    assert.equal(f.profiles.qualifyReferral(friend,start).rewarded, false, 'a guest cannot settle a referral');
    if (i!==2) {
      link(friend);
      assert.ok(f.profiles.qualifyReferral(friend,start).inviterRewarded);
      assert.ok(!f.profiles.qualifyReferral(friend,start).inviterRewarded);
    }
  }
  f.store.announce({kind:'N08',id:'update',screen:'cosmetics',city:'',message:'New paints!',starts:start,expires:start+day});
  await f.run(start+hour);
  assert.equal(f.received.length,0);
  await f.run(start+11*hour);
  assert.deepEqual(f.received.map(d=>d.type),['N04']);
  assert.ok(f.received[0].body.includes(String(award.credits)));
  assert.equal(f.open(start+11*hour),'leaderboard');
  await f.run(start+11*hour+300_000);
  assert.equal(f.received[1].body,'Your friend joined! You earned 1500 Credits!');
  assert.equal(f.open(start+11*hour+300_000),'referral');
  assert.deepEqual(f.received.map(d=>d.type),['N04','N05']);
  await f.run(start+11*hour+600_000);
  assert.equal(f.open(start+11*hour+600_000),'cosmetics');
  await f.run(start+18*hour);
  assert.deepEqual(f.received.map(d=>d.type),['N04','N05','N08','N02']);
  const seen = fixture();
  seen.db.prepare("INSERT INTO weekly_leaderboard VALUES('dallas',?,'kills',?,'Pilot',10,?)").run(prior,seen.pilot,noon-7*day);
  seen.profiles.finalizePreviousWeeklyReward(seen.pilot,noon);
  seen.store.viewed(seen.pilot,false,true,noon);
  await seen.run(noon);
  assert.equal(seen.received.length,0);
});

test('N06 expires routine reminders after 72 hours, resets on activity and sends once per absence',async()=>{
  const f = fixture();
  f.request(noon+hour);
  await f.run(noon+72*hour);
  await f.run(noon+73*hour);
  await f.run(noon+74*hour);
  assert.deepEqual(f.received.map(d=>d.type),['N06']);
  assert.equal(f.open(noon+74*hour),'home');
  await f.run(noon+146*hour);
  assert.deepEqual(f.received.map(d=>d.type),['N06','N06']);
});

test('N07 and N08 are explicit, prioritized, spaced, capped and routed through an allowlist',async()=>{
  const start = noon-3*hour;
  const f = fixture(start);
  const content = {kind:'N08',id:'plane',screen:'aircraft',city:'',message:'A new plane!',starts:start,expires:start+2*day} as const;
  f.store.announce(content);
  f.store.announce({...content,kind:'N07',id:'city',city:'dallas',screen:'cities'});
  f.store.announce({...content,id:'missions',screen:'missions',starts:start+1});
  assert.throws(()=>f.store.announce(content));
  assert.throws(()=>f.store.announce({...content,id:'invalid',screen:'checkout' as never}));
  await f.run(start);
  assert.equal(f.open(start),'cities');
  await f.run(start+hour);
  await f.run(start+6*hour-1);
  assert.equal(f.received.length,1);
  await f.run(start+6*hour);
  assert.equal(f.open(start+6*hour),'aircraft');
  await f.run(start+11*hour);
  assert.equal(f.received.length,2);
  await f.run(start+day);
  assert.equal(f.open(start+day),'missions');
  assert.deepEqual(f.received.map(d=>d.type),['N07','N08','N08']);
  assert.equal(screens.N07,'cities');
});

test('foreground, gameplay, remote controls, preferences, token refresh, session rotation and account isolation',async()=>{
  const f = fixture();
  f.profiles.claimDailyReward(f.pilot,noon);
  f.request(noon+1,{foreground:true});
  await f.run(noon+hour);
  f.request(noon+hour+1);
  f.store.flight('one','socket',f.pilot,true,noon+2*hour);
  await f.run(noon+2*hour);
  f.store.flight('one','socket',f.pilot,false,noon+2*hour+1);
  assert.equal(f.received.length,0);
  const fresh = randomUUID();
  f.request(noon+2*hour+2,{token:fresh});
  await f.run(noon+3*hour);
  assert.equal(f.received[0].token,fresh);
  f.request(noon+3*hour+1,{action:'change',key:'N02',value:false});
  f.request(noon+3*hour+2,{action:'change',key:'enabled',value:false});
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM push_jobs WHERE state='pending'").get()?.n,0);
  assert.equal(f.request(noon+3*hour+3,{action:'change',key:'enabled',value:true})?.prefs?.N02,false);
  f.sessions.revoke(f.session.tokenHash,noon+3*hour+4);
  assert.equal(f.request(noon+3*hour+5),undefined);
  const other = f.sessions.issue(undefined,false,noon+3*hour+5);
  const base = {installation:f.installation,pilot:other.pilotId,zone:'UTC',foreground:false};
  f.store.request(other,{...base,action:'enroll',token:fresh,event:randomUUID()},noon+3*hour+5);
  assert.ok(f.store.request(other,{...base,action:'open',event:f.received[0].event},noon+3*hour+6)?.unavailable);
  assert.equal(f.db.prepare('SELECT pilot FROM push_devices WHERE token=?').get(fresh)?.pilot,other.pilotId);
  f.store.control('N02',false);
  f.store.control('all',false);
  await f.run(noon+day);
  assert.equal(f.received.length,1);
});

test('known provider rejections back off, invalid tokens are pruned and concurrent workers do not duplicate',async()=>{
  const f = fixture();
  f.profiles.claimDailyReward(f.pilot,noon);
  f.result('retry');
  await f.run(noon+hour);
  await f.run(noon+hour+10_000);
  assert.equal(f.received.length,1);
  f.result('invalid');
  await f.run(noon+hour+300_000);
  assert.equal(f.received[0].event,f.received[1].event);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM push_devices').get()?.n,0);
});

test('only the newest eligible session receives an alert and a stale build cannot receive a new city',async()=>{
  const f = fixture();
  const second = f.sessions.issue(undefined,false,noon);
  f.db.prepare('UPDATE pilot_sessions SET pilot_id=? WHERE token_hash=?').run(f.pilot,second.tokenHash);
  const token = randomUUID(), installation = randomUUID();
  const session = {...second,pilotId:f.pilot};
  const registration = {action:'sync',pilot:f.pilot,installation,token,zone:'UTC',foreground:false,cities:['milwaukee']};
  f.store.request(session,registration,noon+1);
  f.store.announce({kind:'N07',id:'city',screen:'cities',city:'dallas',message:'',starts:noon+2,expires:noon+day});
  f.profiles.claimDailyReward(f.pilot,noon);
  await f.run(noon+hour);
  assert.deepEqual(f.received.map(d=>[d.type,d.token]),[['N01',token]]);
  assert.equal(f.store.request(session,{...registration,pilot:'forged'},noon+hour),undefined);
  f.sessions.revoke(second.tokenHash,noon+hour);
  f.profiles.claimDailyReward(f.pilot,noon+hour);
  await f.run(noon+2*hour);
  assert.equal(f.received.length,1);
  await f.run(noon+7*hour);
  assert.equal(f.received[1].token,f.token);
});

test('consent, remote type switches and ambiguous provider outcomes fail closed',async()=>{
  const f = fixture();
  f.store.control('N01',false);
  f.profiles.claimDailyReward(f.pilot,noon);
  await f.run(noon+hour);
  assert.equal(f.received.length,0);
  f.store.announce({kind:'N08',id:'paint',screen:'cosmetics',city:'',message:'New paints!',starts:noon+hour,expires:noon+day});
  let calls = 0;
  const send = async()=>{calls++;throw new Error('ambiguous');};
  await f.store.run({prepare:async()=>send},()=>noon+hour);
  await f.run(noon+2*hour,new PushStore(f.path));
  assert.equal(calls,1);
  assert.equal(f.received.length,0);
  const g = fixture();
  g.profiles.claimDailyReward(g.pilot,noon);
  await g.run(noon+1);
  g.db.prepare('UPDATE push_accounts SET consent=0 WHERE pilot=?').run(g.pilot);
  await g.run(noon+hour);
  assert.equal(g.received.length,0);
});
