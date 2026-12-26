import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import ts from 'typescript';

const source = readFileSync('client/src/main.ts', 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
const functions = ['journeyAdRecoveryPending', 'continueJourneyWithAd'].map(name =>
  ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name)!.getText(ast)).join('\n');
const code = ts.transpileModule(functions, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
function fixture(lostResponses: number, onGround = false) {
  const button = { disabled: false }, notice = { textContent: '' };
  const hidden = new Set<string>();
  const pose = { onGround, position: { x: 10, y: 900, z: 20 }, rotation: { x: 0, y: 1, z: 0 }, velocity: onGround ? {x:0,y:0,z:0} : { x: 40, y: 0, z: 30 } };
  const requests: string[] = [];
  let applied = 0;
  const context = createContext({
    journeyAttempt: { attemptId: 'mission', finishedAt: 100, status: 'FAILED', canContinueAfterAd: true },
    pendingJourneyAd: { attemptId: 'mission', failureKey: 'mission:100', adAttemptId: 'receipt' },
    journeyAdBusy: false, crashed: true, runStarted: false, onGround: true, localLifeState: 'destroyed',
    journeyDallasAirportHop01:{id:'journey-dallas-airport-hop-01'},
    throttle:1, takeoffRollMeters:200, mobileInput:{setThrottleState(value:number){assert.equal(value,0);}},
    heading: 0, pitch: 0, roll: 0, currentSpeed: 0, verticalSpeed: 0,
    flightPilotGuard: () => ({ current: () => true, headers: { 'X-Expected-Pilot': 'synthetic' } }),
    rewardedAdProvider: { eligible: async () => true, discard: async () => {}, load: () => { throw Error('must not replay ad'); } },
    journeyResultElement: { querySelector: (selector: string) => selector.includes('notice') ? notice : button,
      querySelectorAll: () => [button], classList: { add: (value: string) => hidden.add(value) } },
    airplane: { visible: false, position: { set() {} }, rotation: { set() {} } },
    velocity: { set() {} }, resetCrashPresentation() {}, cinematicDirector: { resetFlight() {} },
    applyLocalHull(health: number, maxHealth: number) { assert.equal(health, maxHealth); applied++; },
    updateHealthDisplay() {}, setFlightState() {}, setJourneyPaused() {}, updateCamera() {}, sendLocalState() {},
    apiUrl: (path: string) => path,
    apiFetch: async (path: string, options?: { headers: Record<string, string> }) => {
      requests.push(path);
      if (path.includes('attempt-status')) return { ok: true, json: async () => ({ attemptStatus: 'REWARDED' }) };
      assert.match(path, /journey-continue$/);
      assert.equal(options?.headers['X-Expected-Pilot'], 'synthetic');
      // The websocket reports RACING before the HTTP response reaches the app.
      context.journeyAttempt = { attemptId: 'mission', finishedAt: null, status: 'RACING', canContinueAfterAd: false };
      if (lostResponses-- > 0) throw Error('Lost response');
      return { ok: true, json: async () => ({ health: 200, maxHealth: 200, resumeFlight: pose }) };
    },
  });
  runInContext(code, context);
  return { context, button, hidden, requests, applied: () => applied };
}

test('a lost continuation response automatically recovers the same redemption without replaying the ad', async () => {
  const f = fixture(1);
  await f.context.continueJourneyWithAd();
  assert.equal(f.requests.filter(path => path.endsWith('journey-continue')).length, 2);
  assert.equal(f.context.crashed, false);
  assert.equal(f.context.airplane.visible, true);
  assert.equal(f.context.pendingJourneyAd, undefined);
  assert.equal(f.hidden.has('hidden'), true);
  assert.equal(f.applied(), 1);
});

test('repeated lost responses leave recovery retryable even after RACING arrives', async () => {
  const f = fixture(2);
  await f.context.continueJourneyWithAd();
  assert.equal(f.context.crashed, true);
  assert.equal(f.context.journeyAttempt.status, 'RACING');
  assert.equal(f.button.disabled, false);
  assert.equal(f.hidden.has('hidden'), false);
  assert.equal(f.context.pendingJourneyAd.adAttemptId, 'receipt');
  await f.context.continueJourneyWithAd();
  assert.equal(f.context.crashed, false);
  assert.equal(f.applied(), 1);
  assert.equal(f.requests.some(path => path.endsWith('journey-attempt')), false);
});

test('a pre-takeoff continuation stays on the runway after a lost response and resets both throttles', async () => {
  const f = fixture(1, true);
  await f.context.continueJourneyWithAd();
  assert.equal(f.context.onGround, true);
  assert.equal(f.context.currentSpeed, 0);
  assert.equal(f.context.takeoffRollMeters, 0);
  assert.equal(f.context.throttle, 0);
  assert.equal(f.applied(), 1);
});

test('a receipt from another mission cannot enable recovery for an active mission', async () => {
  const f = fixture(0);
  f.context.journeyAttempt = { attemptId: 'different', status: 'RACING', canContinueAfterAd: false };
  await f.context.continueJourneyWithAd();
  assert.equal(f.requests.length, 0);
  assert.equal(f.applied(), 0);
});

test('ineligible players do not request new ads, but an already verified continuation remains recoverable', async () => {
  const f = fixture(0);
  f.context.rewardedAdProvider.eligible = async () => false;
  const receipt = f.context.pendingJourneyAd;
  f.context.pendingJourneyAd = undefined;
  await f.context.continueJourneyWithAd();
  assert.equal(f.requests.length, 0);
  assert.equal(f.context.journeyAdBusy, false);
  f.context.pendingJourneyAd = receipt;
  await f.context.continueJourneyWithAd();
  assert.equal(f.applied(), 1);
  assert.equal(f.requests.some(path => path.endsWith('journey-attempt')), false);
});

test('account switch during continuation verification never restores the prior flight', async () => {
  const f = fixture(0);
  f.context.flightPilotGuard = () => ({ current: () => f.requests.length === 0, headers: { 'X-Expected-Pilot': 'synthetic' } });
  await f.context.continueJourneyWithAd();
  assert.equal(f.requests.length, 1);
  assert.equal(f.applied(), 0);
  assert.equal(f.context.journeyAdBusy, false);
  assert.equal(f.context.pendingJourneyAd.adAttemptId, 'receipt');
});
