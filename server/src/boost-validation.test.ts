import { strict as assert } from 'node:assert';
import test from 'node:test';
import { playerFlightEnvelope } from '../../shared/aircraft-flight-envelope.mjs';
import { boostJitterAllowance, boostVelocityCap, restoreBoost, validateBoost, type BoostReserve } from './boost-validation.js';
import { validateClientTransform } from './transform-validation.js';

const fighter = playerFlightEnvelope.fighter;
const peak = fighter.maxSpeed * fighter.boostMaxSpeed;

test('early-packet allowance remains bounded and never widens the guard for floods or long gaps', () => {
  for (const elapsed of [0, 10, 49, 100, 1000]) assert.equal(boostJitterAllowance(fighter, elapsed), 0);
  const allowance = boostJitterAllowance(fighter, 70);
  assert.ok(allowance <= peak * 0.025);
  const start = { x: 0, y: 0, z: 0 };
  assert.equal(validateClientTransform(start, { ...start, x: peak }, 70, fighter, allowance).accepted, false);
  assert.equal(validateClientTransform(start, { ...start, y: peak }, 70, fighter, allowance).accepted, false);
});

test('charge is limited by server elapsed time, including exhaustion and release', () => {
  let state: BoostReserve | undefined;
  for (let i = 0; i < 40; i++) {
    state = validateBoost(state, fighter, 100, 0, true, 100);
    assert.equal(state?.charge, 100 - (i + 1) * 2.5);
  }
  const empty = validateBoost(state, fighter, 100, 0, false, 100)!;
  assert.equal(empty.charge, 0, 'holding an empty tank does not regenerate');
  assert.equal(validateBoost(empty, fighter, 0, 0, false, 0)?.charge, 0);
  assert.equal(validateBoost(empty, fighter, 1_000, 0, false, 0)?.charge, 15);
  assert.equal(validateBoost(empty, fighter, 60_000, 0, false, 0)?.charge, 22.5);
  assert.equal(validateBoost(undefined, fighter, 100, 0, true, 1e20)?.charge, 97.5);
  assert.equal(validateBoost(undefined, fighter, 100, 0, true, NaN)?.charge, 97.5);
  assert.equal(validateBoost(undefined, fighter, 100, NaN, true, 20), undefined);
});

test('quick taps spend the same total charge across early and late packets', () => {
  let state: BoostReserve | undefined;
  for (let i = 0; i < 10; i++) {
    // 90 ms held, 10 ms released per 100 ms. The first packet arrives
    // 30 ms early, the following packet catches up.
    state = validateBoost(state, fighter, 70, 0, false, 90);
    state = validateBoost(state, fighter, 130, 0, false, 90);
  }
  assert.ok(state && Math.abs(state.charge - 58) < 1e-8);
  assert.equal(state.pending, 0);
});

test('peak travel is bounded even with repeated taps, an empty tank or zero elapsed time', () => {
  for (const tap of [0, 1, 30, 100]) {
    let state: BoostReserve | undefined = restoreBoost();
    for (let i = 0; i < 50; i++) {
      state = validateBoost(state, fighter, 100, peak / 10, tap !== 0, tap);
      if (!state) break;
    }
    assert.equal(state, undefined);
  }
  const burst = validateBoost(undefined, fighter, 0, peak * 0.15, true, 100)!;
  assert.equal(burst.charge, 100);
  assert.equal(boostVelocityCap(fighter, burst), fighter.maxSpeed + 10);
  assert.equal(validateBoost(burst, fighter, 0, peak * 0.15, true, 100), undefined);
});

test('resuming a saved flight retains momentum, charge and distance debt without an idle refill', () => {
  const state = validateBoost(undefined, fighter, 100, peak * 0.1, true, 100)!;
  assert.ok(state.debt > 0 && state.excess > 0);
  const restored = restoreBoost(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored, state);
  assert.equal(restoreBoost().charge, 0);
  assert.equal(restoreBoost({ ...state, charge: 120 }).charge, 100);
  assert.equal(restoreBoost({ ...state, charge: NaN }).charge, 0);
});
