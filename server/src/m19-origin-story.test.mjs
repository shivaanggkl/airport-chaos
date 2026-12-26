import vm from 'node:vm';
import ts from 'typescript';
import * as journeyMissions from '../../shared/journey-mission.mjs';
import {journeyDisplayGroups} from '../../shared/journey-categories.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {ImageStorySequence,imageStorySceneAt,IMAGE_STORY_FADE_MS} from '../../client/src/image-story.js';
import { ImageStoryPlayback, shotTransform } from '../../client/src/image-story-cinematic.js';
import {M19_ORIGIN_STORY as scenes, M19_STORY_AUDIO} from '../../client/src/m19-origin-story.js';
import {M2_DR_BOSS_STORY as sequel} from '../../client/src/m2-dr-boss-story.js';
class Element {
  constructor(){this.children=[];this.hidden=false;this.textContent='';this.values=new Set();this.style={setProperty(name,value){this[name]=value;}};this.classList={add:(...v)=>v.forEach(x=>this.values.add(x)),remove:(...v)=>v.forEach(x=>this.values.delete(x)),toggle:(v,enabled)=>enabled?this.values.add(v):this.values.delete(v)};}
  getContext(){return null;}
  append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
  setAttribute(){} removeAttribute(name){if(name==='src')this.src='';}
}
class StoryImage extends Element {
  static loads=[];static failures=new Set();static blocked=false;
  naturalWidth=1672;
  decode(){StoryImage.loads.push(this.src);return StoryImage.blocked?new Promise(()=>{}):StoryImage.failures.has(this.src)?Promise.reject(Error('image unavailable')):Promise.resolve();}
}
globalThis.document=new EventTarget();document.createElement=()=>new Element();globalThis.Image=StoryImage;
const flush=async()=>{await Promise.resolve();await Promise.resolve();};
const reset=()=>{StoryImage.loads=[];StoryImage.failures.clear();StoryImage.blocked=false;};
const m1DurationMs=77508;
const blackHolds=new Map([[10,1.079],[11,1.079],[12,3]]);
const shotDurationMs=(scene)=>scene.durationSeconds*1000+(scene.direction.blackHoldSeconds?450+scene.direction.blackHoldSeconds*1000:0);
test('M1 keeps the revised 15 shots in order and times the transformation cuts',()=>{
 const ids=['storyboard-01','storyboard-02','storyboard-03','1','2','3','storyboard-10','storyboard-11','4','5','6','7','8','8','citywide-alert'];
 const lengths=[3,3,5,5,5,5,5,5,5,5,5,5,5,5,5];
 assert.deepEqual(scenes.map(scene=>scene.durationSeconds),lengths);
 const expected=[
  [4, 'If I got this right, it’ll turn green.', [.90,3.12]],
  [7, 'What is happening? This is not what I expected.', [.16,2.85]],
  [8, 'Where’s all that energy coming from?', [.18,1.90]],
  [10, 'What’s happening to me?', [1.78,3.55]],
 ];
 const dialogue=scenes.flatMap((scene,index)=>scene.narration?[[index+1,scene.narration,scene.direction.subtitle]]:[]);
 assert.deepEqual(dialogue,expected);
 let start=0;
 for(const [index,scene] of scenes.entries()){
   assert.equal(scene.src,`/media/stories/m19-dr-boss/${ids[index]}.jpg`);
   assert.equal(imageStorySceneAt(scenes,start),index);
   if (index !== 13) assert.notDeepEqual(scene.direction.from,scene.direction.to);
   if (scene.src === scenes[index-1]?.src)
     assert.equal(shotTransform(scene.direction,0),shotTransform(scenes[index-1].direction,1));
   if(scene.narration) {
     const [from,to]=scene.direction.subtitle;
     assert(from>=0&&to>from&&to<=scene.durationSeconds);
   }
   assert.equal(scene.direction.blackHoldSeconds,blackHolds.get(index+1));
   start+=shotDurationMs(scene);
   assert.equal(imageStorySceneAt(scenes,start-1),index);
   assert.equal(readFileSync(new URL('../../client/public'+scene.src,import.meta.url)).readUInt16BE(0),0xffd8);
 }
 assert.equal(imageStorySceneAt(scenes,36000),8);
 assert.equal(imageStorySceneAt(scenes,41000),9);
 assert.equal(imageStorySceneAt(scenes,47529),10);
 assert.equal(imageStorySceneAt(scenes,52528),10);
 assert.equal(imageStorySceneAt(scenes,54057),10);
 assert.equal(imageStorySceneAt(scenes,54058),11);
 assert(scenes[10].direction.cameraBeats.length > 0);
 const finalShot = scenes[13];
 assert.equal(finalShot.direction.fit, 'contain');
 assert.deepEqual(finalShot.direction.from, [50,50,1]);
 assert.deepEqual(finalShot.direction.to, [50,50,1]);
 assert.equal(start,m1DurationMs);
 assert.equal(imageStorySceneAt(scenes,72507),13);
 assert.equal(imageStorySceneAt(scenes,72508),14);
 const alert=scenes[14];
 assert.equal(alert.direction.fit,'contain');
 assert(alert.direction.details.some(([kind])=>kind==='alarm'));
 assert(alert.direction.details.some(([kind])=>kind==='radar'));
 assert.equal(imageStorySceneAt(scenes,start),-1);
});
test('the lab drifts before the camera pushes into the formula and holds for reading',()=>{
 const bench=scenes[1].direction,book=scenes[2].direction;
 const scale=(direction,progress)=>Number(shotTransform(direction,progress).match(/scale\((.+)\)/)[1]);
 assert(bench.details.some(([kind])=>kind==='liquid'));
 assert(book.details.some(([kind])=>kind==='liquid'));
 assert(scale(bench,1)>scale(bench,0));
 assert.equal(shotTransform(book,.2),shotTransform(book,0));
 assert(scale(book,.5)>1.24&&scale(book,.5)<1.33);
 assert(scale(book,.7)>1.55);
 for(let i=1;i<=100;i++)
   assert(scale(book,i/100)-scale(book,(i-1)/100)<.016,'keep zoom below 0.32× per second');
 const readingFrame=shotTransform(book,.92);
 assert.equal(shotTransform(book,.99),readingFrame);
 assert.equal(scale(book,.99),1.78);
});
test('two decoded layers play the directed shots with timed captions, ordered loads, stable outgoing frames, then fade and release',async()=>{
 reset();const parent=new Element(),story=new ImageStorySequence(parent,scenes);assert(await story.prepare());assert.equal(story.durationMs,m1DurationMs);
 assert.equal(StoryImage.loads.length,2);let elapsed=0;
 for(let index=0;index<scenes.length;index++){
   const previous=story.currentSlot;assert(story.update(elapsed));assert.equal(story.caption.hidden,scenes[index].direction.subtitle?.[0] !== 0);
   assert.equal(story.frame.children.filter(c=>c instanceof StoryImage).length,2);
   if(previous>=0){const outgoing=story.slots[previous];assert.equal(outgoing.image.values.has('is-current'),scenes[index].direction.fit !== 'contain');const old=outgoing.image.src;story.update(elapsed+IMAGE_STORY_FADE_MS-1);assert.equal(outgoing.image.src,old);}
   if(blackHolds.has(index)){
    assert.equal(story.current,index);
    assert.equal(story.frame.style['--story-blackout'],'0');
    assert(!story.element.values.has('is-black-hold'));
   }
   if(scenes[index].narration){story.update(elapsed+scenes[index].direction.subtitle[0]*1000+1);assert.equal(story.caption.textContent,scenes[index].narration);}
   story.update(elapsed+IMAGE_STORY_FADE_MS);await flush();
   const holdSeconds=blackHolds.get(index+1);
   if(holdSeconds){
    const fadeStart=elapsed+scenes[index].durationSeconds*1000;
    assert.equal(story.update(fadeStart+225),true);
    assert.equal(story.frame.style['--story-blackout'],'0.5');
    for(const time of [fadeStart+450,fadeStart+450+holdSeconds*1000-1]){
     assert.equal(story.update(time),true);
     assert(story.element.values.has('is-black-hold'));
     assert.equal(story.frame.style['--story-blackout'],'1');
     assert.equal(story.current,index);
    }
   }
   elapsed+=shotDurationMs(scenes[index]);
 }
 assert.deepEqual(StoryImage.loads,scenes.map(s=>s.src));assert.equal(story.update(m1DurationMs),false);
 story.fadeOut();assert(story.element.values.has('is-leaving'));assert(story.caption.hidden);assert.equal(story.update(m1DurationMs),false);
 story.dispose();story.dispose();assert.equal(parent.children.length,0);assert.equal(story.pending.size,0);
});
test('first/upcoming decode failures bypass safely; cancellation releases pending decodes and a retry starts fresh',async()=>{
 reset();StoryImage.failures.add(scenes[0].src);const parent=new Element();const initial=new ImageStorySequence(parent,scenes);assert.equal(await initial.prepare(),false);assert(initial.failed);initial.dispose();assert.equal(parent.children.length,0);
 reset();const later=new ImageStorySequence(parent,scenes);assert(await later.prepare());StoryImage.failures.add(scenes[2].src);later.update(0);later.update(5000);later.update(5250);await flush();assert(later.failed);assert.equal(later.update(5300),false);later.dispose();assert.equal(parent.children.length,0);
 reset();StoryImage.blocked=true;const cancelled=new ImageStorySequence(parent,scenes),pending=cancelled.prepare();cancelled.dispose();assert.equal(await pending,false);assert.equal(cancelled.pending.size,0);assert.equal(parent.children.length,0);
 reset();const retry=new ImageStorySequence(parent,scenes);assert(await retry.prepare());assert(retry.update(0));assert.equal(retry.caption.textContent,scenes[0].narration);retry.dispose();
});
test('story precedes the first Dr. Boss mission, shares the launch clock, keeps skip/countdown cleanup, and preserves mobile compositions',()=>{
 const soundtrack=new URL('../../client/public'+M19_STORY_AUDIO,import.meta.url);
 const digest=createHash('sha256').update(readFileSync(soundtrack)).digest('hex');
 assert.equal(digest,'6e6ebf88c49ce2510d25eacac9e88019dcec029f62a8cec786b646222fb02201','release must use the reviewed Google Cloud Dr. Boss mix');
 assert.equal(soundtrack.searchParams.get('v'),digest.slice(0,16),'the runtime URL identifies the current voice mix');
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 const prepare=main.slice(main.indexOf('async function prepareMonsterMissionIntro'),main.indexOf('function beginFlightLaunchCinematic'));
 assert(prepare.includes('const arrivalIntro=journeyAttempt.missionId===journeyDallas25.id'));assert(prepare.includes('if(arrivalIntro||pursuitIntro||finalIntro){'));assert(prepare.includes('if (!ready) stopMissionStory();'));
 const render=main.slice(main.indexOf('function applyFlightLaunchCamera'),main.indexOf('function applyEscortPaint'));
 assert(render.includes('elapsed=Math.max(0,elapsed-m19StoryOffsetMs)'));assert(render.includes('missionImageStory.fadeOut()'));assert(render.includes('missionImageStory.failed'));assert(render.includes('flightLaunchStartedAt=now-m19StoryOffsetMs-cut'));
 assert(render.includes('missionDirectedStory.advance(now)'),'current Mission 1 must play the directed storyboard before the 3D intro');
 assert(!render.includes('beginFlightLaunchCinematic()'),'image-to-3D handoff does not restart the cinematic');
 const cleanup=main.slice(main.indexOf('function clearFlightLaunchPresentation'),main.indexOf('function applyFlightLaunchCamera'));
 assert(cleanup.includes('stopMissionStory()'));assert(cleanup.includes('beginMissionStartCountdown()'));assert(main.includes('flightLaunchSkipStartedAt = now'));assert(main.includes("matchMedia('(prefers-reduced-motion: reduce)')"));
 const css=readFileSync(new URL('../../client/src/style.css',import.meta.url),'utf8');
 assert(css.includes('aspect-ratio: 16 / 9'));assert(css.includes('object-fit: contain'));assert(css.includes('scale(var(--story-zoom, .975))'));assert(css.includes('--story-opacity'));assert(css.includes('.image-story-caption'));assert(css.includes('color: #fff'));assert(css.includes('prefers-reduced-motion: reduce'));
});

