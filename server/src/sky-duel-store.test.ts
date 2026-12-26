import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { PlayerProfileStore } from './player-profiles.js';
import { PlayerWallet } from './player-wallet.js';
import { SkyDuelStore, duelElo } from './sky-duel-store.js';

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'airport-chaos-duel-'));
  const path = join(dir, 'profiles.sqlite');
  const profiles = new PlayerProfileStore(path);
  for (const id of ['a', 'b', 'c']) profiles.getOrCreate(id, id);
  const db = new DatabaseSync(path);
  db.prepare('UPDATE player_profiles SET credits = 5000 WHERE pilot_id = ?').run('a');
  db.prepare('UPDATE player_profiles SET credits = 20000 WHERE pilot_id = ?').run('b');
  db.prepare('UPDATE player_profiles SET credits = 500 WHERE pilot_id = ?').run('c');
  db.close();
  const store = new SkyDuelStore(path);
  return { store, path, close: () => { store.close(); rmSync(dir, { recursive: true, force: true }); } };
}

test('Sky Duel reserves both stakes atomically, pays once, and updates both ratings', () => {
  const f = fixture();
  try {
    const reserved = f.store.reserve('a', 'b', 1);
    assert.equal(reserved.ok, true);
    if (!reserved.ok) return;
    assert.equal(f.store.balance('a'), 4500);
    assert.equal(f.store.balance('b'), 19500);
    assert.equal(f.store.reserve('a', 'c').ok, false);
    f.store.start(reserved.match.id, 2);
    const paid = f.store.settle(reserved.match.id, 'WIN_A', 3, 0, 3)!;
    assert.equal(paid.balanceA, 5500);
    assert.equal(paid.balanceB, 19500);
    assert.deepEqual([paid.ratingA, paid.ratingB], [{ rating: 1020, completed: 1 }, { rating: 980, completed: 1 }]);
    assert.deepEqual(f.store.settle(reserved.match.id, 'WIN_B', 0, 3, 4), paid);
    assert.equal(f.store.balance('a')! + f.store.balance('b')!, 25_000,
      'both balances and escrow conserve the original total');
    assert.equal(f.store.refundInterrupted().length, 0);
  } finally { f.close(); }
});

test('draw refunds; interrupted match refunds after reopen; failures never debit either player', () => {
  const f = fixture();
  try {
    assert.deepEqual(f.store.reserve('a', 'missing'), { ok: false, reason: 'PROFILE_NOT_FOUND' });
    assert.equal(f.store.balance('a'), 5000);
    const first = f.store.reserve('a', 'b');
    assert.equal(first.ok, true);
    if (!first.ok) return;
    f.store.start(first.match.id);
    const draw = f.store.settle(first.match.id, 'DRAW', 2, 2)!;
    assert.equal(draw.balanceA, 5000);
    assert.equal(draw.balanceB, 20000);
    assert.equal(draw.ratingA.completed, 1);
    const second = f.store.reserve('a', 'b');
    assert.equal(second.ok, true);
    if (!second.ok) return;
    f.store.close();
    const reopened = new SkyDuelStore(f.path);
    assert.equal(reopened.refundInterrupted().length, 1);
    assert.equal(reopened.balance('a'), 5000);
    assert.equal(reopened.balance('b'), 20000);
    assert.equal(reopened.refundInterrupted().length, 0);
    reopened.close();
  } finally { rmSync(join(f.path, '..'), { recursive: true, force: true }); }
});

test('wallet cap rejects stake before either debit and Elo applies provisional and floor rules', () => {
  const f = fixture();
  try {
    const db = new DatabaseSync(f.path);
    db.prepare('UPDATE player_profiles SET credits = 999501 WHERE pilot_id = ?').run('a');
    db.close();
    assert.deepEqual(f.store.reserve('a', 'b'), { ok: false, reason: 'WALLET_CAP' });
    assert.equal(f.store.balance('a'), 999501);
    assert.equal(f.store.balance('b'), 20000);
    assert.deepEqual(duelElo({ rating: 1000, completed: 10 }, { rating: 1000, completed: 10 }, 'WIN_A'),
      [{ rating: 1012, completed: 11 }, { rating: 988, completed: 11 }]);
  } finally { f.close(); }
});

