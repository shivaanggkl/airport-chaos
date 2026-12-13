import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import WebSocket from 'ws';
import {PlayerProfileStore} from './player-profiles.ts';
import {PilotSessionStore} from './session-auth.ts';
import {JourneyAttemptStore} from './journey-attempts.ts';
import {journeyDallasTerritoryDefense01,journeyDallasCaptureThree01,journeyDallasTerritoryHold01} from '../../shared/journey-mission.mjs';
import {PROTOCOL_VERSION} from '../../shared/protocol.mjs';
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
test('live Territory M2 through M4 launch airborne rivals with neutral objectives',{timeout:35000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'hold-live-')),path=join(dir,'profiles.sqlite');
 const sessions=new PilotSessionStore(path),identity=sessions.issue(undefined,false);
 const profiles=new PlayerProfileStore(path);profiles.getOrCreate(identity.pilotId,'Pilot');
 new JourneyAttemptStore(path);
 const db=new DatabaseSync(path),now=Date.now();
 db.prepare("INSERT OR REPLACE INTO pilot_tutorial_state(pilot_id,version,status,updated_at,completed_at,required) VALUES(?,'tutorial_v1','completed',?,?,0)").run(identity.pilotId,now,now);
 for(const id of ['journey-dallas-01','journey-dallas-capture-01','journey-dallas-territory-defense-01','journey-dallas-capture-three-01'])db.prepare('INSERT INTO journey_completions(pilot_id,mission_id,first_attempt_id,completed_at,best_time_ms) VALUES(?,?,?,?,?)').run(identity.pilotId,id,id,now,1000);
 db.close();
 const port=await new Promise<number>(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=(s.address() as any).port;s.close(()=>resolve(p));});});
 const server=spawn(process.execPath,['--import','tsx','server/src/index.ts'],{env:{...process.env,PORT:String(port),AIRPORT_CHAOS_PROFILE_DB:path,NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});
 let logs='';server.stdout.on('data',b=>logs+=b);server.stderr.on('data',b=>logs+=b);
 let ws:WebSocket|undefined;const packets:any[]=[];
 const wait=async(list:any[],predicate:(p:any)=>boolean)=>{for(let i=0;i<400;i++){const p=list.find(predicate);if(p)return p;await sleep(25);}throw Error(logs+'\n'+JSON.stringify(list.slice(-2)));};
 const headers=(cookie:string)=>({Cookie:`airport_chaos_session=${cookie}`,Origin:`http://127.0.0.1:${port}`,'Content-Type':'application/json'});
 try{
  for(let i=0;i<400&&!logs.includes('healthy and listening')&&server.exitCode===null;i++)await sleep(25);
  assert.equal(server.exitCode,null,logs);
  const cases = [
   [journeyDallasTerritoryDefense01, 'territory-defense'],
   [journeyDallasCaptureThree01, 'capture-three'],
   [journeyDallasTerritoryHold01, 'territory-hold'],
  ] as const;
  for (const [mission, route] of cases) {
   packets.length = 0;
   const launched = await fetch(`http://127.0.0.1:${port}/api/journey/dallas/mission-${route}-01/launch`,
    {method:'POST',headers:headers(identity.cookie),body:'{}'});
   assert.equal(launched.status,201,await launched.clone().text());
   const {attempt} = await launched.json() as {attempt:{attemptId:string}};
   ws = new WebSocket(`ws://127.0.0.1:${port}/?city=dallas&launchMode=missions&journeyAttempt=${attempt.attemptId}&protocol=${PROTOCOL_VERSION}`,
    {headers:headers(identity.cookie),origin:`http://127.0.0.1:${port}`});
   ws.on('message',b=>packets.push(JSON.parse(String(b))));
   const welcome = await wait(packets,p=>p.type==='welcome');
   assert.equal(welcome.spawnAirportId,'dfw');
   assert.equal(welcome.airborneSpawn,undefined);
   const briefing = await wait(packets,p=>p.type==='journeyAttempt'&&p.attempt.status==='APPROACH');
   assert.equal(briefing.attempt.deadlineAt,null);
   const rivals: string[] = briefing.attempt.captureOpponentIds;
   assert.equal(rivals.length,mission.opponentCount);
   for (const [index,name] of mission.opponentNames.entries()) {
    const rival=await wait(packets,p=>['state','playerState'].includes(p.type)&&p.playerId===rivals[index]);
    assert.equal(rival.displayName,name);
    assert.equal(rival.aircraftType,mission.owners[index]?.aircraft??'fighter');
    assert.ok(rival.altitudeMeters>100,`${name} starts airborne`);
   }
   assert.deepEqual(briefing.attempt.captureTerritories.map((t:any)=>t.id),mission.territoryIds);
   assert.ok(briefing.attempt.captureTerritories.every((t:any)=>!t.controllerId && t.captureProgress===0));
   ws.send(JSON.stringify({type:'journeyCountdownComplete',attemptId:attempt.attemptId}));
   const active = await wait(packets,p=>p.type==='journeyAttempt'&&p.attempt.status==='RACING');
   assert.equal(active.attempt.deadlineAt-active.attempt.startedAt,mission.timeLimitMs);
   assert.equal(active.attempt.captureStage,0);
   assert.equal(active.attempt.defenseMs,0);
   assert.deepEqual(active.attempt.captureOpponentIds,rivals);
   assert.equal(active.attempt.targetId,null);
   await new Promise<void>(resolve=>{ws!.once('close',()=>resolve());ws!.close();});
  }
 }finally{ws?.terminate();server.kill('SIGTERM');if(server.exitCode===null)await new Promise<void>(resolve=>server.once('exit',()=>resolve()));rmSync(dir,{recursive:true,force:true});}
});
