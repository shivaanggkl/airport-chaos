import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import { PROTOCOL_VERSION } from '../../shared/protocol.mjs';
import { PlayerProfileStore } from './player-profiles.js';
import { PilotSessionStore } from './session-auth.js';

type Packet = {
  type: string;
  playerId?: string;
  challengeId?: string;
  challenge?: { id: string; status: string; challengerId: string; opponentId: string };
  players?: { playerId: string }[];
};

async function waitFor<T>(read: () => T | undefined, reason: string, timeout = 6000): Promise<T> {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = read();
    if (result !== undefined) return result;
    await delay(25);
  }
  assert.fail(reason);
}

test('public challenges survive aim updates and release both pilots on disconnect', { timeout: 40000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'airport-challenge-'));
  const path = join(dir, 'profiles.sqlite');
  const profiles = new PlayerProfileStore(path);
  const sessions = new PilotSessionStore(path);
  const pilots = Array.from({ length: 3 }, (_, i) => {
    const session = sessions.issue(undefined, false);
    profiles.getOrCreate(session.pilotId, 'Test Pilot ' + i);
    return session;
  });
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address() as { port: number };
  await new Promise<void>(done => probe.close(() => done()));
  const server = spawn(process.execPath, ['--import', 'tsx', 'server/src/index.ts'], {
    cwd: resolve(import.meta.dirname, '../..'),
    env: { ...process.env, PORT: String(port), AIRPORT_CHAOS_PROFILE_DB: path, NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const sockets: WebSocket[] = [];
  t.after(async () => {
    for (const socket of sockets) socket.terminate();
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit');
      server.kill('SIGTERM');
      await exited;
    }
    rmSync(dir, { recursive: true, force: true });
  });
  let ready = false;
  server.stdout.on('data', chunk => { ready ||= String(chunk).includes('healthy and listening'); });
  server.stderr.resume();
  await waitFor(() => ready || undefined, 'isolated server ready', 20000);
  async function connect(index: number, mode = 'free-fly') {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/?city=dallas&launchMode=${mode}&protocol=${PROTOCOL_VERSION}`, {
      origin: `http://127.0.0.1:${port}`, headers: { Cookie: 'airport_chaos_session=' + pilots[index].cookie },
    });
    sockets.push(socket);
    const packets: Packet[] = [];
    socket.on('message', raw => packets.push(JSON.parse(String(raw))));
    const id = await waitFor(() => packets.find(p => p.type === 'welcome')?.playerId, 'welcome');
    return { id, packets, socket, send: (m: object) => socket.send(JSON.stringify(m)) };
  }

  const a = await connect(0);
  const b = await connect(1);
  const solo = await connect(2, 'solo-free-fly');
  const invite = (opponentId: string) => a.send({ type: 'pvpChallengeInvite', opponentId, mode: 'dogfight' });
  invite(a.id);
  invite(solo.id);
  invite(b.id);
  const pending = await waitFor(() => b.packets.find(p => p.type === 'pvpChallengeInvite')?.challenge, 'public invitation');
  assert.equal(pending.challengerId, a.id);
  assert.equal(pending.opponentId, b.id);
  assert.ok(!solo.packets.some(p => p.type === 'pvpChallengeInvite'));

  // The client sends aim samples even when no target is in the reticle.
  a.send({ type: 'lock', aimHorizontal: 0, aimVertical: 0 });
  await waitFor(() => a.packets.find(p => p.type === 'lockState'), 'server aim update');
  b.send({ type: 'pvpChallengeResponse', challengeId: pending.id, accept: true });
  b.send({ type: 'lock', aimHorizontal: 0, aimVertical: 0 });
  for (const peer of [a, b]) {
    await waitFor(() => peer.packets.find(p => p.challenge?.id === pending.id && p.challenge.status === 'active'), 'challenge started');
    assert.ok(!peer.packets.some(p => p.type === 'pvpChallengeCancelled'));
  }
  b.socket.terminate();
  await waitFor(() => a.packets.find(p => p.type === 'remove' && p.playerId === b.id), 'old peer removed');
  assert.equal(a.packets.filter(p => p.type === 'pvpChallengeCancelled' && p.challengeId === pending.id).length, 1);

  const rejoined = await connect(1);
  invite(rejoined.id);
  const next = await waitFor(() => rejoined.packets.find(p => p.type === 'pvpChallengeInvite')?.challenge, 'new invitation');
  assert.notEqual(next.id, pending.id);
  a.socket.close();
  await waitFor(() => rejoined.packets.find(p => p.type === 'pvpChallengeCancelled' && p.challengeId === next.id),
    'pending invitation released when challenger leaves');
  await waitFor(() => rejoined.packets.find(p => p.type === 'leaderboard' && p.players?.length === 1 &&
    p.players[0].playerId === rejoined.id), 'only the connected public pilot stays on the roster');
});
