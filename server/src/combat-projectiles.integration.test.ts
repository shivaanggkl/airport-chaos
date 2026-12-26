import * as THREE from 'three';
import { dallasElevationAt } from './dallas-elevation.js';
import { transportGunMuzzle } from './giant-incoming.js';
import { aircraftPresentationMuzzleSockets } from '../../shared/aircraft-presentation-scale.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import WebSocket from 'ws';
import { PlayerProfileStore } from './player-profiles.js';
import { PilotSessionStore } from './session-auth.js';
import { randomUUID } from 'node:crypto';
import { JourneyAttemptStore } from './journey-attempts.js';
import { cityAirports } from '../../shared/city-airports.mjs';
import { journeyDallas07, journeyDallas08, journeyDallas09, journeyDallas10, journeyDallas17, journeyDallas18 } from '../../shared/journey-mission.mjs';
import { transportTuning, type TransportShotState } from '../../shared/giant-incoming.mjs';
import { BASE_PROJECTILE_SPEED, PROTOCOL_VERSION } from '../../shared/protocol.mjs';
import { combatShotAimSample, combatAimBlend, combatLockReady } from '../../shared/combat-aim.mjs';
type Vec = {
    x: number;
    y: number;
    z: number;
};
type Msg = {
    type: string;
    [key: string]: any;
};
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
async function wait(check: () => boolean, message: string, ms = 6000): Promise<void> {
    const end = Date.now() + ms;
    while (!check() && Date.now() < end)
        await delay(25);
    assert.ok(check(), message);
}
async function port(): Promise<number> {
    const server = createServer();
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    const p = (server.address() as {
        port: number;
    }).port;
    await new Promise<void>(r => server.close(() => r()));
    return p;
}
const elevation = JSON.parse(readFileSync(new URL('../../client/src/data/dallas-elevation.json', import.meta.url), 'utf8'));
const heightBytes = Buffer.from(elevation.elevations, 'base64'), heightSamples = new Uint16Array(heightBytes.buffer, heightBytes.byteOffset, heightBytes.byteLength / 2);
function ground(wx: number, wz: number): number { const x = Math.max(0, Math.min(1, (wx - elevation.bounds.minX) / (elevation.bounds.maxX - elevation.bounds.minX))) * (elevation.width - 1), z = Math.max(0, Math.min(1, (wz - elevation.bounds.minZ) / (elevation.bounds.maxZ - elevation.bounds.minZ))) * (elevation.height - 1); const x0 = Math.floor(x), z0 = Math.floor(z), x1 = Math.min(elevation.width - 1, x0 + 1), z1 = Math.min(elevation.height - 1, z0 + 1); const at = (a: number, b: number) => elevation.baseElevation + heightSamples[b * elevation.width + a]! * elevation.scale; const lerp = (a: number, b: number, t: number) => a + (b - a) * t; return lerp(lerp(at(x0, z0), at(x1, z0), x - x0), lerp(at(x0, z1), at(x1, z1), x - x0), z - z0); }
class Client {
    messages: Msg[] = [];
    socket: WebSocket;
    pose?: Vec;
    goal?: Vec;
    yaw = 0;
    goalYaw = 0;
    pitch = 0;
    goalPitch = 0;
    roll = 0;
    goalRoll = 0;
    id = '';
    aimTargetId?: string;
    constructor(port: number, cookie: string, readonly city: 'milwaukee' | 'dallas' = 'milwaukee', attempt?: string) {
        this.socket = new WebSocket(`ws://127.0.0.1:${port}/?city=${city}&launchMode=${attempt ? 'missions' : 'free-fly'}&protocol=${PROTOCOL_VERSION}${attempt ? '&journeyAttempt=' + attempt : ''}`, { origin: `http://127.0.0.1:${port}`, headers: { Cookie: `airport_chaos_session=${cookie}` } });
        this.socket.on('message', raw => {
            const m = JSON.parse(String(raw));
            this.messages.push(m);
            if (m.type === 'welcome') {
                this.id = m.playerId;
                this.pose = { ...m.spawnPosition };
                if (city === 'dallas') {
                    const airport = cityAirports.dallas.find(a => a.id === m.spawnAirportId)!;
                    const along=Math.min(airport.runwayLength*.32,airport.runwayLength*.5-120);
                    this.pose = { x: airport.x+Math.sin(airport.heading)*along, y: dallasElevationAt(airport.x,airport.z)+1.2, z: airport.z+Math.cos(airport.heading)*along };
                    this.yaw=this.goalYaw=airport.heading;
                }
                this.goal = { ...this.pose! };
            }
        });
    }
    send(message: object) { this.socket.send(JSON.stringify(message)); }
    step() {
        if (!this.pose || !this.goal || this.socket.readyState !== WebSocket.OPEN)
            return;
        const step = (a: number, b: number, n: number) => a + Math.max(-n, Math.min(n, b - a));
        this.pose = { x: step(this.pose.x, this.goal.x, this.city === 'dallas' ? 85 : 6), y: step(this.pose.y, this.goal.y, this.city === 'dallas' ? 40 : 8), z: step(this.pose.z, this.goal.z, this.city === 'dallas' ? 85 : 15) };
        this.yaw = step(this.yaw, this.goalYaw, .04);
        this.pitch = step(this.pitch, this.goalPitch, .02);
        this.roll = step(this.roll, this.goalRoll, .04);
        this.send({ type: 'state', position: this.pose, rotation: { x: this.pitch, y: this.yaw, z: this.roll }, boostActive: false });
    }
}
// Acceptance for the explicitly restored October 28 combat contract.
test('restored lock gives one authoritative assisted hit; unlocked shots remain ballistic and invalid samples fail closed', {timeout:45000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'airport-restored-combat-')),db=join(dir,'profiles.sqlite');
 const profiles=new PlayerProfileStore(db),sessions=new PilotSessionStore(db);
 const one=sessions.issue(undefined,false),two=sessions.issue(undefined,false);
 profiles.getOrCreate(one.pilotId,'Restored One');profiles.getOrCreate(two.pilotId,'Restored Two');
 const p=await port();const child=spawn(process.execPath,['--import','tsx','server/src/index.ts'],{cwd:resolve(import.meta.dirname,'../..'),env:{...process.env,PORT:String(p),AIRPORT_CHAOS_PROFILE_DB:db,NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>output+=String(d));child.stderr.on('data',d=>output+=String(d));
 let a:Client|undefined,b:Client|undefined,timer:ReturnType<typeof setInterval>|undefined;
 try{
  await wait(()=>output.includes('listening'),'isolated server startup',20000);
  a=new Client(p,one.cookie);b=new Client(p,two.cookie);await wait(()=>Boolean(a?.pose&&b?.pose),'authenticated welcomes');
  const shooter=a,target=b;shooter.goal={...shooter.pose!,y:shooter.pose!.y+400};target.goal={x:shooter.goal.x,y:shooter.goal.y,z:shooter.goal.z-800};
  timer=setInterval(()=>{shooter.step();target.step()},80);
  await wait(()=>Math.hypot(shooter.pose!.y-shooter.goal!.y,target.pose!.z-target.goal!.z,target.pose!.y-target.goal!.y)<.01,'legal airborne combat setup',20000);
  for (const action of ['stunt', 'nearMiss', 'stunt']) shooter.send({ type: 'chaosAction', action });
  for(let i=0;i<8;i++){shooter.send({type:'lock',targetId:target.id,aimHorizontal:0,aimVertical:0});await delay(100)}
  assert.equal(shooter.messages.some(m => m.type === 'chaosState' && (m.action === 'stunt' || m.action === 'nearMiss')), false,
    'flight reports alone cannot grant stunt or close-pass score');
  const aim=shooter.messages.filter(m=>m.type==='lockState').at(-1)!;
  assert.equal(aim.targetId,target.id,'old angular acquisition locks the airborne target');
  const fire={type:'fire',targetId:target.id,clientShotId:'restored-assisted',aimSample:{from:aim.aimId,to:aim.aimId,blend:1},transform:{position:{x:999999,y:999999,z:999999},rotation:{x:0,y:Math.PI,z:0},aircraftType:'fighter'},damage:999999};
  shooter.send(fire);
  await wait(()=>shooter.messages.some(m=>m.type==='assistedShot'&&m.clientShotId==='restored-assisted'),'restored assisted-shot event');
  await wait(()=>shooter.messages.some(m=>m.type==='damage'&&m.playerId===target.id),'authoritative assisted damage');
  const event=shooter.messages.find(m=>m.type==='assistedShot'&&m.clientShotId==='restored-assisted')!;
  assert.ok(Math.abs(event.origin.x-shooter.pose!.x)<10,'forged muzzle position is ignored');
  const hits=()=>shooter.messages.filter(m=>m.type==='damage'&&m.playerId===target.id);
  assert.equal(hits().length,1);assert.equal(hits()[0]!.damage,25,'client damage cannot change weapon balance');
  assert.equal(hits()[0]!.health,75);
  assert.equal(hits()[0]!.impactId,event.shotId);
  assert.deepEqual(hits()[0]!.impactPosition,event.targetPosition);
  await wait(()=>target.messages.some(m=>m.type==='assistedShot'&&m.shotId===event.shotId),'observer receives the same confirmed tracer');
  const observed = target.messages.find(m=>m.type==='assistedShot'&&m.shotId===event.shotId)!;
  assert.deepEqual(observed.origin,event.origin);
  assert.deepEqual(observed.targetPosition,event.targetPosition);
  assert.equal(observed.speed,event.speed);
  assert.ok(event.speed>=BASE_PROJECTILE_SPEED);
  assert.equal(shooter.messages.some(m=>m.type==='projectileSpawn'&&m.clientShotId==='restored-assisted'),false,'no second ballistic damage path');
  await delay(400);shooter.send(fire);await delay(150);
  assert.equal(hits().length,1,'duplicate intent cannot apply another reward or hit');
  assert.equal(shooter.messages.filter(m=>m.type==='assistedShot'&&m.clientShotId==='restored-assisted').length,1);
  shooter.goalYaw=.8;await wait(()=>Math.abs(shooter.yaw-.8)<.001,'ordinary pilot turn');
  for(let i=0;i<5;i++){shooter.send({type:'lock',targetId:target.id});await delay(100)}
  const unlocked=shooter.messages.filter(m=>m.type==='lockState').at(-1)!;assert.notEqual(unlocked.targetId,target.id,'turning away clears the lock');
  shooter.send({type:'fire',clientShotId:'restored-ballistic',aimSample:{from:unlocked.aimId,to:unlocked.aimId,blend:1}});
  await wait(()=>shooter.messages.some(m=>m.type==='projectileSpawn'&&m.clientShotId==='restored-ballistic'),'unlocked ballistic projectile');
  assert.equal(shooter.messages.some(m=>m.type==='assistedShot'&&m.clientShotId==='restored-ballistic'),false);
  assert.equal(hits().length,1,'unlocked fire does not grant an assisted hit');
  await delay(400);shooter.send({type:'fire',clientShotId:'invalid-sample',targetId:target.id,aimSample:{from:-1,to:999999,blend:1}});
  await wait(()=>shooter.messages.some(m=>m.type==='shotRejected'&&m.clientShotId==='invalid-sample'),'invalid server-sample reference rejected');
  assert.equal(hits().length,1);
  shooter.goalYaw=0;
  await wait(()=>shooter.yaw===0,'shooter realigns for ballistic contact');
  shooter.send({type:'fire',clientShotId:'ballistic-contact'});
  await wait(()=>shooter.messages.some(m=>m.type==='projectileSpawn'&&m.clientShotId==='ballistic-contact'),'ballistic contact round spawned');
  const ballistic=shooter.messages.find(m=>m.type==='projectileSpawn'&&m.clientShotId==='ballistic-contact')!;
  await wait(()=>hits().some(hit=>hit.impactId===ballistic.projectileId),'server swept hit for the ballistic shot');
  const receipt=hits().find(hit=>hit.impactId===ballistic.projectileId)!;
  const removal=shooter.messages.find(m=>m.type==='projectileRemove'&&m.projectileId===ballistic.projectileId)!;
  assert.deepEqual(removal.impactPosition,receipt.impactPosition);
  assert.equal(receipt.health,50);
 }finally{if(timer)clearInterval(timer);a?.socket.close();b?.socket.close();child.kill('SIGTERM');await delay(200);rmSync(dir,{recursive:true,force:true})}
});

