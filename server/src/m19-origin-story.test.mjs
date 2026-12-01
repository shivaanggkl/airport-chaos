import vm from 'node:vm';
import ts from 'typescript';
import {StoryPlayback} from '../../client/src/story-audio.js';
import * as journeyMissions from '../../shared/journey-mission.mjs';
import {journeyDisplayGroups} from '../../shared/journey-categories.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {ImageStorySequence,imageStorySceneAt,IMAGE_STORY_FADE_MS} from '../../client/src/image-story.js';
import {M19_ORIGIN_STORY as scenes} from '../../client/src/m19-origin-story.js';
import {M2_DR_BOSS_STORY as sequel} from '../../client/src/m2-dr-boss-story.js';
class Element {
  constructor(){this.children=[];this.hidden=false;this.textContent='';this.values=new Set();this.style={setProperty(name,value){this[name]=value;}};this.classList={add:(...v)=>v.forEach(x=>this.values.add(x)),remove:(...v)=>v.forEach(x=>this.values.delete(x))};}
  append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
  setAttribute(){} removeAttribute(name){if(name==='src')this.src='';}
}
class StoryImage extends Element {
  static loads=[];static failures=new Set();static blocked=false;
  naturalWidth=1672;
  decode(){StoryImage.loads.push(this.src);return StoryImage.blocked?new Promise(()=>{}):StoryImage.failures.has(this.src)?Promise.reject(Error('image unavailable')):Promise.resolve();}
}
globalThis.document={createElement:()=>new Element()};globalThis.Image=StoryImage;
const flush=async()=>{await Promise.resolve();await Promise.resolve();};
const reset=()=>{StoryImage.loads=[];StoryImage.failures.clear();StoryImage.blocked=false;};
const narration=[
 'One day, a scientist named Dr. Boss was working on a secret experiment in Dallas.',
 'Dr. Boss mixed two strange liquids together.',
 'Suddenly, the mixture turned red and started bubbling!',
 "The liquid smelled so good that Dr. Boss couldn't resist taking a sip!",
 'His stomach started hurting badly, and he fell to the ground.',
 'His body began growing bigger and bigger!',
 'Dr. Boss had turned into a giant monster!',
 'Monster Dr. Boss escaped and headed straight toward downtown Dallas!',
];
test('exact numbered story, narration and timings total 50.9 seconds; compressed assets keep their original dimensions',()=>{
 assert.deepEqual(scenes.map(s=>s.durationSeconds),[7,4,5,7,6,6,8.9,7]);assert.deepEqual(scenes.map(s=>s.narration),narration);
 let start=0,bytes=0;
 for(const [index,scene] of scenes.entries()){
   assert.equal(scene.src,`/media/stories/m19-dr-boss/${index+1}.jpg`);
   assert.equal(imageStorySceneAt(scenes,start),index);assert.equal(imageStorySceneAt(scenes,start+scene.durationSeconds*1000-1),index);start+=scene.durationSeconds*1000;
   const asset=new URL('../../client/public'+scene.src,import.meta.url),data=readFileSync(asset);bytes+=statSync(asset).size;
   assert.equal(data.readUInt16BE(0),0xffd8);
   let at=2,width=0,height=0;
   while(at<data.length){const marker=data.readUInt16BE(at),length=data.readUInt16BE(at+2);if([0xffc0,0xffc1,0xffc2].includes(marker)){height=data.readUInt16BE(at+5);width=data.readUInt16BE(at+7);break;}at+=length+2;}
   assert.equal(width,index===3?1671:1672);assert.equal(height,941);
 }
 assert.equal(start,50900);assert.equal(imageStorySceneAt(scenes,50900),-1);assert(bytes<5*1024*1024);
});
test('two decoded layers play eight scenes with exact captions, no duplicate loads, stable outgoing frames, then fade and release',async()=>{
 reset();const parent=new Element(),story=new ImageStorySequence(parent,scenes);assert(await story.prepare());assert.equal(story.durationMs,50900);
 assert.equal(StoryImage.loads.length,2);let elapsed=0;
 for(let index=0;index<scenes.length;index++){
   const previous=story.currentSlot;assert(story.update(elapsed));assert.equal(story.caption.textContent,narration[index]);assert.equal(story.frame.children.filter(c=>c instanceof StoryImage).length,2);
   if(previous>=0){const outgoing=story.slots[previous];assert(outgoing.image.values.has('is-current'),'outgoing image remains opaque beneath the fade');const old=outgoing.image.src;story.update(elapsed+IMAGE_STORY_FADE_MS-1);assert.equal(outgoing.image.src,old);}
   story.update(elapsed+IMAGE_STORY_FADE_MS);await flush();
   assert.equal(story.slots[story.currentSlot].image.style['--story-opacity'],'1');
   elapsed+=scenes[index].durationSeconds*1000;
 }
 assert.deepEqual(StoryImage.loads,scenes.map(s=>s.src));assert.equal(story.update(50900),false);
 story.fadeOut(IMAGE_STORY_FADE_MS / 2);assert.equal(story.element.style['--story-exit-opacity'],'0.5');assert(story.element.values.has('is-leaving'));assert(story.caption.hidden);assert.equal(story.update(50900),false);
 story.dispose();story.dispose();assert.equal(parent.children.length,0);assert.equal(story.pending.size,0);
});
test('first/upcoming decode failures bypass safely; cancellation releases pending decodes and a retry starts fresh',async()=>{
 reset();StoryImage.failures.add(scenes[0].src);const parent=new Element();const initial=new ImageStorySequence(parent,scenes);assert.equal(await initial.prepare(),false);assert(initial.failed);initial.dispose();assert.equal(parent.children.length,0);
 reset();const later=new ImageStorySequence(parent,scenes);assert(await later.prepare());StoryImage.failures.add(scenes[2].src);later.update(0);later.update(7000);later.update(7250);await flush();assert(later.failed);assert.equal(later.update(7300),false);later.dispose();assert.equal(parent.children.length,0);
 reset();StoryImage.blocked=true;const cancelled=new ImageStorySequence(parent,scenes),pending=cancelled.prepare();cancelled.dispose();assert.equal(await pending,false);assert.equal(cancelled.pending.size,0);assert.equal(parent.children.length,0);
 reset();const retry=new ImageStorySequence(parent,scenes);assert(await retry.prepare());assert(retry.update(0));assert.equal(retry.caption.textContent,narration[0]);retry.dispose();
});
test('story precedes the first Dr. Boss mission, shares the launch clock, keeps skip/countdown cleanup, and preserves mobile compositions',()=>{
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 const prepare=main.slice(main.indexOf('async function prepareMonsterMissionIntro'),main.indexOf('function beginFlightLaunchCinematic'));
 assert(prepare.includes('const arrivalIntro=journeyAttempt.missionId===journeyDallas25.id'));assert(prepare.includes('if(arrivalIntro||pursuitIntro||finalIntro){'));assert(prepare.includes('if (!ready) stopMissionStory();'));
 const render=main.slice(main.indexOf('function applyFlightLaunchCamera'),main.indexOf('function applyFlightLaunchCamera')+13000);
 assert(render.includes('elapsed=Math.max(0,elapsed-m19StoryOffsetMs)'));assert(render.includes('missionImageStory.fadeOut()'));assert(render.includes('missionImageStory.failed'));assert(render.includes('flightLaunchStartedAt=now-m19StoryOffsetMs-cut'));
 assert(render.includes('missionStoryAudio.advance(now)'));assert(render.includes('missionImageStory.update(photoElapsed)'));
 assert(main.includes('if (!bossIntroCovered) monsterView?.update(delta);'));
 assert(!render.includes('beginFlightLaunchCinematic()'),'image-to-3D handoff does not restart the cinematic');
 const cleanup=main.slice(main.indexOf('function clearFlightLaunchPresentation'),main.indexOf('function applyFlightLaunchCamera'));
 assert(cleanup.includes('stopMissionStory();m19StoryOffsetMs=0'));assert(cleanup.includes('beginMissionStartCountdown()'));assert(main.includes('flightLaunchSkipStartedAt = now'));assert(main.includes("matchMedia('(prefers-reduced-motion: reduce)')"));
 const css=readFileSync(new URL('../../client/src/style.css',import.meta.url),'utf8');
 assert(css.includes('aspect-ratio: 16 / 9'));assert(css.includes('object-fit: contain'));assert(css.includes('scale(var(--story-zoom, .975))'));assert(css.includes('var(--story-opacity, 1)'));assert(css.includes('.image-story-caption'));assert(css.includes('color: #fff'));assert(css.includes('prefers-reduced-motion: reduce'));
});

