import assert from 'node:assert/strict';
import test from 'node:test';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import WebSocket from 'ws';
import {DatabaseSync} from 'node:sqlite';
import {PlayerProfileStore} from './player-profiles.js';
import {PilotSessionStore} from './session-auth.js';
import {JourneyAttemptStore} from './journey-attempts.js';
import { seedJourneyPrerequisites } from '../test-support/journey.js';
import {PROTOCOL_VERSION} from '../../shared/protocol.mjs';
import {journeyDallasSharpshooter01 as mission} from '../../shared/journey-mission.mjs';
import {sharpshooterTargetPose} from '../../shared/sharpshooter-target.mjs';
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function freePort(){return new Promise<number>(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const port=(s.address() as {port:number}).port;s.close(()=>resolve(port));});});}
test('live authenticated M08: intro has no deadline; real rounds hit all six private targets, completion and cleanup', {timeout:180000},async()=>{
 const directory=mkdtempSync(join(tmpdir(),'sharp-live-')),path=join(directory,'profiles.sqlite');
 const sessions=new PilotSessionStore(path),identity=sessions.issue(undefined,false);
 const profiles=new PlayerProfileStore(path);profiles.getOrCreate(identity.pilotId,'Pilot');
 const db=new DatabaseSync(path);db.prepare("INSERT OR REPLACE INTO pilot_tutorial_state(pilot_id,version,status,updated_at,completed_at,required) VALUES(?, 'tutorial_v1','completed',?,?,0)").run(identity.pilotId,Date.now(),Date.now());
 const store=new JourneyAttemptStore(path);
 seedJourneyPrerequisites(db,identity.pilotId,mission.id,Date.now());db.close();
 const attempt=store.launch(identity.pilotId,'trainer',Date.now(),mission.id);
 const port=await freePort(),server=spawn(process.execPath,['--import','tsx','server/src/index.ts'],{env:{...process.env,PORT:String(port),AIRPORT_CHAOS_PROFILE_DB:path,NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});
 let logs='',socket:WebSocket|undefined,heartbeat:ReturnType<typeof setInterval>|undefined;
 server.stdout.on('data',b=>logs+=b);server.stderr.on('data',b=>logs+=b);
 const packets:any[]=[];
 async function wait(predicate:(p:any)=>boolean){for(let n=0;n<400;n++){const packet=packets.find(predicate);if(packet)return packet;if(server.exitCode!==null)throw Error(logs);await sleep(25);}throw Error(`Missing packet; ${JSON.stringify(packets.slice(-8))}\n${logs}`);}
 try{
  for(let n=0;n<400&&!logs.includes('healthy and listening')&&server.exitCode===null;n++)await sleep(25);
  assert.equal(server.exitCode,null,logs);
  socket=new WebSocket(`ws://127.0.0.1:${port}/?city=dallas&launchMode=missions&journeyAttempt=${attempt.attemptId}&protocol=${PROTOCOL_VERSION}`,{origin:`http://127.0.0.1:${port}`,headers:{Cookie:`airport_chaos_session=${identity.cookie}`}});
  socket.on('message',b=>packets.push(JSON.parse(String(b))));
  const welcome=await wait(p=>p.type==='welcome');assert.ok(welcome.airborneSpawn);
  const approach=await wait(p=>p.type==='journeyAttempt'&&p.attempt.status==='APPROACH');assert.equal(approach.attempt.deadlineAt,null);
  const position={...welcome.airborneSpawn.position};let velocity={x:0,y:0,z:0};let heading=welcome.airborneSpawn.heading,pitch=0,sequence=0;
  const send=(message:any)=>socket!.send(JSON.stringify(message));
  const state=()=>send({type:'state',position,rotation:{x:pitch,y:heading,z:0},aircraftType:'trainer',stateSequence:++sequence,velocity});
  heartbeat=setInterval(state,50);state();
  // Let normal spawn protection expire during the intro, before the first lock at GO.
  await wait(p=>p.type==='playerState'&&p.playerId===welcome.playerId&&p.lifeState==='alive');
  assert.equal(store.get(identity.pilotId,attempt.attemptId)!.deadlineAt,null);
  send({type:'journeyCountdownComplete',attemptId:attempt.attemptId});
  const racing=await wait(p=>p.type==='journeyAttempt'&&p.attempt.status==='RACING');assert.equal(racing.attempt.deadlineAt-racing.attempt.startedAt,150000);
  assert.equal(racing.attempt.sharpshooter.targets.length,6);
  for(const [count,stage]of [0,1,3,5,2,4].entries()){
   const current=await wait(p=>p.type==='journeyAttempt'&&p.attempt.sharpshooter?.destroyed===count&&p.attempt.status==='RACING');
   const t=current.attempt.sharpshooter.targets.find((t:any)=>t.stage===stage);
   // Turn through accepted states; no teleport or client hit/completion event.
   const desired=Math.atan2(-(t.x-position.x),-(t.z-position.z)),desiredPitch=Math.atan2(t.y-position.y,Math.hypot(t.x-position.x,t.z-position.z));
   while(Math.abs(desired-heading)>.015||Math.abs(desiredPitch-pitch)>.015){
    heading+=Math.max(-.015,Math.min(.015,desired-heading));
    pitch+=Math.max(-.015,Math.min(.015,desiredPitch-pitch));state();await sleep(30);
   }heading=desired;pitch=desiredPitch;state();
   // The farther targets require normal flight into the shared 9 km weapon range.
   while(Math.hypot(t.x-position.x,t.y-position.y,t.z-position.z)>4500){
    const dx=t.x-position.x,dy=t.y-position.y,dz=t.z-position.z,length=Math.hypot(dx,dy,dz);
    velocity={x:dx/length*500,y:dy/length*500,z:dz/length*500};
    position.x+=velocity.x*.05;position.y+=velocity.y*.05;position.z+=velocity.z*.05;
    state();await sleep(50);
   }
   velocity={x:0,y:0,z:0};state();await sleep(100);
   for(let round=0;round<18;round++){
    const pose=sharpshooterTargetPose(t,Date.now()-racing.attempt.startedAt,{x:0,y:0,z:0});
    heading=Math.atan2(-(pose.x-position.x),-(pose.z-position.z));
    pitch=Math.atan2(pose.y-position.y,Math.hypot(pose.x-position.x,pose.z-position.z));state();
    const targetId=`bullseye:${attempt.attemptId}:${stage}`;
    if(stage===0){send({type:'lock',targetId,aimHorizontal:0,aimVertical:0});await wait(p=>p.type==='lockState'&&p.targetId===targetId);}
    send({type:'fire',clientShotId:`stage-${stage}-${round}`,targetId:stage===0?targetId:undefined});await sleep(220);
    if(packets.some(p=>p.type==='journeyAttempt'&&p.attempt.sharpshooter?.destroyed===count+1))break;
   }
   const hit=await wait(p=>p.type==='journeyAttempt'&&p.attempt.sharpshooter?.destroyed===count+1);
   assert.equal(hit.attempt.status,count+1===mission.targetCount?'COMPLETED':'RACING');
   assert.ok(!hit.attempt.sharpshooter.targets.some((target:any)=>target.stage===stage));
  }
  const completed=await wait(p=>p.type==='journeyAttempt'&&p.attempt.status==='COMPLETED');
  assert.ok(completed.attempt.finishedAt<racing.attempt.deadlineAt);
  assert.equal(completed.attempt.finishTimeMs,completed.attempt.finishedAt-racing.attempt.startedAt);
  assert.equal(completed.attempt.firstClearCredits,800);assert.deepEqual(completed.attempt.sharpshooter.targets,[]);
  assert.ok(packets.filter(p=>p.type==='projectileRemove'&&p.impactPosition).length>=2);
  assert.ok(packets.some(p=>p.type==='assistedShot'&&p.targetId===`bullseye:${attempt.attemptId}:0`),'existing assisted-shot contract hits locked bullseye');
  assert.equal(store.get(identity.pilotId,attempt.attemptId)!.status,'COMPLETED');
  assert.ok(!packets.some(p=>p.type==='damage'),'no aircraft combat or target destruction rewards');
 }finally{
  if(heartbeat)clearInterval(heartbeat);socket?.terminate();server.kill('SIGTERM');
  if(server.exitCode===null)await new Promise<void>(r=>server.once('exit',()=>r()));
  rmSync(directory,{recursive:true,force:true});
 }
});