test('M13 Bluejay lands an assisted hit and receives the authoritative turret flight with damage',{timeout:120000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'airport-m13-lock-')),db='/private/tmp/airport-chaos-m13-'+randomUUID()+'.sqlite';
 const profiles=new PlayerProfileStore(db,true,true),sessions=new PilotSessionStore(db),identity=sessions.issue(undefined,false);
 profiles.getOrCreate(identity.pilotId,'M13 QA');
 const journeys=new JourneyAttemptStore(db,true); const p=await port();
 const child=spawn(process.execPath,['--import','tsx','server/src/index.ts'],{cwd:resolve(import.meta.dirname,'../..'),env:{...process.env,PORT:String(p),AIRPORT_CHAOS_PROFILE_DB:db,AIRPORT_CHAOS_DEV_QA:'1',AIRPORT_CHAOS_LOCAL_QA_UNLOCK_ALL:'true',NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>output+=String(d));child.stderr.on('data',d=>output+=String(d));
 let a:Client|undefined,timer:ReturnType<typeof setInterval>|undefined;
 try{
  await wait(()=>output.includes('listening'),'isolated server startup',20000);
  const attempt=journeys.launch(identity.pilotId,'trainer',Date.now(),journeyDallas07.id);
  a=new Client(p,identity.cookie,'dallas',attempt.attemptId);
  await wait(()=>!!a?.pose,'mission welcome');
  a.send({type:'transportReady',attemptId:attempt.attemptId});a.send({type:'journeyCountdownComplete',attemptId:attempt.attemptId});
  a.send({type:'state',position:a.pose,rotation:{x:0,y:a.yaw,z:0},boostActive:false});
  timer=setInterval(()=>a!.send({type:'state',position:a!.pose,rotation:{x:0,y:a!.yaw,z:0},boostActive:false}),80);
  await wait(()=>journeys.get(identity.pilotId,attempt.attemptId)?.status==='RACING','mission RACING after real countdown and accepted transform',8000);
  clearInterval(timer);
  timer=setInterval(()=>{
   const state=a!.messages.filter(m=>m.type==='transportState').at(-1);
   if(state){
    const ahead=Math.min(.2,Math.max(0,(Date.now()-state.serverNow)/1000)),pose=state.pose;
    a!.goal={x:pose.x+pose.velocity.x*ahead+Math.sin(pose.yaw)*2800,y:pose.y+180,z:pose.z+pose.velocity.z*ahead+Math.cos(pose.yaw)*2800};
    const dx=pose.x-a!.pose!.x,dy=pose.y+12-a!.pose!.y,dz=pose.z-a!.pose!.z;
    a!.goalYaw=Math.atan2(-dx,-dz);a!.goalPitch=Math.atan2(dy,Math.hypot(dx,dz));
   }
   a!.step();a!.send({type:'lock',targetId:`transport:${attempt.attemptId}`,aimHorizontal:0,aimVertical:0});
  },80);
  await wait(()=>a!.messages.some(m=>m.type==='lockState'&&m.targetId===`transport:${attempt.attemptId}:body`),'M13 Bluejay acquired body lock; '+JSON.stringify({attempt:journeys.get(identity.pilotId,attempt.attemptId)}),65000);
  const aim=a.messages.filter(m=>m.type==='lockState'&&m.targetId).at(-1)!;
  const live=a.messages.filter(m=>m.type==='transportState').at(-1)!.pose;
  const forward=new THREE.Vector3(live.x-a.pose!.x,live.y+12-a.pose!.y,live.z-a.pose!.z).normalize();
  const firePosition=new THREE.Vector3().copy(a.pose!).addScaledVector(forward,40); // A current frame between 80ms movement packets.
  a.send({type:'fire',targetId:aim.targetId,clientShotId:'m13-real-hit',aimSample:{from:aim.aimId,to:aim.aimId,blend:1},transform:{position:firePosition,rotation:{x:a.pitch,y:a.yaw,z:a.roll},aircraftType:'trainer'}});
  await wait(()=>a!.messages.some(m=>m.type==='assistedShot'&&m.clientShotId==='m13-real-hit'),'M13 assisted shot');
  await wait(()=>journeys.get(identity.pilotId,attempt.attemptId)!.monsterHealth===journeyDallas07.bossHealth-25,'M13 authoritative 25 HP damage');
  clearInterval(timer);
  timer=setInterval(()=>{
   const state=a!.messages.filter(m=>m.type==='transportState').at(-1)!;
   const pose=state.pose;
   const muzzle=transportGunMuzzle(pose,0,state.gunYaw,state.gunPitch);
   const ahead=Math.min(.2, Math.max(0,(Date.now()-state.serverNow)/1000));
   a!.goal={x:muzzle.x+pose.velocity.x*ahead+Math.sin(pose.yaw)*80,
    y:muzzle.y,z:muzzle.z+pose.velocity.z*ahead+Math.cos(pose.yaw)*80};
   a!.step();
  },80);
  const turretHit=()=>a!.messages.find(m=>m.type==='damage' && m.shooterId===`transport:${attempt.attemptId}` && m.transportImpact);
  await wait(()=>!!turretHit(),'the transport hits and includes the authoritative projectile with its damage',28000);
  const damage=turretHit()!;
  const shot:TransportShotState=damage.transportImpact;
  assert.equal(damage.damage,transportTuning.shotDamage);
  assert.equal(damage.impactId,shot.id);
  assert.deepEqual(damage.impactPosition,shot.position);
  assert.ok(shot.traveled>0 && shot.speed>0,'the confirmed projectile has a positive flight distance and speed');
 }catch(e){console.log('M13_NETWORK_DIAGNOSTICS',JSON.stringify({pose:a?.pose,latestTransport:a?.messages.filter(m=>m.type==='transportState').at(-1),latestJourney:a?.messages.filter(m=>m.type==='journeyAttempt').at(-1),tail:a?.messages.slice(-3),output:output.slice(0,2000)+output.slice(-1500)}));throw e;}
 finally{if(timer)clearInterval(timer);a?.socket.close();child.kill('SIGTERM');await delay(200);rmSync(dir,{recursive:true,force:true});for(const suffix of ['', '-wal','-shm'])rmSync(db+suffix,{force:true});}
});


