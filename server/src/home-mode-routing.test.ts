import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { getCity } from '../../client/src/cities.js';
import { competitiveModes } from '../../shared/competitive-modes.mjs';
const source = readFileSync('client/src/bootstrap.ts', 'utf8');
const ast = ts.createSourceFile('bootstrap.ts', source, ts.ScriptTarget.Latest, true);
const choose = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'chooseCity')!;
// Match Vite's release replacement before evaluating the isolated handler in a script.
const code = ts.transpileModule(choose.getText(ast).replaceAll('import.meta.env.DEV', 'false'),
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

test('Sky Duel checks Credits before bypassing city selection and opening Dallas', async () => {
  const selector = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'showSelector')!;
  const entry = source.slice(source.indexOf('function selectJourneyMode('), selector.end);
  const selectorCode = ts.transpileModule(entry, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const dallas = { id: 'dallas', status: 'available' };
  for (const enabled of [false, true]) for (const credits of [undefined, 25, 499, 500, 501]) {
    const events: unknown[] = [];
    runInNewContext(`${selectorCode}; showSelector('', {mode:'multiplayer'});`, {
      entryState: 'HANGAR', cityJourneyMode: 'missions', selectedHomeMultiplayerMode: 'sky',
      document: { activeElement: null, body: {} }, HTMLElement: class {}, competitiveModes,
      homeHangar: { isSkyDuelSelected: () => true, isSkyDuelEnabled: () => enabled },
      async loadGarageProfile() {
        if (credits === undefined) throw new Error('Offline');
        return { credits };
      },
      hubInfoDialog: { openSkyDuelCredits(_trigger: unknown, fee: number, balance?: number) { events.push([fee, balance]); } },
      abandonPendingJourneyLaunch() {}, CITY_JOURNEY_MODE_KEY: 'mode',
      sessionStorage: { setItem(_key: string, mode: string) { events.push(mode); } },
      getCity(id: string) { assert.equal(id, 'dallas'); return dallas; },
      chooseCity(city: unknown) { events.push(city); },
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(events, !enabled ? [] : credits === undefined || credits < 500 ? [[500, credits]] : ['multiplayer', dallas]);
  }
});

test('Sky Duel continues from city selection even when its existing launch guard is set', () => {
  const calls: unknown[][] = [];
  const context = { cityJourneyMode: 'multiplayer', selectedHomeMultiplayerMode: 'sky', cityJourneyLaunching: true,
    recordProductIntent() {}, enterCity: (...args: unknown[]) => { calls.push(args); return Promise.resolve(); }, console };
  runInNewContext(`${code}; chooseCity({id:'dallas',status:'available'});`, context);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0]?.slice(1), ['evening', false, 'sky-duel']);
});

test('Coming-soon modes and unsupported cities cannot start a different game mode', () => {
  for (const mode of ['squad', 'fleet', 'city', 'sky']) {
    let calls = 0;
    const context = { cityJourneyMode: 'multiplayer', selectedHomeMultiplayerMode: mode,
      cityJourneyLaunching: true, recordProductIntent() {}, enterCity() { calls++; return Promise.resolve(); }, console };
    runInNewContext(`${code}; chooseCity({id:'${mode === 'sky' ? 'milwaukee' : 'dallas'}',status:'available'});`, context);
    assert.equal(calls, 0);
  }
});

test('Single Player retains the mission journey and homepage reuses all existing mode artwork', () => {
  let missions = 0;
  runInNewContext(`${code}; chooseCity({id:'dallas',status:'available'});`, {
    cityJourneyMode: 'missions', dallasUnlocked: () => true, recordProductIntent() {}, showMissionJourney() { missions++; },
  });
  assert.equal(missions, 1);
  const home = readFileSync('client/src/home-hangar.ts', 'utf8');
  assert.match(home, /addMode\('Single Player'/);
  for (const mode of ['sky-duel', 'squad-battle', 'fleet-war', 'city-control']) {
    assert.ok(home.includes(`artwork: '${mode}'`));
    const extension = mode === 'sky-duel' ? 'webp' : 'png';
    assert.ok(existsSync(`client/public/media/multiplayer/${mode}-card.${extension}`));
  }
  assert.doesNotMatch(source, /function showDallasMultiplayerCards/);
});

test('Air Assault retains its direct route while unavailable Hub cards stay out of the carousel', () => {
  const calls:unknown[][]=[];
  runInNewContext(`${code}; chooseCity({id:'dallas',status:'available'});`,{cityJourneyMode:'multiplayer',selectedHomeMultiplayerMode:'assault',cityJourneyLaunching:true,recordProductIntent(){},enterCity:(...args:unknown[])=>{calls.push(args);return Promise.resolve();},console});
  assert.deepEqual(calls[0]?.slice(1),['day',false,'air-assault']);
  const home=readFileSync('client/src/home-hangar.ts','utf8');
  const modeOrder = ['sky', 'assault', 'squad', 'fleet', 'city'];
  for (let i = 0; i < modeOrder.length; i++) {
    const mode = modeOrder[i];
    assert.match(home, new RegExp(`id: '${mode}'.*playable: ${mode === 'sky'}`));
    if (i > 0) assert.ok(home.indexOf(`id: '${modeOrder[i - 1]}'`) < home.indexOf(`id: '${mode}'`));
  }
  assert.match(home,/homeMultiplayerModes\.filter\(\(mode\): boolean => mode\.playable\)/);
  assert.match(home,/if \(!card\.classList\.contains\('is-locked'\)\) \{ audioManager\.playUiClick\(\); run\(\); \}/);
  assert.match(home,/action\.setAttribute\('aria-disabled', 'true'\)/);
  assert.match(home,/mode.id !== 'assault'/);
});

test('Solo Free Fly uses Sky Plains evening exploration without missions, matchmaking or time selection',()=>{
 const calls:unknown[][]=[];let abandoned=0;
 const context={cityJourneyMode:'solo-free-fly',recordProductIntent(){},abandonPendingJourneyLaunch(){abandoned++;},enterCity:(...args:unknown[])=>{calls.push(args);return Promise.resolve();},showSelector(){throw new Error('unexpected error');}};
 runInNewContext(`${code}; chooseCity(city);`,{...context,city:getCity('dallas')});
 assert.equal(calls.length,1);assert.equal(abandoned,1);assert.deepEqual(calls[0]?.slice(1),['evening',false,'solo-free-fly']);
 const home=readFileSync('client/src/home-hangar.ts','utf8');
 assert.match(home,/free-fly-card\.webp', handlers.explore/);
 assert.ok(existsSync('client/public/media/hub/free-fly-card.webp'));
 const client=readFileSync('client/src/main.ts','utf8');
 assert.match(client,/!airAssaultMode && !soloExploreMode && cityWorld.ambientTrafficConfig/);
 assert.match(client,/skyDuelMode \|\| soloExploreMode \? \[\] : navigationTerritories\(cityId\)/);
 assert.match(client,/soloExploreMode&&message.soloExploreSupported!==true/);
 assert.match(client,/if \(soloExploreMode\) \{[\s\S]*?spawnMuzzleFeedback[\s\S]*?return true;/);
});


test('solo exploration omits territory-only geometry and the server gates territory and battle packets',()=>{
 const client=readFileSync('client/src/main.ts','utf8'),server=readFileSync('server/src/index.ts','utf8');
 assert.match(client,/function createCityTerritoryBorders\(\)\{return territoryDefinitions\.map/);
 assert.match(client,/territoryDefinitions = soloExploreMode \? \[\] : navigationTerritories\(cityId\)/);
 assert.match(server,/function updateTerritories\(now: number\)[\s\S]*?player\.airAssaultId \|\| player\.soloExploreMode \|\| player\.portalTransit\) continue/);
 assert.match(server,/player\.soloExploreMode\)\{[\s\S]*?!soloExploreMessages\.has\(message.type\)/);
 const allowed=server.match(/const soloExploreMessages=new Set\(\[([^\]]+)\]\)/)![1];
 for(const action of ['fire','lock','missionAccept','eventJoin','skyDuelQueue','intercityRouteStart'])assert.ok(!allowed.includes(`'${action}'`));
});


test('locked Dallas reuses the Hub dialog; explore keeps missions locked and back selects Training City', () => {
  let explore: () => void = () => {}, goBack: () => void = () => {};
  let journeys = 0, selected = -1, focused = false;
  const trigger = {};
  const context = {
    cityJourneyMode: 'missions', cityJourneyLaunching: true, cityJourneyTransitionUntil: 999,
    dallasUnlocked: () => false, recordProductIntent() {},
    document: { activeElement: trigger, body: trigger }, HTMLElement: Object,
    hubInfoDialog: { openDallasLocked(origin: unknown, primary: () => void, back: () => void) {
      assert.equal(origin, trigger); explore = primary; goBack = back;
    } },
    showMissionJourney() { journeys++; },
    cityJourneyEntries: [{id:'dallas'}, {id:'milwaukee'}], cityJourneyIndex: 1,
    setCityJourneyIndex(index: number) { selected = index; },
    cityJourneyViews: [{card:{focus() {}}}, {card:{focus() { focused = true; }}}],
  };
  runInNewContext(`${code}; chooseCity({id:'dallas',status:'available'});`, context);
  assert.equal(journeys, 0);
  assert.equal(context.cityJourneyLaunching, false);
  explore(); assert.equal(journeys, 1);
  assert.equal(context.dallasUnlocked(), false);
  goBack(); assert.equal(selected, 1); assert.equal(focused, true);
  assert.equal(context.cityJourneyTransitionUntil, 0);
});
