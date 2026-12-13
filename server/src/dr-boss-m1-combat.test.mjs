import {pursuitWarlord} from '../../shared/pursuit-warlord.mjs';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as missions from '../../shared/journey-mission.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {pursuitWarlordSpecies as species,createPursuitWarlordEncounter as create} from './pursuit-warlord.js';
import {finalWarlordSpecies,createFinalWarlordEncounter as createFinal} from './final-warlord.js';
import {createAshenPose} from './ashen-warlord-pose.js';
import {ashenWarlordModel as model} from '../../shared/ashen-warlord-model.mjs';
import {createM19Encounter,stepM19,disposeM19,permittedM19Damage} from './m19-titan.js';
import {SpeciesRegistry} from './titan/definitions.js';
import {ashenWarlordGeometry as geometry} from '../../shared/ashen-warlord-geometry.mjs';
import {journeyDallas23} from '../../shared/journey-mission.mjs';
import {titanAnchor} from '../../shared/titan-pose.mjs';
const zero={x:0,y:0,z:0};
const cycle=a=>a.warning+a.windup+a.active+a.recovery+a.cooldown;

test('M1 walks at the reduced speed and preserves turning and fireball tuning',()=>{
 const oldWalk=model.height*model.clips.walk.stride/model.clips.walk.duration*.32;
 assert.equal(species.movement.walk,oldWalk*3);assert.equal(species.movement.run,oldWalk*3);
 assert.equal(species.movement.acceleration,oldWalk*3/1.5);assert.equal(species.movement.turnRate,.45*6);assert.equal(species.movement.turnAcceleration,.6*6);
 const shot=species.abilities.find(a=>a.mechanism==='projectile');assert(Math.abs(cycle(shot)-6)<1e-9);
 assert.equal(shot.radius,144);assert.equal(shot.spread,.24);assert.equal(shot.projectileSpeed,1800);assert.equal(shot.count,6);assert.equal(shot.damage,25);
 assert.equal(species.movement.chargeSpeed,0);assert(species.abilities.every(a=>a.mechanism==='projectile'));
 assert.deepEqual(species.animations,['idle','walk','turn','roar','shoot','defeat']);assert.equal(shot.spreadPattern,'cluster');assert(species.abilities.every(a=>!a.interruptible));
 assert(finalWarlordSpecies.abilities.every(a=>a.mechanism==='projectile'));
 assert.equal(finalWarlordSpecies.abilities.find(a=>a.mechanism==='projectile').projectileSpeed,1800);
});

test('M1 damage never selects a flinch animation; other monsters retain their damage reaction',()=>{
 for(const [flinch,expected]of [[false,'idle'],[true,'hit']]){
  const pose=createAshenPose(2000,false,false,false,true,flinch),limbs={};
  const context={time:0,health:2000,gait:0,velocity:zero,yawVelocity:0,airborne:false,ability:null};
  pose(limbs,{},zero,0,{},context);
  const frame=pose(limbs,{},zero,0,{}, {...context,time:1,health:1900});
  assert.equal(frame.clip,model.clips[expected].name);
 }
});

