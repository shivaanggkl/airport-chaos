import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { legacyProfile, pilotGuard, validPilotId } from '../../client/src/profile-sync.ts';
import { sameProfileWriter } from './auth-request-security.ts';
import { PlayerProfileStore } from './player-profiles.ts';

const a = 'synthetic-pilot-0001', b = 'synthetic-pilot-0002', old = 'legacy-client-id-0001';
const saved = { version: 1, displayName: 'Sky Ace', selectedAircraft: 'privateJet', credits: 1234, bestScore: 77, muted: false };
const profiles = new PlayerProfileStore(':memory:');
const first = profiles.getOrCreate(a, 'Pilot');
const second = profiles.createFreshGuest(b);
const reply = (data, ok = true) => ({ ok, json: async () => data });
const noop = () => {};

// Exercise the actual menu and flight handlers with in-memory storage and
// controlled responses, without starting a browser, a game or an HTTP server.
function handlers(file, sections) {
  const source = readFileSync(new URL('../../client/src/' + file, import.meta.url), 'utf8');
  const selected = sections.map(([from, to]) => {
    const start = source.indexOf(from), end = source.indexOf(to, start + 1);
    assert.ok(start >= 0 && end > start, from);
    return source.slice(start, end);
  }).join('\n');
  return new vm.Script(ts.transpileModule(selected, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText);
}
const hub = handlers('bootstrap.ts', [
  ['function identity(): GarageIdentity', 'function recordGarageBusinessEvent'],
  ['function cacheAuthoritativeProfile', '// Phase 1 entry flow'],
  ['function applyAuthoritativeHomeProfile', 'function normalizeGarageProfile'],
  ['async function abandonHubMission', 'async function refreshRewardedAdStatus'],
]);
const flight = handlers('main.ts', [
  ['function isNetworkProfile(', 'let serverProfile:'],
  ['function flightPilotGuard()', 'let screenplayFlightPaused'],
]);
function menu(cache, send, reviewSandbox = false) {
  const calls = [];
  const closed = { isOpen: () => false };
  const ctx = vm.createContext({
    crypto: { randomUUID: () => 'generated-client-0001' }, PLAYER_STORAGE_KEY: 'fixture',
    localStorage: { getItem: () => cache, setItem: (_, value) => { cache = value; } },
    legacyProfile, pilotGuard, validPilotId, pendingImport: undefined, reviewSandbox,
    setPendingImport: value => { ctx.pendingImport = value; },
    apiUrl: path => path, apiFetch: (path, init) => { calls.push({ path, ...init }); return send(path, init); },
    authoritativeHomeProfile: undefined, garageProfile: {}, normalizeGarageProfile: p => p,
    nativePush: undefined, entryState: 'STARTUP', hubAccount: { state: 'guest' },
    homeHangar: { setSkyDuelEnabled: noop, update: noop }, homeHangarData: noop, refreshAppHeaderIdentity: noop,
    garage: { ...closed, setPurchaseRecoveryEnabled: noop, setTokenCommerce: noop },
    gameStore: { ...closed, setTokenAvailability: noop }, skyTokenStore: { ...closed, close: noop },
    hubPilotMenu: { ...closed, refresh: noop }, hubPilotMenuData: noop, setPendingReferralCode: noop,
    hubRefreshGeneration: 0, rewardedAdPollGeneration: 0, hubProviders: undefined, freeIosBuild: true, appStoreRelease: false,
    syncRewardClock: noop, refreshSkyTokenCatalog: noop, refreshRewardedAdStatus: noop,
  });
  hub.runInContext(ctx);
  return { ctx, calls, cache: () => cache };
}

test('fresh, malformed, generated-only and server caches never hint or upload, even on a pending response', async () => {
  for (const raw of [null, 'null', '{', '{}', JSON.stringify({ version: 1, pilotId: old }),
    JSON.stringify({ ...saved, pilotId: old, displayName: 'Pilot', selectedAircraft: 'trainer' }),
    JSON.stringify({ ...saved, pilotId: 'invalid' }), JSON.stringify({ ...saved, version: 2 }),
    JSON.stringify({ ...saved, pilotId: old, serverBacked: true })]) {
    const f = menu(raw, () => reply(first));
    assert.equal(f.cache(), raw);
    await f.ctx.loadGarageProfile();
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].headers, undefined);
    assert.equal(f.calls[0].body, undefined);
    assert.equal(f.ctx.pendingImport, undefined);
  }
  const offline = menu(null, () => reply({}, false));
  await assert.rejects(offline.ctx.loadGarageProfile(), /unavailable/);
  assert.equal(offline.cache(), null);
});

test('App Review never imports a legacy profile or submits its old pilot as a hint', async () => {
  const f = menu(JSON.stringify({ ...saved, pilotId: old }), () => reply(first), true);
  const updated = await f.ctx.loadGarageProfile();
  assert.equal(updated.pilotId, a);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].headers, undefined);
  assert.equal(f.calls[0].body, undefined);
  assert.equal(f.ctx.pendingImport, undefined);
});

