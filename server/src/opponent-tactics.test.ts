import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createOpponent, opponentAim, type OpponentAircraft, type OpponentRuntime } from './opponent.js';
import { planOpponentTactics, tacticalFlightSpace, recordOpponentShot, recordOpponentHit, recordOpponentDamage, shiftOpponentTactics, type TacticalAircraft } from './opponent-tactics.js';
import { advanceHunterFlight, hunterBallisticSolution } from './hunter-flight.js';
import { aircraftFlightEnvelope } from '../../shared/aircraft-flight-envelope.mjs';
import { enemyAiLevels, type EnemyAiLevel } from '../../shared/enemy-ai.mjs';
import { ballisticShotSpeed, COMBAT_RANGE } from '../../shared/protocol.mjs';
const wrap=(n:number)=>Math.atan2(Math.sin(n),Math.cos(n));
const floor=()=>100;
const hunterCruise=aircraftFlightEnvelope.fighter.maxSpeed*.78;
// Turn tracking clamps to the observed aircraft's speed-dependent yaw and bank limits.
function bluejayHalfSpeed(yaw:number) {
 const speed=aircraftFlightEnvelope.trainer.maxSpeed*.5;
 return {x:-Math.sin(yaw)*speed,y:0,z:-Math.cos(yaw)*speed};
}
function aircraft(type:OpponentAircraft='trainer',z=0):TacticalAircraft { return {aircraftType:type,position:{x:-14000,y:1000,z},rotation:{x:0,y:0,z:0},velocity:{x:0,y:0,z:-400}}; }
function opponent(level:EnemyAiLevel='HARD',type:OpponentAircraft='trainer') {
 return createOpponent({aircraft:type,level,cityId:'dallas',position:{x:-14000,y:1000,z:0},rotation:{x:0,y:0,z:0},speed:400,health:150,behavior:'pursuit'});
}
function scenario(level:EnemyAiLevel,kind:'straight'|'circle'|'evasive',type:OpponentAircraft='trainer',seconds=90,committedPasses=false) {
 const runtime=opponent(level,type),p=aircraft(type),target=aircraft('trainer',-1800);
 const motion={speed:400,bankControl:0,combatTurnSign:1,expertControl:runtime.profile.tactics.expert},targetMotion={speed:400,bankControl:0,combatTurnSign:1};
 const bullets:{position:{x:number;y:number;z:number};direction:{x:number;y:number;z:number};speed:number;distance:number}[]=[];
 let shots=0,hits=0,fireAt=0,minRange=Infinity,closeNoShot=0,maxCloseNoShot=0,maxYaw=0,minSpeed=Infinity;
 const tactics=new Set<string>(),costs:number[]=[];
 for(let i=0;i<seconds*20;i++) {
  const now=i*50;
  const targetYaw=kind==='straight'?0:kind==='circle'?now*.00016:Math.sin(now*.0007)*.9;
  const goal={x:target.position.x-Math.sin(targetYaw)*12000,y:1000+(kind==='evasive'?Math.sin(now*.001)*250:0),z:target.position.z-Math.cos(targetYaw)*12000};
  advanceHunterFlight(target,targetMotion,goal,400,.05,floor);
  const shot=hunterBallisticSolution(p.position,p.velocity,target.position,target.velocity,runtime.profile.tactics.expert?runtime.tactics?.targetTurnRate??0:0);
  const yawError=shot?Math.abs(wrap(Math.atan2(-shot.direction.x,-shot.direction.z)-p.rotation.y)):Infinity;
  const pitchError=shot?Math.abs(Math.asin(shot.direction.y)-p.rotation.x):Infinity;
  const valid=Boolean(shot)&&yawError<.2&&pitchError<.2;
  const before=performance.now();
  const plan=planOpponentTactics(runtime,{enemy:p,target,targetId:'player',speed:motion.speed,now,committedPasses,cruise:committedPasses?600:450,firingSolution:valid,floorAt:floor});
  costs.push(performance.now()-before);tactics.add(plan.tactic);motion.combatTurnSign=plan.turnSign;
  const yaw=p.rotation.y;
  advanceHunterFlight(p,motion,plan.waypoint,plan.cruise,.05,floor);
  maxYaw=Math.max(maxYaw,Math.abs(wrap(p.rotation.y-yaw))/.05);minSpeed=Math.min(minSpeed,motion.speed);
  assert.ok(p.position.y>floor());assert.ok(motion.speed<=aircraftFlightEnvelope[type].maxSpeed);
  const range=Math.hypot(p.position.x-target.position.x,p.position.z-target.position.z);minRange=Math.min(minRange,range);
  closeNoShot=range<650&&!valid?closeNoShot+.05:0;maxCloseNoShot=Math.max(maxCloseNoShot,closeNoShot);
  if(valid&&shot&&now>=fireAt) {
   // Same independent angular dispersion; no homing, enlarged hitbox or forced hit.
   const spread=opponentAim(runtime.profile,0,0,()=>.5+.45*Math.sin(shots*2.4));
   const d={x:shot.direction.x+spread.x,y:shot.direction.y+spread.y,z:shot.direction.z};const length=Math.hypot(d.x,d.y,d.z);d.x/=length;d.y/=length;d.z/=length;
   bullets.push({position:{...p.position},direction:d,speed:ballisticShotSpeed(p.velocity,d),distance:0});
   fireAt=now+runtime.profile.shotIntervalMs;shots++;recordOpponentShot(runtime);
  }
  for(let j=bullets.length-1;j>=0;j--) {
   const b=bullets[j]!,r={x:b.position.x-target.position.x,y:b.position.y-target.position.y,z:b.position.z-target.position.z};
   const v={x:b.direction.x*b.speed-target.velocity.x,y:b.direction.y*b.speed-target.velocity.y,z:b.direction.z*b.speed-target.velocity.z};
   const t=Math.max(0,Math.min(.05,-(r.x*v.x+r.y*v.y+r.z*v.z)/(v.x*v.x+v.y*v.y+v.z*v.z)));
   const hit=Math.hypot(r.x+v.x*t,r.y+v.y*t,r.z+v.z*t)<6;
   b.position.x+=b.direction.x*b.speed*.05;b.position.y+=b.direction.y*b.speed*.05;b.position.z+=b.direction.z*b.speed*.05;b.distance+=b.speed*.05;
   if(hit){hits++;recordOpponentHit(runtime);}if(hit||b.distance>COMBAT_RANGE)bullets.splice(j,1);
  }
 }
 costs.sort((a,b)=>a-b);
 return {shots,hits,minRange,maxCloseNoShot,maxYaw,minSpeed,tactics:[...tactics],planningP95:costs[Math.floor(costs.length*.95)]!,runtime};
}

