import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { on, once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import WebSocket from 'ws';
import { PROTOCOL_VERSION } from '../../shared/protocol.mjs';
import { PlayerProfileStore } from './player-profiles.js';
import { maxRealtimePayload, RealtimeBudget, validRealtimeMessage } from './realtime-security.js';

test('flight input limits allow normal traffic and full discovery sync, then recover after bursts', () => {
  const budget = new RealtimeBudget();
  const ids = Array.from({ length: 256 }, () => '\u0001'.repeat(96));
  const sync = { type: 'profileProgress', progress: { discoveries: { dallas: ids, milwaukee: ids } } };
  const bytes = Buffer.byteLength(JSON.stringify(sync));
  assert.ok(bytes <= maxRealtimePayload);
  assert.ok(validRealtimeMessage(sync, bytes));
  assert.ok(budget.accept(bytes, 1000));
  for (let i = 1; i < 180; i++) assert.ok(budget.accept(400, 1100));
  assert.equal(budget.accept(400, 1200), false);
  assert.ok(budget.accept(400, 2000));
  assert.ok(budget.accept(maxRealtimePayload, 2100));
  assert.ok(budget.accept(maxRealtimePayload, 2100));
  assert.equal(budget.accept(maxRealtimePayload, 2100), false);
  assert.equal(validRealtimeMessage({ type: 'state', position: [], rotation: {} }, 80), false);
  assert.equal(validRealtimeMessage({ type: 'fire', targetId: {} }, 55), false);
  assert.equal(validRealtimeMessage({ type: 'fire' }, bytes), false);
  assert.equal(validRealtimeMessage({ type: 'profileReward', credits: 500 }, 100), false);
});

async function receiveProfile(socket: WebSocket, type: 'welcome' | 'profile') {
  for await (const [data] of on(socket, 'message', { close: ['close'], signal: AbortSignal.timeout(5_000) })) {
    const packet = JSON.parse(data.toString());
    if (packet.type === type) return packet.profile;
  }
  assert.fail(`Socket closed before ${type}`);
}

test('profile and flight requests enforce session ownership, origin and payload boundaries', { timeout: 30_000 }, async t => {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const address = probe.address();
  assert.ok(address && typeof address !== 'string');
  await new Promise<void>(resolve => probe.close(() => resolve()));
  const origin = `http://127.0.0.1:${address.port}`;
  const directory = mkdtempSync(join(tmpdir(), 'airport-request-security-'));
  const database = join(directory, 'profiles.sqlite');
  const legacy = new PlayerProfileStore(database).getOrCreate('legacy-pilot-000001', 'Legacy');
  const server = spawn(process.execPath, ['--import', 'tsx', 'server/src/index.ts'], {
    cwd: new URL('../../', import.meta.url),
    env: { NODE_ENV: 'test', PORT: String(address.port), AIRPORT_CHAOS_PROFILE_DB: database },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let socket: WebSocket | undefined;
  t.after(async () => {
    socket?.terminate();
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit');
      server.kill('SIGTERM');
      await exited;
    }
    rmSync(directory, { recursive: true, force: true });
  });
  let errors = '';
  server.stderr.on('data', data => errors += data);
  for await (const [data] of on(server.stdout, 'data', { close: ['end'], signal: AbortSignal.timeout(15_000) })) {
    if (data.toString().includes('healthy and listening')) break;
  }
  assert.equal(server.exitCode, null, errors);
  server.stdout.resume();

  const url = `${origin}/api/profile?pilotId=${legacy.pilotId}`;
  const guest = await fetch(url);
  assert.equal(guest.status, 200);
  const profile = await guest.json() as { pilotId: string; credits: number };
  assert.ok(profile.pilotId);
  assert.notEqual(profile.pilotId, legacy.pilotId);
  const cookie = guest.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie);
  const post = (body: string, session: string, source = origin) => fetch(url, {
    method: 'POST', headers: { Origin: source, Cookie: session, 'Content-Type': 'application/json' }, body,
  });
  assert.equal((await post('{}', '')).status, 401);
  assert.equal((await post('{"credits":999999}', cookie)).status, 400);
  const synced = await post('{"progress":{"credits":999999}}', cookie);
  assert.equal(synced.status, 200);
  assert.equal((await synced.json() as { credits: number }).credits, profile.credits);
  assert.equal((await post('{}', cookie, 'https://untrusted.invalid')).status, 403);
  assert.equal((await post('{', cookie)).status, 400);
  assert.equal((await post('[]', cookie)).status, 400);
  assert.equal((await post(JSON.stringify({ value: 'x'.repeat(16_384) }), cookie)).status, 413);

  const socketUrl = `ws://127.0.0.1:${address.port}/?city=milwaukee&protocol=${PROTOCOL_VERSION}`;
  socket = new WebSocket(socketUrl, { origin });
  assert.equal((await once(socket, 'close', { signal: AbortSignal.timeout(5_000) }))[0], 4003);
  socket = new WebSocket(socketUrl, { origin, headers: { Cookie: cookie } });
  assert.equal((await receiveProfile(socket, 'welcome')).pilotId, profile.pilotId);
  socket.send('{');
  socket.send(JSON.stringify({ type: 'unknown', credits: 999_999 }));
  socket.send(JSON.stringify({ type: 'profileProgress', progress: {} }));
  assert.equal((await receiveProfile(socket, 'profile')).credits, profile.credits);
  const closed = once(socket, 'close', { signal: AbortSignal.timeout(5_000) });
  socket.send('x'.repeat(maxRealtimePayload + 1));
  assert.equal((await closed)[0], 1009);
  assert.equal(await (await fetch(`${origin}/health`)).text(), 'ok');
});
