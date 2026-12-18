import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {journeyDallasCapture01,journeyDallasTerritoryDefense01,journeyDallasCaptureThree01,journeyDallasTerritoryHold01 as mission,journeyDallasTerritoryDomination01} from '../../shared/journey-mission.mjs';
import {journeyCategorySlot} from '../../shared/journey-categories.mjs';
import {newCaptureCompetition,advanceCaptureCompetition,advanceCaptureRespawn,captureRespawnDelay,type CaptureOpponent} from './capture-competition.js';
import {territoryHoldInstructions,missionJourneyDetails} from '../../client/src/mission-journey-content.ts';
const source=readFileSync('server/src/index.ts','utf8'),ast=ts.createSourceFile('index.ts',source,ts.ScriptTarget.Latest,true);
const fn=(name:string)=>ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name)!.getText(ast);
const compile=(text:string)=>ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const enemy=(i:number):CaptureOpponent=>({id:`enemy-${i}`,aircraft:'trainer',level:'HARD',position:{x:0,y:500,z:0},rotation:{x:0,y:0,z:0},velocity:{x:200,y:0,z:0},health:100,goal:i%3});

test('M4 uses four assigned guardians, two hunters and 15-second captures',()=>{
 assert.equal(journeyCategorySlot(mission.id)?.categoryId,'territory-missions');assert.equal(journeyCategorySlot(mission.id)?.categoryNumber,4);
 assert.equal(mission.timeLimitMs,330000);assert.equal(mission.firstClearCredits,2500);assert.equal(mission.holdDurationMs,0);
 assert.equal(mission.captureDurationMs,15_000);assert.equal(mission.opponentCount,6);
 assert.deepEqual(mission.owners.slice(0,3),journeyDallasCaptureThree01.owners);
 assert.deepEqual(mission.owners[3],{territoryId:'trinity-corridor',aircraft:'cargo',name:'Nose',initiallyOwned:false});
 assert.deepEqual(mission.opponentNames,['Noodle','Patty','Goop','Nose','Pickle','Boop']);
 assert.deepEqual(mission.territoryIds,['las-colinas','love-field','downtown','trinity-corridor']);
 const detail=missionJourneyDetails.find(d=>d.id===mission.id)!;assert.equal(detail.description,territoryHoldInstructions.join('\n'));assert.equal(detail.timeLimit,'5:30');
 assert.doesNotMatch(detail.description,/respawn|aggressive|hunter|10 seconds/i);
});

test('a live initial owner must be defeated before its territory can be stolen',()=>{
 let now=1000;const state=newCaptureCompetition(Array.from({length:6},(_,i)=>enemy(i)),now,mission.territoryIds);
 state.territories.forEach((t,i)=>t.ownerId=state.opponents[i]!.id);
 for(let i=0;i<45;i++)advanceCaptureCompetition(state,[{id:'pilot',alive:true,territoryId:state.territories[0]!.id}],now+=400,true);
 assert.equal(state.territories[0]!.ownerId,'enemy-0');
 state.opponents[0]!.health=0;
 advanceCaptureCompetition(state,[{id:'enemy-0',alive:false},{id:'pilot',alive:true,territoryId:state.territories[0]!.id}],now+=400,true);
 for(let i=0;i<39;i++)advanceCaptureCompetition(state,[{id:'pilot',alive:true,territoryId:state.territories[0]!.id}],now+=400,true);
 assert.equal(state.territories[0]!.ownerId,'pilot');
 // The player cannot physically occupy all three territories: a returned owner can steal an unattended one.
 for(let i=0;i<39;i++)advanceCaptureCompetition(state,[{id:'enemy-0',alive:true,territoryId:state.territories[0]!.id},{id:'pilot',alive:true}],now+=400,true);
 assert.equal(state.territories[0]!.ownerId,'enemy-0');
});

test('guardian and hunter respawn delays count active time from defeat in all five missions',()=>{
 for(const [definition,guardianMs,hunterMs] of [
   [journeyDallasCapture01,30_000,30_000],
   [journeyDallasTerritoryDefense01,60_000,45_000],
   [journeyDallasCaptureThree01,90_000,75_000],
   [mission,135_000,105_000],
   [journeyDallasTerritoryDomination01,225_000,180_000],
 ] as const){
  for(const role of ['owner','attacker'] as const){
   const e=enemy(0);e.health=0;e.role=role;e.respawnUpdatedAt=1000;
   const delay=captureRespawnDelay(definition,e);
   assert.equal(delay,role==='owner'?guardianMs:hunterMs);
   for(const savedDelay of [undefined,delay,delay+84_000]){
    e.respawnUpdatedAt=1000;e.respawnRemainingMs=savedDelay;
    assert.equal(advanceCaptureRespawn(e,1100,true,delay),false);assert.equal(e.respawnRemainingMs,delay-100);
    assert.equal(advanceCaptureRespawn(e,50100,false,delay),false);assert.equal(e.respawnRemainingMs,delay-100);
    assert.equal(advanceCaptureRespawn(e,100100,true,delay),false);assert.equal(e.respawnRemainingMs,delay-100);
    let now=100100;
    const fullTicks=Math.floor((delay-101)/400);
    for(let i=0;i<fullTicks;i++)assert.equal(advanceCaptureRespawn(e,now+=400,true,delay),false);
    const remaining=delay-100-fullTicks*400;
    assert.equal(e.respawnRemainingMs,remaining);
    assert.equal(advanceCaptureRespawn(e,now+remaining-1,true,delay),false);
    assert.equal(advanceCaptureRespawn(e,now+remaining,true,delay),true);
   }
  }
 }
});

test('a capture opponent respawns at DFW even when Love Field is nearer',()=>{
 const airports=[{id:'love',x:0,z:0,heading:0,runwayLength:500},{id:'dfw',x:10000,z:20000,heading:0,runwayLength:1000}];
 const players=new Map<string,any>();let spawned:any;
 const ctx=vm.createContext({players,cityAirports:{dallas:airports},botRunwayHeight:()=>120,maxHealthForAircraft:()=>100,
  removeBot:(id:string)=>players.delete(id),createBot:(_city:any,_defense:any,data:any)=>spawned=data});
 vm.runInContext(compile(fn('reviveTerritoryHoldOpponent')),ctx);
 for(let slot=0;slot<6;slot++){
  const e=enemy(slot);e.health=0;e.role=slot<3?'owner':'attacker';e.respawnRemainingMs=0;
  players.set(e.id,{lifeState:'destroyed'});
  ctx.reviveTerritoryHoldOpponent('pilot',{}, {attemptId:'a'},e,slot);
  assert.equal(spawned.captureOpponent.id,e.id);assert.equal(e.runwayStart,true);assert.equal(e.health,100);assert.equal(e.position.y,121.2);
  assert.deepEqual({...e.position},{x:10000,y:121.2,z:20300});assert.deepEqual({...e.velocity},{x:0,y:0,z:0});
  assert.equal(e.respawnRemainingMs,undefined);assert.equal(e.role,slot<3?'owner':'attacker');
 }
});

export {source,fn,compile,enemy};
