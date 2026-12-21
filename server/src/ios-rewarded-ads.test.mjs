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
  const state = { eligible: false, consent: false, preparations: 0, options: 0, shown: 0, discarded: 0 };
  const native = {
    async preparePrivacy() { state.preparations++; return { canRequestAds: state.consent }; },
    async getPrivacyStatus() { return { required: true, canRequestAds: state.consent }; },
    async showPrivacyOptions() { state.options++; return { required: true, canRequestAds: false }; },
    async loadAd(options) { loads.push(options); },
    async showAd(options) { state.shown++; state.reference = options.customData; return { state: 'qualified' }; },
    async discardAd() { state.discarded++; },
  };
  const modules = {
    './transport': { internalTestFlight, iosCommercialAccess: async feature => feature === 'ads' && state.eligible },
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
  f.state.eligible = true;
  await assert.rejects(f.provider.load({ ...attempt, customData: 'another-attempt' }), /unavailable/);
  assert.equal(f.state.preparations, 0);
  await assert.rejects(f.provider.load(attempt), /unavailable/);
  assert.equal(f.state.preparations, 1);
  assert.equal(f.loads.length, 0);
  assert.equal(f.state.shown, 0);
});

test('ad presentation rechecks access, preserves prior privacy choices and restores audio even on errors', async () => {
  const f = ios();
  f.state.eligible = f.state.consent = true;
  await f.provider.load(attempt);
  assert.deepEqual({ ...f.loads[0] }, { adUnitId: attempt.adUnitId, customData: attempt.attemptId });
  f.state.eligible = false;
  await assert.rejects(f.provider.show(), /unavailable/);
  assert.equal(f.state.shown, 0);
  assert.equal((await f.privacy.current()).required, true);
  await f.privacy.open();
  assert.equal(f.state.options, 1);
  f.state.eligible = true;
  await assert.rejects(f.provider.show(), /unavailable/);
  await f.provider.load(attempt);
  f.native.showAd = async () => { throw new Error('presentation refused'); };
  await assert.rejects(f.provider.show(), /presentation refused/);
  assert.deepEqual(f.audio, [true, false]);
});

test('an eligible pilot can present a video only once for the loaded server reference', async () => {
  const f = ios();
  f.state.eligible = f.state.consent = true;
  await f.provider.load(attempt);
  assert.equal((await f.provider.show()).state, 'qualified');
  assert.equal(f.state.reference, attempt.attemptId);
  await assert.rejects(f.provider.show(), /unavailable/);
  assert.equal(f.state.shown, 1);
  assert.deepEqual(f.audio, [true, false]);
});

test('switching between eligible pilots or changing privacy choices invalidates even an in-flight load', async () => {
  for (const pending of ['preparePrivacy','loadAd','loaded','privacy']) {
    const f = ios();
    f.state.eligible = f.state.consent = true;
    if (pending === 'loaded' || pending === 'privacy') {
      await f.provider.load(attempt);
      if (pending === 'loaded') await f.provider.discard();
      else await f.privacy.open();
    } else {
      const entered = Promise.withResolvers(), finish = Promise.withResolvers();
      f.native[pending] = () => { entered.resolve(); return finish.promise; };
      const operation = f.provider.load(attempt);
      await entered.promise;
      await f.provider.discard();
      finish.resolve({ canRequestAds: true });
      await assert.rejects(operation, /unavailable/);
      if (pending === 'preparePrivacy') assert.equal(f.loads.length, 0);
    }
    assert.equal(f.state.discarded, 1);
    await assert.rejects(f.provider.show(), /unavailable/);
    assert.equal(f.state.shown, 0);
    assert.deepEqual(f.audio, []);
  }
});

test('iOS requests one protected video policy without sharing an Apple age signal', () => {
  const ios = readFileSync('native-auth/ios/Sources/NativeAuthPlugin/NativeRewardedAdPlugin.swift', 'utf8');
  assert.match(ios, /AirportChaosAgePlugin\.rewardedAdsAllowed/);
  assert.match(ios, /preparedFor == accessGeneration/);
  assert.match(ios, /configurePrivacy\(\)\s+try await ConsentInformation.shared.requestConsentInfoUpdate/);
  assert.match(ios, /func loadAd[\s\S]*?guard mayRequest[\s\S]*?MobileAds.shared.start\(\)[\s\S]*?guard access == accessGeneration, mayRequest[\s\S]*?RewardedAd.load[\s\S]*?guard access == accessGeneration, mayRequest/);
  assert.deepEqual(ios.match(/ageRestrictedTreatment\s*=\s*[^\n]+/g), ['ageRestrictedTreatment = .teen']);
  const ratings = ios.match(/maxAdContentRating\s*=\s*[^\n]+/g);
  assert.deepEqual(ratings, ['maxAdContentRating = .teen', 'maxAdContentRating = .general']);
  assert.match(ios, /#if AIRPORT_CHAOS_COMMERCIAL\s+(?:\/\/[^\n]*\s+)*config\.maxAdContentRating = \.teen\s+#else\s+config\.maxAdContentRating = \.general\s+#endif/);
  assert.doesNotMatch(ios, /DeclaredAgeRange|AgeRangeService|\.lowerBound|\.upperBound|\.matureAudience/);
  assert.match(ios, /publisherPrivacyPersonalizationState = \.disabled/);
  assert.match(ios, /setPublisherFirstPartyIDEnabled\(false\)/);
  assert.match(ios, /"gad_rdp"/);
  assert.match(ios, /"npa": "1"/);
  assert.match(ios, /reference == call.getString\("customData"\)/);
  assert.doesNotMatch(ios, /consentSyncID|ASIdentifierManager|requestTrackingAuthorization|tagForUnderAgeOfConsent|\.ageRestrictedTreatment\s*=\s*\.(?:unspecified|child)/);
});

test('an unavailable provider cannot hold a mission while loading', async () => {
  const f = ios();
  f.state.eligible = f.state.consent = true;
  f.native.loadAd = () => new Promise(() => {});
  f.window.setTimeout = (fn, ms) => setTimeout(fn, ms === 45000 ? 0 : ms);
  await assert.rejects(f.provider.load(attempt), /unavailable/);
  await f.provider.discard();
  assert.equal(f.state.shown, 0);
  assert.deepEqual(f.audio, []);
});
