import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { StuntComboSystem, stuntGuide, type StuntFrame } from '../../client/src/stunt-combo.js';
import { playerFlightEnvelope } from '../../shared/aircraft-flight-envelope.mjs';
import { desktopTurnIntent, smoothMobileSteering, stepCoordinatedBank } from '../../shared/flight-control-rules.mjs';
import { FlightStunts, isPrecisionLanding, scaledDallasStuntZones, type MotionFrame } from '../../shared/stunt-rules.mjs';
import { boostJitterAllowance, validateBoost, type BoostReserve } from './boost-validation.js';
import { nearMissCrossing, StuntEvidence } from './stunt-evidence.js';
import { scoringSpeedScale, validateClientRotation, validateClientTransform } from './transform-validation.js';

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

const radians = (degrees: number) => degrees * Math.PI / 180;
const turn: StuntFrame = { delta: .1, position: new Vector3(0, 500, 0), altitude: 500, verticalSpeed: 0,
  airborne: true, speed: 18, maxSpeed: 100, stallSpeed: 15, roll: radians(40), aircraftType: 'trainer' };

test('Steep Turn needs a full 2.5 seconds on the same side at 40 degrees and 1.2 times stall speed', () => {
  for (const interrupt of [{ roll: radians(39) }, { roll: radians(-40) }, { speed: 17.99 }, { airborne: false },
    { delta: .2 }, { delta: 0 }, { roll: Math.PI }]) {
    let awards = 0;
    const detector = new FlightStunts([], () => awards++);
    for (let i = 0; i < 25; i++) detector.update(turn);
    detector.update({ ...turn, ...interrupt });
    for (let i = 0; i < 24; i++) detector.update(turn);
    assert.equal(awards, 0, JSON.stringify(interrupt));
    detector.interruptTurn();
    for (let i = 0; i < 25; i++) detector.update(turn);
    detector.update({ ...turn, delta: .099 });
    assert.equal(awards, 0);
    detector.update({ ...turn, delta: .001 });
    assert.equal(awards, 1);
  }
});

test('Steep Turn re-arms only below 20 degrees and keeps the existing combo point scale', () => {
  const messages: string[] = [];
  const scores: number[] = [];
  const combo = new StuntComboSystem([], {
    onScore: points => scores.push(points), onCredits: () => {}, onMessage: message => messages.push(message),
  });
  const hold = (degrees: number, samples: number) => {
    for (let i = 0; i < samples; i++) combo.update({ ...turn, roll: radians(degrees) });
  };
  hold(39, 30);
  assert.deepEqual(scores, []);
  hold(-40, 52);
  hold(20, 1);
  combo.interruptTurn();
  hold(40, 26);
  assert.deepEqual(scores, [200]);
  hold(-19.99, 1);
  hold(-40, 26);
  combo.notifyNearMiss('trainer');
  assert.deepEqual(scores, [200, 200, 600]);
  assert.deepEqual(messages, ['STEEP TURN +200', 'STEEP TURN +200', 'NEAR MISS +600 · COMBO x2']);
  assert.deepEqual(stuntGuide.find(item => item.type === 'invertedFlight'), { type: 'invertedFlight', name: 'STEEP TURN',
    how: 'Hold a sharp turn for 2.5 seconds.', where: 'Open sky', reward: 200 });
});

test('server gaps, stale packets and interruptions cannot finish or rearm a turn', () => {
  const server = new StuntEvidence();
  let now = 0;
  function hold(count: number) {
    for (let i = 0; i < count; i++) assert.equal(server.update(now += 100, turn), false);
  }
  hold(25);
  for (let i = 0; i < 30; i++) server.update(now, turn);
  assert.equal(server.request(now), false);
  now += 100;
  hold(24);
  server.interruptTurn();
  hold(25);
  assert.equal(server.request(now), false);
  assert.equal(server.update(now += 100, turn), true);
  server.interruptMotion();
  now += 2000;
  hold(30);
  assert.equal(server.request(now), false);
  server.update(now += 100, { ...turn, roll: 0 });
  hold(26);
  assert.equal(server.request(now), true);
  assert.equal(server.request(now), false);
});

test('keyboard and touch bank commands produce one matching Steep Turn at render and accepted movement rates', () => {
  for (const aircraftType of ['trainer', 'privateJet', 'fighter'] as const) for (const touch of [false, true]) {
    const aircraft = playerFlightEnvelope[aircraftType];
    const evidence = new StuntEvidence();
    let now = 0, heading = 0, input = 0, accepted = 0;
    const scores: number[] = [];
    const client = new StuntComboSystem([], {
      onScore: points => scores.push(points), onCredits: () => {}, onMessage: () => {},
      onStunt: () => { if (evidence.request(now)) accepted++; },
    });
    const delta = 1 / 60;
    const frame = { ...turn, roll: 0, delta, aircraftType, position: turn.position.clone(), speed: aircraft.maxSpeed / 2,
      maxSpeed: aircraft.maxSpeed, stallSpeed: aircraft.stallSpeed };
    let prior = frame.position.clone();
    let rotation = { x: 0, y: 0, z: 0 };
    for (let i = 1; i <= 360; i++) {
      now = Math.round(i * delta * 1000);
      if (touch) input = -smoothMobileSteering({ x: -input, y: 0 }, { x: 1, y: 0 }, delta).x;
      else input += (desktopTurnIntent(true, false) - input) * (1 - Math.exp(-aircraft.rollInputResponse * 2 * delta));
      frame.roll = stepCoordinatedBank(frame.roll, input, delta, aircraft);
      heading += Math.sin(frame.roll) * .5 * aircraft.bankTurn * delta * (touch ? 1 : .35);
      frame.position.x -= Math.sin(heading) * frame.speed * delta;
      frame.position.z -= Math.cos(heading) * frame.speed * delta;
      client.update(frame);
      if (i % 6) continue;
      const next = { x: 0, y: heading, z: frame.roll };
      assert.ok(validateClientRotation(rotation, next, 100, aircraft).accepted);
      const movement = validateClientTransform(prior, frame.position, 100, aircraft);
      assert.ok(movement.accepted);
      if (evidence.update(now, { ...frame, speed: movement.distance / .1, delta: .1 })) accepted++;
      prior = frame.position.clone();
      rotation = next;
    }
    assert.deepEqual(scores, [200]);
    assert.equal(accepted, 1);
  }
});