test('M1 repeatedly releases six-ball volleys while moving; hit damage does not stop shooting',()=>{
 const e=create('moving-m1','pilot',100000,()=>135,[]),origin={...e.frame.position},yaw=e.frame.yaw;
 const target=titanAnchor(origin,yaw,{x:0,y:1800,z:6000}),volleys=[],counts=new Map();let maxSpeed=0;
 try{
  for(let i=1;i<=600;i++){
   const now=100000+i*50;stepM19(e,target,zero,500,now);
   const frame=e.frame;maxSpeed=Math.max(maxSpeed,Math.hypot(frame.velocity.x,frame.velocity.z));
   assert(['idle','walk','turn','roar','shoot'].some(key=>frame.animation.clip===model.clips[key].name));
   assert(frame.projectiles.length<=32);
   for(const event of e.events.filter(v=>v.type==='release')){
    if(!counts.has(event.attackId))volleys.push(now);
    counts.set(event.attackId,(counts.get(event.attackId)??0)+1);

   }
   for(const shot of frame.projectiles)assert(Math.abs(Math.hypot(shot.velocity.x,shot.velocity.y,shot.velocity.z)-1800)<1e-6);
   if(frame.ability?.stage==='WINDUP'){
    const oldId=frame.ability.eventId,body=frame.limbs.body;
    e.engine.damage({encounterId:e.attemptId,source:'pilot',sequence:i,from:{x:body.x-4000,y:body.y,z:body.z},to:{x:body.x+4000,y:body.y,z:body.z},amount:1,radius:1,delta:0});
    assert.equal(e.engine.snapshot().ability?.eventId,oldId);
   }
  }
  assert(maxSpeed>species.movement.walk*.6&&maxSpeed<=species.movement.walk);assert(volleys.length>=4,`Only ${volleys.length} volleys in 30 seconds: ${JSON.stringify(volleys)} ${JSON.stringify([...counts])}`);
  assert([...counts.values()].every(count=>count===6),JSON.stringify([...counts]));
 }finally{disposeM19(e);}
});


for(const [mission, combatSpecies, volleySize] of [['M1',species,6],['M2',finalWarlordSpecies,12]])
test(`a continuously eligible ${mission} target receives a new volley about every six seconds`,()=>{
 const cfg=structuredClone(combatSpecies);
 // Hold movement nearly still to measure firing cadence without target-facing changes.
 cfg.movement.walk=.01;cfg.movement.run=.01;cfg.movement.acceleration=.01;cfg.movement.deceleration=.01;
 const e=createM19Encounter('cadence','pilot',0,()=>135,[],2000,new SpeciesRegistry().register(cfg),{geometry,spawn:journeyDallas23.monster,environmentDamage:false,articulate:createAshenPose(2000,false,false,false,true,false)});
 const target=titanAnchor(e.frame.position,e.frame.yaw,{x:0,y:1800,z:combatSpecies.director.combatDistance+3000}),volleys=new Map();
 try{
  for(let ms=50;ms<=18000;ms+=50){
   stepM19(e,target,zero,500,ms);
   for(const event of e.events.filter(v=>v.type==='release')){
    if(!volleys.has(event.attackId))volleys.set(event.attackId,{at:ms,count:0});
    volleys.get(event.attackId).count++;
   }
  }
  const times=[...volleys.values()].map(volley=>volley.at);
  assert.equal(times.length,3,JSON.stringify(times));
  assert([...volleys.values()].every(volley=>volley.count===volleySize),JSON.stringify([...volleys.values()]));
  for(let i=1;i<times.length;i++)assert(times[i]-times[i-1]>=6000&&times[i]-times[i-1]<=6250,JSON.stringify(times));
 }finally{disposeM19(e);}
});


test('M1 roars during gameplay, stays still through the roar, and resumes shooting without running or powering up',()=>{
 const e=create('roar-m1','pilot',0,()=>135,[]),origin={...e.frame.position},yaw=e.frame.yaw;
 const target=titanAnchor(origin,yaw,{x:0,y:1800,z:6000});let roars=0,roarFrames=0,shotsAfterRoar=0;
 try{
  for(let ms=50;ms<=55000;ms+=50){
   stepM19(e,target,zero,100,ms);const f=e.frame;
   assert(['idle','walk','turn','roar','shoot'].some(key=>f.animation.clip===model.clips[key].name));
   for(const event of e.events){
    if(event.type==='roar')roars++;
    if(event.type==='release'&&roars>0)shotsAfterRoar++;
   }
   if(f.animation.clip===model.clips.roar.name){roarFrames++;assert.equal(f.ability,null);assert(Math.hypot(f.velocity.x,f.velocity.z)<.5);}
  }
  assert(roars>=2);assert(roarFrames>50);assert(shotsAfterRoar>=6);
  assert.equal(finalWarlordSpecies.director.roarInterval,species.director.roarInterval);
 }finally{disposeM19(e);}
});

