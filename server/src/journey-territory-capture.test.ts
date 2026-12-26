import { seedJourneyPrerequisites } from '../test-support/journey.js';
import {journeyCaptureBlockedPercent,journeyDallasTerritoryDomination01,journeyCompetitiveCaptureMission} from '../../shared/journey-mission.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import WebSocket from 'ws';
import {createContext,runInContext} from 'node:vm';
import ts from 'typescript';
import {journeyDallasCapture01 as mission,journeyDallas03,journeyDallasTerritoryDefense01} from '../../shared/journey-mission.mjs';
import {journeyCategorySlot} from '../../shared/journey-categories.mjs';
import {PROTOCOL_VERSION} from '../../shared/protocol.mjs';
import {territoryContains,territoriesForCity,territoryCaptureFlightEligible,territoryCaptureProgress,territoryCaptureCeilingAgl} from '../../shared/city-territories.mjs';
import {missionFocusForAttempt} from '../../shared/mission-focus.mjs';
import {cityAirports} from '../../shared/city-airports.mjs';
import {PlayerProfileStore} from './player-profiles.js';
import {PilotSessionStore} from './session-auth.js';
import {JourneyAttemptStore} from './journey-attempts.js';
import {authorizedJourneyAirborneSpawn} from './journey-airborne-spawn.js';
import {dallasElevationAt} from './dallas-elevation.js';
import {MissionCaptureIntroPath} from '../../client/src/mission-capture-intro.js';
import {advanceCaptureCompetition,enforceCaptureAssignments,newCaptureCompetition,type CaptureCompetition,type CaptureOpponent} from './capture-competition.js';
import {aircraftFlightEnvelope} from '../../shared/aircraft-flight-envelope.mjs';
import {maxHealthForAircraft} from '../../shared/aircraft-health.mjs';
import {territoryDeparture,territoryDeparturePose,territoryDepartureTakeoffMs,territoryDepartureDurationMs} from '../../shared/territory-departure.mjs';

const target=territoriesForCity('dallas').find(item=>item.id===mission.territoryId)!;
const source=readFileSync(new URL('./index.ts',import.meta.url),'utf8');
function fixture() {
 const directory=mkdtempSync(join(tmpdir(),'journey-capture-')),path=join(directory,'profiles.sqlite');
 const profiles=new PlayerProfileStore(path);profiles.getOrCreate('pilot','Pilot');profiles.getOrCreate('other','Other');
 const store=new JourneyAttemptStore(path,true),db=new DatabaseSync(path),now=Date.now();
 const start=()=>{const a=store.launch('pilot','trainer',now,mission.id);store.approach('pilot',a.attemptId,now);return store.startTerritoryCapture('pilot',a.attemptId,now+400)!;};
 return {path,profiles,store,db,now,start,close:()=>{db.close();rmSync(directory,{recursive:true,force:true});}};
}

test('Territory M1 keeps its identity, reward and DFW runway start with a 15-second capture',()=>{
 const slot=journeyCategorySlot(mission.id)!;
 assert.equal(slot.categoryId,'territory-missions');assert.equal(slot.categoryNumber,1);assert.equal(slot.implementation,'playable');
 assert.equal(mission.difficulty,'MEDIUM');assert.equal(mission.timeLimitMs,150000);assert.equal(mission.firstClearCredits,500);
 assert.equal(mission.captureDurationMs,15000);
 assert.deepEqual(mission.opponentNames,['Noodle','Pickle']);
 assert.equal(mission.owners[0],journeyDallasTerritoryDefense01.owners[0]);
 assert.equal(mission.owners[0].territoryId,'las-colinas');
 assert.equal(mission.guardianRespawnMs,30_000);assert.equal(mission.hunterRespawnMs,30_000);
 assert.equal(mission.startAirportId,'dfw');
 assert.equal(authorizedJourneyAirborneSpawn({missionId:mission.id,status:'APPROACH'},mission,dallasElevationAt),undefined);
 assert.equal(authorizedJourneyAirborneSpawn({missionId:mission.id,status:'READY'},mission,dallasElevationAt),undefined);
 assert.equal(missionFocusForAttempt({missionId:mission.id,status:'RACING'})!.showAmbientAIAircraft,false);
 assert.equal(territoryCaptureProgress(target,24000),100);
});

