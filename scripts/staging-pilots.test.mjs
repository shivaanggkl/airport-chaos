import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import https from 'node:https';
import { Duplex, PassThrough } from 'node:stream';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import WebSocket from 'ws';
import { PROTOCOL_VERSION } from '../shared/protocol.mjs';
import { activity, fly, plan, verifyDuelParticipants } from './staging-pilots.mjs';

const pilots = Array.from({ length: 5 }, (_, i) => ({ pilotId: 'pilot' + i, cookie: String(i).repeat(43) }));
const options = { staging: true, pilots, scenario: 'mixed', signal: new AbortController().signal, fail: assert.fail };

test('staging only, unique existing credentials and real Duel pairs within the ceiling', async t => {
  const requests = t.mock.method(globalThis, 'fetch', assert.fail);
  for (const changes of [{ staging: false }, { origin: 'https://example.invalid' }, { pilots: Array(51).fill(pilots[0]) },
    { pilots: [pilots[0], { ...pilots[1], pilotId: pilots[0].pilotId }] },
    { pilots: [pilots[0], { ...pilots[1], cookie: pilots[0].cookie }] }])
    await assert.rejects(fly({ ...options, ...changes }));
  assert.equal(requests.mock.callCount(), 0);
  for (const count of [5, 6, 8, 10, 15, 20, 25, 30, 32, 35, 50]) {
    const modes = plan('mixed', count);
    assert.equal(modes.length, count);
    assert.equal(new Set(modes).size, 4);
    assert.equal(modes.filter(m => m === 'sky-duel').length % 2, 0);
    assert.deepEqual(plan('public', count), Array(count).fill('free-fly'));
  }
});

test('Duel rejects a mismatched recipient, private peer ID, self or unverified peer', () => {
  const players = new Set(['socketA', 'socketB', 'socketC']);
  const card = { playerAId: 'socketA', playerBId: 'socketB', pilotAId: 'pilot0', pilotBId: 'socketB' };
  for (const changes of [{ pilotAId: 'pilot1' }, { pilotBId: 'pilot1' }, { playerAId: 'socketC' },
    { playerBId: 'socketA', pilotBId: 'socketA' }, { playerBId: 'unknown', pilotBId: 'unknown' }])
    assert.throws(() => verifyDuelParticipants({ ...card, ...changes }, 'socketA', 'pilot0', players),
      /Unexpected Duel participant/);
});

test('warm-up, idle, matchmaking and respawn time are excluded', () => {
  const pilot = activity('sky-duel');
  pilot.move(0, 'loading');
  assert.equal(pilot.active(100), false);
  pilot.move(500, 'active');
  pilot.reset(800);
  pilot.move(1200, 'active');
  assert.equal(pilot.active(1300), true);
  pilot.pause(1600);
  assert.equal(pilot.seconds(2100), .8);
  pilot.move(4000, 'active');
  assert.equal(pilot.active(5500), true);
  assert.equal(pilot.active(5501), false);
  assert.equal(pilot.active(5600), false);
  assert.equal(pilot.seconds(6000), 2.3);
});

test('preflight never enrolls, follows redirects or retries a blocked pilot', async t => {
  const get = t.mock.method(globalThis, 'fetch', async (url, config) => {
    assert.equal(url, 'https://airport-chaos-staging.onrender.com/api/journey/dallas');
    assert.equal(config.redirect, 'error');
    return new Response(null, { status: 429, headers: { 'Retry-After': '120' } });
  });
  await assert.rejects(fly(options), /retry after 120s/);
  assert.equal(get.mock.callCount(), 1);
  get.mock.mockImplementation(async () => Response.json({ eligible: false }));
  await assert.rejects(fly(options), /ineligible/);
  get.mock.mockImplementation(async () => new Response(null, { status: 401 }));
  await assert.rejects(fly(options), /401/);
});