test('M1 resumes attacking downtown beyond 18 km and reengages when the pilot returns',()=>{
 const area=pursuitWarlord.downtown;
 assert.equal(area.radius,18_000);
 for(const side of [-1,1]){
  const e=create(`downtown-${side}`,'pilot',0,()=>135,[]);
  const origin={x:area.x+side*16000,y:135,z:area.z};
  e.engine.restoreCheckpoint({...e.engine.checkpoint(),position:origin});
  e.frame=e.engine.snapshot();
  let cityImpacts=0,cityRoars=0,airDamage=0,closest=16000;
  try{
   for(let ms=50;ms<=50000;ms+=50){
    const outside=ms>5000&&ms<=35000;
    const target=ms<=5000?{x:area.x+side*area.radius,y:1800,z:area.z}
      :outside?{x:area.x+side*(area.radius+1),y:1800,z:area.z}
        :{x:e.frame.position.x+side*3000,y:1800,z:e.frame.position.z};
    const before={...e.frame.position};stepM19(e,target,zero,100,ms);const f=e.frame;
    const radius=Math.hypot(f.position.x-area.x,f.position.z-area.z);
    assert(radius<area.radius-species.radius,'entire monster remains inside its area');
    assert(Math.hypot(f.position.x-before.x,f.position.z-before.z)<=species.movement.run*.051,'movement never teleports');
    if(outside)closest=Math.min(closest,radius);
    for(const event of e.events){
     if(event.type==='city-fireball-impact'&&outside)cityImpacts++;
     if(event.type==='roar'&&outside)cityRoars++;
     if(event.kind==='damage'){
      assert(!outside,'the pilot cannot be the target outside the boundary');
      if(ms>35000)airDamage++;
     }
    }
   }
   assert(closest<12500,'walks back toward downtown instead of waiting at the boundary');
   assert(cityImpacts>0&&cityRoars>0&&airDamage>0,JSON.stringify({side,cityImpacts,cityRoars,airDamage}));
  }finally{disposeM19(e);}
 }
});

