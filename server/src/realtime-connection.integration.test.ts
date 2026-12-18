import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once, on } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import WebSocket from 'ws';
import { PROTOCOL_VERSION } from '../../shared/protocol.mjs';
import { realtimeClose } from '../../shared/realtime-connection.mjs';
import { PlayerProfileStore } from './player-profiles.js';
import { PilotSessionStore } from './session-auth.js';
import { SkyDuelStore } from './sky-duel-store.js';
import { deliverFrame } from './socket-delivery.js';

test('slow peers skip only transforms, retain outcomes and disconnect at a bounded backlog', () => {
  const sent: string[] = [];
  const peer = {
    readyState: Number(WebSocket.OPEN), bufferedAmount: 513 * 1024,
    send: (data: string) => sent.push(data), terminate() { this.readyState = WebSocket.CLOSED; },
  };
  const send = (type: string) => deliverFrame(peer as unknown as WebSocket, type, type);
  assert.equal(send('state'), false);
  const essential = ['welcome', 'profile', 'playerState', 'journeyAttempt', 'portalTransition', 'remove', 'skyDuelResult', 'respawn'];
  essential.forEach(type => assert.equal(send(type), true));
  assert.deepEqual(sent, essential);
  peer.bufferedAmount = 0;
  assert.equal(send('state'), true);
  peer.bufferedAmount = 3 * 1024 * 1024;
  assert.equal(send('profile'), false);
  assert.equal(peer.readyState, WebSocket.CLOSED);
});

