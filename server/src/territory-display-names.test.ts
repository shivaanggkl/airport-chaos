import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import {dallasDisplayNames} from '../../shared/dallas-display-names.mjs';
import {territoriesForCity} from '../../shared/city-territories.mjs';
import {journeyDallasTerritoryHold01 as mission} from '../../shared/journey-mission.mjs';
import {REGION_CINEMATIC_CONFIG,regionCinematicPresentation} from '../../shared/gameplay-cinematic-rules.mjs';
import {cityMissionCatalog} from '../../shared/city-missions.mjs';
import {captureMissionTerritoryName} from '../../client/src/mission-journey-content.ts';
import {MissionCaptureIntroPath} from '../../client/src/mission-capture-intro.ts';
const expected=new Map([
 ['dfw','AIRPORT DISTRICT TERRITORY'],['downtown','DOWNTOWN TERRITORY'],
 ['las-colinas','CANAL DISTRICT TERRITORY'],['love-field','CENTRAL AIRFIELD TERRITORY'],
 ['white-rock','EAST LAKE TERRITORY'],['trinity-corridor','RIVER BEND TERRITORY'],
 ['addison','NORTH AIRFIELD TERRITORY'],['dallas-executive','SOUTH AIRFIELD TERRITORY'],
]);
const territories=territoriesForCity('dallas');
test('mission panels, map and border labels use the canonical shared territory name in every mode',()=>{
 const source=readFileSync('client/src/main.ts','utf8'),ast=ts.createSourceFile('main.ts',source,ts.ScriptTarget.Latest,true);
 const fn=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='territoryDisplayName')!;
 const ctx=vm.createContext({});vm.runInContext(ts.transpileModule(fn.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,ctx);
 for(const territory of territories){
  assert.equal(territory.displayName,expected.get(territory.id));
  for(const journeyAttempt of [null,{missionId:'journey-dallas-capture-01'},{missionId:mission.id}]){ctx.journeyAttempt=journeyAttempt;assert.equal(ctx.territoryDisplayName(territory),territory.displayName);}
 }
 assert.equal(captureMissionTerritoryName,expected.get('las-colinas'));
});
test('the capture-only preview uses its numbered overview and a single matching objective',()=>{
 const selected=mission.territoryIds.map(id=>territories.find(t=>t.id===id)!);
 const instruction=`Capture ${selected.length} TERRITORIES before time ends`;
 const intro=new MissionCaptureIntroPath(selected[0]!,15000,()=>0,undefined,
  {player:new THREE.Group(),territories:selected,combinedOverview:true,instructions:[instruction]});
 for(const elapsed of [0,4000,9000]){
  assert.equal(intro.showsTerritory(elapsed),true);
  assert.equal(intro.territoryAt(elapsed),undefined);
  assert.equal(intro.text(elapsed),instruction);
 }
});
test('legacy region identities and mission identities retain canonical visible territory names',()=>{
 assert.equal(REGION_CINEMATIC_CONFIG.dallas['Canal District'].title,expected.get('las-colinas'));
 assert.equal(REGION_CINEMATIC_CONFIG.dallas['Central District'].title,expected.get('downtown'));
 for(const mission of cityMissionCatalog.dallas)assert.doesNotMatch(mission.displayName+' '+mission.description,/LAS COLINAS|LOVE FIELD|WHITE ROCK|TRINITY|DALLAS/i);
 const canal=cityMissionCatalog.dallas.find(m=>m.id==='canal-capture');
 assert.ok(canal,'saved mission identity is unchanged');
});

test('visible region names change without changing saved exploration identifiers',()=>{
 const source=readFileSync('client/src/dallas-world.ts','utf8'),ast=ts.createSourceFile('world.ts',source,ts.ScriptTarget.Latest,true);let initializer:ts.Expression|undefined;
 const visit=(node:ts.Node)=>{if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==='regionBounds')initializer=node.initializer;ts.forEachChild(node,visit);};visit(ast);
 const regions=vm.runInNewContext(ts.transpileModule('('+initializer!.getText(ast)+')',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,{place:dallasDisplayNames});
 assert.equal(regions[0].name,'CENTRAL DISTRICT');assert.equal(regions[1].name,'CANAL DISTRICT');
 assert.deepEqual(Array.from(regions.slice(2), region => [region.name, region.label]), [
  ['WHITE ROCK LAKE','EAST LAKE'],['TRINITY CORRIDOR','RIVER BEND'],['DALLAS EXECUTIVE AIRPORT','SOUTH AIRFIELD'],
 ]);
 assert.equal(regionCinematicPresentation('dallas',regions[0].name)?.title,expected.get('downtown'));
 assert.equal(regionCinematicPresentation('dallas',regions[1].name)?.title,expected.get('las-colinas'));
});
