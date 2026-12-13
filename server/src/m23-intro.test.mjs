import {M19_TIMEOUT,M1_TIMEOUT,M2_TIMEOUT,downtownStrikeSites} from '../../client/src/monster-timeout.ts';
import {M1_VICTORY,M1_VICTORY_SECONDS} from '../../client/src/monster-victory.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MonsterArrivalView} from '../../client/src/monster-arrival.js';
import {CombatMissionIntroPath} from '../../client/src/mission-combat-intro.js';
import {M23_INTRO as timing,m23IntroMotion,m23Travel,m23GaitTimes} from '../../client/src/m23-intro.js';
import {ashenWarlordModel as model} from '../../shared/ashen-warlord-model.mjs';
import {M19_DOWNTOWN} from '../../client/src/m19-intro.js';
import {M24_INTRO,m24IntroMotion,m24Travel} from '../../client/src/m24-intro.js';
import {generateDallasSkyline,inDallasCore} from '../../shared/dallas-skyline.mjs';
import {DALLAS_DOWNTOWN_GROUP,addDowntownDistrict} from '../../client/src/dallas-skyline.ts';
import {DALLAS_WORLD_SCALE} from '../../shared/dallas-world-scale.mjs';
import {journeyDallas19,journeyDallas23} from '../../shared/journey-mission.mjs';
import {createPursuitWarlordEncounter,pursuitWarlordSpecies as huntingWarlordSpecies} from './pursuit-warlord.js';
import {createFinalWarlordEncounter} from './final-warlord.js';
import {pursuitWarlordDowntownYaw} from '../../shared/pursuit-warlord.mjs';
import {disposeM19} from './m19-titan.js';
import {loadMonsterDistrictBuildings} from './monster-arrival.js';
const bytes=readFileSync(new URL('../../client/public/assets/models/monsters/ashen-warlord.glb',import.meta.url));
const loader=new GLTFLoader();loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new THREE.Texture()}));
const source=loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const data=JSON.parse(readFileSync(new URL('../../client/src/data/dallas-elevation.json',import.meta.url),'utf8'));
const raw=Buffer.from(data.elevations,'base64'),samples=new Uint16Array(raw.buffer,raw.byteOffset,raw.byteLength/2);
const ground=(wx,wz)=>{
  const x=THREE.MathUtils.clamp((wx/DALLAS_WORLD_SCALE-data.bounds.minX)/(data.bounds.maxX-data.bounds.minX),0,1)*(data.width-1),z=THREE.MathUtils.clamp((wz/DALLAS_WORLD_SCALE-data.bounds.minZ)/(data.bounds.maxZ-data.bounds.minZ),0,1)*(data.height-1);
  const x0=Math.floor(x),z0=Math.floor(z),x1=Math.min(data.width-1,x0+1),z1=Math.min(data.height-1,z0+1);
  const at=(a,b)=>data.baseElevation+samples[b*data.width+a]*data.scale;
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(x0,z0),at(x1,z0),x-x0),THREE.MathUtils.lerp(at(x0,z1),at(x1,z1),x-x0),z-z0)*DALLAS_WORLD_SCALE;
};
const buildings=[];loadMonsterDistrictBuildings().query(-8500*DALLAS_WORLD_SCALE,-2500*DALLAS_WORLD_SCALE,-5000*DALLAS_WORLD_SCALE,500*DALLAS_WORLD_SCALE,b=>{buildings.push({x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2,halfX:(b.maxX-b.minX)/2,halfZ:(b.maxZ-b.minZ)/2,height:b.top});return false;});