test('a concurrent wallet action cannot spend held entry Credits', () => {
  const f = fixture();
  try {
    const reserved = f.store.reserve('a', 'b');
    assert.equal(reserved.ok, true);
    const db = new DatabaseSync(f.path);
    const wallet = new PlayerWallet(db);
    const attempted = wallet.debit({ pilotId: 'a', currency: 'CREDITS', amount: 4_501,
      reason: 'AIRCRAFT_PURCHASE', referenceId: 'separate-purchase', idempotencyKey: 'separate-purchase' });
    assert.equal(attempted.ok, false);
    assert.equal(f.store.balance('a'), 4_500);
    db.close();
  } finally { f.close(); }
});

test('a paid reservation preserves room for the full prize when another connection claims Credits', () => {
  const f = fixture(), db = new DatabaseSync(f.path);
  try {
    db.exec("UPDATE player_profiles SET credits=999500 WHERE pilot_id IN ('a','b')");
    const reserved = f.store.reserve('a', 'b');
    assert.ok(reserved.ok);
    const { id } = reserved.match;
    const wallet = new PlayerWallet(db);
    const claim = { pilotId: 'b', currency: 'CREDITS', amount: 25, reason: 'DAILY_REWARD', idempotencyKey: 'near-cap' } as const;
    assert.equal(wallet.credit(claim).code, 'BALANCE_LIMIT');
    assert.equal(f.store.balance('b'), 999_000);
    f.store.start(id);
    assert.throws(() => f.store.settle(id, 'WIN_B', 3, 1), /conflicts with the score/);
    assert.throws(() => f.store.settle(id, 'DRAW', 1, 0), /conflicts with the score/);
    assert.equal(f.store.get(id)?.status, 'STARTED');
    const receipt = f.store.settle(id, 'WIN_B', 1, 3)!;
    assert.deepEqual([receipt.balanceA, receipt.balanceB], [999_000, 1_000_000]);
    assert.deepEqual(f.store.settle(id, 'CANCELLED', 0, 0), receipt);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM wallet_transactions WHERE reference_id=?').get(id)?.n, 3);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sky_duel_receipts WHERE match_id=?').get(id)?.n, 1);
    assert.equal(wallet.credit({ ...claim, pilotId: 'a' }).balance, 999_025, 'settlement releases unused space');
  } finally { db.close(); f.close(); }
});

test('entry and payout failures roll back both players and an interrupted active duel refunds only once', () => {
  const f = fixture(), db = new DatabaseSync(f.path);
  try {
    assert.equal(f.store.reserve('a', 'a').ok, false);
    db.exec("UPDATE player_profiles SET credits=499 WHERE pilot_id='c'");
    assert.deepEqual(f.store.reserve('a', 'c'), { ok: false, reason: 'INSUFFICIENT_CREDITS' });
    db.exec(`CREATE TRIGGER fail_second_entry BEFORE INSERT ON wallet_transactions
      WHEN NEW.reason='SKY_DUEL_ENTRY' AND NEW.pilot_id='b' BEGIN SELECT RAISE(ABORT,'second entry failed'); END;`);
    assert.throws(() => f.store.reserve('a', 'b'), /second entry failed/);
    assert.deepEqual([f.store.balance('a'), f.store.balance('b')], [5_000, 20_000]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM wallet_transactions WHERE reason='SKY_DUEL_ENTRY'").get()?.n, 0);
    db.exec('DROP TRIGGER fail_second_entry');
    const reserved = f.store.reserve('a', 'b');
    assert.ok(reserved.ok);
    const { id } = reserved.match;
    assert.deepEqual(f.store.reserve('b', 'a'), { ok: false, reason: 'BUSY' });
    assert.throws(() => f.store.settle(id, 'WIN_A', 3, 0), /started match/);
    f.store.start(id);
    db.exec("CREATE TRIGGER fail_receipt BEFORE INSERT ON sky_duel_receipts BEGIN SELECT RAISE(ABORT,'receipt failed'); END;");
    assert.throws(() => f.store.settle(id, 'WIN_A', 3, 0), /receipt failed/);
    assert.equal(f.store.get(id)?.status, 'STARTED');
    assert.deepEqual([f.store.balance('a'), f.store.balance('b')], [4_500, 19_500]);
    assert.equal(f.store.rating('a').completed, 0);
    db.exec('DROP TRIGGER fail_receipt');
    for (const expected of [1, 0]) {
      const reopened = new SkyDuelStore(f.path);
      try {
        assert.equal(reopened.refundInterrupted().length, expected);
        assert.equal(reopened.settle(id, 'WIN_B', 0, 3)?.match.outcome, 'CANCELLED');
        assert.deepEqual([reopened.balance('a'), reopened.balance('b')], [5_000, 20_000]);
      } finally { reopened.close(); }
    }
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM wallet_transactions WHERE reference_id=? AND reason='SKY_DUEL_PAYOUT'").get(id)?.n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM wallet_transactions WHERE reference_id=? AND reason='SKY_DUEL_REFUND'").get(id)?.n, 2);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sky_duel_receipts WHERE match_id=?').get(id)?.n, 1);
  } finally { db.close(); f.close(); }
});

