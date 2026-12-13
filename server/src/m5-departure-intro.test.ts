import vm from 'node:vm';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {territoryDeparture,territoryDepartureTakeoffMs,territoryDepartureDurationMs,territoryDeparturePose} from '../../shared/territory-departure.mjs';
import {journeyDallasCapture01,journeyDallasTerritoryDomination01 as mission} from '../../shared/journey-mission.mjs';
import {territoriesForCity} from '../../shared/city-territories.mjs';
import {MissionCaptureIntroPath} from '../../client/src/mission-capture-intro.ts';
import {territoryDominationInstructions} from '../../client/src/mission-journey-content.ts';

function fixture(){
 const player=new THREE.Group();player.position.set(-68400,121.2,-44736);
 const territories=mission.territoryIds.map(id=>territoriesForCity('dallas').find(territory=>territory.id===id)!);
 const intro=new MissionCaptureIntroPath(territories[0]!,mission.captureDurationMs,()=>120,undefined,
  {player,territories,instructions:territoryDominationInstructions,combinedOverview:true});
 return {player,intro,territories};
}

test('nine departures share one runway, lift in strict order, and finish above ground with distinct positions',()=>{
 const origin=new THREE.Vector3(-68400,121.2,-44736);
  let previousLift=-Infinity;
  for(let slot=0;slot<9;slot++){
   const start=territoryDepartureTakeoffMs+slot*territoryDeparture.spacingMs,lift=start+territoryDeparture.rollMs;
   assert.deepEqual(territoryDeparturePose(slot,0,origin).position,{x:origin.x,y:origin.y,z:origin.z+(9-slot)*territoryDeparture.queueSpacing});
   assert.deepEqual(territoryDeparturePose(slot,start,origin).position,{x:origin.x,y:origin.y,z:origin.z+9*territoryDeparture.queueSpacing});
   assert.equal(territoryDeparturePose(slot,lift,origin).position.y,origin.y);
   assert.ok(territoryDeparturePose(slot,lift+100,origin).position.y>origin.y);assert.ok(lift>previousLift);previousLift=lift;
   const final=territoryDeparturePose(slot,territoryDepartureDurationMs,origin);assert.ok(final.velocity.z>0&&final.velocity.y>0);assert.ok(final.rotation.x>0);
  }
  const ends=Array.from({length:9},(_,slot)=>territoryDeparturePose(slot,territoryDepartureDurationMs,origin).position.z);
  assert.equal(new Set(ends).size,9);
});

test('M5 holds all six zones in frame and glides to the player on the shared timeline',()=>{
 const {intro,player,territories}=fixture();
 const original=player.position.clone(), chase=original.clone().add(new THREE.Vector3(0,12,-80));
 const target=new THREE.Vector3();
 assert.equal(intro.durationMs,15000);
 for(const aspect of [16/9,19.5/9,4/3]){
  const camera=new THREE.PerspectiveCamera(58,aspect,.1,1000000);
  for(const elapsed of [0,5000,9999]){
   assert.equal(intro.showsTerritory(elapsed),true);
   assert.equal(intro.text(elapsed),territoryDominationInstructions.join('\n'));
   intro.sample(elapsed,camera.position,target,chase,original,aspect);
   camera.lookAt(target);camera.updateMatrixWorld();
   for(const {id,bounds:{minX,maxX,minZ,maxZ}} of territories)
    for(const x of [minX,maxX]) for(const z of [minZ,maxZ]){
     const point=new THREE.Vector3(x,120,z).project(camera);
     assert.ok(Math.abs(point.x)<.9&&Math.abs(point.y)<.9&&Math.abs(point.z)<1,id);
    }
  }
  const lastOverview=camera.position.clone();
  intro.sample(10000,camera.position,target,chase,original,aspect);
  assert.ok(camera.position.distanceTo(lastOverview)<1);
  assert.equal(intro.showsTerritory(10000),false);
  intro.sample(15000,camera.position,target,chase,original,aspect);
  assert.deepEqual(camera.position,chase);
  assert.deepEqual(target,original);
  assert.deepEqual(player.position,original);
 }
});

test('wide overview shows all six numbered labels together and clears them on skip',()=>{
 const {intro,player}=fixture();
  const camera=new THREE.PerspectiveCamera(58,19.5/9,.1,1000000),target=new THREE.Vector3();
  intro.sample(100,camera.position,target,player.position,player.position,camera.aspect);camera.lookAt(target);camera.updateMatrixWorld();
  const borders=territoriesForCity('dallas').map(definition=>({definition,title:{textContent:definition.displayName},label:{hidden:true,style:{transform:''},classList:{toggle(){}}}}));
  const source=readFileSync('client/src/main.ts','utf8'),ast=ts.createSourceFile('main.ts',source,ts.ScriptTarget.Latest,true);
  const fn=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='updateTerritoryLabels')!;
  const ctx=vm.createContext({journeyAttempt:{missionId:mission.id},journeyDallasCapture01,missionCaptureIntroPath:intro,flightLaunchState:'active',flightLaunchSkipStartedAt:undefined,flightLaunchStartedAt:0,performance:{now:()=>100},
   territoryBorders:borders,territoryDisplayName:(t:any)=>t.displayName,territoryLabelProjection:new THREE.Vector3(),groundPlaneY:()=>120,camera,window:{innerWidth:1280,innerHeight:589},
   missionFocus:{showUnrelatedTerritoryLabels:false},focusedTerritoryTargetId:()=>null});
  vm.runInContext(ts.transpileModule(fn.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,ctx);
  ctx.updateTerritoryLabels();assert.equal(borders.filter(b=>!b.label.hidden).length,6);
  for(const [slot,id]of mission.territoryIds.entries())assert.equal(borders.find(b=>b.definition.id===id)!.title.textContent,String(slot+1));
  ctx.flightLaunchSkipStartedAt=100;ctx.updateTerritoryLabels();assert.ok(borders.every(b=>b.label.hidden));assert.ok(borders.every(b=>b.title.textContent===b.definition.displayName.toUpperCase()));
});
