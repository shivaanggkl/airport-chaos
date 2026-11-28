import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,statSync,readdirSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {audioClips} from '../../client/src/audio-clips.js';

const source=readFileSync(new URL('../../client/src/audio-manager.ts',import.meta.url),'utf8');
function fixture(response={ok:true,status:200},location={protocol:'http:',hostname:'localhost'},empty=false){
 let fetches=0,decoded=0,concurrency=0,maximum=0,created=0;
 const param=()=>({value:0,setValueAtTime(){},setTargetAtTime(){},cancelScheduledValues(){}});
 const gain=()=>({gain:param(),connect(){},disconnect(){}});
 const context:any={state:'running',currentTime:1,createGain:gain,createStereoPanner:()=>({pan:param(),connect(){},disconnect(){}}),
  createBufferSource:()=>{created++;return {buffer:null,loop:false,onended:undefined as (()=>void)|undefined,connect(){},disconnect(){},start(){},stop(){this.onended?.();}};},
  decodeAudioData:async()=>{concurrency++;maximum=Math.max(maximum,concurrency);await Promise.resolve();decoded++;concurrency--;return {duration:1};}};
 const ctx=vm.createContext({audioClips,location,fetch:async()=>{fetches++;return{...response,arrayBuffer:async()=>new ArrayBuffer(empty?0:16)};},console,Map,Set});
 const code=ts.transpileModule(source.replace(/^import .*\n/,'').replace('export const audioManager = new AudioManager();','globalThis.manager = new AudioManager();'),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText.replace(/export \{\};?/g,'');
 vm.runInContext(code,ctx);const manager:any=ctx.manager;
 manager.context=context;manager.menuMusicDesired=false;manager.categoryGains=new Map(['ui','engine','weapons','impacts','music'].map(key=>[key,gain()]));manager.masterGain=gain();
 return {manager,context,ctx,counts:()=>({fetches,decoded,maximum,created})};
}

test('39 selected AAC assets are bounded, production-only, and have exact source attribution',()=>{
 assert.equal(Object.keys(audioClips).length,39);
 let bytes=0;
 for(const clip of Object.values(audioClips)){
  const file=new URL(`../../client/public${clip.file}`,import.meta.url);
  assert.equal(statSync(file).size,clip.bytes);assert(clip.duration>0&&clip.duration<=8);assert.match(clip.file,/\.m4a$/);assert.match(clip.sha256,/^[a-f0-9]{64}$/);bytes+=clip.bytes;
 }
 assert(bytes<1_000_000);assert.equal(readdirSync(new URL('../../client/public/audio/sonniss-2026/',import.meta.url)).length,38);
});

test('preparation deduplicates fetch/decode; hit and warning playback never fetch or decode',async()=>{
 const f=fixture();assert.equal(f.manager.playEffect('hit'),false);assert.equal(f.counts().fetches,0);
 await Promise.all([f.manager.prepareGameplay(),f.manager.prepareGameplay()]);
 assert.equal(f.counts().fetches,39);assert.equal(f.counts().decoded,39);assert(f.counts().maximum<=2);
 const before=f.counts();for(const key of ['click','toggle','confirm','back','error','credits','count','select','purchase','checkpoint','victory','hit','heavyHit','damage','thunder'])assert.equal(f.manager.playEffect(key),true);
 f.manager.playWarning();f.manager.playExplosion('giant');f.manager.playMonster('roar');
 assert.equal(f.counts().fetches,before.fetches);assert.equal(f.counts().decoded,before.decoded);assert(f.manager.voices.size<=16);
});

test('confirmed events deduplicate beyond the cooldown; mute, ad and pause suppress playback',async()=>{
 const f=fixture();await f.manager.prepareGameplay();
 f.manager.playOnce('purchase:receipt','purchase');const count=f.counts().created;
 f.context.currentTime+=10;f.manager.playOnce('purchase:receipt','purchase');assert.equal(f.counts().created,count);
 f.manager.setMuted(true);assert.equal(f.manager.playEffect('click'),false);f.manager.setMuted(false);
 f.manager.setAdActive(true);assert.equal(f.manager.playEffect('click'),false);f.manager.setAdActive(false);
 f.manager.setScenePaused(true);assert.equal(f.manager.playEffect('hit'),false);assert.equal(f.manager.voices.size,0);
 f.manager.setScenePaused(false);assert.equal(f.manager.playEffect('hit'),true);
});

test('loops stop on pause and background, resume from logical state, and unload when leaving gameplay',async()=>{
 const f=fixture();await f.manager.prepareGameplay();f.manager.gameplayAudio=true;
 for(const key of ['wind','portalHum','outdoor','lake'])f.manager.setLoop(key,.1);
 assert.equal(f.manager.loops.size,4);f.manager.setScenePaused(true);assert.equal(f.manager.loops.size,0);
 f.manager.setScenePaused(false);assert.equal(f.manager.loops.size,4);
 f.manager.setGameplayAudio(false);assert.equal(f.manager.loops.size,0);assert.equal(f.manager.desiredLoops.size,0);
 for(const key of ['wind','portalHum','outdoor','lake'])assert.equal(f.manager.clipBuffers.has(key),false);
});


test('Capacitor bundled media status 0 decodes; web failures and empty media never do',async()=>{
 const native={protocol:'capacitor:',hostname:'localhost'};
 const local=fixture({ok:false,status:0},native);await local.manager.prepareGameplay();assert.equal(local.counts().decoded,39);assert.equal(local.manager.clipBuffers.size,39);
 for(const f of [fixture({ok:false,status:0}),fixture({ok:false,status:500},native),fixture({ok:false,status:0},native,true),fixture({ok:false,status:0},{protocol:'capacitor:',hostname:'untrusted'})]){
  await f.manager.prepareGameplay();assert.equal(f.counts().decoded,0);assert.equal(f.manager.clipBuffers.size,0);
 }
});


test('card selection uses the new cue once, respects silence states, and never fetches at tap time',async()=>{
 const f=fixture();await f.manager.prepareGameplay();const before=f.counts();
 f.manager.playCardSelect();assert.equal(f.counts().created,before.created+1);
 f.manager.playCardSelect();assert.equal(f.counts().created,before.created+1);
 for(const flag of ['muted','scenePaused','backgrounded','adActive']){
  f.context.currentTime+=1;f.manager[flag]=true;f.manager.playCardSelect();f.manager[flag]=false;
 }
 assert.equal(f.counts().created,before.created+1);assert.equal(f.counts().fetches,before.fetches);
 f.context.currentTime+=1;f.manager.playCardSelect();assert.equal(f.counts().created,before.created+2);
});

test('card clicks get one new cue while ordinary buttons retain their existing sounds',()=>{
 const f=fixture(),listeners=[],played=[];
 class Element{
  constructor(card=false,label='SELECT'){this.card=card;this.label=label;this.disabled=false;this.textContent=label;this.classList={contains:()=>false};}
  closest(selector){if(selector.includes('.home-hangar-mode'))return this.card?this:null;if(selector.startsWith('button,'))return this;return null;}
  getAttribute(name){return name==='aria-label'?this.label:null;}matches(){return false;}
 }
 Object.assign(f.ctx,{Element,HTMLButtonElement:Element,HTMLInputElement:Element,
  document:{addEventListener:(type,fn,options)=>{if(type==='click')listeners.push({fn,capture:options?.capture===true});}},window:{addEventListener(){}}});
 f.manager.installLifecycleHandling=()=>{};f.manager.playCardSelect=()=>played.push('card');f.manager.playUiClick=()=>played.push('click');f.manager.playConfirm=()=>played.push('confirm');
 f.manager.install();
 const tap=target=>{for(const handler of listeners.sort((a,b)=>Number(b.capture)-Number(a.capture)))handler.fn({target});};
 tap(new Element(true,'PLAY DALLAS'));assert.deepEqual(played,['card']);
 tap(new Element(false,'SETTINGS'));assert.deepEqual(played,['card','click']);
 tap(new Element(false,'PLAY MISSION'));assert.deepEqual(played,['card','click','confirm']);
 const disabled=new Element(true);disabled.disabled=true;tap(disabled);assert.equal(played.length,3);
});