test('Both Dr. Boss chapters switch to city targeting while grounded; countdown and pause still gate the encounter',()=>{
 const source=readFileSync(new URL('./index.ts',import.meta.url),'utf8');
 const fn=source.slice(source.indexOf('function updateMonsterEncounters('),source.indexOf('function applyTransportHit('));
 const code=ts.transpileModule(fn,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 for(const [mission,status,paused,expected] of [[missions.journeyDallas23,'RACING',false,1],[missions.journeyDallas23,'APPROACH',false,0],[missions.journeyDallas23,'RACING',true,0],[missions.journeyDallas19,'RACING',false,1],[missions.journeyDallas19,'APPROACH',false,0],[missions.journeyDallas19,'RACING',true,0],[missions.journeyDallas21,'RACING',false,0]]){
  let steps=0,airborne;const encounter={attemptId:'a',playerId:'pilot',projectileIds:new Set(),events:[],lastBroadcastAt:1000};
  const context=vm.createContext({...missions,monsterEncounters:new Map([['a',encounter]]),pausedJourneyAttempts:new Set(paused?['a']:[]),players:new Map([['pilot',{pilotId:'p',position:{x:0,y:0,z:0},velocity:zero,aircraftType:'trainer'}]]),journeyStore:{activeSnapshot:()=>({missionId:mission.id,status,deadlineAt:2000})},playerJourneyRunwayPrep:new Set(['pilot']),aircraftHitRadii:{trainer:10},landingFlightState:new Map([['pilot',{airborne:false}]]),runwayCombatProtected:()=>true,stepM19:(...args)=>{steps++;airborne=args[6];}});
  vm.runInContext(code+';updateMonsterEncounters(1000)',context);assert.equal(steps,expected);if(expected)assert.equal(airborne,false);
 }
});

test('M1 attacks downtown until takeoff, leaves the runway pilot unharmed, then engages the aircraft',()=>{
 const e=create('city-first','pilot',0,()=>135,[]),origin={...e.frame.position};
 const groundPilot={x:origin.x-2000,y:135,z:origin.z};
 let cityReleases=0,cityImpacts=0,roars=0,airVolleys=0;
 try{
  for(let ms=50;ms<=45000;ms+=50){
   const flying=ms>26000;
   const target=flying?{x:e.frame.position.x-5500,y:2100,z:e.frame.position.z}:groundPilot;
   stepM19(e,target,zero,100,ms,[],flying);
   for(const event of e.events){
    if(event.type==='city-fireball-impact')cityImpacts++;
    if(event.type==='roar')roars++;
    if(event.type==='release'){if(flying)airVolleys++;else cityReleases++;}
    if(!flying)assert.notEqual(event.kind,'damage');
   }
  }
  assert(cityReleases>=12&&cityImpacts>=6&&roars>=1&&airVolleys>=6,JSON.stringify({cityReleases,cityImpacts,roars,airVolleys}));
  assert(e.destroyedSites.size>0,'downtown destruction registers on the server');
 }finally{disposeM19(e);}
});

test('M1 turns to a pilot circling inside 12 km and fights in place near 3 km',()=>{
 const e=create('close-m1','pilot',0,()=>135,[]);
 let held=0,volleys=0,turns=0;
 try{
  for(let i=1;i<=520;i++){
   const center=e.frame.position,angle=i*.004;
   const target={x:center.x+Math.sin(angle)*3200,y:1800,z:center.z+Math.cos(angle)*3200};
   stepM19(e,target,zero,75,i*50);
   if(Math.hypot(e.frame.velocity.x,e.frame.velocity.z)<5)held++;
   if(Math.abs(e.frame.yawVelocity)>.02)turns++;
   if(e.events.some(event=>event.type==='release'))volleys++;
  }
  assert(held>300&&turns>80&&volleys>=3,JSON.stringify({held,turns,volleys}));
 }finally{disposeM19(e);}
});

test('M2 fires twelve at downtown while grounded or beyond 45 km, then targets the pilot in range',()=>{
 const e=createFinal('m2-city','pilot',0,()=>135,[]);
 const area=e.roamBoundary;
 assert.deepEqual(area,{...pursuitWarlord.downtown,radius:30_000});
 assert.equal(e.frame.health,10000);
 const runway={x:e.frame.position.x-2200,y:135,z:e.frame.position.z};
 const outside={x:area.x+45_001,y:1800,z:area.z};
 const inside={x:area.x+20_000,y:2500,z:area.z};
 const hits=[0,0],releases=[new Map(),new Map()];
 let airDamage=0;
 try{
  for(let ms=50;ms<=85000;ms+=50){
   const grounded=ms<=17000, inCityPhase=ms<=36000;
   const position=grounded?runway:inCityPhase?outside:inside;
   stepM19(e,position,zero,250,ms,[],!grounded);
   assert(Math.hypot(e.frame.position.x-area.x,e.frame.position.z-area.z)<area.radius);
   for(const event of e.events){
    if(inCityPhase){
     const stage=grounded?0:1;
     if(event.type==='city-fireball-impact')hits[stage]++;
     if(event.type==='release')releases[stage].set(event.attackId,(releases[stage].get(event.attackId)??0)+1);
     assert.notEqual(event.kind,'damage');
    }else if(event.kind==='damage')airDamage++;
   }
  }
  assert(hits.every(count=>count>0),JSON.stringify(hits));
  assert(releases.every(stage=>stage.size>0&&[...stage.values()].every(count=>count===12)));
  assert(e.destroyedSites.size>0);
  assert(airDamage>0,'hits the pilot 20 km from downtown after reentry');
 }finally{disposeM19(e);}
});

test('M2 targets airborne pilots up to 45 km from downtown while keeping its 30 km movement boundary',()=>{
 const e=createFinal('m2-detection','pilot',0,()=>135,[]),area=e.roamBoundary;
 const step=e.engine.step.bind(e.engine),targets=[];
 e.engine.step=(dt,input,threats)=>{
  targets.push(input[0].id);
  return step(dt,input,threats);
 };
 try{
  for(const [i,[distance,airborne]] of [[40_000,true],[45_000,true],[45_001,true],[40_000,false]].entries()){
   stepM19(e,{x:area.x+distance,y:2000,z:area.z},zero,100,(i+1)*50,[],airborne);
  }
  assert.deepEqual(targets,['pilot','pilot','downtown','downtown']);
  assert.equal(area.radius,30_000);
 }finally{disposeM19(e);}
});

test('M2 can start and release a volley within 18 km but holds fire outside it',()=>{
 const e=createFinal('m2-firing-range','pilot',0,()=>135,[]);
 try{
  let released=0,withdrewAt=0;
  for(let i=1;i<=260;i++){
   const {position,yaw}=e.frame;
   const withdrawing=withdrewAt>0&&i<=withdrewAt+20;
   const range=withdrawing?18_200:i<=60?18_050:17_900;
   const target={x:position.x+Math.sin(yaw)*range,y:2100,z:position.z+Math.cos(yaw)*range};
   stepM19(e,target,zero,100,i*50);
   if(i<=60)assert.equal(e.frame.ability,null,'no windup from beyond the firing limit');
   if(!withdrewAt&&e.frame.ability?.stage==='WARNING')withdrewAt=i;
   const shots=e.events.filter(event=>event.type==='release').length;
   if(withdrawing){
    assert(Math.hypot(target.x-e.frame.position.x,target.z-e.frame.position.z)>18_000);
    assert.equal(shots,0,'crossing the limit during the windup prevents release');
   }
   released+=shots;
  }
  assert(withdrewAt>60,'a pilot inside the limit triggers a windup');
  assert(released>=12,'volleys can fire beyond the previous 13.6 km range');
 }finally{disposeM19(e);}
});

test('M2 runs, turns and blends into a roar without rushing, punching or flinching under fire',()=>{
 const m2=finalWarlordSpecies;
 assert.deepEqual(m2.animations,['idle','run','turn','roar','shoot','defeat']);
 assert.equal(m2.movement.chargeSpeed,0);assert(m2.movement.runOnly);
 assert.equal(m2.movement.turnRate,species.movement.turnRate);assert.equal(m2.movement.turnAcceleration,species.movement.turnAcceleration);
 assert.deepEqual(m2.abilities,species.abilities.map(a=>({...a,count:12})));assert.equal(m2.director.roarDuration,species.director.roarDuration);
 const e=createFinal('m2-six-motions','pilot',0,()=>135,[]),origin={...e.frame.position};
 let roars=0,releases=0,running=0,damaged=0,roarStarted=-Infinity,movingRoar=false;
 try{
  for(let ms=50;ms<=65000;ms+=50){
   // Move the pilot farther out before the first roar so it starts during a run.
   const target={x:origin.x+(ms>=16000&&ms<=23500?21000:14000),y:2500,z:origin.z+Math.sin(ms/15000)*3000};
   if(ms%3000===0){const p=e.frame.limbs.body;damaged+=e.engine.damage({encounterId:e.attemptId,source:'pilot',sequence:ms,from:{x:p.x-4000,y:p.y,z:p.z},to:{x:p.x+4000,y:p.y,z:p.z},amount:25,radius:1,delta:0});}
   const before={...e.frame.position};stepM19(e,target,zero,20,ms);const f=e.frame;
   assert(['idle','run','turn','roar','shoot'].some(key=>model.clips[key].name===f.animation.clip));
   assert(Math.hypot(f.position.x-before.x,f.position.z-before.z)<=m2.movement.run*.051);
   if(f.animation.clip===model.clips.run.name)running++;
   for(const event of e.events){
    if(event.type==='roar'){
     roars++;roarStarted=f.time;
     if(Math.hypot(f.velocity.x,f.velocity.z)>1)movingRoar=true;
    }
    if(event.type==='release')releases++;
   }
   if(f.animation.clip===model.clips.roar.name&&f.time-roarStarted>.55)assert(Math.hypot(f.velocity.x,f.velocity.z)<.5);
  }
  assert(damaged>0);assert(running>50);assert(roars>=2);assert(releases>=12);assert(movingRoar);
 }finally{disposeM19(e);}
});