test('both Dr. Boss missions prepare their own photo stories before the existing cinematics',async()=>{
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 const prepare=ts.transpile(main.slice(main.indexOf('async function prepareMonsterMissionIntro'),main.indexOf('function renderMissionIntroSummary')), { target: ts.ScriptTarget.ES2022 });
 const missions=journeyDisplayGroups.find(group=>group.id==='dr-boss').missionIds;
 assert.equal(missions[0],journeyMissions.journeyDallas23.id);
 for(const [index,missionId] of missions.entries()){
   reset();const parent=new Element(),cameraCalls=[];
   const view={ready:Promise.resolve(),introRoot:{position:{}},prepareHuntingIntro:(...args)=>cameraCalls.push(args),prepareStationaryIntro:()=>assert.fail('current missions must retain their hunting camera'),setIntroTime(){}};
   let launches=0,handoffPreparations=0;
   const context=vm.createContext({...journeyMissions,monsterView:view,journeyAttempt:{attemptId:'test',missionId,status:'APPROACH'},flightLaunchState:'pending',airplane:{userData:{assetReady:Promise.resolve()}},obstacleBounds:[],flightGameRoot:parent,ImageStorySequence,StoryPlayback,stopMissionStory(){},setTimeout,clearTimeout,M19_ORIGIN_STORY:scenes,M2_DR_BOSS_STORY:sequel,missionImageStory:undefined,cityWorld:{},audioManager:{playTone(){},prepareAssets(){return Promise.resolve();},prepareStoryHandoff(){handoffPreparations++;return Promise.resolve();}},CombatMissionIntroPath:class{constructor(...args){this.args=args;}},beginFlightLaunchCinematic(){launches++;}});
   await vm.runInContext(prepare+'\nprepareMonsterMissionIntro("test")',context);
   assert.equal(launches,1);assert.equal(handoffPreparations,1);assert.equal(cameraCalls.length,1);
   assert.equal(context.missionCombatIntroPath.args[3],false,'story must not change the camera to the old arrival intro');
   assert.equal(context.missionImageStory?.durationMs,index===0?50900:31000);
   assert(context.missionImageStory.update(0));assert.equal(context.missionImageStory.caption.textContent,index===0?narration[0]:sequel[0].narration);context.missionImageStory.dispose();
 }
});

