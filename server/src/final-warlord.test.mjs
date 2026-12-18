import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {createFinalWarlordEncounter,finalWarlordSpecies} from './final-warlord.js';
import {createAshenPose} from './ashen-warlord-pose.js';
import {SpeciesRegistry} from './titan/definitions.js';
import {createM19Encounter,stepM19,disposeM19,permittedM19Damage} from './m19-titan.js';
import {JourneyAttemptStore} from './journey-attempts.js';
import {journeyCategorySlot} from '../../shared/journey-categories.mjs';
import {projectileDamageForAircraft} from '../../shared/protocol.mjs';
import {journeyDallas19,journeyDallas23,journeyDallas25,journeyDallas24,journeyMissionSlot} from '../../shared/journey-mission.mjs';
import {ashenWarlordModel as model} from '../../shared/ashen-warlord-model.mjs';
import {ashenWarlordSpecies} from './ashen-warlord.js';
import {ashenWarlordGeometry as geometry} from '../../shared/ashen-warlord-geometry.mjs';
import {TitanEncounter} from './titan/engine.js';
import {dallasElevationAt} from './dallas-elevation.js';
import {loadMonsterDistrictBuildings} from './monster-arrival.js';
import {cityRegistry} from '../../shared/city-registry.mjs';
import {authorizedJourneyAirborneSpawn} from './journey-airborne-spawn.js';
import {createPursuitWarlordEncounter,pursuitWarlordSpecies} from './pursuit-warlord.js';
import {huntingWarlordSpecies} from './hunting-warlord.js';
import {titanAnchor} from '../../shared/titan-pose.mjs';
import {AshenWarlordModel} from '../../client/src/ashen-warlord-model.js';
import {MonsterArrivalView} from '../../client/src/monster-arrival.js';
import {titanGaitDistancePhase,titanGaitTime} from '../../shared/titan-animation.mjs';
const bytes=readFileSync(new URL('../../client/public/assets/models/monsters/ashen-warlord.glb',import.meta.url));
const loader=new GLTFLoader();loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new THREE.Texture()}));
const source=loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const zero={x:0,y:0,z:0};
const encounter=()=>createFinalWarlordEncounter('m24','p',100000,()=>135,[]);
test('M24 victory, timeout, replay, mission migration, and first-clear credits remain transactional', () => {
    assert.equal(journeyDallas19.bossHealth,6000);assert.equal(finalWarlordSpecies.health,6000);
    const monster=encounter();assert.equal(monster.frame.health,6000);disposeM19(monster);
    const dir = mkdtempSync(join(tmpdir(), 'apex-ledger-')), path = join(dir, 'profiles.sqlite'), db = new DatabaseSync(path);
    db.exec("CREATE TABLE player_profiles(pilot_id TEXT PRIMARY KEY,credits INTEGER NOT NULL,sky_tokens INTEGER NOT NULL);INSERT INTO player_profiles VALUES('p',0,0)");
    db.close();
    try {
        const store = new JourneyAttemptStore(path, true), win = now => { let a = store.launch('p', 'trainer', now, journeyDallas19.id); store.approach('p', a.attemptId, now + 1); assert.equal(store.startTimedGateClock('p', a.attemptId, now + 2), undefined); a = store.startMonsterArrival('p', a.attemptId, now + 3); assert.equal(a.deadlineAt, now + 3 + journeyDallas19.timeLimitMs); assert.equal(store.acceptGate('p', a.attemptId, 0, now + 4), undefined); for (let i = 0; i < journeyDallas19.bossHealth / 25; i++)
            a = store.hitMonster('p', a.attemptId, now + 200 + i * 250, 25); assert.equal(a.status, 'COMPLETED'); assert.equal(a.monsterHealth, 0); assert.equal(store.hitMonster('p', a.attemptId, now + 31000, 25), undefined); return a; };
        assert.equal(new JourneyAttemptStore(path, false).canAccessMission('p', 'journey-dallas-24'), false);
        assert.equal(win(1000).firstClearCredits, 4000);
        assert.equal(new JourneyAttemptStore(path, false).canAccessMission('p', 'journey-dallas-24'), false);
        assert.equal(win(40000).firstClearCredits, 0);
        assert(store.progress('p', journeyDallas19.id).completed);
        const a = store.launch('p', 'trainer', 80000, journeyDallas19.id);
        store.approach('p', a.attemptId, 80001);
        const start = store.startMonsterArrival('p', a.attemptId, 80002);
        assert.equal(store.hitMonster('p', a.attemptId, start.deadlineAt, 1500), undefined);
        assert.equal(store.fail('p', a.attemptId, 'TIME_UP', start.deadlineAt).status, 'FAILED');
        const old = store.launch('p', 'trainer', 400000, journeyDallas19.id), sql = new DatabaseSync(path);
        sql.prepare('UPDATE journey_attempts SET definition_revision=2 WHERE attempt_id=?').run(old.attemptId);
        sql.close();
        const reopened = new JourneyAttemptStore(path, true);
        assert.equal(reopened.get('p', old.attemptId).failureReason, 'MISSION_UPDATED');
        assert(reopened.progress('p', journeyDallas19.id).completed);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('M27 requires 240 confirmed Bluejay body hits, rejects replays and foreign hits, then completes the shared blast and dissolve before success',async()=>{
 const e=encounter();
 const target=titanAnchor(e.frame.position,e.frame.yaw,{x:0,y:1500,z:4200});
 for(let i=1;i<=100;i++)stepM19(e,target,zero,20,100000+i*50);
 const body=e.frame.limbs.body;
 const amount=projectileDamageForAircraft('trainer');
 assert.equal(amount,25);assert.equal(e.frame.health,6000);
 for(let sequence=1;sequence<=240;sequence++){
  const shot={encounterId:e.attemptId,source:'p',sequence,from:{x:body.x-4000,y:body.y,z:body.z},to:{x:body.x+4000,y:body.y,z:body.z},amount,radius:1,delta:0};
  assert.equal(e.engine.damage({...shot,encounterId:'foreign'}),0);assert.equal(e.engine.damage(shot),amount);assert.equal(e.engine.damage(shot),0);
  if(sequence===239)assert.equal(e.engine.snapshot().health,25);
 }
 stepM19(e,body,zero,20,105050);assert.equal(e.frame.health,0);assert.equal(e.frame.ability,null);assert.equal(e.frame.projectiles.length,0);assert(!e.events.some(v=>v.kind==='damage'));disposeM19(e);
 const scene=new THREE.Scene(),view=new MonsterArrivalView(scene,135,135,undefined,source,()=>135,()=>390,model,false,true,true,true,true);await view.ready;
 let ended=0;view.onEndingComplete=()=>ended++;view.finish('defeat');view.finish('defeat');
 for(let i=0;i<130;i++)view.update(.05);
 assert.equal(ended,0);assert(view.creature.root.visible);assert(scene.getObjectByName('m19-victory-rising-ash'));assert(scene.getObjectByName('m19-victory-smoke').visible);
 for(let i=0;i<20;i++)view.update(.05);assert.equal(ended,1);assert(!view.creature.root.visible);view.dispose();assert.equal(scene.children.length,0);
 const timeout=new MonsterArrivalView(scene,135,135,undefined,source,()=>135,()=>390,model,false,true,true,true,true);await timeout.ready;
 let released=0,impactCues=0;timeout.onProjectile=()=>released++;timeout.onTimeoutVolleyImpact=()=>impactCues++;
 timeout.onEndingComplete=()=>ended++;timeout.finish('timeout');for(let i=0;i<100;i++)timeout.update(.05);
 assert.equal(released,1);assert.equal(impactCues,1);
 assert.equal(timeout.timeoutVolley.filter(round=>round.played&&!round.shot.group.visible).length,12);
 assert.equal(new Set(timeout.timeoutVolley.map(round=>`${round.impact.x}:${round.impact.z}`)).size,12);
 assert.equal(ended,1,'failure waits for the city destruction');assert(timeout.timeoutCinematicActive);assert(scene.getObjectByName('m19-downtown-timeout-blast'));
 for(let i=0;i<95;i++)timeout.update(.05);assert.equal(timeout.timeoutBlackoutOpacity,0);
 assert.equal(ended,2);assert(timeout.holdsTimeoutCityView);
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 assert.match(main,/view\.onEndingComplete = \(\) => presentMonsterResult\(result\)/);
 const result=main.slice(main.indexOf('function presentMonsterResult('),main.indexOf('function clearDallasFinale('));
 assert.match(result,/result\.missionId!==journeyDallas19\.id\|\|result\.status!=='COMPLETED'/);
 assert.match(result,/new DallasFinale\([\s\S]+dallasFinaleFinishedAttemptId=result\.attemptId;[\s\S]+showJourneyResult\(result\)/);
 timeout.dispose();assert.equal(scene.children.length,0);
});


test('visible M27 retains legacy identity and historical clears without duplicating its first-clear reward',()=>{
 const dir=mkdtempSync(join(tmpdir(),'final-history-')),path=join(dir,'profiles.sqlite');
 const db=new DatabaseSync(path);db.exec("CREATE TABLE player_profiles(pilot_id TEXT PRIMARY KEY,credits INTEGER NOT NULL,sky_tokens INTEGER NOT NULL);INSERT INTO player_profiles VALUES('p',2550,0)");
 try{
  const store=new JourneyAttemptStore(path,true),old=store.launch('p','trainer',1000,journeyDallas19.id);
  db.prepare('UPDATE journey_attempts SET definition_revision=2 WHERE attempt_id=?').run(old.attemptId);
  db.prepare("INSERT INTO journey_completions(pilot_id,mission_id,first_attempt_id,completed_at,best_time_ms) VALUES('p',?,'historical',0,12345)").run(journeyDallas19.id);
  const reopened=new JourneyAttemptStore(path,true);
  assert.equal(reopened.get('p',old.attemptId).failureReason,'MISSION_UPDATED');assert(reopened.progress('p',journeyDallas19.id).completed);
  assert.equal(journeyMissionSlot(journeyDallas19.id),30);assert.equal(journeyMissionSlot(journeyDallas23.id),29);
  assert.equal(journeyCategorySlot(journeyDallas19.id).missionNumber,27);
  assert.equal(journeyCategorySlot(journeyDallas23.id).missionNumber,26);
  assert.equal(journeyMissionSlot(journeyDallas25.id),0);assert.equal(journeyCategorySlot(journeyDallas25.id),undefined);
  assert.equal(journeyDallas19.firstClearCredits,4000);assert.equal(journeyDallas25.firstClearCredits,2550);
  assert.equal(journeyDallas25.bossHealth,500);assert.equal(journeyDallas25.timeLimitMs,360000);
  assert.equal(reopened.canAccessMission('p',journeyDallas24.id),false);
  assert.equal(authorizedJourneyAirborneSpawn({missionId:journeyDallas19.id,status:'APPROACH'},journeyDallas19,()=>135),undefined);
  const a=reopened.launch('p','trainer',60000,journeyDallas19.id);reopened.approach('p',a.attemptId,60001);
  const started=reopened.startMonsterArrival('p',a.attemptId,60002);
  assert.equal(started.deadlineAt,60002+journeyDallas19.timeLimitMs);reopened.pause('p',a.attemptId,60003);
  const resumed=reopened.resume('p',a.attemptId,61003);assert.equal(resumed.attempt.deadlineAt,started.deadlineAt+1000);
  const result=reopened.hitMonster('p',a.attemptId,61004,journeyDallas19.bossHealth);assert.equal(result.status,'COMPLETED');assert.equal(result.firstClearCredits,0);
  assert.equal(db.prepare("SELECT credits FROM player_profiles WHERE pilot_id='p'").get().credits,2550);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});


test('M24 retains its run speed and twelve-fireball tuning with the new firing range',()=>{
 assert.equal(finalWarlordSpecies.level,'LEGENDARY');
 assert.equal(finalWarlordSpecies.health,journeyDallas19.bossHealth);
 assert.equal(finalWarlordSpecies.director.combatDistance,9600);
 assert.equal(finalWarlordSpecies.director.projectileFireRange,18_000);
 assert.equal(finalWarlordSpecies.director.maintainCombatDistance,true);
 assert.equal(finalWarlordSpecies.movement.run,ashenWarlordSpecies.movement.run*1.5);
 assert.equal(finalWarlordSpecies.movement.turnRate,pursuitWarlordSpecies.movement.turnRate);
 assert.equal(finalWarlordSpecies.hunting,undefined);
 assert(finalWarlordSpecies.movement.runOnly);
 assert.deepEqual(finalWarlordSpecies.abilities.map(a=>a.id),['fireball-barrage']);
 const shot=finalWarlordSpecies.abilities.find(a=>a.mechanism==='projectile');
 const m1=pursuitWarlordSpecies.abilities.find(a=>a.mechanism==='projectile');
 for(const key of ['projectileSpeed','radius','spread','spreadPattern','simultaneous','groundClearanceAim'])assert.equal(shot[key],m1[key],`M2 matches M1 ${key}`);
 assert.equal(shot.damage,25);assert.equal(shot.count,12);assert.equal(shot.burstSize,undefined);assert.equal(shot.moving,true);
 assert.equal(ashenWarlordSpecies.level,'HARD');assert.equal(ashenWarlordSpecies.health,2500);
 assert.equal(huntingWarlordSpecies.hunting.runSeconds,undefined);
 assert.equal(journeyMissionSlot(journeyDallas19.id),30);
});

test('M2 rendered running stride follows visible travel between snapshots and across an attack blend',async()=>{
 const view=new MonsterArrivalView(new THREE.Scene(),135,135,undefined,source,()=>135,()=>390,model,false,true,true,true);
 const e=encounter(),run=model.clips.run,stride=run.stride*finalWarlordSpecies.height;
 const state=(z,phase,clip=run.name)=>{
  const titan={...e.frame,yaw:0,animation:{clip,time:0,blend:1,offsetY:0,locomotion:{clip:run.name,time:titanGaitTime(run,phase)}}};
  view.setState({attemptId:e.attemptId,x:0,y:135,z,yaw:0,phase:'walk',hitSequence:0,shots:[],serverNow:0,titan});
 };
 const phase=()=>titanGaitDistancePhase(run,view.renderedTitan.animation.locomotion.time);
 try{
  await view.ready;
  state(0,.95);view.update(1/60);
  for(const [z,clip] of [[115,run.name],[260,model.clips.shoot.name]]){
   state(z,(.95+z/stride)%1,clip);
   for(let i=0;i<6;i++){
    const beforeZ=view.introRoot.position.z,beforePhase=phase();
    view.update(1/60);
    const phaseDistance=(phase()-beforePhase+1)%1*stride;
    assert(Math.abs(phaseDistance-(view.introRoot.position.z-beforeZ))<1e-6);
   }
  }
 }finally{view.dispose();disposeM19(e);}
});

test('M24 runs continuously beyond the retired 6 km leash and shoots at a receding pilot',()=>{
 const e=encounter(),origin={...e.frame.position},half=Number(cityRegistry.dallas.worldSize)/2;
 let running=0;const shots=new Set();let previous={...origin};
 for(let i=1;i<=1000;i++){
  const target={x:origin.x+9000+i*.05*250,y:1800,z:origin.z};
  stepM19(e,target,{x:250,y:0,z:0},18,100000+i*50);
  const f=e.frame;
  if(f.locomotion==='run')running++;
  for(const shot of f.projectiles)shots.add(shot.id);
  assert(Math.hypot(f.position.x-previous.x,f.position.z-previous.z)<=finalWarlordSpecies.movement.run*.05+.01);
  assert(Math.abs(f.position.x)<=half&&Math.abs(f.position.z)<=half);
  assert.equal(f.position.y,135);previous={...f.position};
 }
 assert(running>100,'continuous authored running must replace short bursts');
 assert(shots.size>=3,'running pursuit must release real fireballs');
 assert(e.frame.position.x>origin.x+6000,'pursuit must not stop at the retired local leash');
 const checkpoint=e.engine.checkpoint();e.engine.restoreCheckpoint(checkpoint);
 assert.equal(e.engine.snapshot().health,journeyDallas19.bossHealth);
 assert.deepEqual(e.engine.checkpoint(),checkpoint);
 disposeM19(e);assert.equal(e.engine.snapshot().projectiles.length,0);
});

test('M24 accepted pressure triggers committed retreat and re-engagement without teleporting',()=>{
 const cfg=structuredClone(finalWarlordSpecies);cfg.id='final-director-test';cfg.abilities=[];
 const e=new TitanEncounter('director',new SpeciesRegistry().register(cfg),{x:0,y:0,z:0},
  {bounds:{minX:-25000,maxX:25000,minZ:-25000,maxZ:25000},ground:()=>0,traversable:()=>true,lineOfSight:()=>true,obstruction:()=>null});
 const target={id:'p',encounterId:'director',authorized:true,alive:true,position:{x:10000,y:2000,z:2000},velocity:{x:100,y:0,z:0},radius:18};
 let retreat=false,reentry=false,previous=e.snapshot();
 for(let i=1;i<=700;i++){
  if(i===70){const p=e.snapshot().limbs.body;for(let sequence=1;sequence<=6;sequence++)e.damage({encounterId:'director',source:'p',sequence,from:{x:p.x+5000,y:p.y,z:p.z},to:p,amount:25,radius:1,delta:0});}
  const f=e.step(.05,[target],[]);retreat||=f.tactic==='retreat';if(retreat&&f.tactic==='reengage')reentry=true;
  assert(Math.hypot(f.position.x-previous.position.x,f.position.z-previous.position.z)<=cfg.movement.run*.05+.01);previous=f;
 }
 assert(retreat&&reentry);e.dispose();
});

test('M24 restored attacks use authored clips that the cinematic-capable renderer can play',async()=>{
 const visual=new AshenWarlordModel(source,false,true,true,true,true);await visual.ready;
 for(const key of ['run','punch','shoot','hit'])assert(visual.actions.has(model.clips[key].name));
 const pose=createAshenPose(journeyDallas19.bossHealth),root={x:0,y:135,z:0},velocity={x:0,y:0,z:finalWarlordSpecies.movement.run};
 for(const ability of finalWarlordSpecies.abilities){
  const animation=pose({}, {},root,0,{}, {time:2,health:1500,gait:0,velocity,yawVelocity:0,airborne:false,
   ability:{id:ability.id,stage:'ACTIVE',progress:.5,elapsed:ability.warning+ability.windup+.1,active:ability.active,warning:ability.warning,windup:ability.windup,recovery:ability.recovery}});
  assert(visual.actions.has(animation.clip),ability.id);
  if(ability.moving)assert.equal(animation.locomotion.clip,model.clips.run.name);
 }
 visual.dispose();
});

test('M24 punch, moving volley and restored charge warn and deal server-confirmed damage with matching rendered anchors',async()=>{
 for(const ability of finalWarlordSpecies.abilities){
  const cfg=structuredClone(finalWarlordSpecies);cfg.director=undefined;cfg.abilities=[{...ability,unlockBelow:1}];
  cfg.movement.walk=.01;cfg.movement.run=.01;cfg.movement.turnRate=.00001;
  const e=createM19Encounter('attack-'+ability.id,'p',0,()=>135,[],1500,new SpeciesRegistry().register(cfg),
   {geometry,spawn:journeyDallas19.monster,environmentDamage:false,articulate:createAshenPose(1500)});
  const offsets=ability.mechanism==='sweep'?{x:300,y:1070,z:750}:ability.mechanism==='charge'?{x:0,y:1200,z:1100}:{x:0,y:1460,z:1600};
  const target=titanAnchor(e.frame.position,e.frame.yaw,offsets);
  const visual=new AshenWarlordModel(source,false,true,true,true,true);await visual.ready;
  let warned=false,active=false,damage=0;
  for(let i=1;i<=280;i++){
   stepM19(e,target,zero,18,i*50);const f=e.frame;
   warned||=f.ability?.stage==='WARNING';active||=f.ability?.stage==='ACTIVE';
   for(const event of e.events.filter(v=>v.kind==='damage'&&v.ability===ability.id)){
    const accepted=permittedM19Damage(e,event,i*50);damage+=accepted;
    assert.equal(permittedM19Damage(e,event,i*50),0,'duplicate damage must not replay');
   }
   visual.root.position.set(f.position.x,f.position.y,f.position.z);visual.root.rotation.y=f.yaw;
   visual.setTitanPose(f);visual.update(0,2000,0);visual.root.updateMatrixWorld(true);
   for(const [key,side] of [['hand-left','left'],['hand-right','right'],['gem',null]]){
    const p=new THREE.Vector3();if(side)visual.handPosition(side,p);else visual.corePosition(p);
    assert(p.distanceTo(new THREE.Vector3(f.limbs[key].x,f.limbs[key].y,f.limbs[key].z))<.02,ability.id+' pose mismatch');
   }
  }
  assert(warned&&active,ability.id+' must play its attack');assert(damage>0,ability.id+' must cause validated damage');
  visual.dispose();disposeM19(e);
 }
});

test('M24 remains grounded on actual scaled Dallas terrain with compact building data',()=>{
 const ground=(x,z)=>dallasElevationAt(x,z),e=createFinalWarlordEncounter('terrain','p',0,ground,loadMonsterDistrictBuildings());
 const origin={...e.frame.position};let traveled=0;
 for(let i=1;i<=600;i++){
  const before={...e.frame.position};
  stepM19(e,{x:origin.x+22000,y:origin.y+1500,z:origin.z+4000},zero,18,i*50);
  traveled+=Math.hypot(e.frame.position.x-before.x,e.frame.position.z-before.z);
  assert(Math.abs(e.frame.position.y-ground(e.frame.position.x,e.frame.position.z))<.01);
 }
 assert(traveled>4000,'actual Dallas terrain must allow running pursuit');disposeM19(e);
});


test('M24 releases one twelve-ball spread volley and keeps ranged pursuit at fighting distance',()=>{
 const cfg=structuredClone(finalWarlordSpecies);cfg.id='m24-spacing';
 cfg.abilities=cfg.abilities.filter(a=>a.mechanism==='projectile');
 const e=new TitanEncounter('spacing',new SpeciesRegistry().register(cfg),{x:0,y:0,z:0},
  {bounds:{minX:-40000,maxX:40000,minZ:-40000,maxZ:40000},ground:()=>0,traversable:()=>true,lineOfSight:()=>true,obstruction:()=>null});
 const target={id:'p',encounterId:'spacing',authorized:true,alive:true,position:{x:0,y:1500,z:10000},velocity:zero,radius:18};
 const releases=new Map();let minimum=Infinity;
 for(let i=1;i<=800;i++){
  const f=e.step(.05,[target],[]);
  for(const p of f.projectiles){assert.equal(p.radius,144);assert(Math.abs(Math.hypot(p.velocity.x,p.velocity.y,p.velocity.z)-1800)<1e-6);const attack=p.id.split(':shot:')[1].split(':')[0];if(!releases.has(attack))releases.set(attack,new Map());const wave=releases.get(attack);if(!wave.has(p.id))wave.set(p.id,i*.05);}
  minimum=Math.min(minimum,Math.hypot(f.position.x-target.position.x,f.position.z-target.position.z));
 }
 const first=[...releases.values()][0];assert.equal(first.size,12);
 const waves=[...new Set(first.values())];assert.equal(waves.length,1);
 for(let i=0;i<waves.length;i++){assert.equal([...first.values()].filter(t=>t===waves[i]).length,12);if(i)assert(waves[i]-waves[i-1]>=.25-1e-8);}
 assert(minimum>=9000,'ranged pursuit must brake before entering the 9 km separation');
 assert(minimum<=10500,'monster must still pursue to the configured fighting distance');
 assert.equal(ashenWarlordSpecies.abilities.find(a=>a.mechanism==='projectile').count,3);
 e.dispose();
});


test('M27 restores fighting space from close range with the running boss and its live attacks',()=>{
 const e=new TitanEncounter('close-spacing',finalWarlordSpecies,{x:0,y:0,z:0},
  {bounds:{minX:-40000,maxX:40000,minZ:-40000,maxZ:40000},ground:()=>0,traversable:()=>true,lineOfSight:()=>true,obstruction:()=>null});
 const target={id:'p',encounterId:'close-spacing',authorized:true,alive:true,position:{x:0,y:1500,z:1500},velocity:zero,radius:18};
 const spacing=finalWarlordSpecies.director.combatDistance;
 assert.equal(spacing,9600);
 let ran=false,fired=false;
 for(let i=0;i<1800;i++){
  const frame=e.step(.05,[target],[]);
  ran||=frame.locomotion==='run';fired||=frame.projectiles.length>0;
  // The movement controller brakes one body radius short of its goal.
  if(i>=400){
   const range=Math.hypot(frame.position.x-target.position.x,frame.position.z-target.position.z);
   assert(range>=spacing-finalWarlordSpecies.radius&&range<=spacing,`must restore fighting space, got ${range}`);
  }
 }
 assert(ran);assert(fired);
 for(const kind of ['sweep','charge'])assert.equal(finalWarlordSpecies.abilities.find(a=>a.mechanism===kind),undefined);
 e.dispose();
});


for(const [name,species,cap] of [['M26',pursuitWarlordSpecies,50],['M27',finalWarlordSpecies,75]])test(name+' caps each volley and rejects duplicate damage',()=>{
 const cfg=structuredClone(species);cfg.director=undefined;cfg.hunting=undefined;
 cfg.abilities=cfg.abilities.filter(a=>a.mechanism==='projectile').map(a=>({...a,spread:0}));
 cfg.movement.walk=.01;cfg.movement.run=.01;cfg.movement.turnRate=.00001;
 const e=createM19Encounter('multi-hit','p',0,()=>135,[],cfg.health,new SpeciesRegistry().register(cfg),
  {geometry,spawn:journeyDallas19.monster,environmentDamage:false,articulate:createAshenPose(cfg.health,false,false,false,name==='M26')});
 const target=titanAnchor(e.frame.position,e.frame.yaw,{x:0,y:1460,z:1600});
 let simultaneous=false,total=0;
 for(let i=1;i<=180&&!simultaneous;i++){
  stepM19(e,target,zero,100,i*50);
  const hits=e.events.filter(v=>v.kind==='damage'&&v.type==='projectile');
  if(hits.length>cap/25){
   for(const event of hits){
    const amount=permittedM19Damage(e,event,i*50);
    assert.equal(amount,total<cap?25:0);
    total+=amount;
    assert.equal(permittedM19Damage(e,event,i*50),0);
   }
   simultaneous=true;
  }
 }
 assert(simultaneous);assert.equal(total,cap);
 const receipt=(attack)=>({kind:'damage',type:'projectile',amount:25,ability:'fireball-barrage',
  targetId:e.pilotId,encounterId:e.attemptId,attackId:attack,id:`${e.attemptId}:event:${e.damageEventSequence+1}`});
 const original=e.events.find(v=>v.kind==='damage'&&v.type==='projectile').attackId;
 assert.equal(permittedM19Damage(e,receipt('multi-hit:attack:99'),9900),25);
 assert.equal(permittedM19Damage(e,receipt(original),9950),0);
 assert.equal(permittedM19Damage(e,{...receipt(original),type:'contact',ability:undefined},9950),25);
 disposeM19(e);
});


test('M26 and M27 body contact deals 25 damage independently of fireball caps, with a one-second cooldown',()=>{
 for(const create of [createPursuitWarlordEncounter,createFinalWarlordEncounter]){
  const e=create('contact-hit','p',100000,()=>135,[]);
  const contacts=[];
  for(let i=1;i<=50;i++){
   const now=100000+i*50;
   stepM19(e,e.frame.limbs.body,zero,18,now);
   for(const event of e.events){
    if(event.kind!=='damage')continue;
    const applied=permittedM19Damage(e,event,now);
    if(event.type!=='contact')continue;
    assert.equal(event.amount,25);assert.equal(applied,25);
    assert.equal(permittedM19Damage(e,event,now),0);
    contacts.push(i);
   }
  }
  assert.deepEqual(contacts,[1,21,41]);disposeM19(e);
 }
});