test('extended 1v1: five levels physically intercept and fire on a moving Bluejay, without close orbit traps',t=>{
 for(const level of Object.keys(enemyAiLevels) as EnemyAiLevel[]) {
  const result=scenario(level,'straight');
  t.diagnostic(JSON.stringify({level,...result,runtime:undefined}));
  assert.ok(result.shots>=6,`${level}: meaningful repeated firing opportunities`);
  if(level!=='EASY')assert.ok(result.hits>0,`${level}: actual moving-target ballistic hit`);
  assert.ok(result.tactics.length>=(level==='LEGENDARY'?2:3));assert.ok(result.maxCloseNoShot<10);assert.ok(result.minSpeed>100);
  assert.ok(result.runtime.tactics!.transitions.length<=12);
 }
});
test('circling and evasive targets change tactical decisions rather than forcing the same loop',t=>{
 const straight=scenario('LEGENDARY','straight'),circle=scenario('LEGENDARY','circle'),evasive=scenario('LEGENDARY','evasive');
 for(const [kind,r] of Object.entries({straight,circle,evasive}))t.diagnostic(JSON.stringify({kind,...r,runtime:undefined}));
 assert.ok(circle.maxCloseNoShot<10);assert.notDeepEqual(circle.tactics,straight.tactics);
 assert.ok(evasive.hits<straight.hits,'maneuvering can evade real ballistic shots');
 assert.ok(circle.runtime.tactics!.turning>straight.runtime.tactics!.turning);
});
test('aircraft-derived flight space and actual trajectories differ without difficulty physics buffs',t=>{
 const spaces=Object.keys(aircraftFlightEnvelope).map(type=>tacticalFlightSpace(type as OpponentAircraft,500));
 assert.ok(spaces[2]!.radius>spaces[3]!.radius);
 for(const type of Object.keys(aircraftFlightEnvelope) as OpponentAircraft[]) {
  const r=scenario('HARD','circle',type,45);t.diagnostic(JSON.stringify({type,...r,runtime:undefined}));
  assert.ok(r.maxCloseNoShot<10);assert.ok(Number.isFinite(r.maxYaw));
 }
});
test('overshoot commits forward, reactive lock defense is delayed, projectile dodge obeys cooldown and memory decays',()=>{
 const runtime=opponent('LEGENDARY'),enemy=aircraft(),target=aircraft('trainer',200);
 target.rotation.y=Math.PI;
 const input={enemy,target,targetId:'player',speed:400,now:0,cruise:450,firingSolution:false,floorAt:floor};
 planOpponentTactics(runtime,input);
 const plan=planOpponentTactics(runtime,{...input,now:500});assert.equal(plan.tactic,'extendAway');assert.ok(plan.waypoint.z<enemy.position.z);
 assert.equal(planOpponentTactics(runtime,{...input,now:600}).waypoint,plan.waypoint);
 const before=runtime.tactics!.plan.until;shiftOpponentTactics(runtime,1000);assert.equal(runtime.tactics!.plan.until,before+1000);
 const locked=opponent('LEGENDARY');target.position.z=1800;target.rotation.y=0;
 planOpponentTactics(locked,{...input,now:0,lockedByTarget:true});
 assert.notEqual(planOpponentTactics(locked,{...input,now:250,lockedByTarget:true}).tactic,'defensiveBreak');
 const defensive=planOpponentTactics(locked,{...input,now:500,lockedByTarget:true});assert.equal(defensive.tactic,'defensiveBreak');
 assert.ok(defensive.waypoint.x!==enemy.position.x);
 const until=locked.dodgeAt;planOpponentTactics(locked,{...input,now:750,lockedByTarget:true});assert.equal(locked.dodgeAt,until);
 const projectile=opponent('LEGENDARY');target.position.z=-1800;
 const bullets=[{position:{...enemy.position,z:-1200},direction:{x:0,y:0,z:1},speed:1500}];
 planOpponentTactics(projectile,{...input,now:0,bullets});
 planOpponentTactics(projectile,{...input,now:250,bullets});
 const dodge=planOpponentTactics(projectile,{...input,now:500,bullets});assert.equal(dodge.tactic,'defensiveBreak');
 assert.ok(projectile.dodgeAt>=projectile.profile.reactionMs);
});