test('restarting Dr. Boss launches the same internal mission and resets the complete intro',()=>{
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 const retry=main.slice(main.indexOf('async function retryJourneyMission'),main.indexOf("window.addEventListener('airport-chaos-city-exit'"));
 const start=retry.indexOf('apiUrl(')+7,end=retry.indexOf('), {',start),urlExpression=retry.slice(start,end);
 for(const mission of [journeyMissions.journeyDallas25,journeyMissions.journeyDallas19,journeyMissions.journeyDallas20,journeyMissions.journeyDallas21,journeyMissions.journeyDallas22,journeyMissions.journeyDallas23]){
   const id=mission.id;
   const actual=vm.runInNewContext(urlExpression,{...journeyMissions,journeyAttempt:{missionId:id}});
   assert.equal(actual,`/api/journey/dallas/mission-${id.slice(-2)}/launch`,`${id} retries a different mission`);
 }
 assert.equal(journeyMissions.journeyMissionSlot(journeyMissions.journeyDallas25.id),0);
 assert.deepEqual(journeyDisplayGroups.find(group=>group.id==='dr-boss').missionIds,[journeyMissions.journeyDallas23.id,journeyMissions.journeyDallas19.id]);
 assert(retry.includes('clearFlightLaunchPresentation();'));
 assert(retry.indexOf('clearFlightLaunchPresentation()')<retry.indexOf('monsterView?.dispose()'));
 assert(retry.includes('flightLaunchWelcomeHandled = false'));assert(retry.includes("flightLaunchState = 'pending'"));
 assert(retry.includes('missionStartCountdownPending = true'));
 const prepare=main.slice(main.indexOf('async function prepareMonsterMissionIntro'),main.indexOf('function beginFlightLaunchCinematic'));
 assert(prepare.includes('new ImageStorySequence(flightGameRoot, finalIntro ? M2_DR_BOSS_STORY : M19_ORIGIN_STORY)'));
});


test('Mission 2 plays the five supplied photos in order with short captions using the shared story renderer',async()=>{
 reset();assert.equal(sequel.length,5);
 assert.deepEqual(sequel.map(scene=>scene.narration),[
  'Defeated, Dr. Boss returned to his lab.',
  'He drank more of the strange liquid.',
  'Power surged through his body.',
  'He became stronger than ever.',
  'Dr. Boss returned to Dallas to destroy the city.',
 ]);
 const parent=new Element(),story=new ImageStorySequence(parent,sequel);assert(await story.prepare());assert.equal(story.durationMs,31000);
 let elapsed=0;
 for(const [index,scene] of sequel.entries()){
  assert.equal(scene.src,`/media/stories/m2-dr-boss-return/${index+1}.jpg`);
  const data=readFileSync(new URL('../../client/public'+scene.src,import.meta.url));assert.equal(data.readUInt16BE(0),0xffd8);assert(data.length<400000);
  assert(story.update(elapsed));assert.equal(story.caption.textContent,scene.narration);
  story.update(elapsed+IMAGE_STORY_FADE_MS);await flush();elapsed+=scene.durationSeconds*1000;
 }
 assert.deepEqual(StoryImage.loads,sequel.map(scene=>scene.src));assert.equal(story.update(elapsed),false);story.fadeOut();story.dispose();assert.equal(parent.children.length,0);
});
