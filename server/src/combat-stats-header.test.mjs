import {journeyDallasTerritoryDefense01,journeyCrossfireMission,journeyDallasTwinHunters01} from '../../shared/journey-mission.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { horizontalDistanceSquared, isFiniteGuidancePosition, opponentAltitudeGuidance } from '../../client/src/opponent-altitude-guidance.ts';
import { journeyDallas08, journeyDallas09, journeyDallas10, journeyDallas12, journeyDallas13, journeyDallas14, journeyDallas16, journeyDallas17, journeyDallas18 } from '../../shared/journey-mission.mjs';

class Element {
 children=[]; className=''; textContent=''; hidden=false;
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=children;}
 setAttribute(){}
 querySelector(selector){return this.children.find(child=>child.className.split(' ').includes(selector.slice(1))) ?? this.children.map(child=>child.querySelector(selector)).find(Boolean);}
}
const transpile = source => ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
const headerSource=readFileSync(new URL('../../client/src/combat-stats-header.ts',import.meta.url),'utf8');
test('shared header renders both sides, updates health/altitude and preserves identity nodes',()=>{
 const ctx=vm.createContext({journeyCrossfireMission,journeyDallasTwinHunters01,document:{createElement:()=>new Element()},createRankHelmet:()=>new Element(),rankHelmetForLevel:level=>level});
 vm.runInContext(transpile(headerSource.replace(/^import .*;\n/gm,'').replace(/export /g,''))+'\nglobalThis.header = new CombatStatsHeader();',ctx);
 const header=ctx.header;header.element.hidden=false;
 header.setIdentity({name:'PILOT',level:3},{name:'BLUEJAY',level:1,helmetVerified:false});
 const local=header.element.querySelector('.sky-duel-hud-local'),enemy=header.element.querySelector('.sky-duel-hud-opponent');
 const helmet=local.querySelector('.sky-duel-hud-helmet').children[0];
 header.setIdentity({name:'PILOT',level:3},{name:'BLUEJAY',level:1,helmetVerified:false});
 assert.equal(local.querySelector('.sky-duel-hud-helmet').children[0],helmet);
 header.updateTelemetry(175,1200,50,2456);
 assert.equal(local.querySelector('.sky-duel-hud-health-value').textContent,'175');
 assert.equal(enemy.querySelector('.sky-duel-hud-health-value').textContent,'50');
 assert.equal(enemy.querySelector('.sky-duel-hud-altitude-value').textContent,'2,456 FT');
 const guidance=enemy.querySelector('.sky-duel-hud-altitude-guidance');
 assert.equal(guidance.hidden,true);
 header.setOpponentGuidance('↑ FLY UP 1,200 FT');
 assert.equal(guidance.hidden,false);
 assert.equal(guidance.textContent,'↑ FLY UP 1,200 FT');
 assert.equal(enemy.querySelector('.sky-duel-hud-altitude-value').textContent,'2,456 FT');
 header.setOpponentGuidance('');
 assert.equal(guidance.hidden,true);
 header.updateTelemetry(175,1200);
 assert.equal(enemy.querySelector('.sky-duel-hud-health-value').textContent,'—');
});
const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
const update=main.slice(main.indexOf('function guidanceOpponent('),main.indexOf('let nextSkyDuelHudUpdateAt'));
const missions=[journeyDallas13,journeyDallas14,journeyDallas16,journeyDallas17,journeyDallas18];
function context(mission){
 const values={};const enemy={cityId:'dallas',entityType:'player',timeSinceUpdate:0,targetPosition:{x:4_000,y:5_200,z:0},aircraftType:mission===journeyDallas16?'privateJet':mission.enemyAircraft,playerId:'enemy',displayName:'ENEMY',lifeState:'alive',health:70,altitudeMeters:500};
 const ctx=vm.createContext({journeyDallasTerritoryDefense01,journeyCrossfireMission,journeyDallasTwinHunters01,missionStartCountdownStartedAt:null,missionStartCountdownPending:false,journeyPaused:false,flightDialogOpen:()=>false,aircraftDefinitions:{trainer:{callsign:'BLUEJAY'},privateJet:{callsign:'NIGHTOWL'},cargo:{callsign:'MAMMOTH'},fighter:{callsign:'FIREHAWK'}},journeyCombatMissions:missions,journeyDallas13,journeyDallas14,journeyDallas16,journeyDallas17,journeyDallas18,journeyMode:true,journeyAttempt:{missionId:mission.id,status:'RACING',targetId:'enemy',secondaryTargetId:'second',targetHealth:55,enemyHealths:[70,40],deadlineAt:Date.now()+120000},runStarted:true,crashed:false,launchCinematicBlocksInput:()=>false,performance:{now:()=>1000},nextJourneyCombatHudUpdateAt:0,selectedCombatTarget:null,remotePlayers:new Map([['enemy',enemy]]),serverProfile:{pilotName:'PILOT',pilotProgress:{level:3}},health:150,altitudeAboveTerrain:()=>400,METERS_TO_FEET:3.28084,WORLD_METERS_PER_UNIT:1,journeyServerTimeOffset:0,cityId:'dallas',remoteStateStaleSeconds:3,airplane:{position:{x:0,y:4_000,z:0}},horizontalDistanceSquared,isFiniteGuidancePosition,opponentAltitudeGuidance,connectionReady:()=>true,localLifeState:'alive',flightExitPending:false,tutorialMenuOpen:()=>false,aircraftVictory:undefined,groundPlaneY:()=>0,skyDuelUi:{canGuideOpponent:()=>true},flightGameRoot:{classList:{toggle:(_,visible)=>values.visible=visible}},journeyCombatHeader:{element:{hidden:true},clock:{textContent:''},setIdentity:(_,opponent)=>values.opponent=opponent,setOpponentGuidance:text=>values.guidance=text,updateTelemetry:(...args)=>values.telemetry=args}});
 vm.runInContext(transpile(update),ctx);return {ctx,values,enemy};
}
for(const mission of missions)test(`${mission.name}: keeps the normal header during countdown, approach and combat`,()=>{
 const {ctx,values}=context(mission);
 for(const status of ['READY','APPROACH','RACING']){
  ctx.journeyAttempt.status=status;ctx.missionStartCountdownStartedAt=status==='READY'?100:null;
  vm.runInContext('updateJourneyCombatHeader()',ctx);
  assert.equal(values.visible,false);assert.equal(ctx.journeyCombatHeader.element.hidden,true);
  assert.equal(values.guidance,'');assert.equal(values.telemetry,undefined);
 }
});
test('Sky Duel and Journey instantiate the same header without duplicating its markup',()=>{
 const duel=readFileSync(new URL('../../client/src/sky-duel-ui.ts',import.meta.url),'utf8');
 assert.match(duel,/new CombatStatsHeader\(/);assert.match(main,/new CombatStatsHeader\(/);
 assert(!duel.includes("heart.src = '/media/hud/health.png'"));assert(!main.includes("heart.src = '/media/hud/health.png'"));
});

test('guidance uses scaled X/Z and world height, with strict finite range and separation checks', () => {
 const player = {x:0,y:1000,z:0};
 const guide = (x, feet, z = 0) => opponentAltitudeGuidance(player,{x,y:1000+feet,z},2,1);
 assert.equal(guide(2000,1200),'↑ FLY UP 1,200 FT');
 assert.equal(guide(2000,-900),'↓ FLY DOWN 900 FT');
 assert.equal(guide(3500,1200),'');
 assert.equal(guide(3000,300),'');
 assert.equal(guide(3000,301),'↑ FLY UP 300 FT');
 assert.equal(guide(1800,1198,2400),'↑ FLY UP 1,200 FT');
 assert.equal(guide(1801,1198,2400),'');
 assert.equal(guide(Infinity,1200),'');
 assert.equal(guide(2000,NaN),'');
 assert.equal(opponentAltitudeGuidance(player,undefined,1,3.28084),'');
 assert.equal(opponentAltitudeGuidance(player,null,1,3.28084),'');
 assert.equal(opponentAltitudeGuidance(player,{x:1,y:Infinity,z:0},1,3.28084),'');
});

test('Sky Duel gates both human and AI guidance on live match and current opponent state', () => {
 for (const isBot of [false,true]) {
  const {ctx,enemy}=context(journeyDallas13);
  enemy.isBot=isBot;
  const guidance=()=>vm.runInContext('skyDuelOpponentGuidance(remotePlayers.get("enemy"))',ctx);
  assert.equal(guidance(),'↑ FLY UP 3,900 FT');
  ctx.skyDuelUi.canGuideOpponent=()=>false;
  assert.equal(guidance(),'');
  ctx.skyDuelUi.canGuideOpponent=()=>true;
  enemy.lifeState='destroyed';
  assert.equal(guidance(),'');
  enemy.lifeState='respawning';
  assert.equal(guidance(),'');
  enemy.lifeState='alive';
  enemy.duelSpawnProtectedUntil=2000;
  ctx.groundPlaneY=()=>5197;
  assert.equal(guidance(),'');
  ctx.groundPlaneY=()=>5100;
  assert.equal(guidance(),'↑ FLY UP 3,900 FT');
  ctx.remotePlayers.delete('enemy');
  assert.equal(guidance(),'');
 }
});

const healthRowsSource=main.slice(main.indexOf('  const activeMissionId = journeyAttempt.missionId;',main.indexOf('const crossfireMission =')),main.indexOf('  if (legendaryMission) {',main.indexOf('  const activeMissionId = journeyAttempt.missionId;',main.indexOf('const crossfireMission ='))));
const renderRows = new vm.Script(transpile('{'+healthRowsSource+'}'));
function healthFixture(mission, health) {
 const rows=Array.from({length:4},()=>({row:{hidden:false,style:{setProperty(key,value){assert.equal(key,'--escort-health');this.percent=value;}}},name:{textContent:''},value:{textContent:''}}));
 const attempt={missionId:mission.id,status:'RACING',crossfireKills:0,...health};
 const ctx=vm.createContext({
  journeyDallas08,journeyDallas09,journeyDallas10,journeyDallas12,journeyDallas13,journeyDallas14,
  journeyDallasTwinHunters01,journeyDallas16,journeyDallas17,journeyDallas18,journeyAttempt:attempt,
  survivalMission:false,surpriseMission:mission===journeyDallas14,firstContactMission:mission===journeyDallas13,
  showdownMission:mission===journeyDallas18,ironMission:mission===journeyDallas17,crossfireMission:journeyCrossfireMission(mission.id),
  breakoutMission:false,elevatorMission:false,escortHudMissions:[],remotePlayers:new Map(),recordEscortHudHealth(){},
  escortHealthRows:rows,escortHudAircraft:[],escortHudHealth:[],
  aircraftDefinitions:{cargo:{callsign:'MAMMOTH'},fighter:{callsign:'FIREHAWK'},privateJet:{callsign:'NIGHTOWL'},trainer:{callsign:'BLUEJAY'}},
  monsterBossHud:{classList:{toggle(){}}},escortHealthHud:{classList:{toggle(){}}},
 });
 // The compact HUD prints remaining HP and represents maximum HP through the bar.
 return (names, remaining, maximum, changes={}) => {
  Object.assign(attempt,changes);
  renderRows.runInContext(ctx);
  const visible=rows.filter(r=>!r.row.hidden);
  assert.deepEqual(visible.map(r=>r.name.textContent),names);
  assert.deepEqual(visible.map(r=>r.value.textContent),remaining.map(hp=>`${hp} HP`));
  assert.deepEqual(visible.map(r=>r.row.style.percent),remaining.map((hp,i)=>`${hp/maximum[i]*100}%`));
  assert(rows.slice(names.length).every(r=>r.row.hidden));
 };
}

test('Double Threat reuses health rows for both opponents, independent damage, kills and retry',()=>{
 const check=healthFixture(journeyDallas16,{enemyHealths:[225,100]});
 const names=['NIGHTOWL','BLUEJAY'],max=[300,300];
 check(names,[225,100],max);
 check(names,[0,100],max,{crossfireKills:1});
 check(names,max,max,{crossfireKills:0,enemyHealths:[...max]});
});

test('Iron Hunter shares the opponent rows with independent Mammoth, Nightowl and Bluejay HP',()=>{
 const check=healthFixture(journeyDallas17,{enemyHealths:[225,150,100]});
 const names=['MAMMOTH','NIGHTOWL','BLUEJAY'],max=[300,300,200];
 check(names,[225,150,100],max);
 check(names,[0,150,0],max,{crossfireKills:5});
 check(names,max,max,{crossfireKills:0,enemyHealths:[...max]});
});

test('Final Showdown shares four health rows and distinguishes both Firehawks through kills and retry',()=>{
 assert.match(main,/length: escortHealthRowCount/);
 assert.match(main,/Math.max\(journeyDallas18.enemies.length, \.\.\.escortHudMissions.map\(mission => mission.escortCount\)\)/);
 const check=healthFixture(journeyDallas18,{enemyHealths:[250,125,150,100]});
 const names=['FIREHAWK 1','FIREHAWK 2','NIGHTOWL','BLUEJAY'],max=[300,300,200,200];
 check(names,[250,125,150,100],max);
 check(names,[250,0,150,0],max,{crossfireKills:10});
 check(names,max,max,{crossfireKills:0,enemyHealths:[...max]});
});

for(const mission of [journeyDallas13,journeyDallas14])test(`${mission.name}: shares one HP row with authoritative damage and retry health`,()=>{
 const check=healthFixture(mission,{targetHealth:mission.enemyHealth/2});
 const names=[mission===journeyDallas13?'NIGHTOWL':'BLUEJAY'],max=[mission.enemyHealth];
 check(names,[mission.enemyHealth/2],max);
 check(names,[0],max,{targetHealth:0});
 check(names,max,max,{targetHealth:mission.enemyHealth});
});
