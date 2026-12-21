import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { build } from 'vite';
import { skyTokenPacks } from '../../shared/sky-token-economy.mjs';

// Run the real client against an in-memory StoreKit bridge and server. No
// StoreKit account, Apple service or network call is made by this test.
async function client() {
  const root = fileURLToPath(new URL('../../client/src/', import.meta.url));
  const entry = root + 'storekit-fixture.ts';
  const stubs = {
    '@capacitor/core': `
      export const store = {};
      export const Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' };
      export function registerPlugin() { return store; }
    `,
    './transport': `
      import { store } from '@capacitor/core';
      export const input = {};
      export const reviewSandbox = false, readAppleStoreProof = () => store.consentStatusKey();
      export const internalTestFlight = false, nativeStoreKitBuild = true, testingBackend = true;
      export const apiUrl = path => path;
      export const apiFetch = async (...args) => input.send(...args);
      export const iosCommercialAccess = async feature => feature === 'purchases' && input.allowed;
    `,
  };
  const result = await build({
    root, configFile: false, envFile: false, publicDir: false, mode: 'appstore', logLevel: 'error',
    plugins: [{
      name: 'synthetic-storekit', enforce: 'pre',
      resolveId(id) {
        if (id === entry) return id;
        if (Object.hasOwn(stubs, id)) return '\0' + id;
      },
      load(id) {
        if (id === entry) return "export * from './native-purchases'; export { store } from '@capacitor/core'; export { input } from './transport';";
        if (id.startsWith('\0')) return stubs[id.slice(1)];
      },
    }],
    build: { write: false, minify: false, lib: { entry, formats: ['es'] } },
  });
  const [{ output }] = Array.isArray(result) ? result : [result];
  return import('data:text/javascript;base64,' + Buffer.from(output[0].code).toString('base64'));
}

