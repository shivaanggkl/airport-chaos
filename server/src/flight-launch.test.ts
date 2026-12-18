import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { journeyCategorySlot, journeyCategorySlots } from '../../shared/journey-categories.mjs';
import { journeyDallasCoinHunt01, journeyDallasSharpshooter01, journeyDallas19, journeyDallas23 } from '../../shared/journey-mission.mjs';
import { cruiseThrottleStops } from '../../shared/flight-control-rules.mjs';
import { mobileThrottleSelection, mobileThrottleStops } from '../../shared/mobile-input-rules.mjs';
import {
  FLIGHT_LAUNCH_DURATION_MS,
  FLIGHT_LAUNCH_HUD_FADE_MS,
  FLIGHT_LAUNCH_MIN_SKIP_MS,
  FLIGHT_LAUNCH_SWEEP_MS,
  flightLaunchProgress,
} from '../../shared/flight-launch-rules.mjs';

test('flight launch timing preserves sweep, protected skip window, HUD fade, and handoff', () => {
  assert.equal(FLIGHT_LAUNCH_DURATION_MS, 2_800);
  assert.equal(FLIGHT_LAUNCH_SWEEP_MS, 1_500);
  assert.equal(FLIGHT_LAUNCH_HUD_FADE_MS, 500);
  assert.equal(FLIGHT_LAUNCH_MIN_SKIP_MS, 500);
  assert.deepEqual(flightLaunchProgress(0), { canSkip: false, sweep: 0, handoff: 0, hudOpacity: 0, complete: false });
  assert.equal(flightLaunchProgress(499).canSkip, false);
  assert.equal(flightLaunchProgress(500).canSkip, true);
  assert.equal(flightLaunchProgress(1_500).sweep, 1);
  assert.equal(flightLaunchProgress(2_299).hudOpacity, 0);
  assert.ok(flightLaunchProgress(2_550).hudOpacity > 0);
  assert.equal(flightLaunchProgress(2_800).hudOpacity, 1);
  assert.equal(flightLaunchProgress(2_800).complete, true);
});

