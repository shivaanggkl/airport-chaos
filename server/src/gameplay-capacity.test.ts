import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import ts from 'typescript';
import { realtimeClose } from '../../shared/realtime-connection.mjs';
import { activePlayerLimit, GameplayCapacity } from './gameplay-capacity.js';

test('a server refusal stops reconnect even when the public close loses its code', () => {
  const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const source = ts.createSourceFile('main.ts', main, ts.ScriptTarget.ES2022);
  const handler = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'bindSocketEvents');
  assert.ok(handler);
  const script = new Script(ts.transpileModule(handler.getText(source).replaceAll('import.meta.env.DEV', 'false'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText + '\nbindSocketEvents(socket)');
  function receive(code: number, notice?: object) {
    const calls: (string | number)[] = [];
    const noop = () => {};
    const ui = { reset: noop, clear: noop, update: noop };
    const socket = Object.assign(new EventTarget(), { readyState: 1, close: noop });
    script.runInNewContext({
      socket, realtimeClose, WebSocket: { OPEN: 1 }, window: { setTimeout: noop, clearTimeout: noop },
      REALTIME_WELCOME_TIMEOUT_MS: 10000, protocolBlocked: false, realtimeStopped: false, realtimePaused: false,
      identityTransitionInProgress: false, protocolReady: false, stabilityQaMode: false,
      flightExitPending: false, tutorialExitPending: false, skyDuelUi: null, journeyPauseSupported: false,
      missionStartCountdownPending: false, missionStartCountdownStartedAt: null, missionFocus: false,
      clearHeldActions: noop, mobileInput: ui, clearCombatTarget: noop, clearProjectileVisuals: noop,
      worldPreparationAbort: null, clearCombatThreats: noop, cityHumanRoster: ui, applyMissionFocus: noop,
      humanRadarTracks: ui, gameplayInfoCard: ui, playersPanel: ui, cityTerritoriesPanel: ui,
      cityTerritoryEntries: noop, remotePlayers: new Map(), setConnectionWarning: noop,
      waitForCapacity: (ms: number) => calls.push(ms), scheduleRealtimeReconnect: () => calls.push('reconnect'),
    });
    // Deliver both events before the gameplay message queue gets a microtask.
    if (notice) socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(notice) }));
    socket.dispatchEvent(Object.assign(new Event('close'), { code }));
    return calls;
  }
  const full = { type: 'serverFull', code: 'SERVER_FULL', retryAfterMs: 5000 };
  assert.deepEqual(receive(1005, full), [5000]);
  assert.deepEqual(receive(4013, full), [5000]);
  assert.deepEqual(receive(4013), [5000]);
  assert.deepEqual(receive(1005, { ...full, retryAfterMs: 10 }), [5000]);
  assert.deepEqual(receive(1006, { ...full, retryAfterMs: 12000 }), [12000]);
  assert.deepEqual(receive(1005, { ...full, code: 'UNRELATED' }), ['reconnect']);
  assert.deepEqual(receive(1005), ['reconnect']);
  assert.deepEqual(receive(1006), ['reconnect']);
});

test('capacity uses only a positive, safe server configuration', () => {
  assert.equal(activePlayerLimit('6'), 6);
  assert.equal(activePlayerLimit('12'), 12);
  for (const invalid of ['', ' ', '-1', '0', '1.5', '6x', '1e2', 'Infinity', '9007199254740992'])
    assert.throws(() => activePlayerLimit(invalid), /AIRPORT_CHAOS_MAX_ACTIVE_PLAYERS/);
});

test('reservations expire after 30 seconds, including retries and native tickets', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const capacity = new GameplayCapacity(1);
  const launch = capacity.reserve('one', 'tab');
  assert.ok(launch);
  t.mock.timers.tick(29_999);
  assert.equal(capacity.reservationStart('one', 'tab'), Date.now() - 29_999);
  assert.equal(capacity.reservationStart('one', 'other'), undefined);
  assert.equal(capacity.reserve('one', 'tab'), launch);
  assert.equal(capacity.reserve('one', 'tab', true), launch);
  assert.equal(capacity.connect('two', {}), false);
  t.mock.timers.tick(1);
  assert.equal(capacity.reservationStart('one', 'tab'), undefined);
  assert.equal(capacity.connect('two', {}), true);
  assert.deepEqual(capacity.diagnostics(), { active: 1, reservations: 0, reconnectHolds: 0, rejectedLaunches: 1 });
});

test('stale tabs, closes and timers cannot release a newer flight', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const capacity = new GameplayCapacity(1);
  const first = {}, next = {};
  capacity.reserve('one', 'old');
  capacity.reserve('one', 'new');
  capacity.cancel('one', 'old');
  assert.equal(capacity.available('two'), false);
  assert.ok(capacity.connect('one', first, 'new'));
  capacity.disconnect('one', first, 15_000);
  t.mock.timers.tick(14_999);
  assert.equal(capacity.available('two'), false);
  assert.ok(capacity.connect('one', next, 'new'));
  capacity.disconnect('one', first);
  capacity.exit('one', 'new');
  t.mock.timers.tick(30_000);
  assert.equal(capacity.owns('one', next), true);
  capacity.disconnect('one', next, 15_000);
  t.mock.timers.tick(15_000);
  assert.ok(capacity.connect('two', {}));
  assert.equal(capacity.connect('one', first), false);
  capacity.revoke('two');
  assert.equal(capacity.available('one'), true);
});

test('cancelled launches preserve only the original remaining competitive grace', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const capacity = new GameplayCapacity(1), socket = {};
  capacity.connect('one', socket, 'old');
  capacity.disconnect('one', socket, 30_000);
  t.mock.timers.tick(20_000);
  capacity.reserve('one', 'new');
  capacity.cancel('one', 'new');
  assert.equal(capacity.diagnostics().reconnectHolds, 1);
  t.mock.timers.tick(9_999);
  assert.equal(capacity.available('two'), false);
  t.mock.timers.tick(1);
  assert.ok(capacity.connect('two', socket, 'current'));
  capacity.disconnect('two', socket, 15_000);
  capacity.exit('two', 'current');
  assert.deepEqual(capacity.diagnostics(), { active: 0, reservations: 0, reconnectHolds: 0, rejectedLaunches: 1 });
});

test('a tab handing over its seat cannot invalidate an approved replacement launch', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const capacity = new GameplayCapacity(1), original = {};
  assert.ok(capacity.connect('one', original, 'old'));
  capacity.reserve('one', 'replacement');
  assert.equal(capacity.diagnostics().active, 1);
  assert.equal(capacity.diagnostics().reservations, 0);
  capacity.disconnect('one', original);
  assert.equal(capacity.diagnostics().reservations, 1);
  assert.equal(capacity.connect('other', {}), false);
  t.mock.timers.tick(29_999);
  assert.ok(capacity.connect('one', {}, 'replacement'));
  t.mock.timers.tick(1);
  assert.equal(capacity.diagnostics().active, 1);
});