for(const mission of [journeyDallas17,journeyDallas18])test(`${mission.name}: real server assigns the exact owned roster and preserves it on reconnect`,{timeout:45000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'airport-m11-squad-')),db='/private/tmp/airport-chaos-m11-'+randomUUID()+'.sqlite';
 const profiles=new PlayerProfileStore(db,true,true),sessions=new PilotSessionStore(db),identity=sessions.issue(undefined,false);
 profiles.getOrCreate(identity.pilotId,'Squad QA');
 const journeys=new JourneyAttemptStore(db,true),p=await port();
 const child=spawn(process.execPath,['--import','tsx','server/src/index.ts'],{cwd:resolve(import.meta.dirname,'../..'),env:{...process.env,PORT:String(p),AIRPORT_CHAOS_PROFILE_DB:db,AIRPORT_CHAOS_DEV_QA:'1',AIRPORT_CHAOS_LOCAL_QA_UNLOCK_ALL:'true',NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>output+=String(d));child.stderr.on('data',d=>output+=String(d));
 let a:Client|undefined,b:Client|undefined;
 try{
  await wait(()=>output.includes('listening'),'isolated M11 server startup',20000);
  const attempt=journeys.launch(identity.pilotId,'trainer',Date.now(),mission.id);
  a=new Client(p,identity.cookie,'dallas',attempt.attemptId);
  await wait(()=>!!a?.pose,'M11 welcome');
  // Plane battles start on the reverse runway. Use the server's position and heading just as the client does.
  const runway = a.messages.find(m => m.type === 'welcome')?.runwaySpawn;
  assert.ok(runway, 'mission welcome includes the assigned runway');
  a.send({type:'state',position:runway.position,rotation:{x:0,y:runway.heading,z:0},boostActive:false});
  const assigned=()=>journeys.get(identity.pilotId,attempt.attemptId)!;
  await wait(()=>!!(mission===journeyDallas18?assigned().rearGuardFourthId:assigned().rearGuardThirdId),'all authoritative target assignments');
  const targetIds=()=>[assigned().targetId,assigned().secondaryTargetId,assigned().rearGuardThirdId,assigned().rearGuardFourthId].slice(0,mission.enemies.length) as string[];
  const ids=targetIds();
  assert.equal(new Set(ids).size,mission.enemies.length);
  await wait(()=>ids.every(id=>a!.messages.some(m=>m.playerId===id&&m.type==='playerState')),'all assigned planes visible to owner');
  for(const [index,id] of ids.entries()){
   const packet:Msg=a.messages.find(m=>m.playerId===id&&m.type==='playerState')!;
   assert.equal(packet.aircraftType,mission.enemies[index]!.aircraft);
   assert.equal(packet.health,mission.enemies[index]!.health);assert.equal(packet.maxHealth,mission.enemies[index]!.health);
  }
  await wait(()=>a!.messages.some(m=>m.type==='journeyAttempt'&&m.attempt.enemyHealths?.every((health:number,index:number)=>health===mission.enemies[index]?.health)),'fully assigned health snapshot');
  const latest=a.messages.filter(m=>m.type==='journeyAttempt').at(-1)!;
  assert.deepEqual(latest.attempt.enemyHealths,mission.enemies.map(enemy=>enemy.health));
  assert.equal(latest.attempt.crossfireHuntersAlive,mission.enemies.length);assert.equal(latest.attempt.status,'APPROACH');
  await new Promise<void>(resolve=>{a!.socket.once('close',()=>resolve());a!.socket.close();});
  b=new Client(p,identity.cookie,'dallas',attempt.attemptId);
  await wait(()=>ids.every(id=>b!.messages.some(m=>m.playerId===id&&m.type==='playerState'||m.type==='welcome'&&m.players?.some((player:Msg)=>player.playerId===id))),'reconnect restores all assigned existing opponents');
  assert.deepEqual(targetIds(),ids);
  const botIds=(client:Client)=>[...new Set(client.messages.flatMap(m=>m.type==='welcome'?m.players??[]:m.type==='playerState'?[m]:[])
   .filter((m:Msg)=>m.isBot&&mission.enemies.some(enemy=>enemy.name===m.displayName)).map((m:Msg)=>m.playerId))].sort();
  assert.deepEqual(botIds(a),[...ids].sort());
  assert.deepEqual(botIds(b),[...ids].sort(),'reconnecting must restore exactly the same assigned mission opponents');
 }catch(error){console.log(mission.name+'_SERVER_DIAGNOSTICS',output.slice(-1500));throw error;}
 finally{a?.socket.close();b?.socket.close();child.kill('SIGTERM');await delay(200);rmSync(dir,{recursive:true,force:true});for(const suffix of ['', '-wal','-shm'])rmSync(db+suffix,{force:true});}
});
