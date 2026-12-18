import { realtimeClose } from '../../shared/realtime-connection.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import {queryBuildings} from './collision-buildings.js';
import * as missions from '../../shared/journey-mission.mjs';
import {transportPose} from '../../shared/giant-incoming.mjs';
import {createOpponent} from './opponent.js';
import {createStationaryWarlordEncounter} from './stationary-warlord.js';
import {createStrikingWarlordEncounter} from './striking-warlord.js';
import {createHuntingWarlordEncounter} from './hunting-warlord.js';
import {createShowdownWarlordEncounter} from './showdown-warlord.js';
import {createPursuitWarlordEncounter} from './pursuit-warlord.js';
import {createFinalWarlordEncounter} from './final-warlord.js';
import {createTransportEncounter} from './giant-incoming.js';
import {seedJourneyPrerequisites} from '../test-support/journey.js';

// Exercise the production coordinator with private encounter fixtures, not a second recovery implementation.
const source=readFileSync(new URL('./index.ts',import.meta.url),'utf8');
const block=source.slice(source.indexOf('type JourneyRecovery ='),source.indexOf('function failPlayerJourney('));
function fixture() {
  const players=new Map<string,any>(),transportEncounters=new Map<string,any>(),monsterEncounters=new Map<string,any>();
  const pilot={pilotId:'pilot',aircraftType:'trainer',position:{x:0,y:1000,z:0},lastAcceptedPosition:{x:0,y:1000,z:0},rotation:{x:0,y:0,z:0},velocity:{x:0,y:0,z:0}};
  players.set('owner',pilot);
  const context=createContext({...missions,queryBuildings,players,transportEncounters,monsterEncounters,transportPose,structuredClone,
    rearGuardFire:new Map(),reinforcementWaves:new Map(),botTerrainHeight:()=>100,transportBuildings:[],
    dallasTerrain:{elevationAt:()=>100},monsterDistrictBuildings:[],createOpponent,
    createStationaryWarlordEncounter,createStrikingWarlordEncounter,createHuntingWarlordEncounter,
    createShowdownWarlordEncounter,createPursuitWarlordEncounter,createFinalWarlordEncounter});
  runInContext(ts.transpileModule(block,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText,context);
  const api=runInContext('({captureJourneyRecovery,restoreJourneyRecovery})',context);
  return {players,transportEncounters,monsterEncounters,api};
}

test('Territory M2–M4 ignore old rival checkpoints without the current competition roster',()=>{
  for (const mission of [missions.journeyDallasTerritoryDefense01, missions.journeyDallasCaptureThree01, missions.journeyDallasTerritoryHold01]) {
    const f=fixture(), attempt={missionId:mission.id,attemptId:'territory'};
    const recovery=f.api.captureJourneyRecovery('owner',attempt,5000);
    assert.ok(recovery);
    assert.equal(recovery.bots.length,0);
    f.api.restoreJourneyRecovery('owner',attempt,{...recovery,bots:[{id:'retired-rival'}]});
    assert.equal(f.players.has('retired-rival'),false);
  }
});

test('Golden Rings recovery uses the next accepted objective for all five courses and rejects retired Lake Racer',()=>{
  const retired=fixture();
  assert.equal(retired.api.captureJourneyRecovery('owner',{attemptId:'a',missionId:missions.journeyDallas02.id,gateIndex:4},5000),undefined);
  for (const mission of [missions.journeyDallas01,missions.journeyDallas03,missions.journeyDallas04,missions.journeyDallas05,missions.journeyDallas06]) {
    const f=fixture(),a={attemptId:'a',missionId:mission.id,gateIndex:4};
    const recovery=f.api.captureJourneyRecovery('owner',a,5000);
    assert.ok(recovery); assert.ok(Math.abs(Math.hypot(recovery.position.x-mission.gates[4].x,recovery.position.z-mission.gates[4].z)-1800)<.001);
    assert.ok(recovery.position.y>=400);assert.equal(a.gateIndex,4);
  }
});

test('hunter recovery retains damaged survivors and skips dead aircraft',()=>{
  const f=fixture(),a={attemptId:'a',missionId:missions.journeyDallas14.id};
  const bot={journeyAttemptId:'a',journeyTargetPlayerId:'owner',personality:'hunter',phase:'cruise',route:[],routeIndex:0,journeyFirstContact:true,journeySurpriseAttack:true};
  f.players.set('enemy',{bot,health:75,lifeState:'alive',aircraftType:'trainer',displayName:'BLUEJAY',position:{x:1000,y:1000,z:0},rotation:{x:0,y:0,z:0},velocity:{x:0,y:0,z:100}});
  const recovery=JSON.parse(JSON.stringify(f.api.captureJourneyRecovery('owner',a,5000)));
  assert.equal(recovery.bots[0].health,75);
  f.players.delete('enemy'); f.api.restoreJourneyRecovery('owner',a,recovery);
  assert.equal(f.players.get('enemy').health,75);assert.equal(f.players.get('enemy').bot.journeyTargetPlayerId,'owner');
  f.players.get('enemy').lifeState='destroyed';assert.equal(f.api.captureJourneyRecovery('owner',a,5000),undefined);
});

test('giant recovery retains turret damage and firing clocks without stale projectiles',()=>{
  const f=fixture(),a={attemptId:'a',missionId:missions.journeyDallas11.id,startedAt:1000,rearGuardKills:0};
  const e=createTransportEncounter('a','owner',1000,1500,260000,false,true,a.missionId);
  e.fortressTurrets=[0,42];e.nextBurstAt=242000;
  f.transportEncounters.set('a',e);
  const recovery=JSON.parse(JSON.stringify(f.api.captureJourneyRecovery('owner',a,241000)));
  const pose=transportPose(240000,e.altitude,e.durationMs,a.missionId);
  assert.ok(Math.abs(Math.hypot(recovery.position.x-pose.x,recovery.position.z-pose.z)-2500)<1e-6,
    'timeout checkpoint follows the live position on the return leg');
  f.transportEncounters.clear();f.api.restoreJourneyRecovery('owner',a,recovery);
  const restored=f.transportEncounters.get('a');
  assert.deepEqual(restored.fortressTurrets,[0,42]); assert.equal(restored.nextBurstAt,242000);assert.equal(restored.shots.length,0);
});

test('monster recovery preserves live health, location and attack clock through serialization',()=>{
  const f=fixture(),a={attemptId:'a',missionId:missions.journeyDallas23.id,startedAt:1000,finishedAt:5000,monsterHealth:137};
  const e=createPursuitWarlordEncounter('a','owner',1000,()=>100,[],137);
  e.engine.restoreCheckpoint({...e.engine.checkpoint(), serial:3, eventSerial:19});
  f.monsterEncounters.set('a',e);
  const recovery=JSON.parse(JSON.stringify(f.api.captureJourneyRecovery('owner',a,5000)));
  f.monsterEncounters.clear();f.api.restoreJourneyRecovery('owner',a,recovery);
  assert.deepEqual(f.monsterEncounters.get('a').engine.checkpoint(),e.engine.checkpoint());
  assert.equal(f.monsterEncounters.get('a').damageEventSequence,19);
  assert.equal(f.monsterEncounters.get('a').lastTickAt,5000);
});

test('HTTP and WebSocket resume persisted checkpoints for each family, with idempotent redemption', {timeout:45000}, async()=>{
  const {mkdtempSync,rmSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');const {join,resolve}=await import('node:path');
  const {createServer}=await import('node:net');const {spawn}=await import('node:child_process');
  const {DatabaseSync}=await import('node:sqlite');const {default:WebSocket}=await import('ws');
  const {PROTOCOL_VERSION}=await import('../../shared/protocol.mjs');
  const {PlayerProfileStore}=await import('./player-profiles.js');const {PilotSessionStore}=await import('./session-auth.js');
  const {JourneyAttemptStore,JOURNEY_PAUSE_LIMIT_MS}=await import('./journey-attempts.js');const {RewardedAdStore}=await import('./rewarded-ads.js');
  const dir=mkdtempSync(join(tmpdir(),'airport-chaos-continuation-')),path=join(dir,'profiles.sqlite');
  const profiles=new PlayerProfileStore(path),sessions=new PilotSessionStore(path),journeys=new JourneyAttemptStore(path,true);
  const adUnitId='ca-app-pub-3940256099942544/1712485313';
  const ads=new RewardedAdStore(path,{enabled:true,continuationEnabled:true,ios:{enabled:true,adUnitId},android:{enabled:false},webEnabled:false,providerRewardAmount:'1'});
  const db=new DatabaseSync(path),now=Date.now(),fixtures:any[]=[],sockets:any[]=[];
  let child:ReturnType<typeof spawn>|undefined;
  try {
    for(const mission of [missions.journeyDallasCapture01,missions.journeyDallas01,missions.journeyDallas14,missions.journeyDallas07,missions.journeyDallas23,missions.journeyDallas19]) {
      const session=sessions.issue(undefined,false,now);profiles.getOrCreate(session.pilotId,'Pilot');
      seedJourneyPrerequisites(db,session.pilotId,mission.id,now-5000);
      db.prepare("UPDATE pilot_tutorial_state SET status='completed',updated_at=?,completed_at=? WHERE pilot_id=?").run(now,now,session.pilotId);
      const a=journeys.launch(session.pilotId,'trainer',now-4000,mission.id);
      db.prepare("UPDATE journey_attempts SET status='RACING',started_at=?,deadline_at=?,monster_health=137,target_id=?,rookie_gate_index=2 WHERE attempt_id=?")
        .run(now-3000,now+100000,mission.id===missions.journeyDallas14.id?'enemy:'+a.attemptId:null,a.attemptId);
      const f=fixture();
      if(mission.id===missions.journeyDallas14.id) {
        f.players.set('enemy:'+a.attemptId,{health:75,lifeState:'alive',aircraftType:mission.enemyAircraft,displayName:'BLUEJAY',
          position:{x:-20000,y:2000,z:-20000},rotation:{x:0,y:0,z:0},velocity:{x:0,y:0,z:-100},
          bot:{journeyAttemptId:a.attemptId,journeyTargetPlayerId:'owner',journeyFirstContact:true,journeySurpriseAttack:true,journeyContactOrdinal:1,
            personality:'hunter',phase:'cruise',route:[{x:-20000,y:2000,z:-30000}],routeIndex:0,speed:100,desiredSpeed:100,
            nextDecisionAt:now,nextFireAt:now+1000,respawnAt:0,homeAirportIndex:0,combatPhaseUntil:0,combatWaypointRefreshAt:0,
            attackFireAfter:0,combatTurnSign:1,bankControl:0,blindZoneEscapeUntil:0}});
      }
      if(mission.id===missions.journeyDallas07.id) f.transportEncounters.set(a.attemptId,createTransportEncounter(a.attemptId,'owner',now-3000,2000,mission.timeLimitMs,true,false,mission.id));
      if(mission.id===missions.journeyDallas23.id) f.monsterEncounters.set(a.attemptId,createPursuitWarlordEncounter(a.attemptId,'owner',now-3000,()=>100,[],137));
      if(mission.id===missions.journeyDallas19.id) {
        f.monsterEncounters.set(a.attemptId,createFinalWarlordEncounter(a.attemptId,'owner',now-3000,()=>100,[]));
        db.prepare('UPDATE journey_attempts SET monster_health=8500 WHERE attempt_id=?').run(a.attemptId);
      }
      const active=journeys.get(session.pilotId,a.attemptId)!;
      const checkpoint=f.api.captureJourneyRecovery('owner',active,now);assert.ok(checkpoint);
      if(mission.id===missions.journeyDallas19.id) checkpoint.monster.state.health=8500; // Previous 10,000 HP version.
      journeys.fail(session.pilotId,a.attemptId,'CRASHED',now);assert.equal(journeys.saveContinuation(session.pilotId,a.attemptId,now,checkpoint),true);
      const issued=ads.createAttempt(session.pilotId,'ios',now+1,`${a.attemptId}:${now}`);assert.ok(issued.ok);if(!issued.ok)throw Error('fixture ad');
      // Verified receipt fixture: native video callbacks are never simulated in the running server.
      assert.equal(ads.grantVerifiedReward({adUnit:adUnitId,customData:issued.attempt.attemptId,rewardAmount:'1',rewardItem:'reward',timestamp:now+2,transactionId:a.attemptId},now+2).rewarded,true);
      fixtures.push({session,attemptId:a.attemptId,adAttemptId:issued.attempt.attemptId});
    }
    const captureSession=sessions.issue(undefined,false,now);
    profiles.getOrCreate(captureSession.pilotId,'Pilot');
    seedJourneyPrerequisites(db,captureSession.pilotId,missions.journeyDallasCapture01.id,now-5000);
    db.prepare("UPDATE pilot_tutorial_state SET status='completed',updated_at=?,completed_at=? WHERE pilot_id=?").run(now,now,captureSession.pilotId);
    const retiredSession=sessions.issue(undefined,false,now);
    profiles.getOrCreate(retiredSession.pilotId,'Pilot');
    db.prepare("UPDATE pilot_tutorial_state SET status='completed',updated_at=?,completed_at=? WHERE pilot_id=?").run(now,now,retiredSession.pilotId);
    db.prepare(`INSERT INTO journey_attempts(attempt_id,pilot_id,mission_id,city_id,aircraft_type,status,created_at,definition_revision)
      VALUES('retired-ws',?,'journey-dallas-25','dallas','trainer','RACING',?,2)`).run(retiredSession.pilotId,now);
    const expiredSession=sessions.issue(undefined,false,now);
    profiles.getOrCreate(expiredSession.pilotId,'Pilot');
    db.prepare("UPDATE pilot_tutorial_state SET status='completed',updated_at=?,completed_at=? WHERE pilot_id=?").run(now,now,expiredSession.pilotId);
    const expired=journeys.launch(expiredSession.pilotId,'trainer',now-JOURNEY_PAUSE_LIMIT_MS-2000,missions.journeyDallas01.id);
    journeys.pause(expiredSession.pilotId,expired.attemptId,now-JOURNEY_PAUSE_LIMIT_MS);
    const trainee=sessions.issue(undefined,false,now);
    profiles.getOrCreate(trainee.pilotId,'Trainee');
    profiles.setTutorialState(trainee.pilotId,'started');
    profiles.startTrainingSlides(trainee.pilotId);
    assert.ok(profiles.advanceTrainingSlide(trainee.pilotId,0,'throttle'));
    const probe=createServer();await new Promise<void>(r=>probe.listen(0,'127.0.0.1',r));
    const port=(probe.address() as {port:number}).port;await new Promise<void>(r=>probe.close(()=>r()));
    child=spawn(process.execPath,['--import','tsx','server/src/index.ts'],{cwd:resolve(import.meta.dirname,'../..'),
      env:{...process.env,PORT:String(port),AIRPORT_CHAOS_PROFILE_DB:path,AIRPORT_CHAOS_DEV_QA:'1',
        AIRPORT_CHAOS_REWARDED_ADS_ENABLED:'true',AIRPORT_CHAOS_REWARDED_ADS_CONTINUATION_ENABLED:'true',AIRPORT_CHAOS_LOCAL_QA_UNLOCK_ALL:'true',NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});
    let output='';child.stdout!.on('data',d=>output+=String(d));child.stderr!.on('data',d=>output+=String(d));
    const deadline=Date.now()+15000;while(!output.includes('listening')&&Date.now()<deadline&&child.exitCode===null)await new Promise(r=>setTimeout(r,50));
    assert.ok(output.includes('listening'),output);
    const captureHeaders={Origin:'capacitor://localhost',Cookie:`airport_chaos_session=${captureSession.cookie}`,'Content-Type':'application/json'};
    const launched=await fetch(`http://127.0.0.1:${port}/api/journey/dallas/mission-capture-01/launch`,{method:'POST',headers:captureHeaders,body:'{}'});
    assert.equal(launched.status,201,await launched.clone().text());
    const captureAttempt=(await launched.json() as any).attempt;
    assert.equal(captureAttempt.missionId,missions.journeyDallasCapture01.id);assert.equal(captureAttempt.deadlineAt,null);
    const progress=await fetch(`http://127.0.0.1:${port}/api/journey/dallas`,{headers:captureHeaders});
    assert.equal((await progress.json() as any).missionCapture01.eligible,true);
    const captureMessages:any[]=[];
    const captureSocket=new WebSocket(`ws://127.0.0.1:${port}/?city=dallas&launchMode=missions&protocol=${PROTOCOL_VERSION}&journeyAttempt=${captureAttempt.attemptId}`,
      {origin:`http://127.0.0.1:${port}`,headers:{Cookie:`airport_chaos_session=${captureSession.cookie}`}});
    sockets.push(captureSocket);captureSocket.on('message',d=>captureMessages.push(JSON.parse(String(d))));
    const waitFor=async(predicate:()=>boolean)=>{const until=Date.now()+5000;while(!predicate()&&Date.now()<until)await new Promise(r=>setTimeout(r,25));assert.ok(predicate(),JSON.stringify(captureMessages));};
    const openFlight=(cookie:string,query:string)=>{
      const ws=new WebSocket(`ws://127.0.0.1:${port}/?protocol=${PROTOCOL_VERSION}&${query}`,
        {origin:`http://127.0.0.1:${port}`,headers:{Cookie:`airport_chaos_session=${cookie}`}});
      const messages:any[]=[];
      ws.on('message',b=>messages.push(JSON.parse(String(b))));
      sockets.push(ws);
      return {ws,messages,closed:new Promise<number>(resolve=>ws.once('close',resolve))};
    };
    const missingJourney=openFlight(expiredSession.cookie,'city=dallas&launchMode=missions');
    assert.equal(await missingJourney.closed,realtimeClose.journeyUnavailable);
    const expiredJourney=openFlight(expiredSession.cookie,`city=dallas&resume=1&journeyAttempt=${expired.attemptId}`);
    assert.equal(await expiredJourney.closed,realtimeClose.missionExpired);
    assert.equal(journeys.get(expiredSession.pilotId,expired.attemptId)?.failureReason,'PAUSE_EXPIRED');
    const training='city=milwaukee&training=1';
    const missing=openFlight(trainee.cookie,training+'&resume=1');
    assert.equal(await missing.closed,realtimeClose.trainingExpired,'lost pose after restart requires an explicit restart');
    assert.equal(profiles.trainingSlideIndex(trainee.pilotId),1);
    const first=openFlight(trainee.cookie,training);
    await waitFor(()=>first.messages.some(m=>m.type==='welcome'));
    first.ws.terminate();await first.closed;
    const retried=openFlight(trainee.cookie,training+'&resume=1');
    await waitFor(()=>retried.messages.some(m=>m.type==='welcome'));
    const recovered=retried.messages.find(m=>m.type==='welcome');
    assert.equal(recovered.playerId,first.messages.find(m=>m.type==='welcome').playerId);
    assert.equal(recovered.trainingSlideIndex,1);
    assert.ok(recovered.resumeFlight && recovered.trainingPausedAt<=recovered.serverNow);
    retried.ws.send(JSON.stringify({type:'trainingResume'}));
    await waitFor(()=>retried.messages.some(m=>m.type==='trainingPauseState'&&!m.paused));
    retried.ws.send(JSON.stringify({type:'tutorialState',tutorialStatus:'skipped'}));
    assert.equal(await retried.closed,realtimeClose.trainingEnded);
    const finished=openFlight(trainee.cookie,training+'&resume=1');
    assert.equal(await finished.closed,realtimeClose.trainingEnded);
    assert.equal(finished.messages.some(m=>m.type==='welcome'),false);
    await waitFor(()=>captureMessages.some(m=>m.type==='journeyAttempt'));
    const welcome=captureMessages.find(m=>m.type==='welcome');
    assert.equal(welcome.spawnAirportId,missions.journeyDallasCapture01.startAirportId);
    assert.ok(Number.isFinite(welcome.runwaySpawn?.heading));assert.equal(welcome.airborneSpawn,undefined);
    assert.equal(journeys.get(captureSession.pilotId,captureAttempt.attemptId)!.deadlineAt,null);
    captureSocket.send(JSON.stringify({type:'journeyCountdownComplete',attemptId:captureAttempt.attemptId}));
    await waitFor(()=>captureMessages.some(m=>m.type==='journeyAttempt'&&m.attempt.status==='RACING'));
    const started=journeys.get(captureSession.pilotId,captureAttempt.attemptId)!;
    assert.equal(started.deadlineAt!-started.startedAt!,150000);assert.equal(started.captureMs,0);
    const abandoned=await fetch(`http://127.0.0.1:${port}/api/journey/dallas/mission-capture-01/abandon`,{method:'POST',headers:captureHeaders,body:JSON.stringify({attemptId:captureAttempt.attemptId})});
    assert.equal(abandoned.status,200);captureSocket.close();
    for (const internal of ['25','20','21','22','24','02','13','15','ace-intercept-01']) {
      const denied=await fetch(`http://127.0.0.1:${port}/api/journey/dallas/mission-${internal}/launch`, {
        method:'POST',headers:{Origin:'capacitor://localhost',Cookie:`airport_chaos_session=${retiredSession.cookie}`,'Content-Type':'application/json'},body:'{}'});
      assert.equal(denied.status,403,`retired mission ${internal}`);
      assert.equal((await denied.json() as {error:string}).error,'Mission unavailable.');
    }
    for (const slot of missions.journeyCatalog.filter(slot=>slot.implementation==='placeholder')) {
      const denied=await fetch(`http://127.0.0.1:${port}/api/journey/dallas/${slot.id}/launch`, {
        method:'POST',headers:{Origin:'capacitor://localhost',Cookie:`airport_chaos_session=${retiredSession.cookie}`,'Content-Type':'application/json'},body:'{}'});
      assert.equal(denied.status,405,slot.id);
    }
    const rejected=new WebSocket(`ws://127.0.0.1:${port}/?city=dallas&launchMode=missions&protocol=${PROTOCOL_VERSION}&journeyAttempt=retired-ws`, {
      origin:`http://127.0.0.1:${port}`,headers:{Cookie:`airport_chaos_session=${retiredSession.cookie}`}});
    sockets.push(rejected);
    const rejectedMessages:any[]=[];
    rejected.on('message',d=>rejectedMessages.push(JSON.parse(String(d))));
    const closeCode=await new Promise<number>((resolve,reject)=>{rejected.once('close',resolve);rejected.once('error',reject);});
    assert.equal(closeCode, realtimeClose.journeyUnavailable);
    assert.equal(rejectedMessages.some(message=>message.type==='journeyAttempt'),false);
    for(const f of fixtures) {
      const messages:any[]=[],socket=new WebSocket(`ws://127.0.0.1:${port}/?city=dallas&launchMode=missions&protocol=${PROTOCOL_VERSION}&pilotId=${f.session.pilotId}&journeyAttempt=${f.attemptId}`,{origin:`http://127.0.0.1:${port}`,headers:{Cookie:`airport_chaos_session=${f.session.cookie}`}});
      sockets.push(socket);socket.on('message',d=>messages.push(JSON.parse(String(d))));
      const until=Date.now()+5000;while(!messages.some(m=>m.type==='journeyAttempt')&&Date.now()<until)await new Promise(r=>setTimeout(r,25));
      assert.equal(messages.find(m=>m.type==='journeyAttempt')?.attempt.canContinueAfterAd,true,JSON.stringify(messages));
      const post=()=>fetch(`http://127.0.0.1:${port}/api/rewarded-ads/journey-continue`,{method:'POST',headers:{Origin:'capacitor://localhost',Cookie:`airport_chaos_session=${f.session.cookie}`,'Content-Type':'application/json'},body:JSON.stringify({attemptId:f.attemptId,adAttemptId:f.adAttemptId})});
      const response=await post();assert.equal(response.status,200,await response.clone().text());
      const resumed=await response.json() as any;assert.equal(resumed.health,resumed.maxHealth);assert.ok(resumed.resumeFlight.position.y>300);
      const duplicate=await post();assert.equal(duplicate.status,200,'lost-response retry is idempotent');
      const restored=journeys.get(f.session.pilotId,f.attemptId)!;
      assert.equal(restored.status,'RACING');
      if(restored.missionId===missions.journeyDallas19.id) assert.equal(restored.monsterHealth,6000);
      if(restored.missionId===missions.journeyDallas23.id) assert.equal(restored.monsterHealth,137);
      assert.ok(messages.some(m=>m.type==='journeyAttempt'&&m.attempt.status==='RACING'));
      socket.close();
    }
  } finally {
    for(const socket of sockets)socket.close();child?.kill('SIGTERM');
    if(child&&child.exitCode===null)await new Promise(r=>child!.once('exit',r));
    db.close();rmSync(dir,{recursive:true,force:true});
  }
});