test('personality is validated separately; encounter feedback is bounded and decays without global persistence',()=>{
 const definition=opponent().definition;
 for(const personality of ['balanced','aggressive','patient','defensive','energy'] as const)assert.equal(createOpponent({...definition,personality}).definition.personality,personality);
 assert.throws(()=>createOpponent({...definition,personality:'invalid'} as never));
 const runtime=opponent('HARD'),enemy=aircraft(),target=aircraft('trainer',-2000);
 const input={enemy,target,targetId:'player',speed:400,now:0,cruise:450,firingSolution:false,floorAt:floor};
 planOpponentTactics(runtime,input);planOpponentTactics(runtime,{...input,now:1000});
 recordOpponentShot(runtime);recordOpponentHit(runtime);recordOpponentDamage(runtime);
 const memory=runtime.tactics!;memory.usefulness[0]=1;
 assert.equal(memory.hits,1);assert.equal(memory.threatDamage,1);
 planOpponentTactics(runtime,{...input,now:30000});
 assert.ok(memory.threatDamage<1);assert.ok(memory.usefulness[0]!<1);assert.equal(memory.usefulness.length,13);
 const other=opponent('HARD');assert.equal(other.tactics,undefined);
 planOpponentTactics(runtime,{...input,targetId:'other',now:31000});assert.equal(runtime.tactics!.hits,0);
});

