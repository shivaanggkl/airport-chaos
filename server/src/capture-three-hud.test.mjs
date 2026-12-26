import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as missions from '../../shared/journey-mission.mjs';
import { territoriesForCity, territoryContains } from '../../shared/city-territories.mjs';
import { dallasDisplayNames } from '../../shared/dallas-display-names.mjs';
import {journeyCategorySlot,journeyCategorySlots} from '../../shared/journey-categories.mjs';
import { missionJourneyDetails } from '../../client/src/mission-journey-content.ts';

const source = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
const declaration = name => ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
const hud = declaration('updateJourneyHud');
const layout = hud.getText(ast).slice(hud.getText(ast).indexOf('  const survivalMission'), hud.getText(ast).indexOf("  skyChallengeElement.classList.add('journey-hud')"));
const branch = hud.body.statements.find(node => ts.isIfStatement(node) && node.expression.getText(ast) === 'territoryCaptureMission');
const code = ts.transpileModule(['territoryDisplayName', 'displayedTerritoryState', 'updateTerritoryPanel', 'updateCaptureHud', 'formatJourneyResultTime'].map(name => declaration(name).getText(ast)).join('\n') +
  `\nfunction layout(){${layout}}\nfunction render(){const territoryCaptureMission = journeyCompetitiveCaptureMission(journeyAttempt?.missionId);${branch.thenStatement.getText(ast)}}`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

function element() {
  const classes = new Set();
  return { hidden: false, textContent: '', classList: {
    add: (...names) => names.forEach(name => classes.add(name)),
    remove: (...names) => names.forEach(name => classes.delete(name)),
    contains: name => classes.has(name),
    toggle(name, force) { const active = force ?? !classes.has(name); if (active) classes.add(name); else classes.delete(name); return active; },
  } };
}
function fixture(mission = missions.journeyDallasCaptureThree01) {
  const rows = [], bars = [], hosts = [], modes = [];
  const territoryDefinitions = territoriesForCity('dallas');
  const context = vm.createContext({ ...missions, missionJourneyDetails, dallasAirportNames: dallasDisplayNames,
    competitiveCaptureHandoff: undefined, territoryCaptureCelebrationMs: 2800, performance: {now:()=>1000},
    celebrateMissionTerritoryCapture(index){ bars.push(['celebrate',index]); },
    captureMissionTerritoryName: 'CANAL DISTRICT TERRITORY', journeyMode: true, flightLaunchState:'complete',
    journeyAttempt: { attemptId: 'attempt', missionId: mission.id, status: 'RACING', captureStage: 0, captureMs: mission.captureDurationMs / 2 },
    territoryDefinitions, territoryContains, territoryState:new Map(), localPlayerId: 'pilot', neutralTerritoryColor: '#ffffff',
    airplane: { position: { ...territoryDefinitions.find(t => t.id === 'las-colinas').center, y: 1000 } },
    getTerrainHeight: () => 0, connectionReady: () => true, onGround: false, crashed: false, journeyPaused: false,
    contextualHints:{isEnabled:()=>true},
    cityTerritoriesPanel: { update(items) { rows.splice(0, rows.length, ...items); } },
    missionCaptureBar: { show(...args) { bars.push(args); }, hide() { bars.push('hidden'); }, stopCelebration(){}, showHold(...args){bars.push(['hold',...args]);} },
    gameplayInfoCard: { setTerritoryPanelHost(host) { hosts.push(host); }, setMode(mode) { modes.push(mode); } },
    flightGameRoot: element(), skyChallengeElement: element(), missionTerritoryCard: element(),
    journeyHudObjective: element(), journeyHudProgress: element(), journeyHudTarget: element(), journeyHudSegmentRow: element(),
    journeyHudTimer: element(), journeyHudHint: element(), journeyHudEnemy: element(), monsterBossHud: element(), escortHealthHud: element(),
    journeyHudSegments: Array.from({ length: 4 }, element), setMissionInstructions(el, text) { el.textContent = text; },
  });
  context.journeyAttempt.captureTerritories = mission.territoryIds.map((id,index)=>({id,captureProgress:index===0?50:0,capturingPlayerId:index===0?'pilot':undefined,contested:false}));
  context.focusedTerritoryTargetId = () => context.journeyAttempt.captureTerritories.find(t=>t.capturingPlayerId==='pilot')?.id ?? mission.territoryIds.at(-1);
  vm.runInContext(code, context);
  return { context, rows, bars, hosts, modes };
}

test('Journey bearings use the scaled territory midpoint and leave Free Fly landmarks unchanged', () => {
 const ctx=vm.createContext({journeyMode:true, territoriesForCity});
 vm.runInContext(ts.transpileModule(declaration('navigationTerritories').getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,ctx);
 const original=territoriesForCity('dallas'),landmarks=structuredClone(original);
 for(const zone of ctx.navigationTerritories('dallas')){
  const {minX,maxX,minZ,maxZ}=zone.bounds;
  assert.equal(zone.center.x,(minX+maxX)/2);
  assert.equal(zone.center.z,(minZ+maxZ)/2);
  assert.equal(zone.bounds,original.find(item=>item.id===zone.id).bounds);
 }
 ctx.journeyMode=false;
 assert.equal(ctx.navigationTerritories('dallas'),original);
 assert.deepEqual(original,landmarks);
});

test('M1–M4 use the M5 objective format and one row per configured territory', () => {
 for(const mission of [missions.journeyDallasCapture01, missions.journeyDallasTerritoryDefense01, missions.journeyDallasCaptureThree01, missions.journeyDallasTerritoryHold01]){
  const { context: c, rows, hosts, modes } = fixture(mission);
  c.layout(); c.render();
  assert.equal(hosts.at(-1), c.missionTerritoryCard);
  assert.equal(modes.at(-1), 'mission-territories');
  assert.equal(c.missionTerritoryCard.hidden, false);
  const count = mission.territoryIds.length;
  const expected = count === 1 ? 'Capture 1 TERRITORY\nDefend it from rivals\nOwn it to win'
    : `Capture all ${count} TERRITORIES\nDefend them from rivals\nOwn all ${count} together to win`;
  assert.equal(missionJourneyDetails.find(detail => detail.id === mission.id).description, expected);
  assert.equal(missionJourneyDetails.find(detail => detail.id === mission.id).title, mission.name);
  assert.equal(c.journeyHudObjective.textContent, expected.split('\n').map(line=>`• ${line}`).join('\n'));
  for (const key of ['journeyHudProgress', 'journeyHudTarget', 'journeyHudSegmentRow', 'journeyHudTimer', 'journeyHudHint', 'journeyHudEnemy']) assert.equal(c[key].hidden, true);
  assert.deepEqual(rows.map(row => row.name), mission.territoryIds.map(id=>territoriesForCity('dallas').find(t=>t.id===id).displayName));
  assert.deepEqual(rows.map(row => row.statusLabel), ['CAPTURING 50%', ...Array(mission.territoryIds.length-1).fill('UNASSIGNED')]);
  c.missionTerritoryCard.classList.add('is-collapsed'); c.layout();
  assert.equal(c.missionTerritoryCard.classList.contains('is-collapsed'), true, 'HUD refresh must preserve the collapse choice');
 }
});

test('M17 shared capture bar and owned rows follow live ownership in any order', () => {
  const { context: c, rows, bars } = fixture();
  for (let stage = 0; stage < c.journeyDallasCaptureThree01.territoryIds.length; stage++) {
    const target = c.territoryDefinitions.find(t => t.id === c.journeyDallasCaptureThree01.territoryIds[stage]);
    c.airplane.position = { ...target.center, y: 1000 };
    c.journeyAttempt.captureStage = stage; c.journeyAttempt.captureMs = 7500;
    c.journeyAttempt.captureTerritories = c.journeyDallasCaptureThree01.territoryIds.map((id,index)=>({id,controllerId:index<stage?'pilot':undefined,ownerColor:index<stage?'#35e0b7':undefined,capturingPlayerId:index===stage?'pilot':undefined,captureProgress:index===stage?50:0,contested:false}));
    c.render(); c.performance.now=()=>4000*(stage+1); c.render();
    assert.deepEqual(bars.at(-1), [rows[stage].name, 50, false]);
    assert.equal(rows[stage].statusLabel, 'CAPTURING 50%');
    assert.ok(rows.slice(0, stage).every(row => row.captured && row.statusLabel === 'OWNED'));
    assert.ok(rows.slice(stage + 1).every(row => !row.captured && row.statusLabel === 'UNASSIGNED'));
  }
  c.journeyAttempt.captureTerritories.forEach(t=>{t.controllerId='pilot';t.capturingPlayerId=undefined;t.captureProgress=0;});
  c.journeyAttempt.captureStage = 3; c.journeyAttempt.status = 'COMPLETED'; c.journeyAttempt.captureMs = 0;
  c.render(); c.performance.now=()=>20000; c.render();
  assert.ok(rows.every(row => row.captured && row.statusLabel === 'OWNED'));
  assert.deepEqual(bars.at(-1), ['ALL TERRITORIES', 0, true], 'shared bar renders confirmed capture as 100%');
});

test('pause, leaving the boundary and a released capture cannot show false M3 progress', () => {
  const { context: c, rows, bars } = fixture();
  c.journeyPaused = true; c.render(); assert.equal(bars.at(-1), 'hidden');
  c.journeyPaused = false; c.journeyAttempt.captureMs = 0; c.airplane.position = { x: 70000, y: 1000, z: 70000 };
  c.journeyAttempt.captureTerritories[0].capturingPlayerId=undefined;
  c.render(); assert.equal(bars.at(-1), 'hidden'); assert.equal(rows[0].statusLabel, 'UNASSIGNED');
  c.journeyAttempt.captureTerritories[0].controllerId='pilot';
  c.journeyAttempt.captureStage = 1; c.render(); assert.equal(rows[0].statusLabel, 'OWNED');
  assert.equal(rows[0].controllerId, 'pilot'); assert.equal(rows[1].captured, false);
});

test('Territory finale uses M24 numbering, all six territory rows, and capture progress with no hold/status line',()=>{
 const {context:c,rows,bars}=fixture(missions.journeyDallasTerritoryDomination01);
 c.journeyCategorySlot=journeyCategorySlot;c.journeyCategorySlots=journeyCategorySlots;
 vm.runInContext(ts.transpileModule(declaration('journeyMissionHeading').getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,c);
 assert.equal(c.journeyMissionHeading(c.journeyAttempt.missionId),'M24: CAPTURE 6 TERRITORIES');
 c.journeyAttempt.captureMs=0;
 c.journeyAttempt.captureTerritories=missions.journeyDallasTerritoryDomination01.territoryIds.map((id,index)=>({id,controllerId:index<2?`enemy-${index}`:undefined,controllerName:index<2?missions.journeyDallasTerritoryDomination01.owners[index].name:undefined,captureProgress:0,contested:false}));
 c.render();assert.equal(rows.length,6);assert.equal(rows.filter(row=>row.statusLabel==='UNASSIGNED').length,4);
 assert.equal(c.journeyHudProgress.hidden,true);assert.equal(c.journeyHudProgress.textContent,'');
 assert.equal(c.journeyHudObjective.textContent,'• Capture all 6 TERRITORIES\n• Defend them from rivals\n• Own all 6 together to win');
 c.journeyAttempt.captureMs=7500;c.journeyAttempt.captureTerritories[2].capturingPlayerId='pilot';c.journeyAttempt.captureTerritories[2].captureProgress=50;c.render();
 assert.deepEqual(bars.at(-1),['EAST LAKE TERRITORY',50,false]);
 c.journeyAttempt.captureTerritories.forEach(t=>{t.controllerId='pilot';t.capturingPlayerId=undefined;t.captureProgress=0;});c.journeyAttempt.captureStage=6;c.journeyAttempt.captureMs=0;c.journeyAttempt.status='COMPLETED';c.render();c.performance.now=()=>4000;c.render();
 assert.deepEqual(bars.at(-1),['ALL TERRITORIES',0,true]);assert.equal(bars.some(call=>Array.isArray(call)&&call[0]==='hold'),false);
});

test('all five territory HUDs cap progress and identify the blocking owner until defeated',()=>{
 for(const mission of [missions.journeyDallasCapture01,missions.journeyDallasTerritoryDefense01,missions.journeyDallasCaptureThree01,missions.journeyDallasTerritoryHold01,missions.journeyDallasTerritoryDomination01]){
  const {context:c,bars,rows}=fixture(mission);
  const first=c.journeyAttempt.captureTerritories[0];
  first.controllerId='owner';first.controllerName=mission.owners[0].name;
  for(const percent of [95,100]){
   first.captureProgress=percent;c.journeyAttempt.captureMs=mission.captureDurationMs*percent/100;
   c.render();assert.deepEqual(bars.at(-1),[rows[0].name,95,false,first.controllerName]);
   assert.equal(rows[0].statusLabel,'CAPTURING 95%');
  }
  first.controllerId=undefined;first.captureProgress=98;c.journeyAttempt.captureMs=14700;
  c.render();assert.deepEqual(bars.at(-1),[rows[0].name,98,false]);
 }
});

test('capture milestones animate once',()=>{
 for(const mission of [missions.journeyDallasTerritoryDefense01,missions.journeyDallasCaptureThree01,missions.journeyDallasTerritoryHold01,missions.journeyDallasTerritoryDomination01]){
  const {context:c,bars}=fixture(mission);let now=1000;c.performance.now=()=>now;
  const first=c.journeyAttempt.captureTerritories[0];
  c.render();
  first.controllerId='pilot';first.capturingPlayerId=undefined;first.captureProgress=0;c.journeyAttempt.captureMs=0;
  c.render();assert.deepEqual(bars.at(-1),['celebrate',0]);
  c.render();assert.deepEqual(bars.at(-1),[c.territoryDefinitions.find(t=>t.id===first.id).displayName.toUpperCase(),100,true]);
  now+=2800;c.render();assert.equal(bars.at(-1),'hidden');
  const last=c.journeyAttempt.captureTerritories.at(-1);last.controllerId='pilot';c.journeyAttempt.status='COMPLETED';
  c.render();assert.deepEqual(bars.at(-1),['celebrate',mission.territoryIds.length-1]);
  c.journeyPaused=true;c.render();assert.equal(bars.at(-1),'hidden');
  c.journeyPaused=false;c.render();assert.equal(bars.filter(call=>Array.isArray(call)&&call[0]==='celebrate').length,2,'resume does not replay confirmed ownership');
 }
});

test('M5 territory rows share player green and switch only the stolen row to its opponent color',()=>{
 const mission=missions.journeyDallasTerritoryDomination01,{context:c,rows}=fixture(mission);
 c.journeyAttempt.captureMs=0;
 c.journeyAttempt.captureTerritories=mission.territoryIds.map((id,index)=>({id,controllerId:index<3?'pilot':`enemy-${index}`,ownerColor:index<3?mission.ownershipColors.pilot:mission.ownershipColors.opponents[index],captureProgress:0,contested:false}));
 c.render();assert.ok(rows.slice(0,3).every(row=>row.captured&&row.color===mission.ownershipColors.pilot));
 assert.deepEqual(rows.slice(3).map(row=>row.color),mission.ownershipColors.opponents.slice(3));
 c.journeyAttempt.captureTerritories[1].controllerId='enemy-1';c.journeyAttempt.captureTerritories[1].ownerColor=mission.ownershipColors.opponents[1];c.render();
 assert.equal(rows[1].color,mission.ownershipColors.opponents[1]);assert.equal(rows[1].captured,false);assert.equal(rows[0].color,mission.ownershipColors.pilot);assert.equal(rows[2].color,mission.ownershipColors.pilot);
});

test('the Slow hint appears at zone entry before the first server tick and resets only on re-entry',()=>{
 const {context:c}=fixture(missions.journeyDallasCapture01);
 c.journeyAttempt.captureMs=0;
 Object.assign(c.journeyAttempt.captureTerritories[0],{captureProgress:0,capturingPlayerId:undefined});
 const {minX}=c.territoryDefinitions.find(t=>t.id==='las-colinas').bounds;
 c.airplane.position.x=minX-1;c.render();assert.equal(c.journeyHudHint.hidden,true);
 c.airplane.position.x=minX;c.render();assert.equal(c.journeyHudHint.textContent,'Switch to Slow inside the zone.');
 assert.equal(c.journeyHudHint.hidden,false);
 c.performance.now=()=>4000;c.render();assert.equal(c.journeyHudHint.hidden,true);
 c.airplane.position.x=minX-1;c.render();c.airplane.position.x=minX;c.render();assert.equal(c.journeyHudHint.hidden,false);
 c.contextualHints.isEnabled=()=>false;c.render();assert.equal(c.journeyHudHint.hidden,true);
});

test('M5 explains a rival first claim immediately without presenting rival progress as player progress',()=>{
 const mission=missions.journeyDallasTerritoryDomination01,{context:c,bars}=fixture(mission);
 const territory=c.territoryDefinitions.find(t=>t.id==='white-rock');c.airplane.position={...territory.center,y:1000};
 c.journeyAttempt.captureMs=0;
 c.journeyAttempt.captureTerritories=mission.territoryIds.map(id=>({id,captureProgress:id===territory.id?40:0,capturingPlayerId:id===territory.id?'rival':undefined,contested:false}));
 c.render();assert.deepEqual(bars.at(-1),['EAST LAKE TERRITORY',0,false,undefined,false,true]);
 assert.equal(c.journeyHudHint.hidden,false);assert.equal(c.journeyHudHint.textContent,'Switch to Slow inside the zone.');
 c.journeyAttempt.captureTerritories[2].contested=false;c.journeyAttempt.captureTerritories[2].capturingPlayerId='pilot';c.journeyAttempt.captureTerritories[2].captureProgress=3;c.journeyAttempt.captureMs=450;
 c.render();assert.deepEqual(bars.at(-1),['EAST LAKE TERRITORY',3,false]);
});

test('M5 explains a paused neutral contest but still allows progress against a living territory owner',()=>{
 const mission=missions.journeyDallasTerritoryDomination01,{context:c,bars}=fixture(mission);
 const target=c.journeyAttempt.captureTerritories[0];c.airplane.position={...c.territoryDefinitions.find(t=>t.id===target.id).center,y:1000};
 target.captureProgress=40;target.contested=true;c.journeyAttempt.captureMs=6000;
 c.render();assert.deepEqual(bars.at(-1),['CENTRAL AIRFIELD TERRITORY',40,false,undefined,true]);
 target.controllerId='rival';target.controllerName='Patty';c.render();assert.deepEqual(bars.at(-1),['CENTRAL AIRFIELD TERRITORY',40,false]);
 target.captureProgress=95;c.render();assert.deepEqual(bars.at(-1),['CENTRAL AIRFIELD TERRITORY',95,false,'Patty']);
 c.airplane.position={x:999999,y:1000,z:999999};target.controllerId=undefined;target.capturingPlayerId='rival';c.journeyAttempt.captureMs=0;c.render();assert.equal(bars.at(-1),'hidden','a contest in a territory the player left must not show a capture bar');
});

test('M2–M5 show fresh progress when the player enters the next territory during a capture celebration',()=>{
 for (const mission of [missions.journeyDallasTerritoryDefense01, missions.journeyDallasCaptureThree01, missions.journeyDallasTerritoryHold01, missions.journeyDallasTerritoryDomination01]) {
  const {context:c,bars}=fixture(mission);
  c.render();const first=c.journeyAttempt.captureTerritories[0];first.controllerId='pilot';first.capturingPlayerId=undefined;first.captureProgress=0;c.journeyAttempt.captureMs=0;c.render();
  assert.deepEqual(bars.at(-1),['celebrate',0]);
  const next=c.journeyAttempt.captureTerritories[1];
  const territory=c.territoryDefinitions.find(t=>t.id===next.id);
  next.capturingPlayerId='pilot';next.captureProgress=10;c.journeyAttempt.captureMs=mission.captureDurationMs/10;c.airplane.position={...territory.center,y:1000};c.performance.now=()=>1300;
  c.render();assert.deepEqual(bars.at(-1),[territory.displayName,10,false]);
  assert.equal(bars.filter(call=>Array.isArray(call)&&call[0]==='celebrate').length,1,'the confirmed ownership animation still runs once');
 }
});
