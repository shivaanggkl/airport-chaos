import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const manager = read('client/src/audio-manager.ts');
const main = read('client/src/main.ts');
const bootstrap = read('client/src/bootstrap.ts');
const menu = read('client/src/pilot-menu.ts');
const styles = read('client/src/style.css');

test('one AudioManager owns Web Audio categories, lifecycle, and a single hub music stream', () => {
  assert.match(manager, /type AudioCategory = 'music' \| 'ui' \| 'engine' \| 'weapons' \| 'impacts' \| 'narration'/);
  assert.match(manager, /private hubMusic\?: HubMusicStream/);
  assert.match(manager, /if \(!this\.hubMusic\) \{[\s\S]*new HubMusicStream/);
  assert.match(manager, /document\.addEventListener\('visibilitychange'/);
  assert.match(manager, /void context\.suspend\(\)/);
  assert.doesNotMatch(main, /new AudioContext\(/);
  assert.match(main, /audioManager\.updateEngine/);
});

test('iOS foreground recovery coalesces lifecycle signals and rebuilds stale continuous sources', () => {
  const sceneDelegate = read('ios/App/App/SceneDelegate.swift');
  assert.match(manager, /type ExtendedAudioContextState = AudioContextState \| 'interrupted'/);
  assert.match(manager, /const FOREGROUND_RESUME_DELAYS_MS = \[0, 90, 220\] as const/);
  assert.match(manager, /window\.addEventListener\('airport-chaos-native-app-state'/);
  assert.match(manager, /if \(this\.lifecycleResume \|\| this\.lifecycleRecoveryTimer !== null\) return/);
  assert.match(manager, /await Promise\.race\(\[context\.resume\(\)/);
  assert.match(manager, /if \(this\.contextState\(context\) === 'running'\) return true/);
  assert.match(manager, /context = this\.rebuildContext\(/);
  assert.match(manager, /void previous\.close\(\)/);
  assert.match(manager, /this\.restoreLogicalAudioState\(\)/);
  assert.match(manager, /if \(this\.playlistMusicDesired\) this\.startPlaylistMusic\(\)/);
  assert.match(manager, /this\.enginePresentation[\s\S]*this\.applyEnginePresentation/);
  assert.match(sceneDelegate, /sceneDidBecomeActive[\s\S]*emitAudioLifecycle\("active"\)/);
  assert.match(sceneDelegate, /sceneDidEnterBackground[\s\S]*emitAudioLifecycle\("background"\)/);
  assert.match(sceneDelegate, /webView\.url != nil,[\s\S]*!webView\.isLoading/);
  assert.match(sceneDelegate, /triggerJSEvent\([\s\S]*airport-chaos-native-app-state/);
});

test('local Free Fly and networked missions share the same registered gunfire cue', () => {
  assert.match(main, /function playFireSound\(\): void \{\s*audioManager\.playRegisteredEvent\('01'\);\s*\}/);
  const fire = main.slice(main.indexOf('function sendFireIntent()'), main.indexOf('function sendRespawn()'));
  assert.match(fire, /if \(soloExploreMode\) \{[\s\S]*?playFireSound\(\);\s*return true;\s*\}/);
  assert.equal(fire.match(/playFireSound\(\);/g)?.length, 2);
  assert.match(main, /function updateEngineAudio\(\): void \{[\s\S]*currentSpeed \/ currentAircraft\.maxSpeed/);
  assert.match(main, /audioManager\.updateEngine\([\s\S]*profile\.base \+ engineAmount \* profile\.range/);
});

test('launching or retrying gameplay never resets or toggles the shared playlist by mode', () => {
  assert.match(bootstrap, /audioManager\.setMenuMusicDesired\(true\)/);
  assert.match(bootstrap, /function showHome[\s\S]*audioManager\.setMenuMusicDesired\(true\)/);
  assert.match(bootstrap, /function showSelector[\s\S]*audioManager\.setMenuMusicDesired\(true\)/);
  const enterCity = bootstrap.slice(bootstrap.indexOf('async function enterCity('), bootstrap.indexOf("await import('./main')"));
  assert.match(enterCity, /entryState = 'FLIGHT'[\s\S]*audioManager\.setPlaylistInGameplay\(true\)/);
  assert.doesNotMatch(enterCity, /setPlaylistMusicDesired|setMenuMusicDesired/);
  assert.doesNotMatch(main, /setPlaylistMusicDesired|setMenuMusicDesired/);
  assert.match(manager, /private playlistMusicDesired = true/);
  assert.match(manager, /if \(this\.playlistMusicDesired === desired\) return/);
  assert.match(manager, /exponentialRampToValueAtTime\(desired \? 1 : 0\.0001/);
});

test('FLY confirmation is layered, music-ducked, and guarded against stacking', () => {
  assert.match(manager, /if \(now < this\.confirmActiveUntil\) return/);
  assert.match(manager, /linearRampToValueAtTime\(0\.72, now \+ 0\.055\)/);
  assert.match(manager, /linearRampToValueAtTime\(1, now \+ 1\.05\)/);
  assert.match(manager, /scheduleConfirmMechanicalLock\(now\)/);
  assert.match(manager, /scheduleConfirmPowerRise\(now \+ 0\.105\)/);
  assert.match(manager, /scheduleConfirmHeroicSting\(now \+ 0\.54\)/);
});

test('back and presentation engine retain their synthesis paths', () => {
  assert.match(manager, /playBack\(\)[\s\S]*playPitchDrop\('ui', 185, 88, 0\.11, 0\.085/);
  assert.match(main, /audioManager\.updateEngine/);
});

test('hub playlist uses 75 percent of the prior gain on the shared music bus', () => {
  assert.match(manager, /registeredGain\('29A', key as ProductionAudioAssetId, \.55\) \* \.75/);
  assert.match(manager, /new HubMusicStream\(context, this\.musicMix, audioAssets\[key\]!, gain\)/);
  assert.match(manager, /this\.musicMix\.connect\(this\.categoryGains\.get\('music'\)!\)/);
});

test('canonical final cue family covers hit, reward, and purchase without retrigger spam', () => {
  assert.match(manager, /playEnemyHit\(\): void \{\s* this\.playRegisteredEvent\('02'\)/);
  assert.match(manager, /playReward\(\)[\s\S]*scheduleRewardRise\(now\)/);
  assert.match(manager, /playPurchaseSuccess\(\)[\s\S]*schedulePurchaseFinish/);
  assert.doesNotMatch(main, /function playHitSound/);
  assert.match(main, /audioManager\.playRegisteredEvent\('12', positionedCue\(position\)\)/);
  assert.match(main, /audioManager\.playRegisteredEvent\('04', positionedCue\(destructionPosition\)\)/);
});

test('shared UI delegation and authoritative kill-confirm routing are present', () => {
  assert.match(manager, /document\.addEventListener\('click'/);
  assert.match(manager, /\bback\|close\|cancel\|return\b/);
  assert.match(manager, /target\.closest\('\[data-audio-manual\]'\)/);
  assert.doesNotMatch(main, /if \(!aircraftVictoryDestruction\) audioManager\.playEffect\('confirm'/);
});

test('temporary development audio presentation and trim plumbing are completely removed', () => {
  const removedTokens = [
    ['VITE', 'AUDIO', 'QA'].join('_'),
    ['audio', 'test'].join('-'),
    ['install', 'Dev', 'Panel'].join(''),
    ['dev', 'Music', 'Trim'].join(''),
    ['dev', 'Sfx', 'Trim'].join(''),
  ];
  for (const token of removedTokens) {
    assert.equal(manager.includes(token), false);
    assert.equal(styles.includes(token), false);
  }
});

test('settings expose music and preserve established engine combat and UI controls', () => {
  assert.match(menu, /\['master', 'music', 'engine', 'combat', 'ui'\]/);
  assert.match(bootstrap, /audioManager\.setLevel\(category, value\)/);
});