const create=(defender=true,cityBuildings=[])=>new MonsterArrivalView(new THREE.Scene(),ground(journeyDallas23.monster.x,journeyDallas23.monster.z),0,undefined,source,ground,()=>390,model,false,true,true,true,false,defender,cityBuildings);
test('M23 walk/roar/shoot scene boundaries and authored motions',()=>{
 for(const [start,end,key] of [[8,8+model.clips.roar.duration,'roar'],[timing.shoot,timing.shoot+model.clips.shoot.duration,'shoot']])for(const t of [start+.01,(start+end)/2,end-.01]){
   assert.equal(m23IntroMotion(t).key,key);assert(Math.abs(m23IntroMotion(t).time-(t-start))<1e-9);
 }
 assert(Math.abs(m23IntroMotion(3).time-m23IntroMotion(2).time-.65*.60)<1e-9,'M1 walk plays at twice its previous rate');
 assert.equal(m23IntroMotion(5).key,'walk');assert.equal(m23IntroMotion(7.5).key,'idle');assert.equal(m23IntroMotion(9.4).yawOffset,0);
 for(let t=.4;t<7;t+=.01){const a=m23GaitTimes(t),b=m23GaitTimes(t+.001);assert((b.walk-a.walk)/.001<=1.001);assert((b.run-a.run)/.001<=1.001);assert(b.run>=a.run-1e-9);}
 assert(m23IntroMotion(5.5).lookUp>.9);assert.equal(m23IntroMotion(24).key,'idle');assert.equal(timing.duration,28);
});
test('M23 uses a real collision-checked Dallas walk/roar/shoot, stays grounded, and releases one harmless hand-origin six-fireball volley',async()=>{
 const view=create();await view.ready;const actor=view.creature,origin=actor.root.position.clone(),yaw=actor.root.rotation.y;
 let shots=0,steps=0,punches=0,casts=0;const impacts=[],roars=[];view.onCasting=()=>casts++;view.onWarning=()=>punches++;view.onRoar=(gain)=>roars.push({time:view.introTime,gain});view.onProjectile=()=>shots++;view.onFootfall=()=>{steps++;impacts.push(view.introTime);};
 view.prepareHuntingIntro(buildings,false,true);const intro=actor.strikingIntro,start=actor.root.position.clone();assert(start.distanceTo(origin)>250);
 const downtownYaw=pursuitWarlordDowntownYaw(origin.x,origin.z);
 const encounter=createPursuitWarlordEncounter('m1','pilot',0,ground,loadMonsterDistrictBuildings());
 assert.equal(yaw,downtownYaw,'countdown faces downtown');
 assert.equal(intro.walk.yaw,downtownYaw,'cinematic faces downtown');
 assert.equal(encounter.frame.yaw,downtownYaw,'live encounter starts with the same facing');
 let previous=start.clone(),sawShot=false;const clips=new Set();
 for(let frame=0;frame<=1120;frame++){
   const t=frame/40;view.setIntroTime(t);view.update(.025);const motion=m23IntroMotion(t,intro.walk.startTime);clips.add(motion.key);
   assert.equal(motion.height,0);assert(actor.root.position.distanceTo(previous)<150,'walking has no teleports');previous.copy(actor.root.position);
   if(t<7){const distance=m23Travel(t,intro.walk.startTime);assert(Math.abs(Math.hypot(actor.root.position.x-start.x,actor.root.position.z-start.z)-distance)<.001);}
   else assert(Math.hypot(actor.root.position.x-origin.x,actor.root.position.z-origin.z)<1e-6);
   let low=Infinity;const p=new THREE.Vector3();for(const v of model.support){actor.mesh.getVertexPosition(v.index,p);actor.mesh.localToWorld(p);low=Math.min(low,p.y-ground(p.x,p.z));}assert(Math.abs(low)<.01,'feet remain grounded on actual terrain');
   assert(actor.actions.get(model.clips[motion.key].name).enabled);
   if(t<timing.release)assert.equal(shots,0);
   if(view.pool[0].group.visible){sawShot=true;assert.equal(view.pool[0].id,null);assert(view.pool[0].direction.dot(new THREE.Vector3(0,0,1).applyQuaternion(actor.root.quaternion))>.85);assert(view.pool.filter(shot=>shot.group.visible).length>=1);}
   assert.equal(actor.frame,null);assert.equal(view.damagedDowntown,false);
 }
 assert.deepEqual([...clips].sort(),['idle','walk','roar','shoot'].sort());
 assert.deepEqual(roars,[{time:timing.walkRoar,gain:.30},{time:timing.roar,gain:undefined}]);
 assert.equal(punches,0);assert.equal(casts,1);assert.equal(impacts.filter(t=>t>=7).length,0);assert.equal(shots,1);assert(sawShot);assert(steps>0);
 assert(impacts.some(t=>t>=1.1&&t<7),'the slower walk still produces a planted footfall after accelerating');
 const player=new THREE.Group();player.add(new THREE.Mesh(new THREE.BoxGeometry(20,6,25)));
 const path=new CombatMissionIntroPath(actor.root,player,19,false,false,view.introFistPosition,view.introProjectilePosition,true,false,true,()=>view.introFootstepTime),camera=new THREE.PerspectiveCamera(48,1280/589,1,20000),position=new THREE.Vector3(),target=new THREE.Vector3();
 for(const t of [2,5,6.5]){view.setIntroTime(t);view.update(.025);path.sample(t*1000,position,target,new THREE.Vector3(),new THREE.Vector3());camera.position.copy(position);camera.lookAt(target);camera.updateMatrixWorld();const box=new THREE.Box3().setFromObject(actor.root,true);for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){const screen=new THREE.Vector3(x,y,z).project(camera);assert(Math.abs(screen.x)<1&&Math.abs(screen.y)<1,'full walking monster stays framed');}}
 player.children[0].geometry.dispose();player.children[0].material.dispose();
 assert.equal(actor.actions.get(model.clips.defeat.name).enabled,false);view.setIntroTime(null);assert.deepEqual(actor.root.position,origin);assert.equal(actor.root.rotation.y,yaw);assert.equal(actor.strikingIntro,undefined);
 assert(!view.mouthFire.visible);assert(!view.castingHand.visible);assert(view.pool.slice(0,6).every(shot=>!shot.group.visible));view.dispose();assert.equal(view.scene.children.length,0);
});
test('M23 skip at every scene, retry, disposal and obstruction restore the authoritative transform',async()=>{
 for(const t of [0,2,5,9,13,18,23,25,27.9]){
   const view=create();await view.ready;const origin=view.creature.root.position.clone(),yaw=view.creature.root.rotation.y;
   view.prepareHuntingIntro(buildings,false,true);view.setIntroTime(t);view.update(.025);view.setIntroTime(null);assert.deepEqual(view.creature.root.position,origin);assert.equal(view.creature.root.rotation.y,yaw);assert(view.pool.slice(0,6).every(shot=>!shot.group.visible));
   view.prepareHuntingIntro(buildings,false,true);view.setIntroTime(0);view.update(.025);assert(view.creature.root.position.distanceTo(origin)>250);view.dispose();assert.equal(view.scene.children.length,0);
 }
 const view=create();await view.ready;const saved=view.creature.root.position.clone();assert.throws(()=>view.prepareHuntingIntro([{x:saved.x,z:saved.z,halfX:10000,halfZ:10000,height:10000}],false,true),/obstructed/);assert.deepEqual(view.creature.root.position,saved);view.dispose();
});
test('M23 camera hands off to the actual Love Field plane at 28s and preserves M19/M20/other boss durations',()=>{
 const root=new THREE.Group(),player=new THREE.Group();root.add(new THREE.Mesh(new THREE.BoxGeometry(600,1920,600)));player.add(new THREE.Mesh(new THREE.BoxGeometry(20,6,25)));player.position.set(7000,450,-38000);
 const path=new CombatMissionIntroPath(root,player,19,false,false,new THREE.Vector3(),new THREE.Vector3(),true,false,true),position=new THREE.Vector3(),target=new THREE.Vector3(),chase=new THREE.Vector3(7000,455,-37980),look=new THREE.Vector3(7000,451,-38000);
 assert.equal(path.durationMs,28000);
 assert.equal(path.wipe(20000),0);assert.equal(path.wipe(24000),0);
 assert(path.streamingPosition(24000).distanceTo(player.position)<player.position.length());
 assert.equal(path.streamingPosition(timing.handoff*1000),player.position);
 const previous=new THREE.Vector3(),forward=new THREE.Vector3(),previousForward=new THREE.Vector3();
 const start=timing.runwayGlide*1000-25;
 for(let t=start;t<=28000;t+=25){
   path.sample(t,position,target,chase,look);
   forward.subVectors(target,position).normalize();
   assert(position.y>=chase.y,'the glide stays above runway height');
   if(t>start){
     assert(position.distanceTo(previous)<350,'no camera cut on the way to the runway');
     assert(forward.dot(previousForward)>.98,'no abrupt view change on the approach');
   }
   previous.copy(position);previousForward.copy(forward);
 }
 assert.deepEqual(position,chase);assert.deepEqual(target,look);assert.equal(path.fov(28000,58),58);
 assert.equal(new CombatMissionIntroPath(root,player,19,true).durationMs,20000);assert.equal(new CombatMissionIntroPath(root,player,19,false,true).durationMs,28000);assert.equal(new CombatMissionIntroPath(root,player,19).durationMs,12000);
 for(const group of [root,player]){group.children[0].geometry.dispose();group.children[0].material.dispose();}
});
test('M23 remains EASY without punching, Love Field selection, and existing post-cinematic countdown',()=>{
 assert.equal(journeyDallas23.startAirportId,'love');assert.equal(journeyDallas23.bossHealth,3000);assert.equal(journeyDallas23.firstClearCredits,3150);assert.equal(huntingWarlordSpecies.level,'EASY');
 assert(!huntingWarlordSpecies.abilities.some(a=>a.id==='hand-strike'));
 const fireball=huntingWarlordSpecies.abilities.find(a=>a.id==='fireball-barrage');
 assert.equal(fireball.damage,25);
 assert.equal(fireball.warning+fireball.windup+fireball.active+fireball.recovery+fireball.cooldown,6);
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');assert(main.includes('const pursuitIntro=journeyAttempt.missionId===journeyDallas23.id'));assert(main.includes('if(pursuitIntro)view.prepareHuntingIntro(obstacleBounds,false,true)'));assert(main.includes('clearFlightLaunchPresentation();'));
 const complete=main.slice(main.indexOf('function completeFlightLaunchCinematic'),main.indexOf('function abortFlightLaunchCinematic'));assert(complete.includes('clearFlightLaunchPresentation()'));assert(complete.includes('beginMissionStartCountdown()'));
 const countdown=main.slice(main.indexOf('function updateMissionStartCountdown'),main.indexOf('function clearMissionCombatIntroAircraft'));
 const go=countdown.indexOf("textContent = 'GO!'");
 const postGo=countdown.indexOf('missionStartCountdownGoTimeout = window.setTimeout',go);
 assert.match(countdown,/journeyDallas23\.id \? 'Stop Dr\. Boss\. Save Dallas\.'/);
 assert.match(countdown,/journeyDallas19\.id \? 'He’s stronger now\. Make this his last fight\.'/);
 assert(postGo>go&&countdown.indexOf('missionStartCountdownNumber.textContent = callout')>postGo);
 const server=readFileSync(new URL('./index.ts',import.meta.url),'utf8');const spawn=server.slice(server.indexOf('const spawnAirportId ='),server.indexOf('const airborneSpawn = authorizedJourneyAirborneSpawn'));
 assert(spawn.includes('journeyDallas23.id'));
});