test('useful separation ends extension early instead of wasting a fixed maneuver timer',()=>{
 const runtime=opponent('HARD'),enemy=aircraft(),target=aircraft('trainer',600);
 target.rotation.y=Math.PI;
 const input={enemy,target,targetId:'player',speed:400,now:0,cruise:450,firingSolution:false,floorAt:floor};
 planOpponentTactics(runtime,input);
 const extend=planOpponentTactics(runtime,{...input,now:500});assert.equal(extend.tactic,'extendAway');
 const separation=tacticalFlightSpace('trainer',400).separation;
 target.position.z=separation*2;
 const next=planOpponentTactics(runtime,{...input,now:1600});
 assert.ok(1600<extend.until,'physical separation is achieved before nominal commitment expires');
 assert.notEqual(next.tactic,'extendAway');
});

// Same airframes, pursuit controls and initial conditions; only the intelligence profile changes.
test('Legendary Firehawk breaks a Bluejay firing lane and creates legal counterattack opportunities',t=>{
 const results:{baseline:boolean;exposed:number;opportunities:number}[]=[];
for(const baseline of [true,false]){
 const r=createOpponent({aircraft:'fighter',level:'LEGENDARY',cityId:'dallas',position:{x:-14000,y:1200,z:0},rotation:{x:0,y:0,z:0},speed:900,health:100,behavior:'attack'});
 const runtime:OpponentRuntime={...r,profile:baseline?{...r.profile,reactionMs:180,trackingMs:400,shotIntervalMs:220,aimError:.0025,dodgeCooldownMs:2400,tactics:{...r.profile.tactics,expert:false,commitment:1800}}:r.profile};
 const e={aircraftType:'fighter' as const,position:{...r.definition.position},rotation:{x:0,y:0,z:0},velocity:{x:0,y:0,z:-900}},p={aircraftType:'trainer' as const,position:{x:-14000,y:1200,z:1000},rotation:{x:0,y:0,z:0},velocity:{x:0,y:0,z:-800}};
 const em={speed:900,bankControl:0,combatTurnSign:1,expertControl:!baseline},pm={speed:800,bankControl:0,combatTurnSign:1};let exposed=0,opportunities=0;const tactics=new Set();
 for(let i=0;i<1200;i++){
 const dx=e.position.x-p.position.x,dz=e.position.z-p.position.z,range=Math.hypot(dx,dz);const cone=Math.abs(wrap(Math.atan2(-dx,-dz)-p.rotation.y))<.2&&Math.abs(Math.atan2(e.position.y-p.position.y,range)-p.rotation.x)<.2&&range<COMBAT_RANGE;if(cone)exposed+=.05;
 const sol=hunterBallisticSolution(e.position,e.velocity,p.position,p.velocity,runtime.profile.tactics.expert?runtime.tactics?.targetTurnRate??0:0);const firing=!!sol&&Math.abs(wrap(Math.atan2(-sol.direction.x,-sol.direction.z)-e.rotation.y))<.2&&Math.abs(Math.asin(sol.direction.y)-e.rotation.x)<.2;if(firing)opportunities+=.05;
 const plan=planOpponentTactics(runtime,{enemy:e,target:p,targetId:'p',speed:em.speed,now:i*50,cruise:hunterCruise,firingSolution:firing,lockedByTarget:cone,floorAt:()=>100});tactics.add(plan.tactic);em.combatTurnSign=plan.turnSign;
 advanceHunterFlight(e,em,plan.waypoint,plan.cruise,.05,()=>100);advanceHunterFlight(p,pm,{...e.position},800,.05,()=>100);
 }
 results.push({baseline,exposed,opportunities});t.diagnostic(JSON.stringify({baseline,exposed,opportunities,tactics:[...tactics]}));
}
 assert.ok(results[1]!.exposed<results[0]!.exposed/4,'developing firing-lane exposure is substantially reduced');
 assert.ok(results[1]!.opportunities>0,'defense must produce an offensive opening rather than only running away');
});