test('M1 directed story hands off to the live scene at zero without skipping, including a missing shot',()=>{
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 const start=main.indexOf('function applyFlightLaunchCamera');
 const body=main.slice(start,main.indexOf('  if(missionCoinHuntIntro',start));
 const sample=ts.transpile(body+"  return 'city';\n}",{target:ts.ScriptTarget.ES2022});
 for(const failed of [false,true]){
   const now=120000,duration=m1DurationMs;
   let stopped=false,pause,cleared=false;
   const context=vm.createContext({
     flightLaunchState:'active', missionCombatIntroPath:{pursuitIntro:true},
     missionOneIntroPath:undefined,missionTwoIntroPath:undefined,missionThreeIntroPath:undefined,
     missionFourIntroPath:undefined,missionFiveIntroPath:undefined,missionSixIntroPath:undefined,missionSharpshooterIntro:false,
     performance:{now:()=>now},document:{hidden:false},journeyPaused:false,trainingPaused:false,
     missionDirectedStory:{advance:()=>failed?duration-500:duration,dispose:()=>{stopped=true;}},
     missionImageStory:{failed:false,update(){if(failed)this.failed=true;return !failed;}},
     m19StoryOffsetMs:duration,flightLaunchStartedAt:1000,drBossCameraFrame:undefined,
     audioManager:{setScenePaused(value){pause=value;}},
     requestFlightLaunchSkip:()=>assert.fail('the city scene must play on natural completion'),
     stopMissionStory(){cleared=true;}
   });
   assert.equal(vm.runInContext(sample+'\napplyFlightLaunchCamera(null,null,58)',context),'city');
   assert.equal(context.missionDirectedStory,undefined);
   assert.equal(now-context.flightLaunchStartedAt-context.m19StoryOffsetMs,0);
   assert(stopped);
   assert.equal(cleared,failed);
   assert.equal(pause,false);
 }
});