test('M23 six-fireball demonstration follows its visible hand and stays in frame',async()=>{
 for(const yaw of [0,.7,2,-2]){
  const view=create();await view.ready;const actor=view.creature;actor.root.rotation.y=yaw;
  view.prepareHuntingIntro(buildings,false,true);
  const player=new THREE.Group(),path=new CombatMissionIntroPath(actor.root,player,19,false,false,view.introFistPosition,view.introProjectilePosition,true,false,true,()=>view.introFootstepTime);
  let releases=0;view.onProjectile=()=>releases++;
  try{
   view.setIntroTime(timing.release-.01);view.update(.01);assert(view.pool.every(shot=>!shot.group.visible));
   view.setIntroTime(timing.release);view.update(.01);
   const rounds=view.pool.slice(0,6),origin=view.introShotOrigin.clone(),hand=new THREE.Vector3();actor.handPosition('right',hand);
   assert(origin.distanceTo(hand)<.001);assert.equal(view.pool.filter(shot=>shot.group.visible).length,6);
   const directions=rounds.map(shot=>shot.direction.clone());
   for(const shot of rounds){assert.equal(shot.id,null);assert(shot.direction.dot(rounds[0].direction)>.9);assert.equal(shot.group.scale.x,6);assert(shot.group.position.distanceTo(origin)<.001);}
   const impactData=view.introBlasts;
   assert.equal(impactData.length,6);
   for(const impact of impactData){
    assert(impact.distance/1800<timing.runway-timing.release,'all strikes land before the hero reveal');
    assert(Math.hypot(impact.position.x-M19_DOWNTOWN.x,impact.position.z-M19_DOWNTOWN.z)>=1700,'strikes hit the outskirts, not the skyline');
    assert(Math.abs(impact.position.y-ground(impact.position.x,impact.position.z))<.001);
   }
   for(const age of [.2,.6,.9,5,9]){
    view.setIntroTime(timing.release+age);view.update(.025);
    const position=new THREE.Vector3(),target=new THREE.Vector3();path.sample((timing.release+age)*1000,position,target,new THREE.Vector3(),new THREE.Vector3());
    for(const aspect of [1280/589,16/9]){
     const camera=new THREE.PerspectiveCamera(48,aspect,1,20000);camera.position.copy(position);camera.lookAt(target);camera.updateMatrixWorld();
     for(const [index,shot] of rounds.entries()){
      const impact=impactData[index],landed=age>=impact.distance/1800;
      assert.equal(shot.group.visible,!landed);
      if(!landed)assert(shot.group.position.distanceTo(origin.clone().addScaledVector(directions[index],age*1800))<.001);
      else assert.equal(impact.blast.root.visible,(age-impact.distance/1800)*.65<5.8,'landed fireballs become explosions');
      const screen=shot.group.position.clone().project(camera);assert(Math.abs(screen.x)<1&&Math.abs(screen.y)<1&&screen.z<1);
     }
    }
   }
   assert(impactData.every(impact=>impact.played));assert.equal(view.damagedDowntown,false);
   assert.equal(releases,1);view.setIntroTime(null);assert(rounds.every(shot=>!shot.group.visible&&shot.group.scale.x===1));
  }finally{view.dispose();}
 }
});