test('Legendary tracks a sustained fast Bluejay turn within its real envelope and closes to a useful firing distance',()=>{
 const runtime=opponent('LEGENDARY','fighter'),enemy=aircraft('fighter'),target=aircraft('trainer',-1800);
 const speed=aircraftFlightEnvelope.trainer.maxSpeed;
 target.velocity={x:0,y:0,z:-speed};
 const input={enemy,target,targetId:'pilot',speed:600,now:0,cruise:aircraftFlightEnvelope.fighter.maxSpeed,firingSolution:true,floorAt:floor};
 planOpponentTactics(runtime,input);planOpponentTactics(runtime,{...input,now:500});
 target.rotation.y=.18;target.velocity={x:-Math.sin(.18)*speed,y:0,z:-Math.cos(.18)*speed};
 planOpponentTactics(runtime,{...input,now:600});
 assert.ok(runtime.tactics!.targetTurnRate>aircraftFlightEnvelope.trainer.yawRate,'prediction must not truncate a physically valid banked turn to the raw yaw setting');
 assert.ok(runtime.tactics!.targetTurnRate<2.4);
 const fresh=opponent('LEGENDARY','fighter');target.position={...enemy.position,z:enemy.position.z-900};target.rotation.y=0;target.velocity={x:0,y:0,z:-speed};
 planOpponentTactics(fresh,input);const attack=planOpponentTactics(fresh,{...input,now:500});
 assert.equal(attack.tactic,'attackPass');
 assert.ok(attack.cruise>speed,'close a rear firing gap rather than matching speed too far away');
 assert.ok(attack.cruise<=aircraftFlightEnvelope.fighter.maxSpeed);
});

test('Legendary leads the observed flight path rather than a nose turn that momentum has not followed',()=>{
 const runtime=opponent('LEGENDARY','fighter'),enemy=aircraft('fighter'),target=aircraft('trainer',-1800);
 target.velocity=bluejayHalfSpeed(0);
 const input={enemy,target,targetId:'pilot',speed:400,now:0,cruise:1000,firingSolution:true,floorAt:floor};
 planOpponentTactics(runtime,input);planOpponentTactics(runtime,{...input,now:500});
 target.rotation.y=.18;
 planOpponentTactics(runtime,{...input,now:600});assert.equal(runtime.tactics!.targetTurnRate,0);
 target.velocity=bluejayHalfSpeed(.12);
 planOpponentTactics(runtime,{...input,now:700});assert.ok(runtime.tactics!.targetTurnRate>1.1&&runtime.tactics!.targetTurnRate<1.3);
});

test('roaming breakaways use normal flight across kilometres, expire and reengage; restricted encounters cannot start them',()=>{
 const runtime=opponent('LEGENDARY','fighter'),enemy=aircraft('fighter'),target=aircraft('trainer',-2000);
 const input={enemy,target,targetId:'pilot',speed:600,now:0,cruise:aircraftFlightEnvelope.fighter.maxSpeed,firingSolution:false,floorAt:floor,roaming:true};
 planOpponentTactics(runtime,input);planOpponentTactics(runtime,{...input,now:500});
 for(let i=0;i<5;i++)recordOpponentShot(runtime);
 const escape=planOpponentTactics(runtime,{...input,now:5000});assert.equal(escape.tactic,'disengage');assert.ok(runtime.tactics!.travelGoal);
 const until=runtime.tactics!.travelUntil!;const goal={...escape.waypoint};
 assert.ok(Math.hypot(goal.x-enemy.position.x,goal.z-enemy.position.z)>=COMBAT_RANGE*.85);
 const motion={speed:600,bankControl:0,combatTurnSign:escape.turnSign,expertControl:true};
 let maxRange=0,reengaged=false;
 for(let now=5050;now<25000;now+=50) {
  const range=Math.hypot(enemy.position.x-target.position.x,enemy.position.z-target.position.z);
  const plan=planOpponentTactics(runtime,{...input,speed:motion.speed,now});
  motion.combatTurnSign=plan.turnSign;advanceHunterFlight(enemy,motion,plan.waypoint,plan.cruise,.05,floor);
  maxRange=Math.max(maxRange,range);
  if(now>until&&['directIntercept','rearIntercept','leadPursuit','attackPass','counterattack'].includes(plan.tactic))reengaged=true;
  assert.ok(motion.speed<=aircraftFlightEnvelope.fighter.maxSpeed);assert.ok(enemy.position.y>100);
 }
 assert.ok(maxRange>COMBAT_RANGE,'the retreat actually leaves the immediate firing area');assert.ok(reengaged,'the AI must return to attack rather than fly away indefinitely');
 const restricted=opponent('LEGENDARY','fighter');planOpponentTactics(restricted,{...input,roaming:false});
 for(let i=0;i<5;i++)recordOpponentShot(restricted);
 planOpponentTactics(restricted,{...input,roaming:false,now:5000});assert.equal(restricted.tactics!.travelGoal,undefined);
});

