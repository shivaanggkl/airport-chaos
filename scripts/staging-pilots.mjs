// External, existing-session-only pilots. No local seeder, database or privileged API.
import { setMaxListeners } from 'node:events';
import { createHistogram } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';
import { competitiveModes, competitiveAircraftType } from '../shared/competitive-modes.mjs';
import { fireIntervalMs, PROTOCOL_VERSION } from '../shared/protocol.mjs';

const origin = 'https://airport-chaos-staging.onrender.com';
const endpoint = 'wss://airport-chaos-staging.onrender.com/';
const emptyModes = () => ({ 'free-fly': 0, missions: 0, 'air-assault': 0, 'sky-duel': 0 });
export class PilotError extends Error {}

// Only the recipient sees their own pilot ID. The opponent is identified by
// the temporary player ID from another verified Duel welcome in this run.
export function verifyDuelParticipants(card, playerId, pilotId, duelPlayers) {
  const isA = card.playerAId === playerId;
  const opponent = isA ? card.playerBId : card.playerAId;
  if (!duelPlayers.has(playerId) || !duelPlayers.has(opponent) || opponent === playerId ||
      (!isA && card.playerBId !== playerId) || (isA ? card.pilotAId : card.pilotBId) !== pilotId ||
      (isA ? card.pilotBId : card.pilotAId) !== opponent)
    throw new PilotError('Unexpected Duel participant');
}

// Keep funded fixtures first in the reusable pool. Round Duel to real pairs.
export function plan(scenario, count) {
  if (!['public', 'mixed'].includes(scenario) || !Number.isInteger(count) || count < 1 || count > 50)
    throw new PilotError('Invalid staging workload');
  if (scenario === 'public') return Array(count).fill('free-fly');
  const duel = count >= 5 ? 2 * Math.max(1, Math.round(count / 20)) : 0;
  const free = Math.max(1, Math.min(Math.round(count / 2), count - duel - 2));
  const journey = Math.round((count - duel - free) * .625);
  return Array.from({ length: count }, (_, i) => i < duel ? 'sky-duel' :
    i < duel + free ? 'free-fly' : i < duel + free + journey ? 'missions' : 'air-assault');
}

function rejectStatus(status, retryAfter) {
  const retry = Number(retryAfter) || Math.ceil((Date.parse(retryAfter) - Date.now()) / 1000);
  return new PilotError(status === 429 ? 'Staging rate limit' +
    (Number.isSafeInteger(retry) && retry > 0 ? ' (retry after ' + retry + 's)' : '') : 'Staging HTTP ' + status);
}

// Pair these client-side observations with accepted server movement. Takeoff,
// matchmaking, respawns and mission restarts contribute no active time.
export const motionWindowMs = 1500;
export function activity(mode) {
  let since, last = -Infinity, elapsed = 0;
  const active = now => since !== undefined && now - last <= motionWindowMs;
  const seconds = now => (elapsed + (since === undefined ? 0 : Math.min(last + motionWindowMs, now) - since)) / 1000;
  function pause(now) {
    elapsed = seconds(now) * 1000;
    since = undefined;
  }
  return {
    active, seconds, pause,
    reset(now) { since = active(now) ? now : undefined; elapsed = 0; },
    move(now, phase) {
      if (phase !== (mode === 'missions' ? 'RACING' : 'active')) return pause(now);
      if (!active(now)) { pause(now); since = now; }
      last = now;
    },
  };
}

function measurements() {
  return {
    messages: 0, bytes: 0, sentStates: 0, peakBufferedBytes: 0, unexpected: 0,
    reconnects: 0, arrivals: 0, shots: 0, respawns: 0, boosts: 0,
    results: { journey: 0, assault: 0, duel: 0 },
  };
}