test('M2 intro uses only Run, Roar, Shoot and brief Idle transitions with M1-sized spread fireballs',async()=>{
 assert.equal(m24IntroMotion(2).key,'roar');assert.equal(m24IntroMotion(5).key,'run');assert.equal(m24IntroMotion(8).key,'run');assert.equal(m24IntroMotion(12).key,'shoot');
 assert.equal(M24_INTRO.shoot,12);
 for(let t=0;t<28;t+=.05)assert(['idle','run','roar','shoot'].includes(m24IntroMotion(t).key));
 assert.equal(M24_INTRO.release,M24_INTRO.shoot+1.3);
 const view=create(false);await view.ready;
 try{
  view.prepareHuntingIntro(buildings,false,true,true);
  for(const t of [2,5,6.5]){
   view.setIntroTime(t);view.update(.025);const intro=view.creature.strikingIntro;
   const remaining=intro.walk.distance-2*m24Travel(t,intro.walk.startTime);
   assert(Math.abs(view.creature.root.position.x-(intro.position.x-Math.sin(intro.walk.yaw)*remaining))<.001);
  }
  view.setIntroTime(M24_INTRO.release);view.update(.01);
  assert.equal(view.pool.filter(shot=>shot.group.visible).length,12);
  const rounds=view.pool.slice(0,12),origin=view.introShotOrigin.clone();
  const facing=new THREE.Vector3(Math.sin(view.creature.root.rotation.y),0,Math.cos(view.creature.root.rotation.y));
  for(const round of rounds)assert(round.direction.dot(facing)>.75,'every fireball flies forward toward downtown');
  for(const round of rounds)assert.equal(round.group.scale.x,6);
  view.setIntroTime(M24_INTRO.release+.5);view.update(.01);
  for(const round of rounds)assert(Math.abs(round.group.position.distanceTo(origin)-900)<.001);
  assert(rounds[1].direction.distanceTo(rounds[2].direction)>0,'fireballs follow separate paths');
  assert(view.introBlasts[1].position.distanceTo(view.introBlasts[2].position)>500,'impact spread stays clearly separated');
  assert.equal(view.introBlasts.length,12);
  // Include the largest dust-ring footprint, not just the fireball's contact point.
  const blastRadius=3200;
  for(const {position:p} of view.introBlasts){
    const x=THREE.MathUtils.clamp(p.x,-1900*DALLAS_WORLD_SCALE,1100*DALLAS_WORLD_SCALE);
    const z=THREE.MathUtils.clamp(p.z,-1900*DALLAS_WORLD_SCALE,1000*DALLAS_WORLD_SCALE);
    assert(Math.hypot(p.x-x,p.z-z)>blastRadius,'the entire intro blast stays outside downtown');
  }
  view.setIntroTime(23);view.update(.05);
  assert(view.introBlasts.every(impact=>impact.played),'all twelve fireballs create impacts near downtown');
  assert.equal(view.damagedDowntown,false,'the intro does not destroy the actual mission city');
  view.setIntroTime(null);assert(rounds.every(round=>!round.group.visible&&round.group.scale.x===1));
 }finally{view.dispose();}
});

test('M2 keeps facing downtown from the opening through the countdown and first live pose',async()=>{
 const view=create(false);
 const encounter=createFinalWarlordEncounter('m2','pilot',0,ground,loadMonsterDistrictBuildings());
 try{
  await view.ready;
  view.prepareHuntingIntro(buildings,false,true,true);
  view.setIntroTime(M24_INTRO.secondRoar);
  view.update(.025);
  const root=view.introRoot;
  const introYaw=Math.atan2(M2_TIMEOUT.downtown.x-root.position.x,M2_TIMEOUT.downtown.z-root.position.z);
  assert(Math.cos(root.rotation.y-introYaw)>.999,'the last monster shot faces downtown');
  view.setIntroTime(null);
  const spawn=journeyDallas19.monster;
  const countdownYaw=Math.atan2(M2_TIMEOUT.downtown.x-spawn.x,M2_TIMEOUT.downtown.z-spawn.z);
  assert.equal(root.rotation.y,countdownYaw);
  assert.equal(encounter.frame.yaw,countdownYaw);
 }finally{view.dispose();disposeM19(encounter);}
});

test('both Dr. Boss missions use body-sized hit smoke and the pool stays bounded',async()=>{
 for(const defender of [false,true]){
  const view=create(defender);await view.ready;const calls=[];view.particles.emit=(...args)=>calls.push(args);
  view.showBulletImpact({position:{x:1,y:2,z:3},sequence:1});
  assert.equal(calls[0][5],28*(defender?6:12));assert.equal(calls[1][5],100*(defender?6:12));
  assert.equal(view.particles.particles.length,384);
  view.showBulletImpact({position:{x:1,y:2,z:3},sequence:1});assert.equal(calls.length,2,'duplicate hit does not replay smoke');view.dispose();
 }
});