test('a reused accepted packet does not erase Legendary turn tracking or double the next measured turn',()=>{
 const runtime=opponent('LEGENDARY','fighter'),enemy=aircraft('fighter'),target={...aircraft('trainer',-1800),velocity:bluejayHalfSpeed(0),lastStateAt:1000};
 const input={enemy,target,targetId:'pilot',speed:400,now:1000,cruise:1000,firingSolution:true,floorAt:floor};
 planOpponentTactics(runtime,input);
 target.lastStateAt=1100;target.velocity=bluejayHalfSpeed(.1);
 planOpponentTactics(runtime,{...input,now:1100});const rate=runtime.tactics!.targetTurnRate;assert.ok(rate>.9&&rate<1.1);
 planOpponentTactics(runtime,{...input,now:1200});assert.equal(runtime.tactics!.targetTurnRate,rate);
 target.lastStateAt=1300;target.velocity=bluejayHalfSpeed(.3);
 planOpponentTactics(runtime,{...input,now:1300});assert.ok(runtime.tactics!.targetTurnRate>.9&&runtime.tactics!.targetTurnRate<1.1);
});

test('a faster roaming Legendary aircraft commits a full-speed firing pass while continuing to observe the target',()=>{
 const runtime=opponent('LEGENDARY','fighter'),enemy=aircraft('fighter'),target=aircraft('trainer',-1500);
 target.velocity=bluejayHalfSpeed(0);
 const input={enemy,target,targetId:'pilot',speed:900,now:0,cruise:aircraftFlightEnvelope.fighter.maxSpeed,firingSolution:true,floorAt:floor,roaming:true};
 planOpponentTactics(runtime,input);const pass=planOpponentTactics(runtime,{...input,now:500});
 assert.equal(pass.tactic,'attackPass');assert.equal(pass.cruise,input.cruise);assert.ok(pass.waypoint.z<target.position.z);
 const goal=pass.waypoint;target.velocity=bluejayHalfSpeed(.1);
 const next=planOpponentTactics(runtime,{...input,now:600});
 assert.equal(next.waypoint,goal,'flight intent stays forward through the pass rather than orbiting the target');
 assert.ok(runtime.tactics!.targetTurnRate>.9,'gun tracking continues during the committed flight pass');
 const limited=opponent('LEGENDARY','fighter');planOpponentTactics(limited,{...input,roaming:false});
 const mission=planOpponentTactics(limited,{...input,roaming:false,now:500});assert.ok(mission.cruise<input.cruise,'authored encounter pacing stays intact');
});