test('both Dr. Boss missions prepare their own photo stories before the existing cinematics',async()=>{
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 const prepare=ts.transpile(main.slice(main.indexOf('async function prepareMonsterMissionIntro'),main.indexOf('function renderMissionIntroSummary')),{target:ts.ScriptTarget.ES2022});
 const missions=journeyDisplayGroups.find(group=>group.id==='dr-boss').missionIds;
 assert.equal(missions[0],journeyMissions.journeyDallas23.id);
 for(const [index,missionId] of missions.entries()){
   reset();const parent=new Element(),cameraCalls=[];
   const view={ready:Promise.resolve(),introRoot:{position:{}},prepareHuntingIntro:(...args)=>cameraCalls.push(args),prepareStationaryIntro:()=>assert.fail('current missions must retain their hunting camera'),setIntroTime(){}};
   let launches=0;
   const context=vm.createContext({...journeyMissions,monsterView:view,journeyAttempt:{attemptId:'test',missionId,status:'APPROACH'},flightLaunchState:'pending',airplane:{userData:{assetReady:Promise.resolve()}},obstacleBounds:[],flightGameRoot:parent,ImageStorySequence,StoryPlayback:class{async preload(){}},stopMissionStory(){},drBossStoryLaunch:false,missionStoryAudio:undefined,M19_ORIGIN_STORY:scenes,M19_STORY_AUDIO,M2_DR_BOSS_STORY:sequel,missionImageStory:undefined,missionDirectedStory:undefined,missionStoryPreparation:undefined,AbortController,setTimeout,clearTimeout,ImageStoryPlayback,matchMedia:()=>({matches:false}),cityWorld:{},audioManager:{playTone(){},prepareStorySoundtrack:async()=>undefined,prepareStoryHandoff:async()=>{}},CombatMissionIntroPath:class{constructor(...args){this.args=args;}},beginFlightLaunchCinematic(){launches++;}});
   await vm.runInContext(prepare+'\nprepareMonsterMissionIntro("test")',context);
   assert.equal(launches,1);assert.equal(cameraCalls.length,1);
   assert.equal(context.missionCombatIntroPath.args[3],false,'story must not change the camera to the old arrival intro');
   assert.equal(context.missionImageStory?.durationMs,index===0?m1DurationMs:31000);
   assert(context.missionImageStory.update(0));assert.equal(context.missionImageStory.caption.textContent,index===0?scenes[0].narration:sequel[0].narration);context.missionImageStory.dispose();context.missionDirectedStory?.dispose();
 }
});

