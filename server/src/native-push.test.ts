import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import test, { type TestContext } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { NativePush } from '../../client/src/native-push.js';
import { PushStore } from './push-store.js';

function device(t: TestContext) {
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(`CREATE TABLE wallet_transactions(id);
    CREATE TABLE pilot_daily_rewards(pilot_id,claim_count,last_claimed_at);
    CREATE TABLE pilot_sessions(pilot_id,token_hash,revoked_at,expires_at);
    INSERT INTO pilot_sessions VALUES('pilot','session',NULL,9000000000000);`);
  const store = new PushStore(':memory:',undefined,db);
  const session = {pilotId:'pilot',tokenHash:'session'};
  const saved = new Map<string,string>();
  const doc = Object.assign(new EventTarget(),{hidden:false});
  const win = Object.assign(new EventTarget(),{setTimeout:()=>1,clearTimeout:()=>{}});
  Object.assign(globalThis,{window:win,document:doc,localStorage:{
    getItem:(key:string)=>saved.get(key),setItem:(key:string,value:string)=>saved.set(key,value),removeItem:(key:string)=>saved.delete(key),
  }});
  const state = {configured:true,ready:true,online:true,permission:'granted' as 'granted'|'denied'|'prompt',
    binding:'',registrations:0,authorizations:0,revokeDuringRegistration:false};
  const bodies:Record<string,unknown>[] = [];
  const push = new NativePush({
    safe:()=>true,refresh:()=>{},cities:['dallas'],signIn:()=>{},reconnect:async()=>{},prompt:()=>{},navigate:async()=>{},
  },async (_,init)=>{
    const body = JSON.parse(String(init?.body));
    bodies.push(body);
    if (!state.online) throw new Error('offline');
    const result = store.request(session,body,Date.now(),state.ready);
    return result ? Response.json({...result,ready:state.ready}) : new Response(null,{status:400});
  },{
    addListener:async()=>({remove:async()=>{}}),
    status:async({register})=>{
      if (register) state.registrations++;
      if (register && state.revokeDuringRegistration) state.permission = 'denied';
      return {permission:state.permission,configured:state.configured,bound:Boolean(state.binding),
        token:register ? 'synthetic-device-token' : undefined};
    },
    authorize:async()=>{state.authorizations++; state.permission='denied';},
    ack:async()=>{},settings:async()=>{},bind:async opts=>{state.binding=opts.binding;},
  });
  const background = ()=>{doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));};
  const resume = ()=>{
    if (doc.hidden) { doc.hidden=false; doc.dispatchEvent(new Event('visibilitychange')); }
    else win.dispatchEvent(new Event('online'));
  };
  const devices = ()=>db.prepare('SELECT count(*) AS n FROM push_devices').get()!.n;
  const account = ()=>db.prepare('SELECT consent,zone,active FROM push_accounts WHERE pilot=?').get('pilot');
  return {push,store,session,account,devices,state,bodies,saved,background,resume};
}

for (const mode of ['unconfigured','prompt','denied'] as const) {
  test(`${mode} device sends no startup or lifecycle requests and creates no installation ID`,async t=>{
    const f = device(t);
    if (mode === 'unconfigured') f.state.configured = false;
    else f.state.permission = mode;
    f.push.account('pilot');
    await flush(); f.background(); f.resume(); await flush();
    assert.deepEqual(f.bodies,[]);
    assert.equal(f.saved.has('push.installation'),false);
    assert.equal(f.account(),undefined);
    assert.equal(f.state.registrations,0);
    if (mode === 'prompt') {
      f.push.sync(true); await flush();
      f.push.settings()!.rows[0].change(true); await flush();
      assert.equal(f.state.authorizations,1);
      assert.deepEqual(f.bodies,[{pilot:'pilot',action:'status'}]);
      assert.equal(f.account(),undefined);
    }
  });
}

test('paused provider stores no activity even on old clients and refuses enrollment',async t=>{
  const f = device(t);
  f.state.ready = false;
  f.push.account('pilot'); await flush(); f.background(); f.resume(); await flush();
  assert.deepEqual(f.bodies,[{pilot:'pilot',action:'status'}]);
  assert.equal(f.state.registrations,0);
  for (const action of ['sync','enroll']) {
    f.store.request(f.session,{action,pilot:'pilot',event:randomUUID(),installation:randomUUID(),
      zone:'America/Chicago',foreground:false,token:'synthetic-device-token'},Date.now(),false);
  }
  assert.equal(f.account(),undefined);
  assert.equal(f.devices(),0);
});

test('a revocation is scoped to the authenticated pilot session, including on a paused server',async t=>{
  const f = device(t);
  f.push.account('pilot'); await flush();
  f.push.settings()!.rows[0].change(true); await flush();
  assert.equal(f.devices(),1);
  const revoke = {pilot:'pilot',action:'revoke'};
  assert.equal(f.store.request(f.session,{...revoke,pilot:'other'}),undefined);
  assert.equal(f.store.request({...f.session,tokenHash:'stale'},revoke),undefined);
  f.store.db.exec("INSERT INTO pilot_sessions VALUES('pilot','second',NULL,9000000000000)");
  f.store.request({...f.session,tokenHash:'second'},revoke);
  assert.equal(f.devices(),1);
  const before = f.account();
  f.store.request(f.session,revoke,Date.now(),false);
  assert.equal(f.devices(),0);
  assert.deepEqual(f.account(),before);
});