test('iOS StoreKit validates offers, cancellation, pending, signed settlement and unfinished recovery', async () => {
  const api = await client();
  const { store, input } = api;
  input.allowed = false;
  assert.deepEqual(await api.loadNativeSkyTokenOffers(), {});
  const pack = 'SKY_TOKENS_100';
  const pilot = 'offline-pilot';
  let current = true;
  const buy = () => api.purchaseNativeSkyTokenPack(pack, pilot, () => current);
  await assert.rejects(buy(), /unavailable/);
  await assert.rejects(api.purchaseNativeFirehawk(pilot), /unavailable/);
  input.allowed = true;
  store.getProduct = async ({ productId, sandboxOnly, usdCents }) => {
    const product = Object.values(skyTokenPacks).find(p => p.appleProductId === productId);
    assert.equal(sandboxOnly, true);
    assert.equal(usdCents, product.usdCents);
    return { productId, localizedPrice: 'Store price ' + product.tokens };
  };
  const prices = await api.loadNativeSkyTokenOffers();
  assert.equal(Object.keys(prices).length, 4);
  assert.equal(prices[pack].localizedPrice, 'Store price 100');
  const calls = [];
  const productId = skyTokenPacks[pack].appleProductId;
  let state = 'cancelled';
  const paid = { productId, transactionId: '100000000123', signedTransaction: 'mock-signed-proof' };
  let verifiedPilot = pilot;
  const finished = [];
  let switchDuring = '';
  input.send = (path, options) => {
    assert.equal(options.headers['X-Expected-Pilot'], pilot);
    calls.push(path);
    if (path === '/api/sky-tokens/native/context') {
      if (switchDuring === 'context') current = false;
      if (switchDuring === 'permission') input.allowed = false;
      return Response.json({ productId, contextId: 'context', storeAccountId: 'opaque' });
    }
    assert.equal(path, '/api/sky-tokens/native/verify');
    const body = JSON.parse(options.body);
    if (body.signedTransaction === 'other-account') return Response.json({}, { status: 409 });
    assert.equal(body.signedTransaction, paid.signedTransaction);
    return Response.json({ applied: true, profile: { pilotId: verifiedPilot }, reference: paid.transactionId });
  };
  store.finish = async ({ transactionId }) => { finished.push(transactionId); };
  let sheets = 0;
  store.purchase = async options => {
    sheets++;
    if (switchDuring === 'sheet') current = false;
    assert.equal(options.accountToken, 'context');
    assert.equal(options.sandboxOnly, true);
    assert.equal(options.usdCents, 100);
    return { ...paid, state };
  };
  for (state of ['cancelled', 'pending']) {
    assert.equal((await buy()).state, state);
  }
  assert.deepEqual(calls, Array(2).fill('/api/sky-tokens/native/context'));
  // A declined Ask to Buy emits no transaction. No grant or finish is due.
  store.restore = async () => ({ state: 'notFound' });
  assert.equal(await api.recoverNativeSkyTokenPurchases(pilot), undefined);
  assert.deepEqual(finished, []);
  state = 'purchased';
  for (switchDuring of ['context', 'permission']) {
    await assert.rejects(buy(), /unavailable/);
    assert.equal(sheets, 2);
    current = input.allowed = true;
  }
  switchDuring = 'sheet';
  await assert.rejects(buy(), /original pilot/);
  assert.equal(sheets, 3);
  assert.deepEqual(calls, Array(5).fill('/api/sky-tokens/native/context'));
  switchDuring = '';
  current = true;
  verifiedPilot = 'different-pilot';
  await assert.rejects(buy(), /verify/);
  assert.deepEqual(finished, []);
  verifiedPilot = pilot;
  input.allowed = false; // Restrictions on new orders must not swallow an earlier approval.
  let updated;
  store.addListener = async (name, callback) => { assert.equal(name, 'unfinishedPurchase'); updated = callback; };
  api.watchNativeSkyTokenUpdates(() => api.recoverNativeSkyTokenPurchases(pilot));
  store.restore = async ({ productId: id, excluding }) => {
    if (id !== productId || finished.length) return { state: 'notFound' };
    if (!excluding) return { state, productId, transactionId: 'other', signedTransaction: 'other-account' };
    assert.deepEqual(excluding, ['other']);
    return { state, ...paid };
  };
  assert.equal((await updated()).pilotId, pilot);
  assert.deepEqual(finished, [paid.transactionId]);
  assert.equal(await updated(), undefined);
  assert.deepEqual(finished, [paid.transactionId]);
  input.allowed = true;
  const direct = { ...paid, transactionId: '100000000124', signedTransaction: 'direct-purchase' };
  Object.assign(paid, direct);
  assert.deepEqual(await buy(), { state: 'completed', profile: { pilotId: pilot }, reference: direct.transactionId, applied: true });
  assert.deepEqual(finished, ['100000000123', direct.transactionId]);
  store.consentStatusKey = async () => ({ unsupported: true });
  assert.equal(await api.appleConsentStatus(), 'unsupported');
  store.consentStatusKey = async () => ({ transactionDigest: '' });
  assert.equal(await api.appleConsentStatus(), 'unavailable');
  const transactionDigest = 'a'.repeat(64);
  store.consentStatusKey = async () => ({ transactionDigest });
  for (const permitted of [true, false]) {
    input.send = (path, options) => {
      assert.equal(path, '/api/store/apple/consent');
      assert.deepEqual(JSON.parse(options.body), { transactionDigest });
      return Response.json({ permitted });
    };
    assert.equal(await api.appleConsentStatus(), permitted ? 'permitted' : 'denied');
  }
  input.send = () => Response.json({permitted: false}, {status:503});
  assert.equal(await api.appleConsentStatus(), 'unavailable');
  input.send = () => { throw new Error('offline'); };
  assert.equal(await api.appleConsentStatus(), 'unavailable');
  input.send = () => Response.json({permitted: true});
  store.consentStatusKey = async () => ({ transactionDigest: 'b'.repeat(64) });
  assert.equal(await api.appleConsentStatus(), 'unavailable');
  store.consentStatusKey = async () => ({ unsupported: true });
  assert.equal(await api.appleConsentStatus(), 'unavailable');
});
