import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MonsterArrivalView} from '../../client/src/monster-arrival.js';
import {CombatMissionIntroPath} from '../../client/src/mission-combat-intro.js';
import {M24_INTRO as timing,m24IntroMotion,m24Travel} from '../../client/src/m24-intro.js';
import {ashenWarlordModel as model} from '../../shared/ashen-warlord-model.mjs';
import {DALLAS_WORLD_SCALE} from '../../shared/dallas-world-scale.mjs';
import {M2_TIMEOUT} from '../../client/src/monster-timeout.js';
import {journeyDallas19,journeyDallas23,journeyMissionSlot} from '../../shared/journey-mission.mjs';
import {pursuitWarlordSpecies} from './pursuit-warlord.js';
import {finalWarlordSpecies} from './final-warlord.js';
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

const create=()=>new MonsterArrivalView(new THREE.Scene(),ground(journeyDallas19.monster.x,journeyDallas19.monster.z),0,undefined,source,ground,()=>390,model,false,true,true,true);
test('M27 roar, approach and firing use normal authored motions',()=>{
 for(const [start,end,key] of [[timing.roar,timing.roar+model.clips.roar.duration,'roar'],[timing.shoot,Math.min(timing.secondRoar,timing.shoot+model.clips.shoot.duration),'shoot'],[timing.secondRoar,timing.secondRoar+model.clips.roar.duration,'roar']])for(const t of [start+.01,(start+end)/2,end-.01]){
  assert.equal(m24IntroMotion(t).key,key);assert(Math.abs(m24IntroMotion(t).time-(t-start))<1e-9);
 }
 assert.equal(m24IntroMotion(2).key,'roar');assert.equal(m24IntroMotion(5).key,'run');assert.equal(m24IntroMotion(9).key,'run');
 for(let t=0;t<timing.duration;t+=.1){assert.equal(m24IntroMotion(t).yawOffset,0);assert(m24Travel(t+.01)>=m24Travel(t)-1e-9);}
 assert.equal(m24Travel(3.9),0);assert.equal(m24Travel(12),m24Travel(timing.runEnd));
 assert.equal(m24IntroMotion(24).key,'idle');assert.equal(timing.duration,31.5);
});
test('M24 uses a real collision-checked Dallas roar/run/shoot, stays grounded, and releases one harmless hand-origin twelve-fireball volley',async()=>{
 const view=create();await view.ready;const actor=view.creature,origin=actor.root.position.clone(),yaw=actor.root.rotation.y;
 let roars=0,shots=0,steps=0,punches=0,casts=0;const impacts=[];view.onCasting=()=>casts++;view.onWarning=()=>punches++;view.onRoar=()=>roars++;view.onProjectile=()=>shots++;view.onFootfall=()=>{steps++;impacts.push(view.introTime);};
 view.prepareHuntingIntro(buildings,false,true,true);const intro=actor.strikingIntro,start=actor.root.position.clone();assert(start.distanceTo(origin)>250);
 let previous=start.clone(),sawShot=false;const clips=new Set();
 for(let frame=0;frame<=1280;frame++){
   const t=frame/40;view.setIntroTime(t);view.update(.025);const motion=m24IntroMotion(t,intro.walk.startTime);clips.add(motion.key);
   assert.equal(motion.height,0);assert(actor.root.position.distanceTo(previous)<150,'walking has no teleports');previous.copy(actor.root.position);
   if(t<timing.runEnd){const distance=2*m24Travel(t,intro.walk.startTime);assert(Math.abs(Math.hypot(actor.root.position.x-start.x,actor.root.position.z-start.z)-distance)<.001);}
   else assert(Math.hypot(actor.root.position.x-intro.position.x,actor.root.position.z-intro.position.z)<1e-6);
   let low=Infinity;const p=new THREE.Vector3();for(const v of model.support){actor.mesh.getVertexPosition(v.index,p);actor.mesh.localToWorld(p);low=Math.min(low,p.y-ground(p.x,p.z));}assert(Math.abs(low)<.01,'feet remain grounded on actual terrain');
   assert(actor.actions.get(model.clips[motion.key].name).enabled);
   if(t<timing.release)assert.equal(shots,0);
   if(view.pool[0].group.visible){sawShot=true;assert.equal(view.pool[0].id,null);assert(view.pool.filter(shot=>shot.group.visible).length>=1);}
   assert.equal(actor.frame,null);assert.equal(view.damagedDowntown,false);
 }
 assert.deepEqual([...clips].sort(),['idle','run','roar','shoot'].sort());assert.equal(roars,2);assert.equal(punches,0);assert.equal(casts,1);assert.equal(impacts.filter(t=>t>=timing.runEnd).length,0);assert.equal(shots,1);assert(sawShot);assert(steps>0);
 assert(impacts.some(t=>t>=timing.run&&t<timing.runEnd),'authored running footfalls produce audio/dust cues');
 const player=new THREE.Group();player.add(new THREE.Mesh(new THREE.BoxGeometry(20,6,25)));
 const path=new CombatMissionIntroPath(actor.root,player,19,false,false,view.introFistPosition,view.introProjectilePosition,true,false,true,()=>view.introFootstepTime,true),camera=new THREE.PerspectiveCamera(48,1280/589,1,20000),position=new THREE.Vector3(),target=new THREE.Vector3();
 for(const t of [2,5,6.5]){view.setIntroTime(t);view.update(.025);path.sample(t*1000,position,target,new THREE.Vector3(),new THREE.Vector3());camera.position.copy(position);camera.lookAt(target);camera.updateMatrixWorld();const box=new THREE.Box3().setFromObject(actor.root,true);for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){const screen=new THREE.Vector3(x,y,z).project(camera);assert(Math.abs(screen.x)<1&&Math.abs(screen.y)<1,'full running monster stays framed');}}
 player.children[0].geometry.dispose();player.children[0].material.dispose();
 assert.equal(actor.actions.get(model.clips.defeat.name).enabled,false);view.setIntroTime(null);assert.deepEqual(actor.root.position,origin);assert.equal(actor.root.rotation.y,yaw);assert.equal(actor.strikingIntro,undefined);
 assert(!view.mouthFire.visible);assert(!view.castingHand.visible);assert(view.pool.slice(0,12).every(shot=>!shot.group.visible));view.dispose();assert.equal(view.scene.children.length,0);
});
test('M27 skip at every scene, retry, disposal and obstruction restore the authoritative transform',async()=>{
 for(const t of [0,2,5,9,13,18,23,25,29,timing.duration-.1]){
   const view=create();await view.ready;const origin=view.creature.root.position.clone(),yaw=view.creature.root.rotation.y;
   view.prepareHuntingIntro(buildings,false,true,true);view.setIntroTime(t);view.update(.025);view.setIntroTime(null);assert.deepEqual(view.creature.root.position,origin);assert.equal(view.creature.root.rotation.y,yaw);assert(view.pool.slice(0,12).every(shot=>!shot.group.visible));
   view.prepareHuntingIntro(buildings,false,true,true);view.setIntroTime(0);view.update(.025);assert(view.creature.root.position.distanceTo(origin)>250);view.dispose();assert.equal(view.scene.children.length,0);
 }
 const view=create();await view.ready;const saved=view.creature.root.position.clone();
 // All final-intro paths converge on downtown, independently of the gameplay spawn.
 const halfSize=Math.max(...timing.firingDistances)+2*m24Travel(timing.runEnd)+model.height;
 const blocked={...M2_TIMEOUT.downtown,halfX:halfSize,halfZ:halfSize,height:10000};
 assert.throws(()=>view.prepareHuntingIntro([blocked],false,true,true),/downtown approach is obstructed/);
 assert.deepEqual(view.creature.root.position,saved);view.dispose();
});
test('M24 camera glides to the actual Love Field plane and preserves M19/M20/other boss durations',()=>{
 const root=new THREE.Group(),player=new THREE.Group();root.add(new THREE.Mesh(new THREE.BoxGeometry(600,1920,600)));player.add(new THREE.Mesh(new THREE.BoxGeometry(20,6,25)));player.position.set(7000,450,-38000);
 const path=new CombatMissionIntroPath(root,player,19,false,false,new THREE.Vector3(),new THREE.Vector3(),true,false,true,undefined,true),position=new THREE.Vector3(),target=new THREE.Vector3(),chase=new THREE.Vector3(7000,455,-37980),look=new THREE.Vector3(7000,451,-38000);
 assert.equal(path.durationMs,31500);assert.equal(path.wipe(24000),0);assert.equal(path.wipe(20000),0);assert.equal(path.streamingPosition(0),root.position);assert(path.streamingPosition(24000).equals(root.position));assert.equal(path.streamingPosition(path.sweepMs),player.position);path.sample(path.durationMs,position,target,chase,look);assert.deepEqual(position,chase);assert.deepEqual(target,look);assert.equal(path.fov(path.durationMs,58),58);
 assert.equal(new CombatMissionIntroPath(root,player,19,true).durationMs,20000);assert.equal(new CombatMissionIntroPath(root,player,19,false,true).durationMs,28000);assert.equal(new CombatMissionIntroPath(root,player,19).durationMs,12000);
 for(const group of [root,player]){group.children[0].geometry.dispose();group.children[0].material.dispose();}
});
test('M26 walks and M27 runs from Love Field, with countdown following the authored cinematic',()=>{
 for(const [mission,species,difficulty,gait,count] of [
  [journeyDallas23,pursuitWarlordSpecies,'HARD','walk',6],
  [journeyDallas19,finalWarlordSpecies,'LEGENDARY','run',12],
 ]){
  assert.equal(mission.startAirportId,'love');assert.equal(mission.difficulty,difficulty);
  assert.deepEqual(species.animations,['idle',gait,'turn','roar','shoot','defeat']);
  assert.equal(species.movement.runOnly,gait==='run');
  assert.equal(species.contactDamage,25);
  assert.deepEqual(species.abilities.map(a=>a.id),['fireball-barrage']);
  const [volley]=species.abilities;
  assert.equal(volley.count,count);assert.equal(volley.damage,25);
  assert(Math.abs(volley.cooldown+volley.warning+volley.windup+volley.active+volley.recovery-6)<1e-8);
 }
 assert.equal(journeyDallas19.bossHealth,6000);assert.equal(journeyDallas19.firstClearCredits,4000);
 assert.equal(finalWarlordSpecies.level,'LEGENDARY');
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 assert(main.includes('const finalIntro=journeyAttempt.missionId===journeyDallas19.id'));
 assert(main.includes('if(finalIntro)view.prepareHuntingIntro(obstacleBounds,false,true,true)'));
 assert(main.includes('if(pursuitIntro)view.prepareHuntingIntro(obstacleBounds,false,true)'));
 const complete=main.slice(main.indexOf('function completeFlightLaunchCinematic'),main.indexOf('function abortFlightLaunchCinematic'));
 assert.match(complete,/clearFlightLaunchPresentation\(\);[\s\S]*if \(missionStartCountdownPending\) beginMissionStartCountdown\(\)/);
 const server=readFileSync(new URL('./index.ts',import.meta.url),'utf8');
 const spawn=server.slice(server.indexOf('const spawnAirportId ='),server.indexOf('const airborneSpawn ='));
 for(const id of ['journeyDallas19','journeyDallas23'])assert(spawn.includes(`journeyAttempt?.missionId === ${id}.id ? ${id}.startAirportId`));
 assert.equal(journeyMissionSlot(journeyDallas19.id),30);assert.equal(journeyMissionSlot(journeyDallas23.id),29);
 assert(main.includes('const huntingTiming=missionCombatIntroPath?.finalIntro?M24_INTRO:drBossRunwayGlide?M23_INTRO:M21_INTRO'));
});