let running = false;
export async function fly({ staging, pilots, scenario, stability, signal, fail, ...other }) {
  if (running || staging !== true || Object.keys(other).length || process.env.RENDER ||
      process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0' || !(signal instanceof AbortSignal) || signal.aborted ||
      typeof fail !== 'function' || !Array.isArray(pilots)) throw new PilotError('Explicit external staging run required');
  const modes = plan(scenario, pilots.length);
  const ids = new Set(), cookies = new Set();
  const roster = modes.map((mode, i) => {
    const { pilotId, cookie } = pilots[i] ?? {};
    if (typeof pilotId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(pilotId) || ids.has(pilotId) ||
        typeof cookie !== 'string' || !/^[a-zA-Z0-9_-]{40,128}$/.test(cookie) || cookies.has(cookie))
      throw new PilotError('Unique staging sessions and pilots required');
    ids.add(pilotId);
    cookies.add(cookie);
    return { mode, pilotId, meter: activity(mode), connected: false, transitionUntil: 0,
      headers: { Cookie: 'airport_chaos_session=' + cookie, Origin: origin, 'X-Expected-Pilot': pilotId } };
  });
  const duelPlayers = new Set();
  const control = new AbortController();
  const stop = AbortSignal.any([signal, control.signal]);
  setMaxListeners(0, stop);
  const wait = ms => sleep(ms, undefined, { signal: stop });
  const jobs = [];
  const rtt = createHistogram(), jitter = createHistogram(), lag = createHistogram();
  const p95 = histogram => histogram.count ? histogram.percentile(95) / 1000 : null;
  let stats = measurements(), joins = 0, totalResults = 0, flight, longestTickMs = 0;
  function snapshot() {
    const observedAt = Date.now(), now = performance.now(), modes = emptyModes(), activeSeconds = emptyModes();
    let connected = 0, active = 0, transitions = 0, driverMaxTickGapMs = longestTickMs;
    for (const r of roster) {
      if (r.connected) {
        connected++;
        // The relay callback can run before a delayed pilot timer. Include that pending gap.
        driverMaxTickGapMs = Math.max(driverMaxTickGapMs, now - r.lastTick);
      }
      if (r.connected && r.meter.active(now)) { active++; modes[r.mode]++; }
      else if (now < r.transitionUntil) transitions++;
      activeSeconds[r.mode] += r.meter.seconds(now);
    }
    return { ...stats, results: { ...stats.results }, joins, totalResults, active, modes, activeSeconds, connected, transitions,
      observedAt, driverMaxTickGapMs,
      rttP95Ms: p95(rtt), jitterMs: p95(jitter), driverLagP95Ms: p95(lag) };
  }
  function reset() {
    const now = performance.now();
    for (const r of roster) r.meter.reset(now);
    stats = measurements();
    longestTickMs = 0;
    rtt.reset(); lag.reset(); jitter.reset();
  }
  function failed(error) {
    if (stop.aborted) return;
    control.abort();
    // Raw HTTP and WS errors can carry credentials or player details.
    fail(error instanceof PilotError ? error.message : 'Staging pilot transport failed');
  }
  const deadline = setTimeout(() => failed(new PilotError('Staging pilot deadline')), 20 * 60_000);
  running = true;
  let closing;
  function close() {
    control.abort();
    return closing ??= Promise.allSettled(jobs).then(() => {
      clearTimeout(deadline);
      running = false;
    });
  }
  async function request(pilot, launch = false) {
    const res = await fetch(origin + (launch ? flight.mission + '/launch' : '/api/journey/dallas'), {
      headers: { ...pilot.headers, 'Content-Type': 'application/json' }, redirect: 'error',
      method: launch ? 'POST' : 'GET', body: launch ? '{}' : undefined,
      signal: AbortSignal.any([stop, AbortSignal.timeout(10_000)]),
    });
    if (!res.ok || res.headers.has('set-cookie')) {
      await res.body?.cancel();
      throw rejectStatus(res.status, res.headers.get('retry-after'));
    }
    return res.json();
  }
  async function participate(r, i) {
    await wait(i * 400);
    let visits = 0;
    while (!stop.aborted) {
      const attempt = r.mode === 'missions' ? (await request(r, true)).attempt : null;
      if (r.mode === 'missions' && (!attempt?.attemptId || attempt.missionId !== 'journey-dallas-01'))
        throw new PilotError('Journey launch failed');
      stop.throwIfAborted();
      await connect(r, i, attempt?.attemptId, visits++);
      if (!stop.aborted) await wait(1500);
    }
  }
  function connect(r, i, attemptId, visit) {
    const { advance, airport, course, ground, runway } = flight;
    const duel = r.mode === 'sky-duel', assault = r.mode === 'air-assault', free = r.mode === 'free-fly';
    const traveler = stability && i === modes.indexOf('free-fly');
    const reconnect = traveler && !visit;
    const url = new URL(endpoint);
    url.search = new URLSearchParams({ city: 'dallas', launchMode: r.mode, protocol: PROTOCOL_VERSION });
    if (attemptId) url.searchParams.set('journeyAttempt', attemptId);
    if (free) url.searchParams.set(visit ? 'resume' : 'newFreeFly', '1');
    const ws = new WebSocket(url, {
      headers: r.headers, followRedirects: false, rejectUnauthorized: true, handshakeTimeout: 10_000,
    });
    return new Promise((resolve, reject) => {
      let playerId, aircraftType, cityId, pose, phase, match, gate, lastPing, previousRtt;
      let tick = 0, sequence = 0, shot = 0, nextShot = 0, boostInputMs = 0, gateIndex = 0;
      let respawnAt, leg = 0, trips = 0, posedAt = 0, planned = false, terminate;
      r.lastTick = performance.now();
      function transition() {
        const now = performance.now();
        r.meter.pause(now);
        // A failed re-entry must not count as a normal transition indefinitely.
        r.transitionUntil = now + 30_000;
      }
      function send(type, payload) {
        ws.send(JSON.stringify({ type, ...payload }));
        stats.peakBufferedBytes = Math.max(stats.peakBufferedBytes, ws.bufferedAmount);
        if (ws.bufferedAmount > 256 * 1024) throw new PilotError('Pilot backpressure');
      }
      function finish() {
        if (planned) return;
        planned = true;
        transition();
        terminate = setTimeout(() => ws.terminate(), 2000);
        ws.close(1000, 'Exit flight');
      }
      function setPose(value) {
        pose = { position: { ...value.position }, heading: value.heading ?? value.rotation.y };
        leg = 0;
        posedAt = tick;
      }
      function state(boostActive = false) {
        if (boostActive) { boostInputMs += 100; stats.boosts++; }
        send('state', { stateSequence: ++sequence, position: pose.position, rotation: { x: 0, y: pose.heading, z: 0 },
          aircraftType, cityId, boostActive, boostInputMs });
        stats.sentStates++;
      }
      function result(kind) {
        totalResults++;
        stats.results[kind]++;
        transition();
      }
      function receive(m) {
        if (m.type === 'welcome') {
          clearTimeout(handshake);
          if (playerId || m.pilotId !== r.pilotId || m.protocolVersion !== PROTOCOL_VERSION || m.cityId !== 'dallas' ||
              m.tutorialMode || m.soloExploreSupported || !m.profile?.tutorial?.dallasUnlocked || m.skyDuelRecovery ||
              m.airAssaultSupported !== assault || m.competitiveFlight !== (free || duel))
            throw new PilotError('Wrong staging session or mode');
          ({ playerId, cityId, activeAircraftType: aircraftType } = m);
          gate = m.portalNavigation?.gate;
          if (visit && free) stats.reconnects++;
          if (duel) {
            const credits = m.profile.credits, fee = competitiveModes.skyDuel.entryCredits;
            if (!m.skyDuelStakesEnabled || !Number.isSafeInteger(credits) || credits < fee || credits > 1_000_000 - fee)
              throw new PilotError('Sky Duel pilot ineligible');
            if (typeof playerId !== 'string' || !playerId || duelPlayers.has(playerId))
              throw new PilotError('Invalid Duel player');
            duelPlayers.add(playerId);
            send('skyDuelQueue');
          } else {
            setPose(m.airborneSpawn ?? m.runwaySpawn ?? runway(m.spawnPosition));
            state();
            if (assault) send('airAssaultReady');
          }
        } else if (free && m.type === 'playerState' && m.playerId === playerId) phase = 'active';
        else if (attemptId && m.type === 'journeyAttempt') {
          if (m.attempt.attemptId !== attemptId) throw new PilotError('Wrong Journey attempt');
          phase = m.attempt.status;
          gateIndex = m.attempt.gateIndex;
          if (phase === 'COMPLETED' || phase === 'FAILED') { result('journey'); finish(); }
        } else if (duel && m.type === 'skyDuelSpawn') {
          setPose(m);
          state();
          if (!m.active) send('skyDuelReady');
        } else if (duel && m.type === 'skyDuelLoading') {
          verifyDuelParticipants(m, playerId, r.pilotId, duelPlayers);
          if (!m.matchId || (match && m.matchId !== match)) throw new PilotError('Unexpected Duel match');
          match = m.matchId;
          send('skyDuelPresentationReady');
        } else if (duel && m.type === 'skyDuelState') {
          if (!match || match !== m.matchId) throw new PilotError('Unexpected Duel match');
          phase = m.phase;
        } else if (duel && m.type === 'skyDuelResult') {
          if (!match || match !== m.matchId || m.practice || m.aiOpponent || m.outcome === 'CANCELLED')
            throw new PilotError('Invalid Duel result');
          result('duel');
          send('skyDuelResultSeen', { matchId: match });
          send(m.rematchAvailable ? 'skyDuelRematchReady' : 'skyDuelQueue', { matchId: match });
          pose = phase = match = undefined;
        } else if (assault && m.type === 'airAssault') {
          phase = m.phase;
          if (phase === 'finished') { result('assault'); finish(); }
        } else if (['skyDuelError', 'journeyUnavailable', 'protocolMismatch'].includes(m.type) ||
            (m.type === 'skyDuelRematchState' && m.available === false)) {
          throw new PilotError('Mode rejected');
        } else if (m.type === 'destroyed' && m.playerId === playerId) {
          pose = undefined;
          transition();
          if (free) respawnAt = tick + 20;
        } else if (free && m.type === 'respawn' && m.playerId === playerId) {
          stats.respawns++;
          setPose({ position: m.spawnPosition, heading: m.spawnHeading });
          state();
        } else if (traveler && m.type === 'portalTransition') {
          const payload = { transitionId: m.id };
          if (m.phase === 'APPROVED') {
            send('portalTransit', payload);
            send('portalReady', payload);
          } else if (m.phase === 'COMMITTED') send('portalArrived', payload);
          else if (m.phase === 'ARRIVED') {
            stats.arrivals++;
            trips++;
            cityId = m.cityId;
            gate = m.navigation.gate;
            setPose(m.pose);
            leg = 1;
          } else if (m.phase === 'CANCELLED') throw new PilotError('City travel rejected');
        }
      }
      function update() {
        const now = performance.now(), gap = now - r.lastTick;
        longestTickMs = Math.max(longestTickMs, gap);
        lag.record(Math.max(1, Math.round((gap - 100) * 1000)));
        r.lastTick = now;
        if (!playerId || planned || ws.readyState !== WebSocket.OPEN) return;
        tick++;
        if (tick % 20 === 1 && !lastPing) { lastPing = now; ws.ping(); }
        if (lastPing && now - lastPing > 8000) throw new PilotError('Pilot ping timeout');
        if (reconnect && tick === 2400) return finish();
        if (respawnAt === tick) send('respawn');
        if (assault && tick === 13) send('airAssaultSkip');
        if (!pose || (assault && !['takeoff', 'active'].includes(phase)) || (duel && phase !== 'active')) return;
        const p = pose.position, { x, y, z } = p;
        const elapsed = tick - posedAt;
        if (attemptId) {
          if (tick === 35) send('journeyCountdownComplete', { attemptId });
          if (phase !== 'RACING' || !course[gateIndex]) return;
          advance(pose, course[gateIndex], 65 + i % 10);
          state();
        } else if (traveler && visit && trips < 2) {
          if (!leg && advance(pose, { ...gate, z: gate.z - gate.normal.z * 3000 }, 120)) leg++;
          if (leg === 1 && advance(pose, gate, 25)) {
            state();
            send('portalEnter');
            leg++;
            transition();
            return;
          } else if (leg < 2) state();
        } else {
          if (phase === 'takeoff') {
            p.z -= 9;
            if (elapsed > 80) p.y += 1.5;
          } else if (assault) {
            const angle = elapsed * .009 + i * .24;
            advance(pose, { x: airport.x + 5000 * Math.cos(angle), y: ground + 800 + 100 * Math.sin(angle),
              z: airport.z - 3000 + 5000 * Math.sin(angle) }, 65);
          } else {
            // Nearby opposing passes, with damage and respawn eligibility owned by the game.
            const direction = leg || (duel ? z < airport.z ? 1 : -1 : i % 2 ? 1 : -1);
            const lane = duel ? 0 : Math.floor(i / 2) % 6 * 400;
            leg = advance(pose, { x: airport.x + lane, y: ground + 700, z: airport.z + direction * 2200 }, 22)
              ? -direction : direction;
          }
          state(phase === 'active' && (tick + i * 15) % 250 < 10);
          send('lock', { aimHorizontal: 0, aimVertical: 0 });
          if (elapsed > 90 && now >= nextShot && (!free || (tick + i * 10) % 100 < 30)) {
            send('fire', { clientShotId: 'p' + i + '-' + (++shot), stateSequence: sequence });
            stats.shots++;
            nextShot = now + fireIntervalMs(assault ? aircraftType : competitiveAircraftType);
          }
        }
        if (x !== p.x || y !== p.y || z !== p.z) {
          r.meter.move(now, phase);
          if (r.meter.active(now)) r.transitionUntil = 0;
        }
      }
      const handshake = setTimeout(() => failed(new PilotError('Pilot welcome timeout')), 15_000);
      const timer = setInterval(() => { try { update(); } catch (error) { failed(error); } }, 100);
      stop.addEventListener('abort', finish, { once: true });
      ws.on('open', () => { joins++; r.connected = true; });
      ws.on('pong', () => {
        if (!lastPing) return;
        const sample = Math.round((performance.now() - lastPing) * 1000);
        rtt.record(Math.max(1, sample));
        if (previousRtt !== undefined) jitter.record(Math.max(1, Math.abs(sample - previousRtt)));
        previousRtt = sample;
        lastPing = undefined;
      });
      ws.on('message', data => {
        stats.messages++;
        stats.bytes += data.length;
        if (planned || stop.aborted) return;
        try {
          // High volume peer transforms need no JSON decoding.
          if (!/^\{"type":"(state|projectileSpawn|projectileRemove)"/.test(data.subarray(0, 32).toString()))
            receive(JSON.parse(data));
        } catch (error) { failed(error); }
      });
      ws.on('unexpected-response', (_request, res) => {
        failed(rejectStatus(res.statusCode, res.headers['retry-after']));
        res.destroy();
      });
      ws.on('error', failed);
      ws.on('close', () => {
        clearInterval(timer);
        clearTimeout(handshake);
        clearTimeout(terminate);
        stop.removeEventListener('abort', finish);
        if (duel) duelPlayers.delete(playerId);
        r.connected = false;
        r.meter.pause(performance.now());
        if (planned || stop.aborted) return resolve();
        stats.unexpected++;
        reject(new PilotError('Unexpected pilot disconnect'));
      });
    });
  }
  try {
    // /api/profile and /api/auth/status may issue a fresh guest on expired
    // cookies. Journey GET requires a valid session, and never creates one.
    for (const pilot of roster) {
      const progress = await request(pilot);
      if (progress.eligible !== true) throw new PilotError('Staging onboarding or aircraft ineligible');
    }
    flight = await import('./performance-flight.mjs');
    stop.throwIfAborted();
    roster.forEach((pilot, index) => jobs.push(participate(pilot, index).catch(failed)));
    stop.addEventListener('abort', close, { once: true });
    return { snapshot, reset, close };
  } catch (error) {
    await close();
    throw error instanceof PilotError ? error : new PilotError('Pilot preflight interrupted or failed');
  }
}