test('M1 victory gives the last hit room, matches the blast cue, and holds the dissolve before results',async()=>{
 const view=create();await view.ready;
 const cues=[];
 view.onHit=()=>cues.push('hit');
 view.onDefeatSound=()=>cues.push('defeat');
 view.onVictoryBlast=()=>cues.push('blast');
 view.onDestruction=()=>assert.fail('the generic smash would overlap the mastered defeat cue');
 view.onEndingComplete=()=>cues.push('result');
 const camera=new THREE.PerspectiveCamera();
 const gameplayCamera=new THREE.Vector3(12000,3000,9000);
 camera.position.copy(gameplayCamera);
 try{
  view.finish('defeat');
  view.showBulletImpact({sequence:1,position:view.introRoot.position});
  for(let i=0;i<16;i++)view.update(.05);
  assert.deepEqual(cues,['hit']);
  assert.equal(view.timeoutCinematicActive,false);
  view.update(.05);view.updateTimeoutCamera(camera);
  assert.deepEqual(cues,['hit','defeat']);
  assert(camera.position.distanceTo(gameplayCamera)<100);
  const blast=view.scene.getObjectByName('m19-victory-blast');
  while(view.endingElapsed+.05<M1_VICTORY.blastAt)view.update(.05);
  assert.equal(blast.visible,false);
  assert.deepEqual(cues,['hit','defeat']);
  view.update(.05);
  assert.equal(blast.visible,true);
  assert.deepEqual(cues,['hit','defeat','blast']);
  while(view.endingElapsed+.05<M1_VICTORY_SECONDS)view.update(.05);
  assert.equal(view.timeoutCinematicActive,true);
  assert(view.creature.victory.progress.value===1);
  view.update(.05);view.update(.05);
  assert.deepEqual(cues,['hit','defeat','blast','result']);
  assert.equal(view.timeoutCinematicActive,false);
 }finally{view.dispose();}
});

test('M1 failure fires six visual rounds directly into downtown and cleans up',async()=>{
 const view=create(true);await view.ready;let releases=0,impacts=0,completed=0;
 view.onProjectile=()=>releases++;view.onTimeoutVolleyImpact=()=>impacts++;view.onEndingComplete=()=>completed++;
 view.finish('timeout');assert.equal(view.timeoutVolley.length,6);
 assert.equal(view.timeoutStreamingPosition.x,M2_TIMEOUT.downtown.x);
 assert.equal(view.timeoutStreamingPosition.z,M2_TIMEOUT.downtown.z);
 const camera=new THREE.PerspectiveCamera(48,16/9,1,1000);
 let sawVolley=false,sawBlasts=false;
 const checkedFlames=new Set();
 for(let i=0;i<=M1_TIMEOUT.durationMs/50;i++){
  view.update(.05);view.updateTimeoutCamera(camera);
  const t=view.endingElapsed;
  if(t>M1_TIMEOUT.releaseAt+.05&&t<M1_TIMEOUT.impactAt-.05){
   sawVolley=true;assert.equal(view.pool.filter(shot=>shot.group.visible).length,6);
   for(const round of view.timeoutVolley){assert.equal(round.shot.id,null);assert.equal(round.shot.group.scale.x,6);assert(round.shot.group.position.distanceTo(view.endingOrigin)>0);}
  }
  if(t>M1_TIMEOUT.impactAt+5*M1_TIMEOUT.impactSpacing+.1&&t<M1_TIMEOUT.impactAt+5*M1_TIMEOUT.impactSpacing+.9){
   sawBlasts=true;assert(view.timeoutVolley.every(round=>round.blast.root.visible&&!round.shot.group.visible));
  }
  for(const round of view.timeoutVolley){
   const age=t-M1_TIMEOUT.impactAt-round.delay;
   if(age>.1&&age<.9){
    const baseSize=(80+(1-Math.exp(-age*.8))*95)*M1_TIMEOUT.blastScale;
    assert(Math.abs(round.blast.root.children[1].scale.x-baseSize*3)<1e-8);
    assert(round.blast.root.position.equals(round.impact));
    checkedFlames.add(round);
   }
  }
  if(t<M1_TIMEOUT.durationMs/1000)assert.equal(completed,0,'hold the wide shot before showing the result');
  assert(camera.position.toArray().every(Number.isFinite));
 }
 assert(sawVolley&&sawBlasts);assert.equal(checkedFlames.size,6);assert.equal(releases,1);assert.equal(impacts,1);assert.equal(completed,1);
 assert.equal(view.timeoutBlackoutOpacity,0);assert(view.damagedDowntown);view.dispose();assert.equal(view.scene.children.length,0);
});

