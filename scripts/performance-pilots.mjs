// Synthetic loopback clients. Seed only a brand-new DB, then use ordinary
// HTTP and WebSocket actions in real time. No clock changes or QA commands.
import { closeSync, openSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';
import { PROTOCOL_VERSION, fireIntervalMs } from '../shared/protocol.mjs';
import { cityAirports } from '../shared/city-airports.mjs';
import { journeyDallas01 } from '../shared/journey-mission.mjs';
import { dallasElevationAt } from '../server/dist/dallas-elevation.js';
import { PlayerProfileStore } from '../server/dist/player-profiles.js';
import { PilotSessionStore } from '../server/dist/session-auth.js';

const airport = cityAirports.dallas.find(a => a.id === 'dfw');
const ground = dallasElevationAt(airport.x, airport.z);
const course = journeyDallas01.gates.map(g => ({ x: g.x, y: dallasElevationAt(g.x, g.z) + g.altitude, z: g.z }));
const mission = '/api/journey/dallas/mission-01';

// Only report controlled labels. Underlying HTTP/WS errors may carry headers.
class PilotError extends Error {}

export async function prepare({ db, count, scenario }) {
  if (!Number.isInteger(count) || count < 1 || count > 200 ||
      !['mixed', 'soak', 'public', 'combat', 'churn', 'portal'].includes(scenario)) throw Error('Invalid workload');
  closeSync(openSync(db, 'wx', 0o600));
  const conn = new DatabaseSync(db);
  try {
    const profiles = new PlayerProfileStore(db, false, false, conn);
    const sessions = new PilotSessionStore(db, conn);
    const mixed = scenario === 'mixed' || scenario === 'soak';
    const duel = mixed && count >= 6 ? 2 * Math.max(1, Math.round(count / 20)) : 0;
    const publicCount = mixed ? Math.round(count / 2) : count;
    const journey = Math.floor((count - duel - publicCount) * .625 + .5);
    return Array.from({ length: count }, (_, index) => {
      const mode = index < publicCount ? 'free-fly' : index < publicCount + journey ? 'missions' :
        index < count - duel ? 'air-assault' : 'sky-duel';
      const { cookie, pilotId } = sessions.issue(undefined, false);
      profiles.getOrCreate(pilotId, 'Pilot ' + index);
      // Existing test profiles, with completed onboarding and funds for rematches.
      profiles.setTutorialState(pilotId, 'started');
      conn.prepare("UPDATE pilot_tutorial_state SET status='completed',completed_at=? WHERE pilot_id=?").run(Date.now(), pilotId);
      if (mode === 'sky-duel') conn.prepare('UPDATE player_profiles SET credits=100000 WHERE pilot_id=?').run(pilotId);
      return { index, mode, cookie };
    });
  } finally { conn.close(); }
}

// Move toward a waypoint within the current aircraft's normal speed and turn
// limits. The server checks each swept crossing and owns all results.
function advance(pose, goal, step) {
  const p = pose.position;
  const dx = goal.x - p.x, dy = goal.y - p.y, dz = goal.z - p.z;
  const distance = Math.hypot(dx, dy, dz);
  if (!distance) return true;
  const fraction = Math.min(1, step / distance);
  const turn = Math.atan2(-dx, -dz) - pose.heading;
  pose.heading += Math.max(-.08, Math.min(.08, Math.atan2(Math.sin(turn), Math.cos(turn))));
  p.x += dx * fraction;
  p.y += dy * fraction;
  p.z += dz * fraction;
  return fraction === 1;
}

function runway(spawn) {
  return { position: { x: airport.x, y: ground, z: airport.z + airport.runwayLength * .32 + spawn.z - 45 }, heading: airport.heading };
}

export async function run({ pilots, origin, scenario, stats, signal }) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw Error('Only IPv4 loopback is allowed');
  const control = new AbortController();
  const stopped = () => control.signal.aborted;
  const jobs = [];
  const cleanup = async () => {
    control.abort();
    await Promise.allSettled(jobs);
  };
  signal.addEventListener('abort', cleanup, { once: true });
  if (signal.aborted) return cleanup;
  const wait = ms => sleep(ms, undefined, { signal: control.signal });
  const event = name => stats.event(name);
  async function pilot({ index, cookie, mode }, ready) {
    const headers = { Cookie: 'airport_chaos_session=' + cookie, Origin: origin, 'Content-Type': 'application/json' };
    const post = async path => {
      const response = await fetch(origin + path, { method: 'POST', headers, body: '{}', redirect: 'error',
        signal: AbortSignal.any([control.signal, AbortSignal.timeout(10_000)]) });
      if (!response.ok) throw new PilotError('HTTP ' + response.status + ' on ' + path);
      return response.json();
    };
    const portal = scenario === 'portal' || (scenario === 'soak' && index === 0);
    const churn = scenario === 'churn' || (scenario === 'soak' && index === 1 && mode === 'free-fly');
    const duel = mode === 'sky-duel', assault = mode === 'air-assault';
    const combat = scenario === 'combat' || duel;
    const ringStep = 70 + index % 13; // Stagger mission finishes without changing wall clocks.
    let visits = 0;
    // Spread one legitimate claim per profile over time, below the per-IP cap.
    const claimAt = Date.now() + 75_000 + Math.floor(index / 30) * 900_000 +
      Math.floor(index % 30 / 2) * (scenario === 'soak' ? 15_000 : 5_000);
    let claimed = !['soak', 'mixed'].includes(scenario);
    await wait(index * 24);
    while (!stopped()) {
      const attemptId = mode === 'missions' ? (await post(mission + '/launch')).attempt.attemptId : undefined;
      const launchMode = churn && visits % 2 ? 'solo-free-fly' : mode;
      const url = new URL(origin.replace('http:', 'ws:'));
      url.searchParams.set('city', 'dallas');
      url.searchParams.set('launchMode', launchMode);
      url.searchParams.set('protocol', PROTOCOL_VERSION);
      if (attemptId) url.searchParams.set('journeyAttempt', attemptId);
      // Bind real loopback addresses, never spoof forwarding headers. Above
      // the IPv4 + IPv6 pair the host must have additional IPv4 aliases.
      const group = Math.floor(index / 60);
      if (group === 1) url.hostname = 'localhost';
      const address = group === 1 ? {
        family: 6, localAddress: '::1', lookup: (_, options, done) =>
          options.all ? done(null, [{ address: '::1', family: 6 }]) : done(null, '::1', 6),
      } : { localAddress: '127.0.0.' + Math.max(1, group) };
      const ws = new WebSocket(url, { ...address, headers: { ...headers, Origin: 'http://' + url.host },
        followRedirects: false, handshakeTimeout: 10_000 });
      await new Promise((resolve, reject) => {
        let playerId, aircraftType, cityId, pose, gate;
        let phase, tick = 0, sequence = 0, shot = 0, nextShot = 0, boostInputMs = 0;
        let respawnAt, phaseStart = 0, gateIndex = 0, leg = 0, planned = false;
        const send = (type, payload) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          const data = JSON.stringify({ type, ...payload });
          ws.send(data);
          stats.sent(type, Buffer.byteLength(data));
        };
        function finish() {
          planned = true;
          ws.close();
        }
        function fail(error) {
          if (!stopped()) reject(error);
          ws.terminate();
        }
        function setPose(value) {
          pose = { position: { ...value.position }, heading: value.heading ?? value.rotation.y };
          phaseStart = tick;
          leg = 0;
        }
        function state(boostActive = false) {
          if (boostActive) boostInputMs += 100;
          send('state', { stateSequence: ++sequence, position: pose.position, rotation: { x: 0, y: pose.heading, z: 0 },
            aircraftType, cityId, boostActive, boostInputMs });
        }
        function receive(data) {
          const type = data.subarray(0, 100).toString().match(/"type":"([^"]+)"/)?.[1] ?? 'unknown';
          stats.received(type, data.length);
          if (type === 'state' || type === 'projectileSpawn' || type === 'projectileRemove') return;
          const m = JSON.parse(data);
          if (type === 'welcome') {
            clearTimeout(welcomeTimeout);
            ({ playerId, cityId, activeAircraftType: aircraftType } = m);
            gate = m.portalNavigation?.gate;
            event('welcome-' + launchMode);
            if (duel) {
              if (!m.skyDuelStakesEnabled) throw new PilotError('Isolated Sky Duel unavailable');
              send('skyDuelQueue');
            } else {
              setPose(m.airborneSpawn ?? runway(m.spawnPosition));
              state();
              if (assault) send('airAssaultReady');
            }
            ready.resolve();
          } else if (type === 'journeyAttempt') {
            if (m.attempt.gateIndex > gateIndex) event('gate');
            gateIndex = m.attempt.gateIndex;
            if (['COMPLETED', 'FAILED'].includes(m.attempt.status)) {
              event('journey-' + m.attempt.status);
              finish();
            }
          } else if (type === 'skyDuelLoading') {
            send('skyDuelPresentationReady');
          } else if (type === 'skyDuelSpawn') {
            setPose(m);
            state();
            if (!m.active) send('skyDuelReady');
          } else if (type === 'skyDuelState' || type === 'airAssault') {
            if (phase !== m.phase) { phase = m.phase; event(type + '-' + phase); }
            if (phase === 'finished') finish();
          } else if (type === 'skyDuelResult') {
            event('duelResult');
            pose = undefined;
            phase = undefined;
            send('skyDuelResultSeen', { matchId: m.matchId });
            send(m.rematchAvailable ? 'skyDuelRematchReady' : 'skyDuelQueue', { matchId: m.matchId });
          } else if (type === 'skyDuelError') {
            throw new PilotError('Sky Duel queue ' + m.reason);
          } else if (type === 'destroyed' && m.playerId === playerId) {
            event('destroyed');
            pose = undefined;
            if (!duel && !assault && !attemptId) respawnAt = tick + 20;
          } else if (type === 'respawn' && m.playerId === playerId) {
            event('respawn');
            setPose({ position: m.spawnPosition, heading: m.spawnHeading });
          } else if (type === 'portalTransition') {
            const payload = { transitionId: m.id };
            if (m.phase === 'APPROVED') {
              send('portalTransit', payload);
              send('portalReady', payload);
            } else if (m.phase === 'COMMITTED') {
              send('portalArrived', payload);
            } else if (m.phase === 'ARRIVED') {
              event('arrival-' + m.cityId);
              cityId = m.cityId;
              gate = m.navigation.gate;
              setPose(m.pose);
              leg = 1;
            }
          }
        }
        function update() {
          if (!playerId || planned) return;
          tick++;
          if (!claimed && Date.now() >= claimAt) {
            claimed = true;
            post('/api/daily-reward').then(() => event('freeReward')).catch(fail);
          }
          if (churn && tick >= 215 + index % 10 * 8) return finish();
          if (respawnAt === tick) send('respawn');
          if (assault && tick === 12) send('airAssaultSkip');
          if (!pose || (assault && phase !== 'takeoff' && phase !== 'active') || (duel && phase !== 'active')) return;
          const elapsed = tick - phaseStart;
          if (attemptId) {
            if (tick < 35) return;
            if (tick === 35) { send('journeyCountdownComplete', { attemptId }); event('journeyGo'); }
            if (course[gateIndex]) advance(pose, course[gateIndex], ringStep);
            state();
            return;
          }
          if (portal) {
            if (!leg && advance(pose, { x: gate.x, y: gate.y, z: gate.z - gate.normal.z * 3000 }, 130)) leg++;
            if (leg === 1 && advance(pose, gate, 25)) {
              state();
              send('portalEnter');
              leg++;
            } else if (leg < 2) state();
            return;
          }
          const p = pose.position;
          if (assault && phase === 'takeoff') {
            p.z -= 9;
            if (elapsed > 80) p.y += 1.5;
          } else if (combat) {
            // Opposing passes down parallel lanes. Weapons aim down the
            // lane, with damage, respawns and protection handled by the game.
            const x = airport.x + (duel ? 0 : Math.floor(index / 2) * 450);
            const sign = duel ? (p.z < airport.z ? 1 : -1) : index % 2 ? 1 : -1;
            const direction = leg || (leg = sign);
            if (advance(pose, { x, y: ground + 700, z: airport.z + direction * 2100 }, 22)) leg = -direction;
          } else {
            const angle = elapsed * .009 + index * .24;
            advance(pose, { x: airport.x + 5000 * Math.cos(angle), y: ground + 800 + 100 * Math.sin(angle),
              z: airport.z - 3000 + 5000 * Math.sin(angle) }, 65);
          }
          state(!combat && tick % 250 < 10);
          send('lock', { aimHorizontal: 0, aimVertical: 0 });
          const now = performance.now();
          if (elapsed > 90 && now >= nextShot && (combat || assault || (tick + index * 10) % 100 < 10)) {
            send('fire', { clientShotId: 'p' + index + '-' + (++shot), stateSequence: sequence });
            nextShot = now + fireIntervalMs(assault ? aircraftType : 'privateJet');
          }
        }
        const welcomeTimeout = setTimeout(() => fail(new PilotError('Welcome timeout')), 15_000);
        const timer = setInterval(() => { try { update(); } catch (error) { fail(error); } }, 100);
        control.signal.addEventListener('abort', finish, { once: true });
        ws.on('open', () => event('open'));
        ws.on('message', data => { try { receive(data); } catch (error) { fail(error); } });
        ws.on('error', fail);
        ws.on('close', code => {
          clearTimeout(welcomeTimeout);
          clearInterval(timer);
          control.signal.removeEventListener('abort', finish);
          event('close');
          if (planned || stopped()) return resolve();
          event('unexpected');
          reject(new PilotError('Unexpected local pilot close ' + code));
        });
      });
      event('exit');
      visits++;
      if (!stopped()) await wait(1500);
    }
  }
  const welcomes = pilots.map(config => {
    const ready = Promise.withResolvers();
    jobs.push(pilot(config, ready).catch(error => {
      if (!stopped()) {
        const reason = error instanceof PilotError ? error.message : (error.code || error.name || 'unknown');
        event('error');
        event('pilotFailed');
        event('failure-' + reason);
        ready.reject(new PilotError(reason));
      }
    }));
    return ready.promise;
  });
  try { await Promise.race([Promise.all(welcomes), new Promise((_, reject) =>
    signal.addEventListener('abort', () => reject(new PilotError('Startup interrupted')), { once: true }))]); }
  catch (error) { await cleanup(); throw error; }
  return cleanup;
}