test('both v1 formats migrate only name and selection to the issued pilot, without granting currency or aircraft', async () => {
  for (const record of [saved, { ...saved, pilotId: old, discoveries: { city: ['sample'] }, totalDistance: 100 }]) {
    const store = new PlayerProfileStore(':memory:');
    const before = store.getOrCreate(a, 'Pilot');
    const f = menu(JSON.stringify(record), (_, request) => request.method === 'POST'
      ? reply(store.importLegacy(a, JSON.parse(request.body).legacy)) : reply(before));
    const updated = await f.ctx.loadGarageProfile();
    assert.equal(f.calls.length, 2);
    assert.equal(f.calls[0].headers['X-Expected-Pilot'], record.pilotId ?? 'generated-client-0001');
    assert.equal(f.calls[1].headers['X-Expected-Pilot'], a);
    assert.deepEqual(JSON.parse(f.calls[1].body), { legacy: { pilotName: 'Sky Ace', selectedAircraft: 'privateJet' } });
    assert.equal(updated.pilotName, 'Sky Ace');
    assert.equal(updated.legacyImportPending, false);
    assert.equal(updated.selectedAircraft, 'trainer');
    assert.equal(updated.credits, before.credits);
    assert.equal(updated.score, before.score);
    assert.equal(legacyProfile(JSON.parse(f.cache())), undefined);
    assert.equal(f.ctx.pendingImport, undefined);
  }
});

test('lost first response keeps the legacy guest bound for retry, never for a replacement pilot', async () => {
  const raw = JSON.stringify({ ...saved, pilotId: old });
  const f = menu(raw, path => path === '/api/profile' ? reply({}, false) : reply({ account: { state: 'guest' }, profile: first }));
  await assert.rejects(f.ctx.loadGarageProfile());
  await f.ctx.refreshHubPilotData();
  assert.equal(f.calls[1].headers['X-Expected-Pilot'], old);
  assert.equal(f.ctx.pendingImport.pilotId, a);
  assert.equal(f.cache(), raw);
  f.ctx.applyAuthoritativeHomeProfile(second, true);
  assert.equal(f.ctx.pendingImport, undefined);
  assert.equal(JSON.parse(f.cache()).pilotId, b);
});

test('welcome sends a pending import only to its verified guest and never uploads progress', () => {
  const welcome = handlers('main.ts', [
    ["    if (clientAccount.state === 'guest' && message.profile.legacyImportPending", '    if ((airAssaultMode || portalEligible)'],
  ]);
  const sent = [];
  const ctx = vm.createContext({
    pendingImport: { pilotId: a, legacy: legacyProfile(saved) }, sessionPilot: a,
    identityTransitionInProgress: false, legacyImportSent: false, clientAccount: { state: 'guest' },
    message: { profile: first, pilotId: a }, socket: { send: body => sent.push(JSON.parse(body)) },
    applyServerProfile: noop,
  });
  ctx.clientAccount.state = 'account';
  welcome.runInContext(ctx);
  ctx.clientAccount.state = 'guest';
  ctx.pendingImport.pilotId = b;
  welcome.runInContext(ctx);
  ctx.pendingImport.pilotId = a;
  ctx.sessionPilot = b;
  welcome.runInContext(ctx);
  assert.deepEqual(sent, []);
  ctx.sessionPilot = a;
  welcome.runInContext(ctx);
  welcome.runInContext(ctx);
  assert.deepEqual(sent, [{ type: 'profileImport', legacy: { pilotName: 'Sky Ace', selectedAircraft: 'privateJet' } }]);
});

test('failed or misdirected legacy POST cannot replace the original save', async () => {
  const raw = JSON.stringify(saved);
  for (const result of [reply({}, false), reply(second)]) {
    const f = menu(raw, (_, init) => init.method ? result : reply(first));
    await assert.rejects(f.ctx.loadGarageProfile());
    assert.equal(f.cache(), raw);
    assert.equal(f.ctx.authoritativeHomeProfile, undefined);
  }
});

test('hub abandonment ignores an old response even after switching away and back', async () => {
  let finish;
  const f = menu(null, () => new Promise(resolve => { finish = resolve; }));
  f.ctx.applyAuthoritativeHomeProfile(first, true);
  const action = f.ctx.abandonHubMission('milwaukee', 'attempt');
  assert.equal(f.calls[0].headers['X-Expected-Pilot'], a);
  f.ctx.applyAuthoritativeHomeProfile(second, true);
  f.ctx.applyAuthoritativeHomeProfile(first, true);
  finish(reply({ ...first, credits: first.credits + 123 }));
  await action;
  assert.equal(f.ctx.garageProfile.credits, first.credits);
});

