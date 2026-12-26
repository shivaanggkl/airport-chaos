import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const html = readFileSync(new URL('../../client/index.html', import.meta.url), 'utf8');
const bootstrap = readFileSync(new URL('../../client/src/bootstrap.ts', import.meta.url), 'utf8');
const missionJourney = readFileSync(new URL('../../client/src/mission-journey.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../../client/src/style.css', import.meta.url), 'utf8');

test('City Journey uses live cards and the existing city registry', () => {
  assert.match(html, /id="city-selector"[\s\S]*data-city-journey-track[\s\S]*data-city-previous[\s\S]*data-city-next/);
  assert.doesNotMatch(html, /data-city-journey-dots/);
  assert.match(html, /id="city-help"[\s\S]*id="city-help-dialog"/);
  assert.match(css, /\.city-selector\s*\{[^}]*background: var\(--menu-background\)/);
  assert.match(bootstrap, /\.\.\.cities\.map\(\(city, index\) =>/);
  assert.match(bootstrap, /numberedMissionCount = journeyCategorySlots\.filter\(slot => slot\.missionNumber !== null\)\.length/);
  assert.ok(bootstrap.includes('${numberedMissionCount} MISSIONS'));
  assert.ok(bootstrap.includes('${numberedMissionCount} missions and ${bonusRoundCount} bonus rounds'));
  assert.match(bootstrap, /detail: 'COMING SOON', status: 'CITY LOCKED', cta: 'LOCKED', disabled: true/);
  assert.match(bootstrap, /view\.cta\.disabled = unlocking \|\| state\.disabled === true/);
});

test('Direct homepage modes keep separate mission and multiplayer routes', () => {
  assert.match(html, /data-home-modes/);
  assert.doesNotMatch(html, /data-home-free-fly|multiplayer-card\.jpg/);
  assert.match(bootstrap, /type CityJourneyMode = 'missions' \| 'free-fly' \| 'multiplayer'/);
  assert.match(bootstrap, /requestHubFly\('missions'\)[\s\S]*showSelector\('', \{ mode: 'multiplayer', preferDallas: true \}\)/);
  assert.match(bootstrap, /if \(cityJourneyMode === 'free-fly'\) \{\s*abandonPendingJourneyLaunch\(\);\s*showTimeSelection\(city\);\s*return;/);
  assert.match(bootstrap, /if \(city\.id === 'dallas'\) \{\s*if \(cityJourneyMode === 'missions' && !dallasUnlocked\(\)\) \{[\s\S]*?openDallasLocked\([\s\S]*?return;\s*\}\s*showMissionJourney\(true, true, city\);\s*return;/);
  assert.match(bootstrap, /if \(state\.training\) void startTrainingFromHub\(\)/);
  assert.match(bootstrap, /cityJourneyMode === 'missions' \? 'VIEW MISSIONS' : 'CONTINUE'/);
  assert.doesNotMatch(missionJourney, /data-mission-free|FREE FLY DALLAS/);
});

test('Free Fly advertises only supported city features and keeps time selection', () => {
  assert.match(bootstrap, /capabilities\?\.competitiveEnabled \? 'MULTIPLAYER FREE FLY' : 'PRACTICE FREE FLY'/);
  assert.match(bootstrap, /!capabilities\?\.competitiveEnabled && !capabilities\?\.practiceMode/);
  assert.match(bootstrap, /cityJourneyMode !== 'missions' \|\| entry\.id !== 'dallas' \|\| dallasUnlocked\(\)/);
  assert.match(bootstrap, /for \(const \[index, preset\] of city\.timePresets\.entries\(\)\)/);
  assert.match(bootstrap, /void enterCity\(city, preset/);
  assert.match(bootstrap, /citySelectTitle\.textContent = 'CHOOSE TIME'/);
  assert.match(bootstrap, /cityHelpCopy\.textContent = cityJourneyMode === 'missions'/);
});

test('carousel prevents swipe activation and restores selection', () => {
  assert.match(bootstrap, /cityJourneyClickBlockedUntil = performance\.now\(\) \+ 350/);
  assert.match(bootstrap, /cityJourneyLaunching \|\| pendingDallasUnlock && cityJourneyMode === 'missions' \|\| performance\.now\(\) < cityJourneyClickBlockedUntil/);
  assert.match(bootstrap, /setCityJourneyIndex\(cityJourneyIndex \+ direction\)/);
  assert.match(bootstrap, /localStorage\.getItem\(CITY_JOURNEY_SELECTION_KEY\)/);
  assert.match(bootstrap, /cityJourneyPrevious\.disabled = pendingDallasUnlock && cityJourneyMode === 'missions' \|\| cityJourneyIndex === 0/);
  assert.match(bootstrap, /cityJourneyNext\.disabled = pendingDallasUnlock && cityJourneyMode === 'missions' \|\| cityJourneyIndex === cityJourneyEntries\.length - 1/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.city-journey-card \{ transition: none; \}/);
  assert.match(css, /\(any-pointer: coarse\) and \(orientation: landscape\) and \(max-height: 520px\)/);
});

test('short touch landscape keeps Pilot Menu header fixed with independent navigation and content scrolling', () => {
  assert.match(css, /\(any-pointer:coarse\) and \(orientation:landscape\) and \(max-height:520px\)\{[\s\S]*\.pilot-menu-card\{[^}]*grid-template:[^}]*108px minmax\(0,1fr\);[^}]*height:100%;[^}]*max-height:100%;/);
  assert.match(css, /\.pilot-menu-navigation\{[^}]*overflow-y:auto;[^}]*overscroll-behavior:contain/);
  assert.match(css, /\.pilot-menu-content\{[^}]*min-width:0;[^}]*overflow-x:hidden/);
  assert.match(css, /\.pilot-profile-identity\{[^}]*padding:10px/);
});

test('WKWebView and short landscape overlays use an explicit compact type scale', () => {
  assert.match(css, /html\s*\{[^}]*-webkit-text-size-adjust:\s*100%;[^}]*text-size-adjust:\s*100%;/);
  assert.match(css, /@media \(max-width: 950px\) and \(orientation: landscape\),\s*\(any-pointer: coarse\) and \(orientation: landscape\) and \(max-height: 520px\) \{[\s\S]*--font-body-size:\s*14px;[\s\S]*--font-meta-size:\s*12px;[\s\S]*\.pilot-progress-card \.pilot-progress-value\s*\{[^}]*font-size:\s*clamp\(18px, 2\.2vw, 22px\);/);
});

test('short landscape restores two-column progress and Garage presentation', () => {
  assert.match(css, /@media \(max-width: 950px\) and \(orientation: landscape\),\s*\(any-pointer: coarse\) and \(orientation: landscape\) and \(max-height: 520px\) \{[\s\S]*\.pilot-progress-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(css, /\.garage-layout\s*\{[^}]*grid-template-columns:\s*minmax\(0,\.48fr\) minmax\(270px,\.52fr\);/);
  assert.match(css, /\.garage-preview,[\s\S]*\.garage-preview canvas\s*\{[^}]*height:\s*100%;/);
});

test('canceling completed training leaves Dallas available to launch', () => {
  const activate=bootstrap.slice(bootstrap.indexOf('function activateCityJourneyCard('),bootstrap.indexOf('function cityJourneyFullCardSrc('));
  const training=bootstrap.slice(bootstrap.indexOf('async function startTrainingFromHub('),bootstrap.indexOf('async function enterCity('));
  const code=ts.transpileModule((activate+training).replaceAll('import.meta.env.DEV','false'),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  let promptCount=0, dallasLaunches=0;
  const context={cityJourneyLaunching:false,pendingDallasUnlock:false,cityJourneyMode:'missions',cityJourneyClickBlockedUntil:0,
    cityJourneyIndex:0,cityJourneyEntries:[{id:'milwaukee'},{id:'dallas'}],authoritativeHomeProfile:{tutorial:{completedAt:1}},
    performance:{now:()=>1000},HTMLElement:class {},document:{activeElement:null,body:{}},hapticsManager:{emit:()=>{}},audioManager:{playUiClick:()=>{}},
    cityJourneyState:(entry:{id:string})=>({city:entry,training:entry.id==='milwaukee'}),
    hubInfoDialog:{openTrainingReplay:()=>{promptCount++;}},chooseCity:()=>{dallasLaunches++;}};
  runInNewContext(code+"\nactivateCityJourneyCard(0);",context);
  assert.equal(promptCount,1);
  assert.equal(context.cityJourneyLaunching,false,'confirmation alone must not latch a launch');
  // Dismissing the dialog invokes no replay action. Select Dallas next.
  context.cityJourneyIndex=1;
  runInNewContext(code+"\nactivateCityJourneyCard(1);",context);
  assert.equal(dallasLaunches,1,'Dallas accepts the next click after cancellation');
  assert.equal(context.cityJourneyLaunching,true,'the actual launch still prevents duplicate clicks');
});
