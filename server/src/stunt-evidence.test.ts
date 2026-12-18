import assert from 'node:assert/strict';
import test from 'node:test';
import { playerFlightEnvelope } from '../../shared/aircraft-flight-envelope.mjs';
import { isPrecisionLanding, scaledDallasStuntZones, type MotionFrame } from '../../shared/stunt-rules.mjs';
import { boostJitterAllowance, validateBoost, type BoostReserve } from './boost-validation.js';
import { nearMissCrossing, StuntEvidence } from './stunt-evidence.js';
import { scoringSpeedScale, validateClientTransform } from './transform-validation.js';

test('a steady high-speed pass survives alternate late and early packets using accepted movement only', () => {
  for (const aircraftType of ['trainer', 'privateJet', 'fighter'] as const) {
    const envelope = playerFlightEnvelope[aircraftType];
    const evidence = new StuntEvidence();
    let reserve: BoostReserve | undefined;
    let previousMs: number | undefined;
    let previousDistance: number | undefined;
    let position = { x: 0, y: 100, z: 0 };
    let now = 0;
    for (let i = 0; i < 10; i++) {
      const elapsed = i % 2 ? 70 : 130;
      now += elapsed;
      const next = { ...position, z: position.z - 0.1 * envelope.maxSpeed };
      const step = validateClientTransform(position, next, elapsed, envelope, boostJitterAllowance(envelope, elapsed));
      assert.ok(step.accepted);
      reserve = validateBoost(reserve, envelope, elapsed, step.distance, false, 0);
      assert.ok(reserve);
      const speed = -step.velocity.z * scoringSpeedScale(previousMs, previousDistance, elapsed, step.distance);
      evidence.update(now, { delta: elapsed / 1000, position: next, speed, maxSpeed: envelope.maxSpeed,
        stallSpeed: envelope.stallSpeed, airborne: true, altitude: 100, verticalSpeed: 0, roll: 0, aircraftType });
      previousMs = elapsed;
      previousDistance = step.distance;
      position = next;
    }
    assert.ok(evidence.request(now));
    assert.equal(evidence.request(now + 1), false);
  }
});

test('stunt hints require recent accepted motion, in either packet order, and consume it once', () => {
  const evidence = new StuntEvidence();
  const frame: MotionFrame = { delta: 0.1, position: { x: 0, z: 0 }, speed: 70, maxSpeed: 100, stallSpeed: 12,
    airborne: true, altitude: 30, verticalSpeed: 0, roll: 0, aircraftType: 'trainer' };
  assert.equal(evidence.request(100), false);
  for (let i = 1; i <= 10; i++) assert.equal(evidence.update(100 * i, frame), false);
  assert.equal([11, 12].filter(i => evidence.update(i * 100, frame)).length, 1);
  assert.equal(evidence.request(1201), false);
  for (let i = 13; i <= 27; i++) assert.equal(evidence.update(100 * i, frame), false);
  const bridge = scaledDallasStuntZones.find(zone => zone.kind === 'bridge')!;
  assert.equal(evidence.update(3000, { ...frame, altitude: 60, position: bridge }), false);
  assert.equal(evidence.request(3100), true);
  assert.equal(evidence.request(3101), false);
  assert.equal(evidence.preciseTouchdown(5000), false);
  assert.equal(evidence.request(7000), false);
  const touchdown = { speed: 30, descentRate: -2, bankAngle: 0, pitch: 0, headingError: 0 };
  assert.ok(isPrecisionLanding(touchdown, 70, 10));
  assert.equal(isPrecisionLanding({ ...touchdown, descentRate: -7 }, 70, 10), false);
});

test('a near miss must cross the close-pass band without contact', () => {
  const peer = { x: 0, y: 0, z: 0 };
  const pass = (height: number, x = -100) => nearMissCrossing({ x, y: height, z: 0 },
    { x: 100, y: height, z: 0 }, peer, peer, 0.1, 'trainer');
  assert.ok(pass(15));
  assert.equal(pass(0), false);
  assert.equal(pass(40), false);
  assert.equal(pass(15, 0), false);
});