test('opt-in registers, OS revocation retries minimally, restored permission rebinds and offline opt-out wins',async t=>{
  const f = device(t);
  f.push.account('pilot'); await flush();
  assert.deepEqual(f.bodies,[{pilot:'pilot',action:'status'}]);
  assert.equal(f.devices(),0);
  f.push.settings()!.rows[0].change(true); await flush();
  assert.ok(f.state.binding);
  assert.equal(f.devices(),1);
  assert.equal(f.account()?.consent,1);
  const before = f.account();
  f.bodies.length=0;
  f.state.online=false;
  f.state.permission='denied';
  f.push.sync(); await flush();
  assert.equal(f.state.binding,'');
  assert.equal(f.devices(),1);
  f.state.online=true;
  f.resume(); await flush(); f.background(); f.resume(); await flush();
  assert.deepEqual(f.bodies,Array(2).fill({pilot:'pilot',action:'revoke'}));
  assert.equal(f.devices(),0);
  assert.deepEqual(f.account(),before);
  f.state.permission='granted';
  f.resume(); await flush();
  assert.equal(f.devices(),1);
  assert.ok(f.state.binding);
  f.bodies.length=0;
  f.state.online=false;
  f.push.settings()!.rows[0].change(false); await flush();
  f.state.online=true;
  f.resume(); await flush(); f.background(); f.resume(); await flush();
  assert.deepEqual(f.bodies,Array(2).fill({pilot:'pilot',action:'change',key:'enabled',value:false}));
  assert.equal(f.devices(),0);
  assert.equal(f.state.binding,'');
});

test('legacy binding is cleared once, and a permission change during registration suppresses token upload',async t=>{
  const f = device(t);
  f.state.binding='legacy';
  f.state.permission='denied';
  f.push.account('pilot'); await flush(); f.resume(); await flush();
  assert.deepEqual(f.bodies,[{pilot:'pilot',action:'revoke'}]);
  assert.equal(f.state.binding,'');
  f.state.permission='granted';
  f.resume(); await flush();
  f.state.revokeDuringRegistration=true;
  f.push.settings()!.rows[0].change(true); await flush();
  assert.equal(f.state.registrations,1);
  assert.equal(f.bodies.some(b=>'token' in b),false);
  assert.equal(f.devices(),0);
});

test('native taps survive cold start, loss of connectivity, authentication and a busy game until acknowledged',async()=>{
  const saved = new Map<string,string>();
  const win = Object.assign(new EventTarget(),{setTimeout:()=>1,clearTimeout:()=>{}});
  const doc = Object.assign(new EventTarget(),{hidden:false});
  Object.assign(globalThis,{ window:win, document:doc, localStorage:{
    getItem:(key:string)=>saved.get(key),setItem:(key:string,value:string)=>saved.set(key,value),removeItem:(key:string)=>saved.delete(key),
  } });
  let safe = false, online = false, authorized = false, prompts = 0, requests = 0, signIns = 0;
  let dismiss:()=>void, enable:()=>void, changed:()=>void;
  const routes:string[] = [];
  let event = randomUUID();
  let target = 'rewards';
  const push = new NativePush({
    safe:()=>safe,refresh:()=>{},cities:['dallas'],signIn:()=>{signIns++;},reconnect:async()=>{},
    prompt:(yes,no)=>{prompts++;enable=yes;dismiss=no;},
    navigate:async destination=>{routes.push(destination);},
  },async (_,init)=>{
    if (!online) throw new Error('offline');
    const body = JSON.parse(String(init?.body));
    const open = body.action === 'open';
    return Response.json({ready:true,consent:false,prefs:{enabled:true},binding:'',prompted:false,
      destination:open && authorized ? target : undefined,unavailable:open && !authorized});
  },{
    addListener:async (_,listener)=>{changed=listener;return {remove:async()=>{}};},
    status:async()=>({event,permission:'prompt',configured:true}),authorize:async()=>{requests++;},
    ack:async opts=>{assert.equal(opts.event,event);event='';},settings:async()=>{},bind:async()=>{},
  });
  push.account('guest');
  await flush();
  assert.deepEqual(routes,[]);
  online = true;
  safe = true;
  win.dispatchEvent(new Event('online'));
  await flush();
  assert.equal(signIns,1);
  authorized = true;
  push.account('pilot');
  await flush();
  assert.deepEqual(routes,['rewards']);
  assert.equal(event,'');
  safe = false;
  event = randomUUID();
  target = 'weekly';
  changed!();
  await flush();
  assert.ok(event);
  safe = true;
  push.menu();
  await flush();
  assert.deepEqual(routes,['rewards','weekly']);
  assert.equal(prompts,0);
  safe = false;
  push.collected(0);
  push.menu();
  await flush();
  assert.equal(prompts,0);
  safe = true;
  push.menu();
  await flush();
  assert.equal(prompts,1);
  dismiss!();
  await flush();
  push.collected(0);
  push.menu();
  await flush();
  assert.equal(prompts,1);
  assert.equal(requests,0);
  saved.delete('push.offered');
  push.collected(0);
  push.menu();
  await flush();
  enable!();
  await flush();
  assert.equal(requests,1);
});