test('Both Dr. Boss failures keep Dallas in view from the volley through the result',async()=>{
 for(const defender of [true,false]){
  const timing=defender?M1_TIMEOUT:M2_TIMEOUT;
  const view=create(defender);
  await view.ready;
  const camera=new THREE.PerspectiveCamera(48,1280/589,1,15000);
  const fog=new THREE.Fog(0x94bbcd,7000,15000);
  const strikeTimes=[];
  let blastSoundAt;
  view.onTimeoutVolleyImpact=()=>{assert.equal(blastSoundAt,undefined);blastSoundAt=view.endingElapsed;};
  view.onDestruction=()=>assert.fail('the downtown volley has its own sound');
  view.finish('timeout');
  let previous,cityCamera;
  try{
   for(let i=0;i<=timing.durationMs/50;i++){
    view.update(.05);
    fog.near=7000;fog.far=15000;
    view.updateTimeoutCamera(camera,fog);camera.updateMatrixWorld();
    const t=view.endingElapsed;
    while(view.timeoutVolley[strikeTimes.length]?.played)strikeTimes.push(t);
    assert.equal(view.timeoutBlackoutOpacity,0);
    if(previous&&Math.abs(t-timing.releaseAt)<.1)assert(camera.position.distanceTo(previous)<200);
    previous=camera.position.clone();
    if(t>=timing.impactAt){
     const center=M2_TIMEOUT.downtown;
     for(const point of [{x:center.x-4100,z:center.z+4100},{x:center.x+4100,z:center.z-4100},...view.timeoutVolley.map(round=>round.impact)]){
      const position=new THREE.Vector3(point.x,ground(point.x,point.z),point.z);
      assert(position.distanceTo(camera.position)<fog.near,'keep the skyline and impacts clear of fog');
      const screen=position.project(camera);
      assert(Math.abs(screen.x)<.92&&Math.abs(screen.y)<.92&&Math.abs(screen.z)<1,'fit Dallas and its impacts with room around them');
     }
    }
    if(t>Math.max(timing.impactAt+2.15,timing.impactAt+(view.timeoutVolley.length-1)*timing.impactSpacing+.8)){
     if(cityCamera)assert(camera.position.equals(cityCamera),'hold the wide shot through the result');
     cityCamera=camera.position.clone();
     assert(view.timeoutVolley.every(round=>!round.blast.root.children.at(-1).visible),'shock rings clear before the aftermath');
    }
   }
   assert.equal(strikeTimes.length,defender?6:12);
   assert.equal(blastSoundAt,strikeTimes[0]);
   for(let i=1;i<strikeTimes.length;i++)assert(strikeTimes[i]-strikeTimes[i-1]>=.099,'impacts remain distinct beats');
   assert.equal(view.timeoutCinematicActive,false);
   assert.equal(view.holdsTimeoutCityView,true);
  }finally{view.dispose();}
  assert.equal(view.scene.children.length,0);
 }
});

test('M2 failure hits twelve downtown roofs and keeps the surrounding city visible',async()=>{
 const city=generateDallasSkyline().map(b=>({x:b.x*DALLAS_WORLD_SCALE,z:b.z*DALLAS_WORLD_SCALE,height:b.height*DALLAS_WORLD_SCALE,baseY:ground(b.x*DALLAS_WORLD_SCALE,b.z*DALLAS_WORLD_SCALE),halfX:b.width*DALLAS_WORLD_SCALE/2,halfZ:b.depth*DALLAS_WORLD_SCALE/2}));
 const view=create(false,city);await view.ready;view.finish('timeout');
 const downtown=new THREE.Vector3(M2_TIMEOUT.downtown.x,ground(M2_TIMEOUT.downtown.x,M2_TIMEOUT.downtown.z)+30,M2_TIMEOUT.downtown.z);
 assert.equal(new Set(view.timeoutVolley.map(r=>`${r.impact.x}:${r.impact.z}`)).size,12);
 for(const round of view.timeoutVolley){const b=city.find(b=>b.x===round.impact.x&&b.z===round.impact.z);assert(b);assert.equal(round.impact.y,b.baseY+b.height);assert(inDallasCore(b.x/DALLAS_WORLD_SCALE,b.z/DALLAS_WORLD_SCALE));}
 assert(view.endingDestination.equals(downtown),'failure targets the world-scaled city, not raw map coordinates');
 const camera=new THREE.PerspectiveCamera(48,1280/589,1,1000),fog=new THREE.Fog(0x8899aa,7000,15000);
 let sawVolley=false,sawImpacts=false,cityCamera;

 for(let i=0;i<120;i++){
  view.update(.05);fog.near=7000;fog.far=15000;view.updateTimeoutCamera(camera,fog);camera.updateMatrixWorld();const t=view.endingElapsed;
  if(t>M2_TIMEOUT.impactAt&&t<M2_TIMEOUT.impactAt+11*M2_TIMEOUT.impactSpacing)assert(!view.damagedDowntown,'city remains intact until the last strike');
  if(t>3.3){
   assert(camera.position.distanceTo(downtown)<(t<M19_TIMEOUT.impactAt?20000:50000),'camera frames the city before revealing the larger blasts');
   assert(fog.near>camera.position.distanceTo(downtown)+5000,'city is not hidden by gameplay fog');
   if(t>=5.8){if(cityCamera)assert(camera.position.equals(cityCamera),'hold the aftermath view');cityCamera=camera.position.clone();}
   const left=new THREE.Vector3(downtown.x-3500,downtown.y,downtown.z).project(camera);
   const right=new THREE.Vector3(downtown.x+3500,downtown.y+1500,downtown.z).project(camera);
   assert(Math.abs(left.x)<1&&Math.abs(left.y)<1&&Math.abs(right.x)<1&&Math.abs(right.y)<1,'downtown buildings fit in the shot');
   assert(left.distanceTo(right)>(t<M19_TIMEOUT.impactAt?.3:.12),'city occupies a readable part of the screen');
  }
  if(t>2&&t<3){sawVolley=true;assert.equal(view.pool.filter(shot=>shot.group.visible).length,12);assert(view.timeoutVolley.every(round=>round.shot.group.scale.x===6));}
  if(t>5.1&&t<6){sawImpacts=true;assert(view.timeoutVolley.every(round=>round.blast.root.visible&&round.blast.scale===M2_TIMEOUT.blastScale&&!round.shot.group.visible));}
 }
 assert(sawVolley&&sawImpacts);view.dispose();assert.equal(view.scene.children.length,0);
});

