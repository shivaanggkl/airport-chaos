import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import * as missions from '../../shared/journey-mission.mjs';
import { botFireIntervalMs, fireIntervalMs, nextFireDelayMs } from '../../shared/protocol.mjs';

const { journeyMissionOrder } = missions;
const source = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
const functions = ['localFireBlockReason', 'fireWeaponOnce', 'updateWeapons'].map(name =>
  ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(ast)).join('\n');
const compiled = ts.transpileModule(functions, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
function fixture(missionId) {
  const sent = [], blocked = [];
  const context = vm.createContext({
    journeyMode: true, journeyAttempt: { missionId, status: 'RACING', pausedAt: null },
    portalInTransit: false, cinematic: false, launchCinematicBlocksInput: () => context.cinematic,
    flightTutorial: { isOpen: () => false }, crashed: false, runStarted: true,
    localPlayerId: 'pilot', localLifeState: 'alive', skyDuelMode: false,
    connectionReady: () => true, fireCooldown: 0, aircraftType: 'trainer', fireIntervalMs, botFireIntervalMs, nextFireDelayMs,
    guidedTutorialActive: false, gameplayAircraftType: () => context.aircraftType,
    pendingFirePress: false, heldActions: new Set(['fire']), trainingSlides: { beginAction() {} },
    sendFireIntent: () => { sent.push('fire'); return true; }, reportFireBlocked: reason => blocked.push(reason),
  });
  vm.runInContext(compiled, context);
  return { context, sent, blocked };
}

test('every playable mission permits ordinary firing without changing aircraft cadence', () => {
  for (const id of journeyMissionOrder) {
    const { context, sent, blocked } = fixture(id);
    assert.equal(context.fireWeaponOnce(), true, id);
    assert.deepEqual(sent, ['fire'], id);
    assert.equal(context.fireCooldown, fireIntervalMs('trainer') / 1000);
    assert.equal(context.fireWeaponOnce(), false, `${id}: cooldown still applies`);
    assert.deepEqual(blocked, ['cooldown']);
  }
});

test('mission firing still respects cinematics, lifecycle and connection failures', () => {
  for (const [changes, expected] of [
    [{ cinematic: true }, 'cinematic'], [{ crashed: true }, 'invalid_state'],
    [{ localLifeState: 'respawning' }, 'protection'], [{ connectionReady: () => false }, 'socket'],
  ]) {
    const { context, sent, blocked } = fixture('journey-dallas-01');
    Object.assign(context, changes);
    assert.equal(context.fireWeaponOnce(), false);
    assert.deepEqual(sent, []);
    assert.deepEqual(blocked, [expected]);
  }
});

// Exercise the real message handler, replacing only geometry, dispatch and the
// clock. Both assisted hits and the ballistic fallback share this same guard.
const server = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
const handler = server.slice(server.indexOf("if (message.type === 'fire') {"), server.indexOf("if (message.type === 'eventJoin') {"));
const guard = ['fireBlockReason', 'recordPlayerShot'].map(name => {
  const start = server.indexOf('function ' + name + '(');
  return server.slice(start, server.indexOf('\n}', start) + 2);
}).join('\n');
const controller = ts.transpileModule(guard + '\nfunction fire(player, message) {\n' + handler + '\n}', {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function serverFixture(type) {
  const player = { pilotId: 'pilot', entityType: 'player', aircraftType: type, lifeState: 'alive', isBot: false,
    profile: {fighterTrial: {status: 'active'}} };
  const accepted = [];
  const ctx = vm.createContext({
    ...missions, fireIntervalMs, botFireIntervalMs, nextFireDelayMs, gameplayAircraftType: pilot => pilot.aircraftType,
    Date: {now: () => ctx.now}, playerId: 'test', playerJourneyAttempts: new Map(), players: new Map(), playerJourneyRunwayPrep: new Set(),
    pilotFireDeadlines: new Map(), runwayCombatProtected: () => false, logFireBlocked() {}, logLockShotReject() {},
    validFireTransform() {}, validatedShotAim: () => ({}), combatTransformFreshMs: 500, currentLockedTarget() {}, sendToPlayer() {},
    createAssistedShot: () => ctx.assisted && accepted.push(ctx.now),
    createProjectile: () => !ctx.full && accepted.push(ctx.now),
  });
  vm.runInContext(controller, ctx);
  let sequence = 0;
  const shoot = (now, id = String(++sequence), pilot = player) => {
    ctx.now = pilot.lastAcceptedTransformAt = now;
    ctx.fire(pilot, {type: 'fire', clientShotId: id, targetId: pilot.lockedTargetId});
  };
  return {accepted, player, ctx, shoot};
}

test('held fire delivers exact ten-second rates and absorbs ±15 ms jitter without banking shots', () => {
  for (const [type, count] of [['trainer',36], ['privateJet',42], ['fighter',66]]) {
    for (const fps of [30, 60, 120]) for (const jitter of [0, 15]) {
      const {context} = fixture(journeyMissionOrder[0]);
      const {shoot, accepted} = serverFixture(type);
      context.aircraftType = type;
      let frame = 0, seed = 7331;
      const seconds = jitter ? 60 : 10;
      context.sendFireIntent = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        shoot(1_800_000_000_000 + Math.round(100 + frame * 1000 / fps + jitter * (2 * seed / 2**32 - 1)));
        return true;
      };
      for (; frame < fps * seconds; frame++) context.updateWeapons(1 / fps);
      const expected = count * seconds / 10;
      if (jitter) assert.ok(accepted.length >= expected * .98 && accepted.length <= expected);
      else assert.equal(accepted.length, expected, type + ' at ' + fps + ' FPS');
      for (let i = 1; i < accepted.length; i++) {
        // 1 ms server tolerance plus the accumulated floating-point error at Unix epoch scale.
        assert.ok(accepted[i] - accepted[0] + 1.1 >= i * fireIntervalMs(type));
        assert.ok(accepted[i] - accepted[i - 1] >= fireIntervalMs(type) - 66);
      }
    }
  }
});

test('lock fallback, duplicate IDs, a replacement socket, stalls and failed launches cannot add shots', () => {
  const {shoot, accepted, player, ctx} = serverFixture('privateJet');
  const interval = fireIntervalMs('privateJet');
  const second = Math.ceil(1000 + interval);
  const third = Math.ceil(1000 + 2 * interval);
  player.lockedTargetId = 'target';
  ctx.assisted = true;
  shoot(1000, 'first');
  shoot(1100, 'again', {...player, nextPlayerFireAt: undefined});
  ctx.assisted = false;
  shoot(second, 'first');
  shoot(second, 'fallback');
  const deadline = player.nextPlayerFireAt;
  assert.ok(Math.abs(deadline - (1000 + 2 * interval)) < 1e-9);
  ctx.full = true;
  shoot(third);
  assert.equal(player.nextPlayerFireAt, deadline);
  ctx.full = false;
  shoot(third);
  shoot(5000);
  shoot(5150);
  const afterStall = Math.ceil(5000 + interval);
  shoot(afterStall);
  assert.deepEqual(accepted, [1000,second,third,5000,afterStall]);
  const {context, sent} = fixture(journeyMissionOrder[0]);
  context.updateWeapons(1 / 60);
  context.updateWeapons(1);
  assert.equal(sent.length, 2);
  assert.equal(context.fireCooldown, fireIntervalMs('trainer') / 1000);
});

test('repeated taps on alternating sockets repay the one millisecond tolerance', () => {
  const {shoot, accepted, player} = serverFixture('privateJet');
  const secondSocket = {...player};
  for (let time = 1000; time <= 2000; time++) {
    shoot(time, undefined, time % 2 ? player : secondSocket);
  }
  assert.deepEqual(accepted, [1000, 1238, 1476, 1714, 1952]);
});

test('a pending Firehawk trial cannot fire or debit the first eligible shot', () => {
  const {shoot, accepted, player} = serverFixture('fighter');
  player.profile.fighterTrial.status = 'pending';
  shoot(1000);
  assert.equal(player.nextPlayerFireAt, undefined);
  player.profile.fighterTrial.status = 'active';
  shoot(1001);
  assert.deepEqual(accepted, [1001]);
  assert.equal(player.nextPlayerFireAt, 1001 + 1000 / 6.6);
});

test('tutorial and bot firing rates stay independent of player upgrades', () => {
  const {context} = fixture(journeyMissionOrder[0]);
  context.guidedTutorialActive = true;
  context.updateWeapons(1 / 60);
  assert.equal(context.fireCooldown, 1 / 3);
  const {shoot, player, ctx} = serverFixture('trainer');
  player.tutorialMode = true;
  shoot(1000);
  assert.equal(player.nextPlayerFireAt, 1000 + 1000 / 3);
  for (const [aircraft, rate] of [['trainer',3],['privateJet',4.8],['fighter',6.6],['cargo',4.2]]) {
    const bot = {...player, aircraftType:aircraft, isBot:true, lastFireAt:1000, tutorialMode:false};
    assert.equal(ctx.fireBlockReason(bot, 1000 + Math.floor(1000 / rate)), 'cooldown');
    assert.equal(ctx.fireBlockReason(bot, 1000 + Math.ceil(1000 / rate)), undefined);
  }
});