test('AI practice never debits entries, funds bots or pays prizes', () => {
  const f = fixture();
  const aiId = 'sky-duel-ai:a';
  try {
    const profiles = new PlayerProfileStore(f.path);
    profiles.getOrCreate(aiId, 'AI PLAYER');
    const first = f.store.reserveAi('a', aiId, 1);
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(f.store.balance('a'), 5000);
    assert.equal(f.store.balance(aiId), 0);
    f.store.start(first.match.id, 2);
    const win = f.store.settle(first.match.id, 'WIN_A', 3, 0, 3, { a: false, b: false })!;
    assert.equal(win.balanceA, 5000);
    assert.equal(f.store.settle(first.match.id, 'WIN_A', 3, 0, 4)?.balanceA, 5000);

    const second = f.store.reserveAi('a', aiId, 5);
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(f.store.balance('a'), 5000);
    assert.equal(f.store.balance(aiId), 0);
    f.store.settle(second.match.id, 'CANCELLED', 0, 0, 6);
    assert.equal(f.store.balance('a'), 5000);
    assert.equal(f.store.balance(aiId), 0);
  } finally { f.close(); }
});

test('an absent human in AI practice cannot lose Credits or pay the AI wallet', () => {
  const f = fixture();
  const aiId = 'sky-duel-ai:a';
  try {
    new PlayerProfileStore(f.path).getOrCreate(aiId, 'AI PLAYER');
    const reserved = f.store.reserveAi('a', aiId, 1);
    assert.equal(reserved.ok, true);
    if (!reserved.ok) return;
    f.store.start(reserved.match.id, 2);
    const result = f.store.settle(reserved.match.id, 'WIN_B', 0, 0, 3, { a: false, b: false }, true)!;
    assert.equal(result.match.outcome, 'WIN_B');
    assert.equal(result.balanceA, 5_000);
    assert.equal(result.balanceB, 0);
    assert.equal(f.store.settle(reserved.match.id, 'WIN_B', 0, 0, 4)?.balanceB, 0);
  } finally { f.close(); }
});


test('legacy AI escrow refunds actual entries once without a practice prize',()=>{
 const f=fixture();try{
  const aiId='sky-duel-ai:a';new PlayerProfileStore(f.path).getOrCreate(aiId,'AI');
  const reserved=f.store.reserveAi('a',aiId,1);assert.equal(reserved.ok,true);if(!reserved.ok)return;
  const db=new DatabaseSync(f.path),wallet=new PlayerWallet(db),id=reserved.match.id;
  wallet.credit({pilotId:aiId,currency:'CREDITS',amount:500,reason:'ADMIN_ADJUSTMENT'});
  for(const pilotId of ['a',aiId])wallet.debit({pilotId,currency:'CREDITS',amount:500,reason:'SKY_DUEL_ENTRY',referenceId:id});
  f.store.start(id,2);
  assert.equal(f.store.settle(id,'WIN_A',3,0,3)!.balanceA,5000);
  assert.equal(f.store.settle(id,'WIN_A',3,0,4)!.balanceA,5000);
  assert.equal(f.store.balance(aiId),500);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM wallet_transactions WHERE reference_id=? AND reason='SKY_DUEL_PAYOUT'").get(id)!.n,0);
  db.close();
 }finally{f.close();}
});