// Exercise the real ws client and frame parser without opening a network socket.
// The driver uses the same server/dist elevation data as the local workload.
test('a welcome alone never counts, each active mode needs motion, cancellation closes all peers',
  { timeout: 10_000 }, async t => {
    const stop = new AbortController(), errors = [], peers = new Map();
    const queued = new Set();
    let rematches = 0;
    t.mock.method(globalThis, 'fetch', async (_url, init) => Response.json(init.method === 'POST'
      ? { attempt: { attemptId: 'attempt', missionId: 'journey-dallas-01' } } : { eligible: true }));
    t.mock.method(https, 'request', opts => {
      assert.equal(opts.host, 'airport-chaos-staging.onrender.com');
      assert.equal(opts.defaultPort, 443);
      assert.equal(opts.followRedirects, false);
      const req = new EventEmitter();
      req.end = () => queueMicrotask(() => {
        const incoming = new PassThrough(), outgoing = new PassThrough();
        const peer = new WebSocket(null, undefined, {});
        peer.setSocket(Duplex.from({ readable: outgoing, writable: incoming }), Buffer.alloc(0), {});
        const accept = createHash('sha1').update(opts.headers['Sec-WebSocket-Key'] +
          '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
        req.emit('upgrade', { headers: { upgrade: 'websocket', 'sec-websocket-accept': accept } },
          Duplex.from({ readable: incoming, writable: outgoing }), Buffer.alloc(0));
        const mode = new URLSearchParams(opts.path.split('?')[1]).get('launchMode');
        const pilotId = opts.headers['X-Expected-Pilot'];
        const duel = mode === 'sky-duel';
        const send = message => peer.send(JSON.stringify(message));
        const position = { x: 0, y: 100, z: 0 };
        peers.set(pilotId, { peer, send });
        send({ type: 'welcome', pilotId, playerId: duel ? 'socket-' + pilotId : pilotId, protocolVersion: PROTOCOL_VERSION,
          cityId: 'dallas', competitiveFlight: duel || mode === 'free-fly', airAssaultSupported: mode === 'air-assault',
          profile: { credits: 500, tutorial: { dallasUnlocked: true } }, skyDuelStakesEnabled: duel,
          activeAircraftType: 'trainer', airborneSpawn: { position, heading: 0 } });
        peer.on('message', data => {
          const { type } = JSON.parse(data);
          if (type === 'journeyCountdownComplete')
            send({ type: 'journeyAttempt', attempt: { attemptId: 'attempt', status: 'RACING', gateIndex: 0 } });
          if (type === 'airAssaultReady') send({ type: 'airAssault', phase: 'active' });
          if (type === 'skyDuelQueue' || type === 'skyDuelRematchReady') {
            if (type === 'skyDuelRematchReady') rematches++;
            const matchId = type === 'skyDuelQueue' ? 'match' : 'rematch';
            queued.add(pilotId);
            if (queued.size < 2) return;
            for (const id of queued) {
              const deliver = peers.get(id).send;
              deliver({ type: 'skyDuelSpawn', position, heading: 0 });
              deliver({ type: 'skyDuelLoading', matchId, playerAId: 'socket-pilot0', playerBId: 'socket-pilot1',
                pilotAId: id === 'pilot0' ? id : 'socket-pilot0', pilotBId: id === 'pilot1' ? id : 'socket-pilot1' });
              deliver({ type: 'skyDuelState', matchId, phase: 'active' });
            }
            queued.clear();
          }
        });
      });
      return req;
    });
    const run = await fly({ ...options, signal: stop.signal, fail: reason => errors.push(reason) });
    t.after(run.close);
    const deadline = performance.now() + 6500;
    while (!errors.length && run.snapshot().active < 4 && performance.now() < deadline) await wait(50);
    assert.deepEqual(errors, []);
    assert.equal(run.snapshot().modes['free-fly'], 0);
    peers.get('pilot2').send({ type: 'playerState', playerId: 'pilot2' });
    await wait(250);
    assert.equal(run.snapshot().active, 5);
    for (const id of ['pilot0', 'pilot1'])
      peers.get(id).send({ type: 'skyDuelResult', matchId: 'match', outcome: 'DRAW', rematchAvailable: true });
    peers.get('pilot3').send({ type: 'journeyAttempt', attempt: { attemptId: 'attempt', status: 'COMPLETED' } });
    peers.get('pilot4').send({ type: 'airAssault', phase: 'finished' });
    await wait(300);
    assert.equal(rematches, 2);
    assert.deepEqual(run.snapshot().results, { duel: 2, journey: 1, assault: 1 });
    assert.equal(run.snapshot().active, 3);
    assert.equal(run.snapshot().transitions, 2);
    run.reset();
    assert.equal(run.snapshot().messages, 0);
    assert.equal(run.snapshot().totalResults, 4);
    assert.equal(run.snapshot().joins, 5);
    const now = performance.now.bind(performance);
    t.mock.method(performance, 'now', () => now() + 1579);
    const stalled = run.snapshot();
    assert.equal(stalled.active, 0);
    assert.ok(stalled.driverMaxTickGapMs >= 1579);
    await wait(250);
    const resumed = run.snapshot();
    assert.equal(resumed.active, 3);
    assert.ok(resumed.driverMaxTickGapMs >= 1579);
    stop.abort();
    await run.close();
    assert.equal(run.snapshot().connected, 0);
    assert.deepEqual(errors, []);
  });
