import assert from 'node:assert/strict';
import test from 'node:test';
import { aircraftFlightEnvelope, playerFlightEnvelope } from '../../shared/aircraft-flight-envelope.mjs';
import { COORDINATED_TURN_STRONG_INPUT, stepCoordinatedBank } from '../../shared/flight-control-rules.mjs';
import { validateClientRotation, validateClientTransform } from './transform-validation.js';
import { boostJitterAllowance } from './boost-validation.js';

const origin = { x: 0, y: 1_000, z: 0 };

test('pilot envelopes accept fast turns, climbs and dives at boost through jitter and dropped frames', () => {
  for (const type of ['trainer', 'privateJet', 'fighter'] as const) {
    const envelope = playerFlightEnvelope[type];
    for (const pitch of [envelope.maxClimbPitch, -envelope.maxDivePitch]) {
      for (const [flightMs, arrivalMs] of [[100, 70], [100, 130], [350, 350]]) {
        const distance = envelope.maxSpeed * envelope.boostMaxSpeed * flightMs / 1000;
        const next = { x: 0, y: origin.y + distance * Math.sin(pitch), z: -distance * Math.cos(pitch) };
        assert.ok(validateClientTransform(origin, next, arrivalMs, envelope, boostJitterAllowance(envelope, arrivalMs)).accepted);
        let rotation = { x: pitch, y: 0, z: 0 };
        for (let ms = 0; ms < flightMs; ms += 50) {
          const z = stepCoordinatedBank(rotation.z, COORDINATED_TURN_STRONG_INPUT, 0.05, envelope);
          const rate = envelope.yawRate / envelope.inertia + Math.sin(z) * envelope.bankTurn;
          rotation = { x: pitch, y: rotation.y + 0.05 * rate, z };
        }
        assert.ok(validateClientRotation({ x: pitch, y: 0, z: 0 }, rotation, arrivalMs, envelope).accepted);
      }
    }
  }
});

test('accepts normal, boosted, skipped-packet, and bounded stunt movement', () => {
  assert.equal(validateClientTransform(origin, { x: 0, y: 1_001, z: -38 }, 100, aircraftFlightEnvelope.trainer).accepted, true);
  assert.equal(validateClientTransform(origin, { x: 0, y: 1_030, z: -165 }, 100, aircraftFlightEnvelope.fighter).accepted, true);
  assert.equal(validateClientTransform(origin, { x: 25, y: 1_004, z: -190 }, 350, aircraftFlightEnvelope.trainer).accepted, true);
  assert.equal(validateClientTransform(origin, { x: 70, y: 1_006, z: -25 }, 100, aircraftFlightEnvelope.trainer, 45).accepted, true);
});

test('rejects instant horizontal and vertical teleports', () => {
  assert.equal(validateClientTransform(origin, { x: 1_000, y: 1_000, z: 0 }, 100, aircraftFlightEnvelope.fighter).accepted, false);
  assert.equal(validateClientTransform(origin, { x: 5_000, y: 1_000, z: 0 }, 100, aircraftFlightEnvelope.fighter).accepted, false);
  const vertical = validateClientTransform(origin, { x: 0, y: 2_000, z: 0 }, 100, aircraftFlightEnvelope.fighter);
  assert.equal(vertical.accepted, false);
  if (!vertical.accepted) assert.equal(vertical.reason, 'VERTICAL_JUMP');
});

test('rejects malformed and out-of-world positions', () => {
  assert.equal(validateClientTransform(origin, { x: Number.NaN, y: 0, z: 0 }, 100, aircraftFlightEnvelope.trainer).accepted, false);
  const bounds = { minX: -100, maxX: 100, minY: -10, maxY: 10_000, minZ: -100, maxZ: 100 };
  const result = validateClientTransform(origin, { x: 101, y: 1_000, z: 0 }, 100, aircraftFlightEnvelope.trainer, 0, bounds);
  assert.equal(result.accepted, false);
  if (!result.accepted) assert.equal(result.reason, 'WORLD_BOUNDS');
});

test('accepts physical aircraft rotation rates and rejects impossible attitude jumps', () => {
  const level = { x: 0, y: 0, z: 0 };
  assert.equal(validateClientRotation(level, { x: 0.04, y: 0.05, z: 0.14 }, 50, aircraftFlightEnvelope.fighter).accepted, true);
  const jump = validateClientRotation(level, { x: 0, y: 0, z: Math.PI }, 50, aircraftFlightEnvelope.trainer);
  assert.equal(jump.accepted, false);
  if (!jump.accepted) assert.equal(jump.reason, 'ANGULAR_RATE');
});

test('bounded coordinated desktop turning remains valid within the aircraft envelope', () => {
  const envelope = aircraftFlightEnvelope.fighter;
  let previous = { x: 0, y: 0, z: 0 };
  for (let index = 0; index < 200; index += 1) {
    const bank = stepCoordinatedBank(previous.z, COORDINATED_TURN_STRONG_INPUT, 0.05, envelope);
    const headingRate = envelope.yawRate / envelope.inertia + Math.sin(bank) * envelope.bankTurn;
    const next = { x: 0, y: previous.y + headingRate * 0.05, z: bank };
    assert.equal(validateClientRotation(previous, next, 50, envelope).accepted, true);
    previous = next;
  }
});

test('all aircraft accept their current normal and Boost ceilings without permitting teleporting', () => {
  for (const envelope of Object.values(aircraftFlightEnvelope)) {
    for (const ratio of [1, envelope.boostMaxSpeed]) {
      const distance = envelope.maxSpeed * ratio * .1;
      assert.equal(validateClientTransform(origin, { ...origin, z: -distance }, 100, envelope).accepted, true);
    }
    assert.equal(validateClientTransform(origin, { ...origin, z: -10000 }, 100, envelope).accepted, false);
  }
});