test('M24 twelve-fireball demonstration follows its visible hand and stays in frame',async()=>{
 for(const yaw of [0,.7,2,-2]){
  const view=create();await view.ready;const actor=view.creature;actor.root.rotation.y=yaw;
  view.prepareHuntingIntro(buildings,false,true,true);
  const player=new THREE.Group(),path=new CombatMissionIntroPath(actor.root,player,19,false,false,view.introFistPosition,view.introProjectilePosition,true,false,true,()=>view.introFootstepTime,true);
  let releases=0;view.onProjectile=()=>releases++;
  try{
   view.setIntroTime(timing.release-.01);view.update(.01);assert(view.pool.every(shot=>!shot.group.visible));
   view.setIntroTime(timing.release);view.update(.01);
   const rounds=view.pool.slice(0,12),origin=view.introShotOrigin.clone(),hand=new THREE.Vector3();actor.handPosition('right',hand);
   assert(origin.distanceTo(hand)<.001);assert.equal(view.pool.filter(shot=>shot.group.visible).length,12);
   const directions=rounds.map(shot=>shot.direction.clone());
   for(const shot of rounds){assert.equal(shot.id,null);assert(shot.direction.dot(view.introBlasts[rounds.indexOf(shot)].position.clone().sub(origin).normalize())>1-1e-8);assert(shot.group.position.distanceTo(origin)<.001);}
   for(const age of [.2,.6,.9]){
    view.setIntroTime(timing.release+age);view.update(.025);
    const position=new THREE.Vector3(),target=new THREE.Vector3();path.sample((timing.release+age)*1000,position,target,new THREE.Vector3(),new THREE.Vector3());
    for(const aspect of [1280/589,16/9]){
     const camera=new THREE.PerspectiveCamera(48,aspect,1,20000);camera.position.copy(position);camera.lookAt(target);camera.updateMatrixWorld();
     for(const [index,shot] of rounds.entries()){
      assert(shot.group.visible);assert(shot.group.position.distanceTo(origin.clone().addScaledVector(directions[index],age*1800))<.001);
      const screen=shot.group.position.clone().project(camera);assert(Math.abs(screen.x)<1&&Math.abs(screen.y)<1&&screen.z<1);
     }
    }
    assert(rounds[1].group.position.distanceTo(rounds[2].group.position)>age*90);
   }
   assert.equal(releases,1);view.setIntroTime(null);assert(rounds.every(shot=>!shot.group.visible&&shot.group.scale.x===1));
  }finally{view.dispose();}
 }
});
