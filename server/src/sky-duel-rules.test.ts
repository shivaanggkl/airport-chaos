import assert from 'node:assert/strict';
import test from 'node:test';
import { duelAbsenceExpired, duelTimeoutWinner,duelScoreWinner } from './sky-duel-rules.js';
import {competitiveModes} from '../../shared/competitive-modes.mjs';

test('Sky Duel cannot recover at or past the first expired 15-second absence', () => {
  const now = 100_000;
  for (const session of [{ disconnectedA: now, disconnectedB: 0 }, { disconnectedA: now + 500, disconnectedB: now }]) {
    assert.equal(duelAbsenceExpired(session, now + 14_999), false);
    assert.equal(duelAbsenceExpired(session, now + 15_000), true);
    assert.equal(duelAbsenceExpired(session, now + 15_001), true);
  }
  assert.equal(duelAbsenceExpired({ disconnectedA: 0, disconnectedB: 0 }, now), false);
});

test('Sky Duel has a real four-minute deadline and resolves terminal scores after the step',()=>{
  assert.equal(competitiveModes.skyDuel.durationMs,240000);
  assert.equal(competitiveModes.skyDuel.protectionMs,8000);
  assert.equal(competitiveModes.skyDuel.respawnMs,3000);
  assert.equal(duelScoreWinner(2,2),undefined);
  assert.equal(duelScoreWinner(3,2),'WIN_A');
  assert.equal(duelScoreWinner(2,3),'WIN_B');
  assert.equal(duelScoreWinner(3,3),'DRAW');
});

test('the timer awards the leading pilot or declares a tie at any score', () => {
  assert.equal(duelTimeoutWinner(2, 1), 'WIN_A');
  assert.equal(duelTimeoutWinner(0, 1), 'WIN_B');
  assert.equal(duelTimeoutWinner(3, 0), 'WIN_A');
  assert.equal(duelTimeoutWinner(2, 2), 'DRAW');
  assert.equal(duelTimeoutWinner(0, 0), 'DRAW');
});
