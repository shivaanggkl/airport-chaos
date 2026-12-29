import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { JourneyAttemptStore } from './journey-attempts.ts';
import { PlayerWallet } from './player-wallet.ts';
import { journeyDallas01 } from '../../shared/journey-mission.mjs';
import { creditAircraftOffers, newlyAffordableAircraft, publicStoreCatalog } from '../../shared/store-catalog.mjs';
import { JourneyReward } from '../../client/src/journey-reward-receipt.ts';

test('only displayed Credit aircraft qualify, excluding owned, already affordable and token-only items', () => {
  const offers = creditAircraftOffers();
  assert.deepEqual(offers, [{ id: 'privateJet', price: 15000 }]);
  assert.deepEqual(creditAircraftOffers(publicStoreCatalog().map(item =>
    item.id === 'privateJet' ? { ...item, credits: undefined } : item)), []);
  assert.deepEqual(newlyAffordableAircraft(offers, 14500, 14999, []), []);
  assert.deepEqual(newlyAffordableAircraft(offers, 15000, 15500, []), []);
  assert.deepEqual(newlyAffordableAircraft(offers, 14500, 15000, ['privateJet']), []);
  const more = [{ id: 'future', price: 16000 }, ...offers];
  assert.deepEqual(newlyAffordableAircraft(more, 14500, 16000, []), more);
});

test('first clear sends the actual increase once and remembers earlier crossings after spending', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE player_profiles(pilot_id TEXT PRIMARY KEY,credits INTEGER NOT NULL,sky_tokens INTEGER NOT NULL)');
    const wallet = new PlayerWallet(db);
    const offer = creditAircraftOffers()[0];
    const amount = journeyDallas01.firstClearCredits;
    for (const [pilotId, initial, expected, aircraft] of [
      ['fresh', offer.price - amount, amount, [offer.id]],
      ['insufficient', offer.price - amount - 1, amount, []],
      ['spent', offer.price - amount, amount, []],
      ['capped', 999990, 10, []],
      ['full', 1000000, 0, []],
    ]) {
      db.prepare('INSERT INTO player_profiles VALUES(?,?,0)').run(pilotId, initial);
      if (pilotId === 'spent') {
        assert.ok(wallet.credit({ pilotId, currency: 'CREDITS', amount, reason: 'MISSION_REWARD' }).applied);
        assert.ok(wallet.debit({ pilotId, currency: 'CREDITS', amount, reason: 'COSMETIC_PURCHASE' }).applied);
      }
      const store = new JourneyAttemptStore(':memory:', false, false, db);
      const { attemptId } = store.launch(pilotId, 'trainer', 1000);
      store.approach(pilotId, attemptId, 1100);
      store.startRookieRush(pilotId, attemptId, 1500);
      let result;
      for (let i = 0; i < journeyDallas01.gates.length; i++)
        result = store.acceptGate(pilotId, attemptId, i, 2000 + i * 1000);
      assert.equal(result.firstClearCredits, expected);
      assert.deepEqual(result.settlement, expected ? { balance: initial + expected, aircraft } : undefined);
      assert.equal(store.get(pilotId, attemptId).settlement, undefined);
      assert.equal(store.acceptGate(pilotId, attemptId, 9, 13000)?.settlement, undefined);
      assert.equal(db.prepare('SELECT credits FROM player_profiles WHERE pilot_id=?').get(pilotId).credits, initial + expected);
    }
  } finally { db.close(); }
});

test('collection waits for presentation, runs once, and offers guidance only on Continue', () => {
  const reward = new JourneyReward();
  const result = { status: 'COMPLETED', attemptId: 'a', firstClearCredits: 50,
    settlement: { balance: 15000, aircraft: ['privateJet'] } };
  const effects = [];
  for (const change of [{ status: 'FAILED' }, { firstClearCredits: 0 }, { settlement: undefined }]) {
    reward.accept({ ...result, ...change });
    reward.present('a', value => effects.push(value));
  }
  assert.deepEqual(effects, []);
  reward.accept(result);
  assert.deepEqual(reward.returning('a', false), { credits: 50, aircraft: [] });
  for (let i = 0; i < 2; i++) {
    reward.accept(result);
    reward.present('a', value => effects.push(value));
  }
  assert.deepEqual(effects, [50]);
  assert.deepEqual(reward.returning('a', false), { credits: 0, aircraft: [] });
  assert.deepEqual(reward.returning('a', true), { credits: 0, aircraft: ['privateJet'] });
});
