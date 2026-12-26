import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { journeyDallas01 } from '../../shared/journey-mission.mjs';
import { JourneyAttemptStore } from './journey-attempts.js';
import { verifyProviderIdToken } from './oauth-providers.js';
import { PlayerProfileStore } from './player-profiles.js';
import { deletionProofKey, PilotSessionStore, type SessionIdentity } from './session-auth.js';

test('Google web and iOS cutover and rollback preserve the verified subject, pilot, purchases and Journey', t => {
  const dir = mkdtempSync(join(tmpdir(), 'airport-google-cutover-'));
  const path = join(dir, 'profiles.sqlite');
  let db = new DatabaseSync(path);
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  const stores = () => ({
    profiles: new PlayerProfileStore(path, false, false, db),
    sessions: new PilotSessionStore(path, db),
    journey: new JourneyAttemptStore(path, false, false, db),
  });
  let { profiles, sessions, journey } = stores();
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const keys = [{ ...publicKey.export({ format: 'jwk' }), kid: 'fixture' }];
  const encode = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const callback = 'https://game.example/api/auth/oauth/google/callback';
  const authorize = (session: SessionIdentity, clientId: string, sub: string, email: string, iosClientId?: string, action: 'login' | 'delete' = 'login') => {
    const { state, nonce } = sessions.beginOAuthFlow(session, 'google', action,
      iosClientId ? 'native:ios' : callback, iosClientId ? 'native:ios' : '/')!;
    const flow = sessions.consumeOAuthFlow(state, 'google')!;
    assert.equal(sessions.consumeOAuthFlow(state, 'google'), undefined);
    const iat = Math.floor(Date.now() / 1000);
    const body = encode({ iss: 'https://accounts.google.com', aud: clientId, azp: iosClientId, sub, email,
      email_verified: true, nonce, iat, exp: iat + 300 });
    const payload = encode({ alg: 'RS256', kid: 'fixture' }) + '.' + body;
    const token = payload + '.' + sign('RSA-SHA256', Buffer.from(payload), privateKey).toString('base64url');
    const verified = verifyProviderIdToken('google', token, {
      clientId, platform: iosClientId ? 'ios' : undefined, iosClientId, nonce: flow.nonce,
    }, { keys });
    return { flow, verified };
  };
  const login = (session: SessionIdentity, clientId: string, sub: string, email: string, iosClientId?: string) => {
    const { flow, verified } = authorize(session, clientId, sub, email, iosClientId);
    return sessions.completeProviderAuth(flow, verified);
  };
  const resolve = (cookie: string) => sessions.resolveSession('airport_chaos_session=' + cookie);
  const guest = sessions.issue(undefined, false);
  const { pilotId } = guest;
  profiles.createFreshGuest(pilotId);
  profiles.awardServerReward(pilotId, 125, undefined, 'ADMIN_ADJUSTMENT');
  const original = login(resolve(guest.cookie)!, 'legacy-web', 'pilot-sub', 'original@example.com');
  assert.equal(original.createdAccount, true);
  assert.equal(original.identity?.pilotId, pilotId);
  assert.equal(resolve(guest.cookie), undefined);
  const accountId = original.identity!.accountId!;
  const purchase = { accountId, pilotId, provider: 'stripe', transactionId: 'cs_fixture', paymentIntentId: 'pi_fixture',
    productId: 'price_fixture', packId: 'SKY_TOKENS_1200', currency: 'usd', amountCents: 1200, environment: 'test' } as const;
  assert.equal(profiles.recordVerifiedSkyTokenPurchase(purchase).applied, true);
  assert.equal(profiles.purchaseCosmetic(pilotId, 'nightowl-sunset-red', 'SKY_TOKENS').ok, true);

  const start = (at: number) => {
    const { attemptId } = journey.launch(pilotId, 'trainer', at, journeyDallas01.id);
    journey.approach(pilotId, attemptId, at);
    journey.startRookieRush(pilotId, attemptId, at + 3000);
    return attemptId;
  };
  const at = Date.now() - 100_000;
  const first = start(at);
  journeyDallas01.gates.forEach((_, i) => journey.acceptGate(pilotId, first, i, at + 5000 + i * 8000));
  assert.equal(journey.get(pilotId, first)?.status, 'COMPLETED');
  const replay = start(at + 90_000);
  const failedAt = at + 99_000;
  journey.fail(pilotId, replay, 'CRASHED', failedAt);
  assert.equal(journey.saveContinuation(pilotId, replay, failedAt, { position: { x: 0, y: 500, z: 0 }, heading: 1, bots: [] }), true);
  const snapshot = () => ({
    profile: profiles.getOrCreate(pilotId, 'Pilot'),
    wallet: db.prepare('SELECT * FROM wallet_transactions WHERE pilot_id=? ORDER BY rowid').all(pilotId),
    receipts: db.prepare('SELECT * FROM sky_token_purchases').all(),
    completions: db.prepare('SELECT * FROM journey_completions').all(),
    checkpoint: journey.continuation(pilotId, replay),
  });
  const before = snapshot();
  assert.equal(before.profile.credits, 125 + journeyDallas01.firstClearCredits);
  assert.equal(before.profile.skyTokens, 600);
  assert.ok(before.profile.unlockedAircraft.includes('privateJet'));
  assert.ok(before.profile.cosmetics.ownedIds.includes('nightowl-sunset-red'));
  assert.ok(before.checkpoint);
  assert.equal(before.wallet.length, 4);
  assert.equal(before.receipts.length, 1);
  assert.equal(before.completions.length, 1);

  let cookie = original.cookie!;
  for (const [client, ios] of [
    ['isolated-web'], ['legacy-web'], ['isolated-web'], ['isolated-web', 'isolated-ios'],
  ] as const) {
    db.close();
    db = new DatabaseSync(path);
    ({ profiles, sessions, journey } = stores());
    const current = resolve(cookie)!;
    assert.equal(current.accountId, accountId);
    assert.equal(sessions.beginOAuthFlow(current, 'google', 'link', callback, '/'), undefined);
    const visitor = sessions.signOut(current).identity!;
    assert.equal(resolve(cookie), undefined);
    const untouched = profiles.createFreshGuest(visitor.pilotId);
    assert.equal(login(visitor, client, 'different-sub', 'ORIGINAL@example.com', ios).collision, true);
    const returning = login(visitor, client, 'pilot-sub', 'renamed@example.com', ios);
    assert.equal(returning.createdAccount, false);
    assert.equal(returning.identity?.accountId, accountId);
    cookie = returning.cookie!;
    const ticket = sessions.issueWebSocketTicket(resolve(cookie)!)!;
    assert.equal(sessions.consumeWebSocketTicket(ticket.ticket)?.pilotId, pilotId);
    assert.deepEqual(profiles.getOrCreate(visitor.pilotId, 'Pilot'), untouched);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM accounts').get()?.n, 1);
    assert.equal(profiles.recordVerifiedSkyTokenPurchase(purchase).applied, false);
    assert.deepEqual(snapshot(), before);
  }

  const fresh = sessions.issue(undefined, false);
  profiles.createFreshGuest(fresh.pilotId);
  profiles.awardServerReward(fresh.pilotId, 75, undefined, 'ADMIN_ADJUSTMENT');
  const signup = login(resolve(fresh.cookie)!, 'isolated-web', 'new-sub', 'new@example.com');
  assert.equal(signup.createdAccount, true);
  assert.equal(signup.identity?.pilotId, fresh.pilotId);
  assert.notEqual(signup.identity?.accountId, accountId);
  assert.equal(resolve(fresh.cookie), undefined);
  assert.equal(profiles.getOrCreate(fresh.pilotId, 'Pilot').credits, 75);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM accounts').get()?.n, 2);
  assert.deepEqual(snapshot(), before);

  const deletion = (sub: string) => authorize(resolve(cookie)!, 'isolated-web', sub, 'original@example.com', 'isolated-ios', 'delete');
  const wrong = deletion('new-sub');
  assert.equal(sessions.requestProviderDeletion(wrong.flow, wrong.verified), false);
  const same = deletion('pilot-sub');
  assert.equal(sessions.requestProviderDeletion(same.flow, same.verified), true);
  assert.equal(sessions.requestProviderDeletion(same.flow, same.verified), false);
  const proof = db.prepare('SELECT value FROM profile_store_metadata WHERE key=?').get(deletionProofKey(pilotId, accountId));
  assert.equal(JSON.parse(String(proof?.value)).revocation, 'pending');
  assert.deepEqual(snapshot(), before);
});
