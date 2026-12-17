import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { NativePush } from '../../client/src/native-push.js';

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