test('training validates the response, the live session and the initiating flight after body decoding', async () => {
  let finish;
  const ctx = vm.createContext({ serverProfile: first, connectedPilot: a, sessionPilot: a, pilotGuard,
    identityTransitionInProgress: false, apiUrl: path => path, isAircraftType: type => type === 'trainer',
    apiFetch: async (_, init) => {
      assert.equal(init.headers['X-Expected-Pilot'], a);
      assert.equal(JSON.parse(init.body).tutorialSlides.action, 'start');
      return reply(first);
    } });
  flight.runInContext(ctx);
  assert.equal(await ctx.postTrainingSlides('start'), true);
  for (const result of [reply(second), reply({}, false), reply({})]) {
    ctx.apiFetch = async () => result;
    assert.equal(await ctx.postTrainingSlides('start'), false);
  }
  for (const status of [401, 403, 409]) {
    ctx.apiFetch = async () => ({ ok: false, status });
    await assert.rejects(ctx.updateFlightProfile({ abandonMission: {} }), /PILOT CHANGED/);
  }
  ctx.apiFetch = async () => ({ ok: false, status: 400 });
  assert.equal(await ctx.updateFlightProfile({ abandonMission: {} }), undefined, 'attempt errors still allow recovery');
  const decoding = new Promise(resolve => {
    ctx.apiFetch = async () => ({ ok: true, json: () => new Promise(done => { finish = done; resolve(); }) });
  });
  const pending = ctx.postTrainingSlides('start');
  await decoding;
  ctx.sessionPilot = b;
  finish(first);
  assert.equal(await pending, false);
  let sent = false;
  ctx.apiFetch = () => { sent = true; return reply(first); };
  assert.equal(await ctx.postTrainingSlides('start'), false);
  assert.equal(sent, false);
});

test('server checks the supplied pilot and re-resolved session, including guest-to-account transitions', () => {
  const guest = { pilotId: a, tokenHash: 'synthetic-session' };
  const signedIn = { ...guest, accountId: 'synthetic-account' };
  assert.equal(sameProfileWriter(a, guest, { ...guest }), true);
  assert.equal(sameProfileWriter(a, signedIn, { ...signedIn }), true);
  for (const expected of [undefined, '', [a, a], b]) assert.equal(sameProfileWriter(expected, guest, guest), false);
  for (const changed of [signedIn, { ...guest, pilotId: b }, { ...guest, tokenHash: 'switched' }])
    assert.equal(sameProfileWriter(a, guest, changed), false);
});

test('actual profile handler rechecks the session after a suspended body read before any write', async () => {
  // Only compile the profile route. Do not launch the server or open a socket.
  const source = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
  const start = source.indexOf("if (requestUrl.pathname === '/api/profile')");
  const end = source.indexOf("if (request.method !== 'GET' && request.method !== 'HEAD')", start);
  assert.ok(start > 0 && end > start);
  const route = new vm.Script(ts.transpileModule('(async () => {' + source.slice(start, end) + '})()', {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText);
  const session = { pilotId: a, tokenHash: 'synthetic-session' };
  const store = new PlayerProfileStore(':memory:');
  const initial = store.getOrCreate(a, 'Pilot');
  const other = store.createFreshGuest(b);
  async function update(expected, afterRead) {
    let status, current = session, resume;
    const body = new Promise(resolve => { resume = resolve; });
    const pending = route.runInNewContext({
      requestUrl: { pathname: '/api/profile' }, request: { method: 'POST', headers: { 'x-expected-pilot': expected } },
      response: { writeHead: code => { status = code; }, end: noop },
      authenticatedIdentity: () => ({ pilotId: a, session }), configuredWebOrigin: 'https://example.invalid',
      sameOriginJsonRequest: () => true, readJson: () => body, sameProfileWriter,
      pilotSessions: { resolveTokenHash: () => current }, profileStore: store,
      jsonResponse: (_, code) => { status = code; }, reconcilePaidFirehawk: profile => profile,
    });
    current = afterRead;
    resume({ legacy: { pilotName: 'Sky Ace', selectedAircraft: 'trainer' } });
    await pending;
    return status;
  }
  assert.equal(await update(undefined, session), 409);
  assert.equal(await update(b, session), 409);
  assert.equal(await update(a, undefined), 401);
  assert.equal(await update(a, { ...session, pilotId: b }), 409);
  assert.equal(await update(a, { ...session, accountId: 'new-account' }), 409);
  assert.equal(store.getOrCreate(a, 'Pilot').pilotName, initial.pilotName);
  assert.equal(store.getOrCreate(a, 'Pilot').legacyImportPending, true);
  assert.equal(await update(a, session), 200);
  const migrated = store.getOrCreate(a, 'Pilot');
  assert.equal(migrated.pilotName, 'Sky Ace');
  assert.equal(migrated.credits, initial.credits);
  assert.equal(migrated.legacyImportPending, false);
  assert.equal(store.getOrCreate(b, 'Pilot').pilotName, other.pilotName);
});