test('Both failure cinematics dissolve and restore downtown without changing surrounding scenery',async()=>{
 for(const defender of [true,false]){
  const timing=defender?M1_TIMEOUT:M2_TIMEOUT;
  const world=new THREE.Scene(), district=new THREE.Group(), outside=new THREE.Group(), rawBuildings=[];
  district.name=DALLAS_DOWNTOWN_GROUP;
  world.scale.setScalar(DALLAS_WORLD_SCALE);
  world.add(district,outside);
  addDowntownDistrict(world,district,rawBuildings,[],(x,z)=>ground(x*DALLAS_WORLD_SCALE,z*DALLAS_WORLD_SCALE)/DALLAS_WORLD_SCALE);
  const city=rawBuildings.map(({x,z,halfX,halfZ,height,baseY})=>({
   x:x*DALLAS_WORLD_SCALE,z:z*DALLAS_WORLD_SCALE,halfX:halfX*DALLAS_WORLD_SCALE,halfZ:halfZ*DALLAS_WORLD_SCALE,
   height:height*DALLAS_WORLD_SCALE,baseY:baseY*DALLAS_WORLD_SCALE,
  }));
  const view=create(defender,city);
  await view.ready;
  const facade=district.children[0], original=facade.material;
  view.scene.add(world);
  view.finish('timeout');
  const ash=view.scene.getObjectByName('downtown-collapse-ash');
  assert(ash);
  const releases=ash.geometry.getAttribute('ashRelease').array;
  assert(releases.length>0&&releases.length<=12000);
  assert(Math.min(...releases)>timing.impactAt);
  assert(Math.max(...releases)<timing.durationMs/1000);
  assert.equal(facade.material,original);
  assert.equal(ash.visible,false);
  while(view.endingElapsed<timing.impactAt+1.65)view.update(.05);
  const shader={
   uniforms:{},
   vertexShader:'#include <common>\n#include <project_vertex>',
   fragmentShader:'#include <common>\n#include <clipping_planes_fragment>\n#include <color_fragment>',
  };
  facade.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/collapseWaves/);
  assert.match(shader.fragmentShader,/granularGrain.*[\s\S]*discard/);
  assert.equal(shader.uniforms.collapseTime.value,view.endingElapsed);
  assert.notEqual(facade.material,original);
  assert(district.visible&&outside.visible&&ash.visible);
  while(view.endingElapsed<timing.durationMs/1000)view.update(.05);
  assert.equal(district.visible,false);
  assert.equal(ash.visible,false);
  assert.equal(outside.visible,true);
  view.dispose();
  assert.equal(district.visible,true);
  assert.equal(facade.material,original);
  assert(!view.scene.getObjectByName('downtown-collapse-ash'));
 }
});