const tick=(state:CaptureCompetition,inside:boolean,now:number)=>advanceCaptureCompetition(
 state,[{id:'pilot',alive:true,territoryId:inside?target.id:undefined}],now,true,true,mission.captureDurationMs);

test('Territory M1 raider claims neutral territory and can steal it; hunter cannot capture',()=>{
 const opponents:CaptureOpponent[]=mission.opponentNames.map((id,slot)=>({id,role:slot?'attacker':'owner',aircraft:slot?'fighter':'privateJet',
  level:'HARD',position:{x:0,y:1000,z:0},rotation:{x:0,y:0,z:0},velocity:{x:0,y:0,z:100},health:100,goal:0}));
 const state=newCaptureCompetition(opponents,0,mission.territoryIds);
 const [raider,hunter]=opponents;
 const actor=(id:string,alive=true)=>({id,alive,territoryId:target.id});
 const step=(actors:ReturnType<typeof actor>[],count=1)=>{
  for(let i=0;i<count;i++)advanceCaptureCompetition(state,actors,state.updatedAt+400,true,true,mission.captureDurationMs);
 };
 const zone=state.territories[0]!;
 step([actor(hunter!.id)],75);assert.equal(zone.ownerId,undefined);
 step([actor(raider!.id),actor(hunter!.id)],75);assert.equal(zone.ownerId,raider!.id);
 step([actor('pilot'),actor(raider!.id)],75);
 assert.equal(zone.captureMs,14_250);assert.equal(zone.ownerId,raider!.id);
 step([actor('pilot'),actor(raider!.id,false)]);assert.equal(zone.captureMs,14_650);
 step([actor('pilot')]);assert.equal(zone.ownerId,'pilot');
 raider!.health=100;
 step([actor(raider!.id)],75);assert.equal(zone.ownerId,raider!.id);
});