test('normal launch is client-presentational, aircraft-sized, input-gated, and excluded from training', () => {
  const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../../client/src/style.css', import.meta.url), 'utf8');
  assert.match(main, /!trainingRequested && !message\.tutorialMode/);
  assert.match(main, /cameraFrameSize/);
  assert.match(main, /defaultChaseDistance/);
  assert.match(main, /launchCinematicBlocksInput\(\)/);
  assert.match(main, /clearHeldActions\(\);[\s\S]*mobileInput\.reset\(\)/);
  assert.match(main, /registerUiBackLayer\(\{[\s\S]*flight-launch-cinematic/);
  assert.doesNotMatch(main, /airplane\.position\.(?:lerp|add).*launch/i);
  assert.match(css, /launch-cinematic-active/);
  assert.match(css, /--launch-hud-opacity/);
});

test('only the skip button can dismiss a mission intro early', () => {
  const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const listeners = [
    main.slice(main.indexOf("missionIntroSkip.addEventListener('click'"), main.indexOf('flightGameRoot.append(missionIntroSkip)')),
    main.slice(main.indexOf('function skipNonMissionLaunch('), main.indexOf('function requestFlightLaunchSkip(')),
    main.slice(main.indexOf("registerUiBackLayer({\n  id: 'flight-launch-cinematic'"), main.indexOf("registerUiBackLayer({\n  id: 'gameplay-perfect-landing-cinematic'")),
    main.slice(main.indexOf("renderer.domElement.addEventListener('pointerdown'"), main.indexOf("renderer.domElement.addEventListener('pointermove'")),
  ].join('\n');
  const canvas = new EventTarget(), button = new EventTarget();
  let skips = 0, arrivals = 0, back: () => void;
  const context = {
    journeyMode: true, flightLaunchState: 'active', renderer: { domElement: canvas }, missionIntroSkip: button,
    uiBackPriority: { blockingModal: 500 }, registerUiBackLayer: (layer: { close: () => void }) => { back = layer.close; },
    requestFlightLaunchSkip: () => skips++, completeFlightLaunchCinematic: () => {},
    transportView: { arrivalActive: false, skipArrival: () => arrivals++ },
  };
  runInNewContext(ts.transpileModule(listeners, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
  const tap = () => canvas.dispatchEvent(new Event('pointerdown', { cancelable: true }));
  assert.equal(tap(), false);
  back!();
  assert.equal(skips, 0);
  button.dispatchEvent(new Event('click'));
  assert.equal(skips, 1);
  context.transportView.arrivalActive = true;
  tap();
  assert.equal(arrivals, 0);
  button.dispatchEvent(new Event('click'));
  assert.equal(arrivals, 1);
  context.transportView.arrivalActive = false;
  context.journeyMode = false;
  tap();
  back!();
  assert.equal(skips, 3);
});

test('mission preview and countdown cannot simulate flight or report a preflight crash', () => {
  const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const server = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
  assert.match(main, /const journeyPreflightActive = \(\): boolean => journeyMode &&[\s\S]*missionStartCountdownStartedAt !== null/);
  assert.match(main, /function endRun\([\s\S]*?if \(journeyPreflightActive\(\)\) return/);
  assert.match(main, /if \(!crashed && runStarted && !aircraftVictory\?\.pending && !monsterView\?\.timeoutCinematicActive && !visualQaInspectionActive && !screenplayFlightPaused && !journeyPreflightActive\(\)/);
  assert.match(server, /if \(message\.type === 'journeyCrash'\) \{[\s\S]*?if \(player\.hasRespawnTransform\) failPlayerJourney\(playerId, 'CRASHED'\)/);
});

test('welcome aircraft selection does not respawn and fail a fresh Journey attempt', () => {
  const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const welcome = main.slice(main.indexOf("if (message.type === 'welcome')"), main.indexOf('} else if (!protocolReady'));
  assert.match(welcome, /applyServerProfile\(message\.profile, undefined, message\.selectionRevision, undefined, undefined, false, true\)/);
});

test('reconnecting during a transport intro keeps its start countdown pending', () => {
  const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const welcome = main.slice(main.indexOf("if (message.type === 'welcome')"), main.indexOf('} else if (!protocolReady'));
  const close = main.slice(main.indexOf("boundSocket.addEventListener('close'"), main.indexOf("boundSocket.addEventListener('error'"));
  assert.match(close, /const waitingForTransport = missionStartCountdownWaitingForTransport;\s*cancelMissionStartCountdown\(\);\s*missionStartCountdownPending = true;\s*missionStartCountdownWaitingForTransport = waitingForTransport/);
  assert.match(welcome, /message\.resumeFlight && !\(journeyAttempt\?\.status === 'APPROACH' && missionStartCountdownPending\)/);
  assert.match(main, /await arrival;[\s\S]*?missionStartCountdownWaitingForTransport=false;beginMissionStartCountdown\(\)/);
});

test('a terminal result stops an active intro before it can hand off to flight', () => {
  const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const transport = readFileSync(new URL('../../client/src/giant-incoming.ts', import.meta.url), 'utf8');
  assert.match(main, /function abortFlightLaunchCinematic\(\)[\s\S]*?flightLaunchState = 'disabled';[\s\S]*?clearFlightLaunchPresentation\(\)/);
  assert.match(main, /if \(message\.attempt\.status === 'COMPLETED' \|\| message\.attempt\.status === 'FAILED' \|\| message\.attempt\.status === 'ABANDONED'\) \{\s*cancelMissionStartCountdown\(\);\s*abortFlightLaunchCinematic\(\)/);
  assert.match(transport, /finish\(kind: 'defeat' \| 'timeout'\)[\s\S]*?this\.arrival\?\.dispose\(\);this\.arrival=undefined;this\.arrivalResolve\?\.\(\)/);
});

test('GO synchronizes Cruise across desktop and touch only on fresh rings, shooting and Coin Hunts', () => {
  const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const from = main.indexOf('function updateMissionStartCountdown()');
  const code = ts.transpileModule(main.slice(from, main.indexOf('\n}', from) + 2),
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const noop = () => {};
  for (const slot of journeyCategorySlots) for (const status of ['APPROACH', 'RACING']) {
    let touch: number | undefined;
    const context = {
      journeyCategorySlot, journeyDallasCoinHunt01, journeyDallasSharpshooter01, journeyDallas19, journeyDallas23,
      cityDisplayNames: { dallas: 'Sky Plains' }, cruiseThrottleStops, throttle: .25, runStarted: false,
      mobileInput: { setThrottleState: (value: number) => { touch = mobileThrottleSelection(value); } },
      journeyAttempt: {missionId: slot.missionId, status}, journeyPaused: false, missionStartCountdownStartedAt: 0,
      performance: { now: () => 3000 }, MISSION_START_COUNTDOWN_MS: 3000, missionStartCountdownNumber: {},
      missionStartCountdownElement: { setAttribute: noop, classList: { add: noop } }, audioManager: {playCountdown: noop},
      connectionReady: () => true, socket: { send: noop }, sendLocalState: noop, updateJourneyHud: noop,
      window: { setTimeout: noop }, missionStartCountdownGoTimeout: undefined,
    };
    runInNewContext(code + '\nupdateMissionStartCountdown()', context);
    const cruise = status === 'APPROACH' && (slot.kind === 'bonus' ||
      ['golden-rings', 'shooting-targets'].includes(slot.categoryId));
    assert.equal(context.runStarted, true);
    assert.equal(context.throttle, cruise ? cruiseThrottleStops[2] : .25, slot.title);
    assert.equal(touch, cruise ? mobileThrottleStops[2] : undefined, slot.title);
  }
});

test('Journey timers wait for GO after the mission start countdown', () => {
  const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const server = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
  const countdown = main.slice(main.indexOf('function updateMissionStartCountdown()'), main.indexOf('function beginFlightLaunchCinematic()'));
  assert.match(countdown, /if \(remaining > 0\) \{[\s\S]*?return;[\s\S]*?missionStartCountdownStartedAt = null/);
  assert.match(countdown, /runStarted = true;[\s\S]*?type: 'journeyCountdownComplete', attemptId: journeyAttempt\.attemptId[\s\S]*?sendLocalState\(\)/);
  assert.match(server, /message\.type === 'journeyCountdownComplete'[\s\S]*?message\.attemptId === id && \(attempt\?\.status === 'APPROACH' \|\| attempt\?\.status === 'RACING'\)[\s\S]*?journeyCountdownComplete\.add\(id!\)/);
  assert.match(server, /attempt\?\.missionId===journeyDallas07\.id[\s\S]*?attempt\?\.missionId===journeyDallas12\.id\) && attempt\.status==='APPROACH' && transportReady\.has\(attemptId\) && journeyCountdownComplete\.has\(attemptId\)/);
  assert.match(server, /if \(\(\(attempt\?\.missionId===journeyDallas19\.id\|\|attempt\?\.missionId===journeyDallas25\.id[^\n]+journeyDallas20\.id\) && attempt\.status === 'APPROACH' && journeyCountdownComplete\.has\(attemptId\)/);
  assert.match(server, /journeyCountdownComplete\.add\(id!\);[\s\S]*?startRookieRush\(player\.pilotId, id!, now\)[\s\S]*?startTimedGateClock\(player\.pilotId, id!, now\)/);
  assert.match(server, /active && journeyCountdownComplete\.has\(journeyAttemptId\) && \(active\.missionId === journeyDallas01\.id/);
});


test('mission startup conceals the placeholder world until the authoritative intro is ready', () => {
  const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../../client/src/style.css', import.meta.url), 'utf8');
  assert.match(main, /classList.toggle\('journey-flight', journeyMode\)/);
  assert.match(css, /#game-root\.journey-flight\.launch-cinematic-pending > \*\s*\{\s*visibility: hidden/);
  assert.match(css, /content: 'PREPARING MISSION…'/);
  assert.match(main, /function beginFlightLaunchCinematic\(\)[\s\S]*?classList.remove\('launch-cinematic-pending'\)/);
  assert.match(main, /message.type === 'journeyUnavailable'\) \{\s*cancelPendingFlightLaunch\(\)/);
  assert.match(main, /function blockProtocolConnection\(\): void \{\s*stopRejectedConnection\(realtimeClose.version\)/);
  assert.match(main, /function stopRejectedConnection[\s\S]*?protocolBlocked = true;[\s\S]*?cancelPendingFlightLaunch\(\)/);
  assert.match(main, /label: 'REFRESH GAME', run: \(\) => location.reload\(\)/);
  assert.doesNotMatch(main, /restart server|reload\/restart server/i);
});


test('intro HUD reveal excludes inactive hit, damage and crash feedback', () => {
  const css = readFileSync(new URL('../../client/src/style.css', import.meta.url), 'utf8');
  const reveal = css.split('\n').find(line => line.startsWith('#game-root.launch-cinematic-active >'));
  assert.ok(reveal);
  for (const selector of ['#hit-marker', '#damage-flash', '.transport-crash-flash'])
    assert.ok(reveal.includes(`:not(${selector})`), `${selector} must retain its own visibility`);
});