test('M2 approved intro motions stay grounded, frame the running monster, and hand off cleanly at 28 seconds',async()=>{
 const view=create(false);await view.ready;view.prepareHuntingIntro(buildings,false,true,true);
 const actor=view.creature,origin=(actor.strikingIntro.returnPosition??actor.strikingIntro.position).clone(),yaw=actor.strikingIntro.yaw,player=new THREE.Group();
 player.position.set(7000,450,-38000);player.add(new THREE.Mesh(new THREE.BoxGeometry(20,6,25)));
 const path=new CombatMissionIntroPath(actor.root,player,19,false,false,view.introFistPosition,view.introProjectilePosition,true,false,true,()=>view.introFootstepTime,true);
 const camera=new THREE.PerspectiveCamera(48,16/9,1,20000),position=new THREE.Vector3(),target=new THREE.Vector3(),chase=new THREE.Vector3(7000,455,-37980),look=new THREE.Vector3(7000,451,-38000);
 let punchSounds=0,roars=0;view.onWarning=()=>punchSounds++;view.onRoar=()=>roars++;
 const allowed=new Set(['idle','run','roar','shoot'].map(key=>model.clips[key].name));
 try{
  for(let i=0;i<=560;i++){
   const t=i*.05;view.setIntroTime(t);view.update(.05);
   const clip=actor.actions.get(model.clips[m24IntroMotion(t,actor.strikingIntro.walk.startTime).key].name);
   assert(allowed.has(clip.getClip().name));assert(clip.enabled);
   let low=Infinity;const p=new THREE.Vector3();for(const v of model.support){actor.mesh.getVertexPosition(v.index,p);actor.mesh.localToWorld(p);low=Math.min(low,p.y-ground(p.x,p.z));}assert(Math.abs(low)<.01);
   if([2,5,6.5].includes(t)){
    path.sample(t*1000,position,target,chase,look);camera.position.copy(position);camera.lookAt(target);camera.updateMatrixWorld();
    const box=new THREE.Box3().setFromObject(actor.root,true);
    for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){const point=new THREE.Vector3(x,y,z).project(camera);assert(Math.abs(point.x)<1&&Math.abs(point.y)<1,`monster remains framed at ${t}s`);}
   }
  }
  assert.equal(punchSounds,0);assert.equal(roars,2);assert.equal(path.durationMs,M24_INTRO.duration*1000);assert.equal(path.streamingPosition(path.sweepMs),player.position);
  path.sample(path.durationMs,position,target,chase,look);assert.deepEqual(position,chase);assert.deepEqual(target,look);
  view.setIntroTime(null);assert.deepEqual(actor.root.position,origin);assert.equal(actor.root.rotation.y,yaw);assert(view.pool.every(shot=>!shot.group.visible));
 }finally{player.children[0].geometry.dispose();player.children[0].material.dispose();view.dispose();}
});

 test('Both failed volleys spread across downtown roofs without intro data',()=>{
  for(const count of [6,12]){
   const sites=downtownStrikeSites([],count,ground);assert.equal(sites.length,count);
   assert.equal(new Set(sites.map(p=>`${p.x}:${p.z}`)).size,count);
   assert(Math.max(...sites.map(p=>p.x))-Math.min(...sites.map(p=>p.x))>5000);
   assert(Math.max(...sites.map(p=>p.z))-Math.min(...sites.map(p=>p.z))>3800);
   for(const p of sites){assert(inDallasCore(p.x/DALLAS_WORLD_SCALE,p.z/DALLAS_WORLD_SCALE));assert(p.y>ground(p.x,p.z)+300);}
  }
 });

 test('M2 roars at a distance, runs closer to downtown, and fires without turning sideways',async()=>{
  const view=create(false);await view.ready;const saved=view.creature.root.position.clone();
  try{
   view.prepareHuntingIntro(buildings,false,true,true);
   const actor=view.creature,city=M2_TIMEOUT.downtown,yaw=actor.root.rotation.y;
   let previous=Infinity,startDistance=0;
   for(let i=0;i<=300;i++){
    const t=i*.05;view.setIntroTime(t);view.update(.05);
    const distance=Math.hypot(actor.root.position.x-city.x,actor.root.position.z-city.z);
    if(i===0){startDistance=distance;assert(distance>M24_INTRO.firingDistances[0]+1000,'roar and running start far outside downtown');}
    assert(distance>=M24_INTRO.firingDistances[0]-.001,'monster fires from a distant position');
    if(t<M24_INTRO.run)assert(Math.abs(distance-startDistance)<.001,'roar stays in one spot');
    assert(distance<=previous+.001,'running always approaches the city');previous=distance;
    assert.equal(actor.root.rotation.y,yaw,'running and shooting share the same facing');
    const heading=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
    const toward=new THREE.Vector3(city.x-actor.root.position.x,0,city.z-actor.root.position.z).normalize();
    assert(heading.dot(toward)>.999,'monster faces downtown');
   }
   assert(startDistance-previous>1000,'the approach covers real distance');
   view.setIntroTime(null);assert(actor.root.position.equals(saved),'skip/retry restores the gameplay spawn');
  }finally{view.dispose();}
 });

 test('M2 camera follows the volley and final roar, then eases into the gameplay view',async()=>{
  const view=create(false);await view.ready;view.prepareHuntingIntro(buildings,false,true,true);
  const player=new THREE.Group();player.position.set(7000,450,-38000);player.add(new THREE.Mesh(new THREE.BoxGeometry(20,6,25)));
  const path=new CombatMissionIntroPath(view.creature.root,player,19,false,false,view.introFistPosition,view.introProjectilePosition,true,false,true,()=>view.introFootstepTime,true);
  const camera=new THREE.PerspectiveCamera(48,1280/589,1,100000),position=new THREE.Vector3(),target=new THREE.Vector3(),chase=new THREE.Vector3(7000,455,-37980),look=new THREE.Vector3(7000,451,-38000);
  let roars=0,previousPosition,previousTarget;view.onRoar=()=>roars++;
  try{
   for(let i=0;i<480;i++){
    const t=i*.05;view.setIntroTime(t);view.update(.05);path.sample(t*1000,position,target,chase,look);
    if(Math.abs(t-M24_INTRO.release)<.001){
     assert(position.distanceTo(previousPosition)<.01,'the camera stays in place at release');
     assert(target.distanceTo(previousTarget)<.01,'the aim stays in place at release');
    }
    if(t>=M24_INTRO.secondRoar&&t<M24_INTRO.secondRoar+model.clips.roar.duration){
     assert.equal(m24IntroMotion(t).key,'roar');
     assert(position.distanceTo(previousPosition)<40,'the firing view continues without a camera jump');
     assert(target.distanceTo(previousTarget)<130,'the roar receives a gentle reframe');
     camera.position.copy(position);camera.lookAt(target);camera.updateMatrixWorld();
     const head=view.creature.root.position.clone();head.y+=view.creature.height*.85;head.project(camera);
     assert(Math.abs(head.x)<1&&Math.abs(head.y)<1&&head.z<1,'the roaring monster stays in frame');
     assert.equal(path.streamingPosition(t*1000),view.creature.root.position);
    }
    previousPosition=position.clone();previousTarget=target.clone();
   }
   assert.equal(roars,2,'each roar plays once');
   const glide=M24_INTRO.runwayGlide*1000;
   assert(path.streamingPosition(glide+1000).distanceTo(player.position)<view.introRoot.position.distanceTo(player.position));
   assert.equal(path.streamingPosition(path.sweepMs),player.position);
   const direction=new THREE.Vector3(),previousDirection=previousTarget.clone().sub(previousPosition).normalize();
   const initial=previousPosition.clone();
   assert(initial.distanceTo(chase)>10_000);
   for(let time=glide;time<=path.durationMs;time+=25){
    path.sample(time,position,target,chase,look);
    direction.subVectors(target,position).normalize();
    assert.equal(path.wipe(time),0,'no blackout during the glide');
    assert(position.distanceTo(previousPosition)<550,`no camera jump at ${time}ms`);
    assert(direction.dot(previousDirection)>.995,`no sudden pan at ${time}ms`);
    assert(position.y>=chase.y,'the camera stays above the runway');
    previousPosition.copy(position);previousDirection.copy(direction);
    camera.fov=path.fov(time,62);camera.updateProjectionMatrix();
    camera.position.copy(position);camera.lookAt(target);camera.updateMatrixWorld();
    if(time>=path.sweepMs){
     const screen=player.position.clone().project(camera);
     assert(Math.abs(screen.x)<.5&&Math.abs(screen.y)<.5&&screen.z<1,'the aircraft stays centered before the countdown');
    }
   }
   assert(position.equals(chase));assert(target.equals(look));assert.equal(camera.fov,62);
   view.setIntroTime(null);view.prepareHuntingIntro(buildings,false,true,true);view.setIntroTime(0);view.update(.05);
   assert.equal(roars,3,'retry resets the opening roar');
  }finally{view.dispose();player.children[0].geometry.dispose();player.children[0].material.dispose();}
 });