test('Territory M1 starts rivals airborne over DFW and upgrades queued saves',()=>{
 const airport=cityAirports.dallas.find(item=>item.id===mission.startAirportId)!;
 const origin={x:airport.x,y:dallasElevationAt(airport.x,airport.z)+2,z:airport.z-airport.runwayLength*.32};
 const pilot={position:origin},players=new Map([['pilot',pilot]]);
 const context=createContext({journeyDallasCapture01:mission,journeyDallasTerritoryDefense01,journeyDallasTerritoryDomination01,journeyCompetitiveCaptureMission,
  territoryDeparture,territoryDeparturePose,territoryDepartureTakeoffMs,territoryDepartureDurationMs,
  newCaptureCompetition,enforceCaptureAssignments,territoriesForCity,aircraftFlightEnvelope,maxHealthForAircraft,
  captureCompetitions:new Map(),players,structuredClone,journeyAceClearance:300,
  keepDallasEscortInside:(point:unknown)=>point,botSafeFloor:(_city:string,x:number,z:number)=>dallasElevationAt(x,z)+300,
  createBot(){},sendToPlayer(){assert.fail('M1 must not reposition rivals at GO');}});
 const code=source.slice(source.indexOf('function ensureCaptureCompetition('),source.indexOf('function captureCompetitionSnapshot('));
 runInContext(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
 const approach={attemptId:'a',missionId:mission.id,status:'APPROACH'};
 const state=context.ensureCaptureCompetition('pilot',approach) as CaptureCompetition;
 const positions=(state:CaptureCompetition)=>Array.from(state.opponents,enemy=>({...enemy.position}));
 for(const enemy of state.opponents){
  assert.equal(enemy.runwayStart,false);assert.equal(enemy.position.x,airport.x);assert(enemy.position.z>origin.z);
  assert(enemy.position.y>=dallasElevationAt(enemy.position.x,enemy.position.z)+300);assert(enemy.velocity.y>0);
 }
 assert(state.opponents[0]!.position.z>state.opponents[1]!.position.z);
 const before=positions(state);
 context.completeDominationDepartures('pilot',{...approach,status:'RACING'});
 assert.deepEqual(positions(state),before);
 const legacy=structuredClone(state);
 legacy.departurePending=true;
 for(const enemy of legacy.opponents){enemy.runwayStart=true;enemy.position={...origin};}
 Object.assign(legacy.opponents[0]!,{name:'Patty',aircraft:'privateJet',health:75});
 const resumed=context.ensureCaptureCompetition('pilot',{...approach,attemptId:'b',captureFlight:{competition:legacy}}) as CaptureCompetition;
 assert.deepEqual(positions(resumed),before);
 assert.equal(resumed.departurePending,false);
 assert.equal(resumed.opponents[0]!.name,'Noodle');
 assert.equal(resumed.opponents[0]!.aircraft,'fighter');
 assert.equal(resumed.opponents[0]!.health,150);
 const previousM2=newCaptureCompetition([],0,journeyDallasTerritoryDefense01.territoryIds);
 previousM2.territories[0]!.ownerId='pilot';
 Object.assign(previousM2.territories[1]!,{capturingId:'pilot',captureMs:12_000});
 const restoredM2=context.ensureCaptureCompetition('pilot',{attemptId:'m2',missionId:journeyDallasTerritoryDefense01.id,
  status:'RACING',captureFlight:{competition:previousM2}}) as CaptureCompetition;
 assert.equal(restoredM2.opponents.length,4);
 assert.equal(restoredM2.territories[0]!.ownerId,'pilot');
 assert.equal(restoredM2.territories[1]!.captureMs,12_000);
});

test('Territory M1 live launch keeps the pilot grounded and sends airborne rivals before GO', {timeout:25000}, async()=>{
 const f=fixture();
 const probe=createServer();
 probe.listen(0,'127.0.0.1');await once(probe,'listening');
 const port=(probe.address() as {port:number}).port;
 await new Promise<void>(resolve=>probe.close(()=>resolve()));
 const origin=`http://127.0.0.1:${port}`;
 const session=new PilotSessionStore(f.path).issue(undefined,false,f.now);
 f.profiles.getOrCreate(session.pilotId,'Pilot');
 seedJourneyPrerequisites(f.db,session.pilotId,mission.id,f.now);
 f.db.prepare("UPDATE pilot_tutorial_state SET status='completed',updated_at=?,completed_at=? WHERE pilot_id=?").run(f.now,f.now,session.pilotId);
 const cookies={Cookie:`airport_chaos_session=${session.cookie}`};
 const child=spawn(process.execPath,['--import','tsx','server/src/index.ts'],{
  env:{...process.env,PORT:String(port),AIRPORT_CHAOS_PROFILE_DB:f.path,AIRPORT_CHAOS_DEV_QA:'1',AIRPORT_CHAOS_LOCAL_QA_UNLOCK_ALL:'true',NODE_ENV:'test'},
  stdio:['ignore','pipe','pipe'],
 });
 let output='',socket:WebSocket|undefined;
 child.stdout!.on('data',data=>{output+=String(data);});
 child.stderr!.on('data',data=>{output+=String(data);});
 const waitFor=async(predicate:()=>boolean,ms=5000)=>{
  const until=Date.now()+ms;
  while(!predicate()&&Date.now()<until&&child.exitCode===null)await delay(25);
  assert(predicate(),output);
 };
 try{
  await waitFor(()=>output.includes('listening'),15000);
  const response=await fetch(origin+'/api/journey/dallas/mission-capture-01/launch',{method:'POST',
   headers:{...cookies,Origin:origin,'Content-Type':'application/json'},body:'{}'});
  assert.equal(response.status,201,await response.clone().text());
  const {attempt}=await response.json() as {attempt:{attemptId:string}};
  const messages:any[]=[];
  socket=new WebSocket(`ws://127.0.0.1:${port}/?city=dallas&launchMode=missions&protocol=${PROTOCOL_VERSION}&journeyAttempt=${attempt.attemptId}`,{origin,headers:cookies});
  socket.on('message',data=>messages.push(JSON.parse(String(data))));
  await waitFor(()=>messages.some(event=>event.type==='journeyAttempt'&&event.attempt.status==='APPROACH'));
  const welcome=messages.find(event=>event.type==='welcome');
  assert.equal(welcome.spawnAirportId,'dfw');assert(welcome.runwaySpawn);assert.equal(welcome.airborneSpawn,undefined);
  const preflight=messages.find(event=>event.type==='journeyAttempt'&&event.attempt.status==='APPROACH').attempt;
  const rivals=preflight.captureOpponentIds as string[];
  assert.equal(rivals.length,2);assert.equal(preflight.captureTerritories[0].controllerId,undefined);
  assert.equal(preflight.deadlineAt,null);
  const rivalUpdates=()=>messages.filter(event=>['state','playerState'].includes(event.type)&&rivals.includes(event.playerId));
  await waitFor(()=>new Set(rivalUpdates().map(event=>event.playerId)).size===2);
  assert(rivalUpdates().every(event=>event.altitudeMeters>100),'first visible rival snapshots are airborne');
  assert.deepEqual(new Set(rivalUpdates().map(event=>event.displayName)),new Set(mission.opponentNames));
  for(const [name,aircraft,health] of [['Noodle','fighter',200],['Pickle','fighter',200]] as const){
   const rival=rivalUpdates().find(event=>event.displayName===name);
   assert.equal(rival.aircraftType,aircraft);
   assert.equal(rival.health,health);
  }
  socket.send(JSON.stringify({type:'journeyCountdownComplete',attemptId:attempt.attemptId}));
  await waitFor(()=>messages.some(event=>event.type==='journeyAttempt'&&event.attempt.status==='RACING'));
  assert(rivalUpdates().every(event=>event.altitudeMeters>100),'rivals stay airborne through GO');
  const live=messages.find(event=>event.type==='journeyAttempt'&&event.attempt.status==='RACING').attempt;
  assert.equal(live.deadlineAt-live.startedAt,mission.timeLimitMs);
 }finally{
  socket?.terminate();
  if(child.exitCode===null){const closed=once(child,'close');child.kill();await closed;}
  f.close();
 }
});

test('existing boundaries, movement and capture ceiling determine eligibility',()=>{
 const p={...target.center,y:900};
 assert.equal(territoryCaptureFlightEligible(target,p,100,650,true),true);
 for(const position of [{...p,x:target.bounds.minX-1},{...p,z:target.bounds.maxZ+1},{...p,y:100},{...p,y:100+territoryCaptureCeilingAgl+.01},{...p,x:NaN}])
  assert.equal(territoryCaptureFlightEligible(target,position,100,650,true),false);
 assert.equal(territoryCaptureFlightEligible(target,p,100,0,true),false);
 assert.equal(territoryCaptureFlightEligible(target,p,100,650,false),false);
 assert.equal(territoryCaptureFlightEligible(target,{...p,y:100+territoryCaptureCeilingAgl},100,650,true),true);
});

test('15 valid seconds capture once, first-clear credit is exactly 500; replay and duplicate ticks cannot duplicate rewards',()=>{
 const f=fixture();try{
 const initial=f.profiles.getOrCreate('pilot','Pilot').credits;
 for(let replay=0;replay<2;replay++){
  const a=f.start(),state=newCaptureCompetition([],a.startedAt!,mission.territoryIds);let result=a;
  for(let elapsed=300;elapsed<=15_000;elapsed+=300){
   tick(state,true,a.startedAt!+elapsed);
   result=f.store.advanceTerritoryCapture('pilot',a.attemptId,true,a.startedAt!+elapsed,false,state)!;
   if(elapsed<15_000)assert.equal(result.status,'RACING','capture requires the full 15 seconds');
  }
  assert.equal(result.status,'COMPLETED');assert.equal(result.captureStage,1);assert.equal(result.finishTimeMs,15000);
  assert.equal(result.firstClearCredits,replay===0?500:0);
  assert.equal(f.store.advanceTerritoryCapture('pilot',a.attemptId,true,a.startedAt!+15400,false,state),undefined);
 }
 assert.equal(f.profiles.getOrCreate('pilot','Pilot').credits,initial+500);
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM journey_completions WHERE mission_id=?').get(mission.id)!.n,1);
 }finally{f.close();}
});

test('capture stops on pause and invalid updates, resets on leaving, and rejects wrong pilot, expiry and crash',()=>{
 const f=fixture();try{
 const ready=f.store.launch('pilot','trainer',f.now,mission.id);
 assert.equal(f.store.advanceTerritoryCapture('pilot',ready.attemptId,true,f.now+400),undefined);
 f.store.approach('pilot',ready.attemptId,f.now);const a=f.store.startTerritoryCapture('pilot',ready.attemptId,f.now+400)!;let time=a.startedAt!;
 const state=newCaptureCompetition([],time,mission.territoryIds);
 assert.equal(a.deadlineAt,time+150000);
 assert.equal(f.store.advanceTerritoryCapture('other',a.attemptId,true,time+400),undefined);
 for(let i=0;i<10;i++){
  tick(state,true,time+=400);f.store.advanceTerritoryCapture('pilot',a.attemptId,true,time,false,state);
 }
 assert.equal(f.store.get('pilot',a.attemptId)!.captureMs,4000);
 f.store.pause('pilot',a.attemptId,time);
 assert.equal(f.store.advanceTerritoryCapture('pilot',a.attemptId,true,time+400,false,state),undefined);
 const resumed=f.store.resume('pilot',a.attemptId,time+=10000)!.attempt;
 assert.equal(resumed.captureMs,4000);assert.equal(resumed.deadlineAt,a.deadlineAt!+10000);
 // Missed ticks and disconnection cannot become catch-up capture time.
 tick(state,true,time+=400);
 assert.equal(f.store.advanceTerritoryCapture('pilot',a.attemptId,true,time,false,state)!.captureMs,4000);
 tick(state,true,time+=400);
 assert.equal(f.store.advanceTerritoryCapture('pilot',a.attemptId,true,time,false,state)!.captureMs,4400);
 tick(state,false,time+=400);
 assert.equal(f.store.advanceTerritoryCapture('pilot',a.attemptId,true,time,false,state)!.captureMs,0);
 f.store.fail('pilot',a.attemptId,'CRASHED',time);
 assert.equal(f.store.advanceTerritoryCapture('pilot',a.attemptId,true,time+400),undefined);
 assert.equal(f.start().captureMs,0,'retry is a fresh attempt');
 const expired=f.start();assert.equal(f.store.advanceTerritoryCapture('pilot',expired.attemptId,true,expired.deadlineAt!),undefined);
 assert.equal(f.store.fail('pilot',expired.attemptId,'TIME_UP',expired.deadlineAt!)!.failureReason,'TIME_UP');
 }finally{f.close();}
});

test('production territory coordinator requires accepted transforms, connection, life, movement and active unpaused state',()=>{
 const f=fixture();try{
 const a=f.start();let time=a.startedAt!;
 const player:any={pilotId:'pilot',cityId:'dallas',lifeState:'alive',health:100,hasRespawnTransform:true,portalTransit:false,
  lastStateAt:time,lastAcceptedTransformAt:time,lastAcceptedPosition:{...target.center,y:900},position:{x:1e9,y:1e9,z:1e9},velocity:{x:650,y:0,z:0}};
 const players=new Map([['owner',player]]),pausedJourneyAttempts=new Set(),landingFlightState=new Map([['owner',{airborne:true}]]);let connected=true;
 const state=newCaptureCompetition([],time,mission.territoryIds);
 const context=createContext({journeyCompetitiveCaptureMission,players,journeyStore:f.store,
  journeyDallasCapture01:mission,journeyDallasTerritoryDomination01,territoriesForCity,territoryContains,territoryCaptureFlightEligible,pausedJourneyAttempts,landingFlightState,
  ensureCaptureCompetition:()=>state,advanceCaptureCompetition,checkpointJourneyCapture:()=>{},completeDominationDepartures:()=>{},
  hasOpenPlayerSocket:()=>connected,botTerrainHeight:()=>100,sendJourneyState:()=>{}});
 const code=source.slice(source.indexOf('function updateCompetitiveCapture('),source.indexOf('function checkpointJourneyCapture('));
 runInContext(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
 const step=()=>{time+=400;player.lastStateAt=player.lastAcceptedTransformAt=time;context.updateCompetitiveCapture('owner',player,a,time);return f.store.get('pilot',a.attemptId)!.captureMs;};
 assert.equal(step(),400,'uses accepted server transform rather than display/client position');
 for (const [index, altitude] of [5000, 10000, 20000].entries()) {
  player.lastAcceptedPosition.y=altitude;
  assert.equal(step(),800+index*400,'Territory M1 captures above the general territory ceiling');
 }
 player.lastAcceptedPosition.y=900;
 for(const invalid of [()=>{connected=false;},()=>{player.hasRespawnTransform=false;},()=>{player.portalTransit=true;},()=>{player.cityId='milwaukee';},()=>{player.velocity.x=0;},()=>{pausedJourneyAttempts.add(a.attemptId);}]){
  const restore={...player,lastAcceptedPosition:{...player.lastAcceptedPosition},velocity:{...player.velocity}};
  invalid();assert.equal(step(),1600);Object.assign(player,restore);connected=true;pausedJourneyAttempts.clear();state.updatedAt=time;
 }
 assert.equal(step(),2000);
 player.lastAcceptedPosition.x=target.bounds.maxX+1;
 assert.equal(step(),0,'leaving the territory resets accumulated capture');
 player.lastAcceptedPosition.x=target.center.x;
 assert.equal(step(),400,'re-entry starts capture from zero');
 assert.match(source,/missionId === journeyDallasCapture01.id \|\| missionId === journeyDallas18.id/,'global ownership excludes linked M05 including terminal state');
 assert.match(source,/updateJourneyTerritoryCapture\(now\);/,'shares world territory cadence');
 }finally{f.close();}
});

test('Capture 1 Territory preserves historical clears and unlocks the second Coin Hunt',()=>{
 const f=fixture();try{
 const old=f.start();
 f.db.prepare('UPDATE journey_attempts SET definition_revision=0 WHERE attempt_id=?').run(old.attemptId);
 f.db.prepare('INSERT INTO journey_completions VALUES(?,?,?,?,?,?)').run('pilot',mission.id,'old-territory-clear',f.now,60000,1);
 const reopened=new JourneyAttemptStore(f.path);
 assert.equal(reopened.get('pilot',old.attemptId)!.failureReason,'MISSION_UPDATED');
 assert.equal(reopened.canAccessMission('pilot',mission.id),true);
 assert.equal(reopened.canAccessMission('pilot',journeyDallasTerritoryDefense01.id),false);
 assert.equal(reopened.canAccessMission('other',mission.id),false);
 seedJourneyPrerequisites(f.db,'pilot',mission.id);
 seedJourneyPrerequisites(f.db,'other',mission.id);
 assert.equal(reopened.canAccessMission('pilot','journey-dallas-coin-hunt-02'),true);
 assert.equal(reopened.canAccessMission('pilot',journeyDallasTerritoryDefense01.id),false);
 assert.equal(reopened.canAccessMission('other',mission.id),true);
 assert.equal(reopened.canAccessMission('other',journeyDallasTerritoryDefense01.id),false);
 const a=reopened.launch('other','trainer',f.now,mission.id);reopened.approach('other',a.attemptId,f.now);
 const started=reopened.startTerritoryCapture('other',a.attemptId,f.now+400)!;
 const state=newCaptureCompetition([],started.startedAt!,mission.territoryIds);
 for(let i=1;i<=75;i++){
  tick(state,true,started.startedAt!+i*400);
  reopened.advanceTerritoryCapture('other',a.attemptId,true,started.startedAt!+i*400,false,state);
 }
 assert.equal(reopened.canAccessMission('other','journey-dallas-coin-hunt-02'),true);
 assert.equal(reopened.canAccessMission('other',journeyDallasTerritoryDefense01.id),false);
 }finally{f.close();}
});


test('territory walls, radar, map and victory presentation remain wired',()=>{
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 const styles=readFileSync(new URL('../../client/src/style.css',import.meta.url),'utf8');
 assert.match(main,/classList.toggle\('territory-capture-focus', next !== null && Boolean\(journeyTerritoryCaptureMission\(attempt\?\.missionId\)\)\)/);
 assert.match(styles,/\.territory-capture-focus #territory-capture:not\(\.hidden\):not\(\[hidden\]\) \{ display: block !important; \}/);
 assert.match(main,/const missionClearMissionIds = new Set<string>\(\[[^;]*\bjourneyDallasCapture01\.id/);
 assert.match(main,/drawRadarTerritories\(direction, focusedTerritoryTargetId\(\)!\)/);
 assert.match(main,/entry.displayColor = state\?\.controllerId \? state.ownerColor \?\? definition.fixedColor/);
 assert.match(main,/territoryDefinitions\.filter\(definition=>context\.territoryIds[\s\S]*?const state=displayedTerritoryState\(definition.id\);[\s\S]*?missionTarget:journeyMode\|\|missionTerritories.includes\(definition.id\)/);
});

test('Territory M1 plays the three confirmed progress sounds and one capture finish cue',()=>{
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 const cues:{id:string;scope?:string}[]=[];
 const context=createContext({journeyDallasCapture01:mission,audioManager:{
  playCue(id:string,options:{scope?:string}){cues.push({id,scope:options.scope});},
 }});
 const start=main.indexOf('const captureAudioMilestones'),end=main.indexOf('function applyTerritoryState(',start);
 runInContext(ts.transpileModule(main.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
 let previous={attemptId:'m1',status:'RACING',captureMs:0};
 for(const captureMs of [3749,3750,3750,7499,7500,11250,15000]){
  const current={...previous,captureMs};
  context.presentSingleTerritoryCaptureAudio(previous,current);
  previous=current;
 }
 assert.deepEqual(cues.map(cue=>cue.id),['19C','19C','19C'],'100% progress alone does not fire completion');
 const completed={...previous,status:'COMPLETED',captureMs:0};
 context.presentSingleTerritoryCaptureAudio(previous,completed);
 context.presentSingleTerritoryCaptureAudio(completed,completed);
 assert.deepEqual(cues.map(cue=>cue.id),['19C','19C','19C','19A']);
 assert.equal(cues.at(-1)?.scope,'result');
});

test('Territory M2 plays progress and capture cues for both zones, including the final capture',()=>{
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 const cues:{id:string;scope?:string}[]=[];
 const context=createContext({localPlayerId:'pilot',audioManager:{
  playCue(id:string,options:{scope?:string}){cues.push({id,scope:options.scope});},
 }});
 const start=main.indexOf('const captureAudioMilestones'),end=main.indexOf('function applyTerritoryState(',start);
 runInContext(ts.transpileModule(main.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
 for(const [index,id] of journeyDallasTerritoryDefense01.territoryIds.entries()){
  let previous={id,captureProgress:0};
  for(const captureProgress of [25,50,50,75]){
   const current={id,captureProgress,capturingPlayerId:'pilot'};
   context.presentTerritoryAudio(previous,current,id,false,true);
   previous=current;
  }
  const acquired={id,captureProgress:0,controllerId:'pilot'};
  context.presentTerritoryAudio(previous,acquired,id,index===1,true);
  context.presentTerritoryAudio(acquired,acquired,id,index===1,true);
 }
 assert.deepEqual(cues.map(cue=>cue.id),['19C','19C','19C','19A','19C','19C','19C','19A']);
 assert.equal(cues.at(-1)?.scope,'result');
});

test('Territory M1 panel displays authoritative rival ownership and a separate intro demonstration',()=>{
 const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
 let now=0,online=true,rows:any[]=[];
 const context=createContext({journeyCompetitiveCaptureMission,journeyCaptureBlockedPercent,territoryDisplayName:()=> 'LAS COLINAS',journeyMode:true,
  journeyAttempt:{missionId:mission.id,status:'APPROACH'},journeyDallasCapture01:mission,territoryDefinitions:territoriesForCity('dallas'),
  displayedTerritoryState:(id:string)=>context.journeyAttempt.captureTerritories?.find((item:{id:string})=>item.id===id),
  neutralTerritoryColor:'#f4f7ff',localPlayerId:'pilot',journeyPaused:false,
  connectionReady:()=>online,flightLaunchState:'complete',flightLaunchSkipStartedAt:undefined,flightLaunchStartedAt:0,
  missionCaptureIntroPath:undefined,performance:{now:()=>now},
  cityTerritoriesPanel:{update:(value:any[])=>{rows=value;}},cityTerritoryEntries:()=>[{name:'GLOBAL OWNER',controllerId:'other'}]});
 const start=main.indexOf('function updateTerritoryPanel('),end=main.indexOf('function celebrateMissionTerritoryCapture(',start);
 runInContext(ts.transpileModule(main.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
 const render=()=>{runInContext('updateTerritoryPanel()',context);assert.equal(rows.length,1);return rows[0];};
 assert.equal(render().name,'LAS COLINAS');assert.equal(render().statusLabel,'UNASSIGNED');
 const capture={id:target.id,capturingPlayerId:'pilot',captureProgress:45,contested:false};
 context.journeyAttempt={missionId:mission.id,status:'RACING',captureMs:6_750};
 assert.equal(render().statusLabel,'CAPTURING 45%');
 context.journeyAttempt.captureTerritories=[capture];
 assert.equal(render().statusLabel,'CAPTURING 45%');assert.equal(render().color,'#f4f7ff');
 Object.assign(capture,{controllerId:'raider',controllerName:'Noodle',ownerColor:'#ef5350',contested:true});
 assert.equal(render().statusLabel,'CONTESTED');assert.equal(render().controllerId,'raider');assert.equal(render().color,'#ef5350');
 Object.assign(capture,{controllerId:'pilot',ownerColor:'#35e0b7',contested:false,capturingPlayerId:undefined});
 context.journeyAttempt.status='COMPLETED';assert.equal(render().statusLabel,'OWNED');
 context.journeyAttempt={missionId:mission.id,status:'APPROACH'};
 context.missionCaptureIntroPath=new MissionCaptureIntroPath(target,mission.captureDurationMs,()=>100);
 context.flightLaunchState='active';
 const original=JSON.stringify(context.journeyAttempt);
 now=3000;assert.equal(render().statusLabel,'CAPTURING 45%');assert.equal(JSON.stringify(context.journeyAttempt),original);
 assert.equal(rows[0].controllerId,undefined);
 now=10000;assert.equal(render().statusLabel,'UNASSIGNED');
 now=3000;context.flightLaunchSkipStartedAt=now;assert.equal(render().statusLabel,'UNASSIGNED');
 context.flightLaunchSkipStartedAt=undefined;context.journeyPaused=true;assert.equal(render().statusLabel,'UNASSIGNED');
 context.journeyPaused=false;online=false;assert.equal(render().statusLabel,'UNASSIGNED');
 context.journeyAttempt={missionId:journeyDallas03.id,status:'RACING'};
 assert.equal(render().name,'GLOBAL OWNER');
 const captureStart=main.indexOf('if (territoryCaptureMission) {',main.indexOf('function updateJourneyHud('));
 const captureBranch=main.slice(captureStart,main.indexOf('const segments =',captureStart));
 assert.match(captureBranch,/journeyHudEnemy\]\)if\(item\)item\.hidden=true/);
 assert.doesNotMatch(captureBranch,/--enemy-health/);
 assert.match(main,/territoryCaptureElement.classList.add\('hidden'\)/);
});