test('Legendary reacts to a newly acquired lock during a departure without cancelling or extending the route',()=>{
 const runtime=opponent('LEGENDARY','fighter'),enemy=aircraft('fighter'),target=aircraft('trainer',2000);
 target.rotation.y=Math.PI;
 const input={enemy,target,targetId:'pilot',speed:600,now:0,cruise:aircraftFlightEnvelope.fighter.maxSpeed,firingSolution:false,floorAt:floor,roaming:true};
 planOpponentTactics(runtime,input);planOpponentTactics(runtime,{...input,now:500});
 for(let i=0;i<5;i++)recordOpponentShot(runtime);
 planOpponentTactics(runtime,{...input,now:5000});
 const goal=runtime.tactics!.travelGoal,deadline=runtime.tactics!.travelUntil;
 assert.ok(goal);assert.equal(planOpponentTactics(runtime,{...input,now:5100}).tactic,'disengage');
 const detected=planOpponentTactics(runtime,{...input,now:5200,lockedByTarget:true});
 assert.equal(detected.tactic,'disengage','a lock does not cause an instant reaction');
 const breakPlan=planOpponentTactics(runtime,{...input,now:5300,lockedByTarget:true});
 assert.equal(breakPlan.tactic,'defensiveBreak');assert.notDeepEqual(breakPlan.waypoint,goal);
 assert.equal(breakPlan.cruise,input.cruise);assert.equal(runtime.dodgeAt,5300);
 assert.equal(runtime.tactics!.travelGoal,goal);assert.equal(runtime.tactics!.travelUntil,deadline);
 const held=planOpponentTactics(runtime,{...input,now:5500,lockedByTarget:true});
 assert.equal(held,breakPlan);assert.equal(runtime.dodgeAt,5300,'no per-tick jitter');
 const motion={speed:600,bankControl:0,combatTurnSign:breakPlan.turnSign,expertControl:true};
 const before=structuredClone(enemy);
 for(let i=0;i<24;i++)advanceHunterFlight(enemy,motion,breakPlan.waypoint,breakPlan.cruise,.05,floor);
 assert.ok(Math.abs(wrap(enemy.rotation.y-before.rotation.y))>.15,'banked break changes the actual flight path');
 assert.ok(Math.hypot(enemy.position.x-before.position.x,enemy.position.z-before.position.z)>500,'forward motion is preserved');
 assert.ok(enemy.position.y>floor());
 const resumed=planOpponentTactics(runtime,{...input,speed:motion.speed,now:6500});
 assert.equal(resumed.tactic,'disengage');assert.equal(resumed.waypoint,goal);
 assert.equal(runtime.tactics!.travelUntil,deadline);assert.equal(runtime.tactics!.threatSince,undefined);
 planOpponentTactics(runtime,{...input,now:deadline!+100,lockedByTarget:true});
 assert.equal(runtime.tactics!.travelGoal,undefined,'lock evasion cannot make the departure endless');
});

test('a locked departure breaks the firing line and still creates distance from a moving pursuer',()=>{
 const runtime=opponent('LEGENDARY','fighter'),enemy=aircraft('fighter'),target=aircraft('trainer',2000);
 // Start at hunter cruise so clearing the combat radius is physically possible before the fixed deadline.
 enemy.velocity.z=-hunterCruise;
 target.rotation.y=Math.PI;target.velocity.z=-aircraftFlightEnvelope.trainer.maxSpeed;
 const input={enemy,target,targetId:'pilot',speed:hunterCruise,now:0,cruise:aircraftFlightEnvelope.fighter.maxSpeed,firingSolution:false,floorAt:floor,roaming:true};
 planOpponentTactics(runtime,input);planOpponentTactics(runtime,{...input,now:500});
 for(let i=0;i<5;i++)recordOpponentShot(runtime);
 planOpponentTactics(runtime,{...input,now:5000});
 const deadline=runtime.tactics!.travelUntil!;target.rotation.y=0;
 const motion={speed:input.speed,bankControl:0,combatTurnSign:1,expertControl:true};
 let brokeLine=false,leftRange=false,reacted=false;
 for(let now=5100;now<deadline;now+=50) {
  const dx=enemy.position.x-target.position.x,dy=enemy.position.y-target.position.y,dz=enemy.position.z-target.position.z;
  const range=Math.hypot(dx,dy,dz),aligned=-dz/range>Math.cos(.36);
  const plan=planOpponentTactics(runtime,{...input,speed:motion.speed,now,lockedByTarget:range<COMBAT_RANGE&&aligned});
  reacted ||= plan.tactic==='defensiveBreak';
  brokeLine ||= reacted&&!aligned;leftRange ||= range>COMBAT_RANGE;
  const yaw=enemy.rotation.y;motion.combatTurnSign=plan.turnSign;
  advanceHunterFlight(enemy,motion,plan.waypoint,plan.cruise,.05,floor);
  assert.ok(Math.abs(wrap(enemy.rotation.y-yaw))<.25,'no heading snap');
  assert.ok(motion.speed<=input.cruise+.001);assert.ok(enemy.position.y>floor());
  target.position.z+=target.velocity.z*.05;
 }
 assert.ok(reacted&&brokeLine,'physical motion must move out of the pursuer firing cone');
 assert.ok(leftRange,'evasion must retain useful outbound progress');
 assert.equal(runtime.tactics!.travelUntil,deadline,'no endlessly renewed escape timer');
});

