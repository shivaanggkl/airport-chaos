import assert from 'node:assert/strict';
import test from 'node:test';
import { aircraftDefinitions, aircraftSpeedCapsMph, garageStats, trainingAircraftDefinition } from '../../client/src/aircraft.js';
import { aircraftFlightEnvelope, playerFlightEnvelope } from '../../shared/aircraft-flight-envelope.mjs';

test('Store and Hangar aircraft speed details match the current flight caps', () => {
  const expected = {
    trainer: { normal: 6075, boost: 7776, speedBars: 2 },
    cargo: { normal: 7088, boost: 8859, speedBars: 3 },
    privateJet: { normal: 8100, boost: 10125, speedBars: 3 },
    fighter: { normal: 11745, boost: 13669, speedBars: 5 },
  };
  for (const type of Object.keys(expected)) {
    const details = expected[type];
    assert.deepEqual(aircraftSpeedCapsMph(aircraftDefinitions[type]), { normal: details.normal, boost: details.boost });
    assert.equal(garageStats(aircraftDefinitions[type]).find(({ label }) => label === 'Speed')?.value, details.speedBars);
  }
});

test('player tuning stays separate from the tutorial, AI and Mammoth', () => {
  assert.equal(playerFlightEnvelope.cargo, aircraftFlightEnvelope.cargo);
  assert.equal(trainingAircraftDefinition.boostResponse, undefined);
  assert.equal(trainingAircraftDefinition.cruiseResponse, undefined);
  assert.equal(aircraftDefinitions.trainer.boostResponse, 0.85);
  assert.deepEqual(aircraftSpeedCapsMph(aircraftFlightEnvelope.privateJet), { normal: 9113, boost: 11846 });
  assert.deepEqual(aircraftSpeedCapsMph(aircraftFlightEnvelope.fighter), { normal: 10125, boost: 13669 });
  assert.equal(aircraftFlightEnvelope.privateJet.acceleration, 345);
  assert.equal(aircraftFlightEnvelope.fighter.boostDrain, 32);
  assert.equal(aircraftDefinitions.privateJet.acceleration, 400);
  assert.equal(aircraftDefinitions.fighter.boostDrain, 25);
  assert.equal(aircraftDefinitions.fighter.boostRegen, 15);
});

test('acceleration bars reflect flight thrust after aircraft inertia', () => {
  const rating = (type) => garageStats(aircraftDefinitions[type]).find(({ label }) => label === 'Acceleration').value;
  assert.ok(rating('fighter') > rating('privateJet'));
  assert.ok(rating('trainer') > rating('cargo'));
});