test('restarting Dr. Boss launches the same internal mission and resets the complete intro',async()=>{
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 const retry=main.slice(main.indexOf('async function retryJourneyMission'),main.indexOf("window.addEventListener('airport-chaos-city-exit'"));
 const launch=ts.transpile(retry+'\nretryJourneyMission();',{target:ts.ScriptTarget.ES2022});
 for(const mission of [journeyMissions.journeyDallas25,journeyMissions.journeyDallas19,journeyMissions.journeyDallas20,journeyMissions.journeyDallas21,journeyMissions.journeyDallas22,journeyMissions.journeyDallas23]){
   const id=mission.id;
   const requests=[],button={disabled:false};
   await vm.runInNewContext(launch,{
     ...journeyMissions,journeyMode:true,journeyAttempt:{missionId:id,status:'FAILED'},
     journeyResultElement:{querySelector:()=>button},apiUrl:url=>url,
     requestGameplay:async request=>{requests.push(request);return null;},
   });
   assert.equal(requests.length,1);
   assert.equal(requests[0].url,`/api/journey/dallas/mission-${id.slice(-2)}/launch`,`${id} retries a different mission`);
   assert.equal(requests[0].init.method,'POST');
   assert.equal(requests[0].inFlight,true);
   assert.equal(button.disabled,false);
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


test('Mission 2 dissolves through all five directed photos without captions or a black frame before the 3D handoff',async()=>{
 reset();assert.equal(sequel.length,5);
 const parent=new Element(),story=new ImageStorySequence(parent,sequel);assert(await story.prepare());assert.equal(story.durationMs,31000);
 let elapsed=0;
 for(const [index,scene] of sequel.entries()){
  assert.equal(scene.src,`/media/stories/m2-dr-boss-return/${index+1}.jpg`);
  const data=readFileSync(new URL('../../client/public'+scene.src,import.meta.url));assert.equal(data.readUInt16BE(0),0xffd8);assert(data.length<400000);
  assert(story.update(elapsed));assert.equal(story.caption.textContent,'');assert(story.caption.hidden);
  assert(scene.direction.trails.some(trail=>trail.kind==='energy'));
  const image=story.slots[story.currentSlot].image;
  const startTransform=image.style.transform;
  assert.equal(image.style['--story-opacity'],index===0?'1':'0');
  assert(story.update(elapsed+IMAGE_STORY_FADE_MS/2));
  assert.equal(image.style['--story-opacity'],index===0?'1':'0.5');
  assert.equal(story.effects.canvas.style.transform,image.style.transform);
  assert.notEqual(image.style.transform,startTransform);
  story.update(elapsed+IMAGE_STORY_FADE_MS);await flush();elapsed+=scene.durationSeconds*1000;
 }
 assert(sequel[1].direction.trails.some(trail=>trail.kind==='liquid'));
 assert(story.update(elapsed-1));assert.equal(story.frame.style['--story-blackout'],'0');
 assert.deepEqual(StoryImage.loads,sequel.map(scene=>scene.src));assert.equal(story.update(elapsed),false);story.fadeOut();story.dispose();assert.equal(parent.children.length,0);
});

test('hidden playback stops and resumes from the last audio position',()=>{
 let position=0,stops=0;const offsets=[];
 document.hidden=false;
 const playback=new ImageStoryPlayback({
   play(offset){offsets.push(offset);return true;},
   position(){return position;},
   stop(){stops++;},
   dispose(){stops++;}
 });
 assert.equal(playback.advance(0),0);
 position=5810;
 assert.equal(playback.advance(5800),5810);
 document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
 assert.equal(playback.advance(35000),5810);
 document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));
 assert.equal(playback.advance(47000),5810);
 assert.deepEqual(offsets,[0,5810]);
 playback.dispose();
 assert.equal(stops,2);
});

test('a missing boss offers a safe exit and late failures cannot dismiss another attempt', () => {
  const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const source = main.slice(main.indexOf('function handleMonsterLoadFailure'), main.indexOf('async function prepareMonsterMissionIntro'));
  const view = {}, events = [];
  let exit, dismiss;
  const ctx = vm.createContext({
    monsterView: view, journeyAttempt: { attemptId: 'current', status: 'APPROACH' },
    flightExitPending: false, runStarted: true,
    abortFlightLaunchCinematic: () => events.push('abort'),
    cancelMissionStartCountdown: () => events.push('cancel'),
    exitFlightToHub: (garage, journey) => events.push([garage, journey]),
    showFlightDialog: (_title, _message, actions, back) => {
      events.push(actions[0].label);
      exit = actions[0].run;
      dismiss = back;
    },
  });
  vm.runInContext(ts.transpile(source, { target: ts.ScriptTarget.ES2022 }), ctx);
  ctx.handleMonsterLoadFailure('old', view);
  ctx.handleMonsterLoadFailure('current', {});
  assert.deepEqual(events, []);
  ctx.handleMonsterLoadFailure('current', view);
  assert.equal(ctx.runStarted, false);
  assert.deepEqual(events, ['abort', 'cancel', 'EXIT TO JOURNEY']);
  assert.equal(exit, dismiss);
  exit();
  assert.deepEqual(events.pop(), [false, true]);
  ctx.journeyAttempt = { attemptId: 'next', status: 'APPROACH' };
  dismiss();
  assert.equal(events.length, 3);
});