for(const kind of ['straight','circle','evasive'] as const)test(`M12 committed passes retain Legendary physical combat against a ${kind} pilot`,t=>{
 const result=scenario('LEGENDARY',kind,'fighter',90,true);
 t.diagnostic(JSON.stringify({...result,runtime:undefined}));
 assert.equal(result.runtime.profile,enemyAiLevels.LEGENDARY);
 assert(result.tactics.includes('attackPass'),'must attack rather than only evade');
 assert(result.tactics.includes('extendAway'),'must fly away after its pass');
 assert(result.tactics.includes('wideReposition'),'must make a broad return turn');
 assert(result.shots>0,'must retain real firing opportunities');
 assert(result.maxCloseNoShot<10,'must not remain trapped circling close to the player');
 const envelope=aircraftFlightEnvelope.fighter;
 assert(result.maxYaw <= .92*envelope.yawRate/envelope.inertia+Math.sin(.82)*envelope.bankTurn+1e-6,'turns remain aircraft-envelope bounded');
});

test('M12 separates, commits to a broad return, and re-engages even when the pilot is faster',()=>{
 const runtime=opponent('LEGENDARY','fighter'),enemy=aircraft('fighter'),target=aircraft('trainer',-1800);
 enemy.velocity.z=-600;target.velocity.z=-900;target.rotation.y=Math.PI/2;
 const input={enemy,target,targetId:'player',speed:600,now:0,cruise:600,committedPasses:true,firingSolution:true,floorAt:floor};
 planOpponentTactics(runtime,input);
 const pass=planOpponentTactics(runtime,{...input,now:100});assert.equal(pass.tactic,'attackPass');
 assert.equal(pass.cruise,600,'do not slow into a close pursuit while making a pass');
 target.position.z=500;
 const extension=planOpponentTactics(runtime,{...input,now:200,firingSolution:false});assert.equal(extension.tactic,'extendAway');
 const separation=tacticalFlightSpace('fighter',600,0,1.5).separation;
 target.position.z=separation+100;
 const turn=planOpponentTactics(runtime,{...input,now:400,firingSolution:false});assert.equal(turn.tactic,'wideReposition');
 assert(turn.until>1600,'broad return has time to bank and turn');
 assert.equal(planOpponentTactics(runtime,{...input,now:600,firingSolution:true}).tactic,'wideReposition','no instant reversal back into pursuit');
 const rejoin=planOpponentTactics(runtime,{...input,now:turn.until+100,firingSolution:false});assert.equal(rejoin.tactic,'directIntercept');
});

test('M12 Legendary lock response interrupts a pass with a physical break and retains cooldown',()=>{
 const runtime=opponent('LEGENDARY','fighter'),enemy=aircraft('fighter'),target=aircraft('trainer',-1800);
 const input={enemy,target,targetId:'player',speed:600,now:0,cruise:600,committedPasses:true,firingSolution:true,floorAt:floor};
 planOpponentTactics(runtime,input);planOpponentTactics(runtime,{...input,now:100});
 const position={...enemy.position},rotation={...enemy.rotation};
 planOpponentTactics(runtime,{...input,now:200,lockedByTarget:true});
 const defensive=planOpponentTactics(runtime,{...input,now:300,lockedByTarget:true});
 assert.equal(defensive.tactic,'defensiveBreak');assert.notEqual(defensive.waypoint.x,enemy.position.x);
 assert.deepEqual(enemy.position,position,'planner cannot teleport the aircraft');assert.deepEqual(enemy.rotation,rotation,'planner cannot snap its heading');
 const dodgeAt=runtime.dodgeAt;planOpponentTactics(runtime,{...input,now:400,lockedByTarget:true});assert.equal(runtime.dodgeAt,dodgeAt);
 assert.equal(runtime.profile,enemyAiLevels.LEGENDARY);
});