test('session ownership, revoked identities, version rejection and restart reconciliation', { timeout: 60_000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'airport-connection-'));
  const path = join(dir, 'profiles.sqlite');
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address() as { port: number };
  await new Promise<void>(done => probe.close(() => done()));
  const origin = 'http://127.0.0.1:' + port;
  const profiles = new PlayerProfileStore(path);
  const sessions = new PilotSessionStore(path);
  const duel = new SkyDuelStore(path);
  const cookie = (token: string) => 'airport_chaos_session=' + token;
  function guest() {
    const g = sessions.issue(undefined, false);
    profiles.createFreshGuest(g.pilotId);
    return sessions.resolveSession(cookie(g.cookie))!;
  }
  const password = randomUUID();
  const email = 'pilot@example.invalid';
  const account = await sessions.signUp(guest(), email, password);
  const device = await sessions.signIn(guest(), email, password);
  assert.ok(account.cookie && account.identity && device.cookie && device.identity);
  const pilot = account.identity.pilotId;
  assert.equal(device.identity.pilotId, pilot);
  const rival = guest().pilotId;
  profiles.awardServerReward(pilot, 15_900, undefined, 'ADMIN_ADJUSTMENT');
  profiles.awardServerReward(rival, 900, undefined, 'ADMIN_ADJUSTMENT');
  const sockets = new Set<WebSocket>();
  const start = () => spawn(process.execPath, ['--import', 'tsx', 'server/src/index.ts'], {
    cwd: new URL('../../', import.meta.url),
    env: { NODE_ENV: 'test', PORT: String(port), AIRPORT_CHAOS_PROFILE_DB: path },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let server = start();
  async function ready() {
    server.stderr.resume();
    for await (const [chunk] of on(server.stdout, 'data', { close: ['end'], signal: AbortSignal.timeout(15_000) })) {
      if (String(chunk).includes('healthy and listening')) { server.stdout.resume(); return; }
    }
    assert.fail('Local server failed to start');
  }
  async function stop(signal: NodeJS.Signals) {
    const exited = once(server, 'exit');
    server.kill(signal);
    return exited;
  }
  t.after(async () => {
    for (const socket of sockets) socket.terminate();
    if (server.exitCode === null && server.signalCode === null) await stop('SIGTERM');
    duel.close();
    rmSync(dir, { recursive: true, force: true });
  });
  function open(token: string, tab: string, query = '', version = PROTOCOL_VERSION) {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/?city=dallas&protocol=${version}&flightTab=${tab}${query}`, {
      origin, headers: { Cookie: cookie(token) },
    });
    sockets.add(socket);
    const closed = once(socket, 'close').then(([code]) => code);
    const packets: { type: string; pilotId?: string; profile?: { credits: number } }[] = [];
    socket.on('message', data => packets.push(JSON.parse(String(data))));
    return { socket, packets, closed, async next(type: string) {
      const pending = packets.find(packet => packet.type === type);
      if (pending) return pending;
      for await (const [raw] of on(socket, 'message', { close: ['close'], signal: AbortSignal.timeout(5000) })) {
        const packet = JSON.parse(String(raw));
        if (packet.type === type) return packet;
      }
      assert.fail('Missing ' + type);
    } };
  }
  await ready();
  const tab = randomUUID();
  const first = open(account.cookie, tab);
  assert.equal((await first.next('welcome')).profile?.credits, 15_900);
  const independent = open(device.cookie, randomUUID());
  assert.equal((await independent.next('welcome')).pilotId, pilot);
  const obsolete = open(account.cookie, tab, '', 27);
  assert.equal(await obsolete.closed, realtimeClose.version);
  assert.deepEqual(obsolete.packets.map(p => p.type), ['protocolMismatch']);
  assert.equal(await open(account.cookie, tab, '&launchMode=unknown').closed, realtimeClose.unsupportedMode);
  assert.equal(first.socket.readyState, WebSocket.OPEN);
  const newer = open(account.cookie, randomUUID());
  await newer.next('welcome');
  assert.equal(await first.closed, realtimeClose.replaced);
  assert.equal(await open(account.cookie, tab, '&resume=1').closed, realtimeClose.replaced);
  newer.socket.send(JSON.stringify({ type: 'purchaseCosmetic', cosmeticId: 'nightowl-sunset-red', currency: 'CREDITS' }));
  for (const peer of [newer, independent]) {
    const update = await peer.next('profile');
    assert.equal(update.profile?.credits, 900);
    assert.ok(update.profile.cosmetics.ownedIds.includes('nightowl-sunset-red'));
    assert.ok(update.profile.unlockedAircraft.includes('privateJet'));
    peer.packets.length = 0;
  }
  const post = (token: string, endpoint: string) => fetch(origin + endpoint, {
    method: 'POST', headers: { Origin: origin, Cookie: cookie(token), 'Content-Type': 'application/json' }, body: '{}',
  });
  assert.equal((await post(account.cookie, '/api/daily-reward')).status, 200);
  for (const peer of [newer, independent]) assert.equal((await peer.next('profile')).profile?.credits, 925);
  const logout = await post(account.cookie, '/api/auth/logout');
  assert.equal(logout.status, 200);
  assert.equal(await newer.closed, realtimeClose.sessionChanged);
  assert.equal(await open(account.cookie, tab).closed, realtimeClose.authExpired);
  const freshToken = logout.headers.get('set-cookie')!.split(';')[0].split('=')[1];
  const stale = open(freshToken, tab, '&resume=1&pilotId=' + pilot);
  assert.equal(await stale.closed, realtimeClose.sessionChanged);
  assert.equal(stale.packets.length, 0);
  assert.equal((await open(freshToken, tab).next('welcome')).profile?.credits, 0);
  assert.equal(independent.socket.readyState, WebSocket.OPEN);

  assert.deepEqual(await stop('SIGTERM'), [0, null]);
  assert.equal(await independent.closed, 1012);
  server = start(); await ready();
  const recovered = open(device.cookie, tab, '&resume=1&pilotId=' + pilot);
  const snapshot = (await recovered.next('welcome')).profile;
  assert.equal(snapshot.credits, 925);
  assert.ok(snapshot.cosmetics.ownedIds.includes('nightowl-sunset-red'));
  assert.equal(duel.reserve(pilot, rival).ok, true);
  assert.equal(profiles.walletBalances(pilot)?.credits, 425);
  await stop('SIGKILL');
  assert.equal(await recovered.closed, 1006);
  server = start(); await ready();
  assert.equal((await open(device.cookie, tab).next('welcome')).profile?.credits, 925);
  assert.equal(profiles.walletBalances(rival)?.credits, 900);
  assert.equal((await post(device.cookie, '/api/daily-reward')).status, 409);
  assert.equal(profiles.walletBalances(pilot)?.credits, 925);
  assert.deepEqual(duel.refundInterrupted(), []);
});
