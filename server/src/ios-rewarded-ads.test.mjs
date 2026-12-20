import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync('client/src/rewarded-ads.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const attempt = {
  provider: 'ADMOB', platform: 'ios', adUnitId: 'ca-app-pub-3940256099942544/1712485313',
  attemptId: 'attempt-1', customData: 'attempt-1', expiresAt: Date.now() + 60000, rewardCredits: 0,
};

function ios(internalTestFlight = false) {
  const api = {}, audio = [], loads = [];
  const state = { adult: false, consent: false, preparations: 0, options: 0, shown: 0 };
  const native = {
    async preparePrivacy() { state.preparations++; return { canRequestAds: state.consent }; },
    async getPrivacyStatus() { return { required: true, canRequestAds: state.consent }; },
    async showPrivacyOptions() { state.options++; return { required: true, canRequestAds: false }; },
    async loadAd(options) { loads.push(options); },
    async showAd() { state.shown++; return { state: 'qualified' }; },
    async discardAd() {},
  };
  const modules = {
    './transport': { internalTestFlight, iosCommercialAccess: async () => state.adult },
    './audio-manager': { audioManager: { setAdActive: value => audio.push(value) } },
    '@capacitor/core': {
      Capacitor: { getPlatform: () => 'ios', isNativePlatform: () => true },
      registerPlugin(name) { assert.equal(name, 'NativeRewardedAd'); return native; },
    },
  };
  const window = { setTimeout, clearTimeout };
  runInNewContext(code, { require: name => modules[name], exports: api, window });
  return { state, native, audio, loads, window, provider: api.rewardedAdProvider, privacy: api.rewardedAdPrivacy };
}

test('internal build, unknown age, invalid binding and refused UMP requests never load an ad', async () => {
  const internal = ios(true);
  assert.equal(internal.provider, undefined);
  assert.equal(internal.privacy, undefined);
  const f = ios();
  await assert.rejects(f.provider.load(attempt), /unavailable/);
  f.state.adult = true;
  await assert.rejects(f.provider.load({ ...attempt, customData: 'another-attempt' }), /unavailable/);
  assert.equal(f.state.preparations, 0);
  await assert.rejects(f.provider.load(attempt), /unavailable/);
  assert.equal(f.state.preparations, 1);
  assert.equal(f.loads.length, 0);
  assert.equal(f.state.shown, 0);
});

test('ad presentation rechecks access, preserves prior privacy choices and restores audio even on errors', async () => {
  const f = ios();
  f.state.adult = f.state.consent = true;
  await f.provider.load(attempt);
  assert.deepEqual({ ...f.loads[0] }, { adUnitId: attempt.adUnitId, customData: attempt.attemptId });
  f.state.adult = false;
  await assert.rejects(f.provider.show(), /unavailable/);
  assert.equal(f.state.shown, 0);
  assert.equal((await f.privacy.current()).required, true);
  await f.privacy.open();
  assert.equal(f.state.options, 1);
  f.state.adult = true;
  f.native.showAd = async () => { throw new Error('presentation refused'); };
  await assert.rejects(f.provider.show(), /presentation refused/);
  assert.deepEqual(f.audio, [true, false]);
});

test('an unavailable provider cannot hold a mission while loading', async () => {
  const f = ios();
  f.state.adult = f.state.consent = true;
  f.native.loadAd = () => new Promise(() => {});
  f.window.setTimeout = (fn, ms) => setTimeout(fn, ms === 45000 ? 0 : ms);
  await assert.rejects(f.provider.load(attempt), /unavailable/);
  await f.provider.discard();
  assert.equal(f.state.shown, 0);
  assert.deepEqual(f.audio, []);
});
