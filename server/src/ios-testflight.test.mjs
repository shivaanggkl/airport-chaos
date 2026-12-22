import { commercialIds, prepareDeclarations } from '../../ios/internal-declarations.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { build } from 'vite';
import { STAGING_BACKEND_ORIGIN, PRODUCTION_BACKEND_ORIGIN } from '../../shared/native-transport.mjs';

// Compile the actual client modules in memory. No environment files, device or sockets.
async function iosClient(platform, mode = 'testflight', scenario = '') {
  const root = fileURLToPath(new URL('../../client/src/', import.meta.url));
  const modules = {
    fixture: `
      export * from './transport';
      export * from './player-storage';
      export * from './product-analytics';
      export * from './native-purchases';
      export * from './rewarded-ads';
      export * from './firehawk-checkout';
      export * from './ios-launch';
      export { requests, signal } from '@capacitor/core';
    `,
    '@capacitor/core': `
      export const requests = [];
      export const signal = {scenario:${JSON.stringify(scenario)},age:'unavailable',calls:0,digest:'a'.repeat(64)};
      export const Capacitor = {
        getPlatform: () => ${JSON.stringify(platform)},
        isNativePlatform: () => ${platform !== 'web'}
      };
      export const registerPlugin = name => ({
        check: async () => {
          signal.calls++;
          return {access:['adult','teen','local'].includes(signal.age) ? 'eligible' : signal.age};
        },
        setAccess: async ({consent}) => {
          const allowed = ['adult','teen','local'].includes(signal.age) && !signal.refuse &&
            consent === (signal.ios15 ? 'unsupported' : 'permitted');
          signal.native = allowed;
          return {features: {gameplay:allowed, accounts:allowed, purchases:allowed && !signal.storeBlocked,
            ads:allowed, multiplayer:allowed, directInvites:allowed && !signal.limited,
            sponsorship:allowed, enrollment:allowed, optionalData:false}};
        },
        consentStatusKey: async ({refresh}) => {
          (signal.lookups ??= []).push(refresh);
          if (signal.noTransaction)
            throw Object.assign(new Error('Store unavailable'), {code:'APP_TRANSACTION_UNAVAILABLE'});
          if (signal.rejectProof) throw new Error('Rejected native proof');
          const proof = signal.ios15 || signal.fakeUnsupported ? {unsupported:true} : {transactionDigest:signal.digest};
          return {...proof, reviewSandbox:signal.review};
        },
        getProduct: async options => {
          (signal.offers ??= []).push(options);
          return {...options, localizedPrice:'Test'};
        },
        request: async options => {
          requests.push({name, ...options});
          if (options.url.endsWith('/api/store/apple/consent'))
            return {status:200, headers:{}, body:JSON.stringify({permitted:signal.permitted})};
          return {status:200, headers:{}, body:JSON.stringify({ticket:'x'.repeat(48)})};
        }
      });
    `,
    './audio-manager': 'export const audioManager = {};',
  };
  const entry = root + 'fixture.ts';
  const result = await build({
    root, configFile:false, envFile:false, publicDir:false, mode, logLevel:'error',
    plugins:[{
      name:'synthetic-bridges', enforce:'pre',
      resolveId(id) {
        if (id === entry) return entry;
        if (Object.hasOwn(modules,id)) return '\0' + id;
      },
      load(id) {
        if (id === entry) return modules.fixture;
        if (id.startsWith('\0')) return modules[id.slice(1)];
      },
    }],
    build:{write:false, minify:false, lib:{entry, formats:['es']}},
  });
  const [{output}] = Array.isArray(result) ? result : [result];
  return import('data:text/javascript;base64,' + Buffer.from(output[0].code).toString('base64'));
}

test('internal iOS uses staging for invites, account cache, pilot preconditions and realtime',async()=>{
  const app = await iosClient('ios');
  assert.equal(app.internalTestFlight,true);
  assert.equal(app.apiOrigin,STAGING_BACKEND_ORIGIN);
  assert.equal(app.referralUrl('ABC123'),STAGING_BACKEND_ORIGIN+'/invite/ABC123');
  assert.equal(app.PLAYER_STORAGE_KEY,'airport-chaos-player-v1:airport-chaos-staging.onrender.com');
  await app.apiFetch('/api/profile',{method:'POST',headers:{'X-Expected-Pilot':'synthetic'},body:'{}'});
  assert.equal(app.requests[0].name,'SecureSessionHttp');
  assert.equal(app.requests[0].headers['x-expected-pilot'],'synthetic');
  const ws = await app.realtimeUrl('test-tab');
  assert.equal(ws.origin,'wss://airport-chaos-staging.onrender.com');
  assert.equal(ws.searchParams.get('ticket'),'x'.repeat(48));
  assert.deepEqual(app.requests.map(r=>r.url),[
    STAGING_BACKEND_ORIGIN+'/api/profile',STAGING_BACKEND_ORIGIN+'/api/realtime-ticket?flightTab=test-tab',
  ]);
  await assert.rejects(app.apiFetch(PRODUCTION_BACKEND_ORIGIN+'/api/profile'),/origin rejected/);
  assert.equal(app.syntheticAnalytics,false);
  assert.equal(app.productAnalyticsSessionId(),'');
  assert.equal(app.nativePurchaseProvider,undefined);
  assert.equal(app.rewardedAdProvider,undefined);
  await assert.rejects(app.beginFirehawkCheckout({pilotId:'synthetic'}),/disabled/);
  for (const path of ['native-push','rewarded-ads/status','analytics/intent','sponsorship/events','sky-tokens/checkout']) {
    await assert.rejects(app.apiFetch('/api/'+path),/disabled/);
  }
  assert.equal(app.requests.length,2);
});

const cleared = {gameplay:true, accounts:true, purchases:true, ads:true, multiplayer:true,
  directInvites:true, sponsorship:true, enrollment:true, optionalData:false};

test('App Store iOS locks account, invite and gameplay traffic to production with gated commercial access',async()=>{
  const app = await iosClient('ios','appstore');
  assert.equal(app.internalTestFlight,false);
  assert.equal(app.freeIosBuild,true);
  assert.equal(app.appStoreRelease,true);
  assert.equal(app.testingBackend,false);
  assert.equal(app.apiOrigin,PRODUCTION_BACKEND_ORIGIN);
  assert.equal(app.PLAYER_STORAGE_KEY,'airport-chaos-player-v1');
  assert.equal(app.referralUrl('ABC123'),PRODUCTION_BACKEND_ORIGIN+'/invite/ABC123');
  await assert.rejects(app.apiFetch('/api/profile'), /Account access/);
  await assert.rejects(app.realtimeUrl('before-clearance'), /Flight access/);
  assert.equal(app.requests.length,0);
  app.setIosAccess({...cleared,ads:false,purchases:false});
  await app.apiFetch('/api/profile',{method:'POST',headers:{'X-Expected-Pilot':'synthetic'},body:'{}'});
  assert.equal(app.requests[0].headers['x-expected-pilot'],'synthetic');
  const ws = await app.realtimeUrl('store-test');
  assert.equal(ws.origin,'wss://fly.vadensoftware.com');
  assert.equal(ws.searchParams.get('ticket'),'x'.repeat(48));
  for (const origin of [STAGING_BACKEND_ORIGIN, 'http://localhost:8091']) {
    await assert.rejects(app.apiFetch(origin+'/api/profile'),/origin rejected/);
  }
  for (const path of ['native-push','rewarded-ads/status','analytics/intent','sponsorship/events',
      'sky-tokens/native/context','sky-tokens/checkout','firehawk/checkout']) {
    await assert.rejects(app.apiFetch('/api/'+path),/disabled/);
  }
  assert.equal(app.productAnalyticsSessionId(),'');
  assert.equal(app.nativePurchaseProvider,'apple');
  assert.equal(app.rewardedAdProvider.platform,'ios');
  assert.deepEqual(app.requests.map(r=>r.url),[
    PRODUCTION_BACKEND_ORIGIN+'/api/profile',PRODUCTION_BACKEND_ORIGIN+'/api/realtime-ticket?flightTab=store-test',
  ]);
  await assert.rejects(iosClient('web','appstore'),/requires the iOS bridge/);
});

test('App Review uses only attested staging, isolated cache, one-use tickets and sandbox offers',async t=>{
  const app = await iosClient('ios','appstore','review');
  globalThis.document = {
    body:{append(){}}, addEventListener(){},
    createElement(){return {style:{},append(){},addEventListener(){},showModal(){},close(){}};},
  };
  t.after(()=>{delete globalThis.document;});
  Object.assign(app.signal,{age:'adult',review:true});
  let started = 0;
  await app.launchIos(async()=>{
    started++;
    assert.equal(app.PLAYER_STORAGE_KEY,'airport-chaos-player-v1:app-review');
    await app.apiFetch('/api/profile');
  });
  assert.equal(started,1);
  assert.equal(app.testingBackend,false);
  assert.equal(app.apiOrigin,STAGING_BACKEND_ORIGIN);
  assert.equal(app.referralUrl('REVIEW'),STAGING_BACKEND_ORIGIN+'/invite/REVIEW');
  assert.equal(await app.iosCommercialAccess('ads'),false);
  assert.equal(await app.iosCommercialAccess('purchases'),true);
  assert.equal(Object.keys(await app.loadNativeSkyTokenOffers()).length,4);
  assert.ok(app.signal.offers.every(o=>o.sandboxOnly===true));
  const ws = await app.realtimeUrl('review');
  assert.equal(ws.origin,'wss://airport-chaos-staging.onrender.com');
  assert.equal(ws.searchParams.get('ticket'),'x'.repeat(48));
  await assert.rejects(app.apiFetch(PRODUCTION_BACKEND_ORIGIN+'/api/profile'),/origin rejected/);
  for (const action of ['status','attempt','attempt-status','journey-continue'])
    await assert.rejects(app.apiFetch('/api/rewarded-ads/'+action),/disabled/);
  for (const override of [{review:undefined},{review:true,digest:'b'.repeat(64)},
    {review:true,digest:'a'.repeat(64),rejectProof:true},{review:undefined,rejectProof:false,ios15:true}]) {
    Object.assign(app.signal,override);
    assert.equal(await app.appleConsentStatus(),'unavailable');
    assert.equal(app.apiOrigin,STAGING_BACKEND_ORIGIN);
  }
  assert.deepEqual(app.requests.map(r=>r.url),[
    STAGING_BACKEND_ORIGIN+'/api/profile',STAGING_BACKEND_ORIGIN+'/api/realtime-ticket?flightTab=review',
  ]);
});

test('App Review rejects malformed proof, non-App Store channels and changes of environment', async()=>{
  for (const [mode,proof] of [['appstore',{review:'true'}],['appstore',{review:false}],
    ['appstore',{review:true,ios15:true}],['appstore',{review:true,digest:'bad'}],
    ['appstore',{rejectProof:true}],['ios-sandbox',{review:true}]]) {
    const app = await iosClient('ios',mode,JSON.stringify(proof));
    Object.assign(app.signal,proof);
    assert.equal(await app.appleConsentStatus(),'unavailable');
    assert.equal(app.reviewSandbox,false);
    assert.equal(app.requests.length,0);
    await assert.rejects(app.realtimeUrl('invalid'),/Flight access/);
  }
  const production = await iosClient('ios','appstore','real-store');
  production.signal.permitted=true;
  assert.equal(await production.appleConsentStatus(),'permitted');
  production.setIosAccess(cleared);
  assert.equal(Object.keys(await production.loadNativeSkyTokenOffers()).length,4);
  assert.ok(production.signal.offers.every(o=>o.sandboxOnly===false));
  production.signal.review=true;
  assert.equal(await production.appleConsentStatus(),'unavailable');
  assert.equal(production.reviewSandbox,false);
  assert.deepEqual(production.requests.map(r=>r.url),[PRODUCTION_BACKEND_ORIGIN+'/api/store/apple/consent']);
});

test('independent commercial permissions gate each offer while recovery stays available',async()=>{
  for (const mode of ['appstore','ios-sandbox']) {
    const app = await iosClient('ios',mode);
    const stage = mode === 'ios-sandbox';
    assert.equal(app.apiOrigin, stage ? STAGING_BACKEND_ORIGIN : PRODUCTION_BACKEND_ORIGIN);
    assert.equal(app.testingBackend,stage);
    await assert.rejects(app.apiFetch((stage ? PRODUCTION_BACKEND_ORIGIN : STAGING_BACKEND_ORIGIN)+'/api/profile'),/origin rejected/);
    for (const access of [undefined, cleared, {...cleared,ads:false}, {...cleared,purchases:false},
      {...cleared,enrollment:false}, {...cleared,directInvites:false}, {...cleared,multiplayer:false},
      {...cleared,sponsorship:false}, {...cleared,optionalData:true}, {...cleared,accounts:false}]) {
      app.setIosAccess(access);
      const permitted=access?.accounts && access.optionalData===false ? access : {};
      assert.equal(await app.iosCommercialAccess('ads'),permitted.ads===true);
      assert.equal(await app.iosCommercialAccess('purchases'),permitted.purchases===true);
      assert.equal(app.iosSponsorVisible(),permitted.sponsorship===true);
      assert.equal(app.iosEnrollmentAllowed(),permitted.enrollment===true);
      assert.equal(app.multiplayerAllowed(),permitted.multiplayer===true);
      assert.equal(app.directInvitesAllowed(),permitted.multiplayer===true && permitted.directInvites===true);
      for (const [path,feature] of [['sky-tokens/native/context','purchases'],['rewarded-ads/attempt','ads'],
        ['rewarded-ads/journey-attempt','ads'],['sponsorship/waitlist','enrollment']]) {
        const request = app.apiFetch('/api/'+path);
        if (permitted[feature]) assert.equal((await request).status,200);
        else await assert.rejects(request,/disabled/);
      }
      for (const path of ['sky-tokens/native/verify','rewarded-ads/journey-continue','rewarded-ads/attempt-status'])
        assert.equal((await app.apiFetch('/api/'+path)).status,200);
      for (const path of ['native-push','analytics/intent','sponsorship/events','sky-tokens/checkout','firehawk/checkout'])
        await assert.rejects(app.apiFetch('/api/'+path),/disabled/);
    }
    assert.ok(app.requests.every(r=>new URL(r.url).origin===app.apiOrigin));
  }
});

test('only a verification tap may refresh an unavailable AppTransaction and it cannot override consent',async t=>{
  const elements = {};
  let visibility;
  globalThis.document = {
    body:{append(){}},
    createElement(tag) {
      return elements[tag] = {style:{},append(){},addEventListener(){},showModal(){this.open=true;},close(){this.open=false;}};
    },
    addEventListener(name, fn) { if (name === 'visibilitychange') visibility=fn; },
  };
  t.after(()=>{delete globalThis.document;});
  for (const mode of ['ios-sandbox','appstore']) {
    const app = await iosClient('ios',mode,'retry');
    Object.assign(app.signal,{age:'adult',noTransaction:true});
    let starts = 0;
    await app.launchIos(async()=>{starts++;});
    assert.equal(elements.button.textContent,'VERIFY WITH APPLE');
    document.hidden=true; visibility(); document.hidden=false; visibility();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(app.signal.lookups,[false]);
    elements.button.onclick();
    elements.button.onclick();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(app.signal.lookups,[false,true]);
    assert.equal(app.requests.length,0);
    assert.equal(starts,0);
    assert.equal(app.signal.native,false);
    Object.assign(app.signal,{noTransaction:false,permitted:mode==='ios-sandbox'});
    elements.button.onclick();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(app.signal.lookups,[false,true,true]);
    assert.deepEqual(app.requests.map(r=>r.url),[app.apiOrigin+'/api/store/apple/consent']);
    assert.equal(starts,mode==='ios-sandbox'?1:0);
    assert.equal(app.signal.native,mode==='ios-sandbox');
    if (mode==='appstore') assert.match(elements.p.textContent,/withdrawn/);
  }
});

test('commercial startup checks age before networking and rechecks withdrawal without prompting on resume',async t=>{
  const elements = {};
  let visibility, reloads = 0, catalogChanges = 0;
  globalThis.document = {
    body:{append(){}},
    dispatchEvent(event) { if (event.type==='airport-store-eligibility') catalogChanges++; },
    createElement(tag) {
      return elements[tag] = {style:{},append(){},addEventListener(){},showModal(){this.open=true;},close(){this.open=false;}};
    },
    addEventListener(name, fn) { if (name === 'visibilitychange') visibility=fn; },
  };
  globalThis.location = {reload(){reloads++;}};
  t.after(()=>{delete globalThis.document;delete globalThis.location;});
  for (const age of ['teen','adult','local']) {
    const app = await iosClient('ios','ios-sandbox',age);
    let starts = 0;
    await app.launchIos(async()=>{starts++;});
    for (const unavailable of ['child','denied','pending','restricted','unsupported','declined','required','unavailable','unexpected']) {
      app.signal.age = unavailable;
      elements.button.onclick();
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(elements.dialog.open,true);
      assert.equal(starts,0);
      assert.equal(app.requests.length,0);
      assert.equal(app.signal.native === true,false);
      if (unavailable==='child' || unavailable==='denied') assert.equal(elements.button.hidden,true);
      if (unavailable==='declined') {
        assert.match(elements.p.textContent,/on this device/);
        const checks=app.signal.calls;
        document.hidden=true; visibility();
        document.hidden=false; visibility();
        await new Promise(resolve=>setImmediate(resolve));
        assert.equal(app.signal.calls,checks);
      }
      if (unavailable==='required') assert.match(elements.p.textContent,/required here/);
    }
    app.signal.age=age;
    app.signal.limited=age==='teen';
    app.signal.fakeUnsupported=true;
    elements.button.onclick();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(starts,0, 'newer devices must not use an unsupported consent response');
    app.signal.fakeUnsupported=false;
    elements.button.onclick();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(starts,0);
    assert.equal(app.signal.native === true,false);
    app.signal.permitted=false;
    elements.button.onclick();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(starts,0);
    assert.equal(elements.button.hidden,true);
    assert.match(elements.p.textContent,/withdrawn/);
    app.signal.permitted=true;
    app.signal.ios15=age==='local';
    const initialRequests=app.requests.length;
    if (age==='adult') {
      app.signal.refuse=true;
      elements.button.onclick();
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(starts,0);
      assert.equal(app.signal.native,false);
      app.signal.refuse=false;
    }
    elements.button.onclick();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(starts,1);
    assert.equal(elements.dialog.open,false);
    assert.equal(await app.iosCommercialAccess('purchases'),true);
    assert.equal(await app.iosCommercialAccess('ads'),true);
    assert.equal(app.multiplayerAllowed(),true);
    assert.equal(app.directInvitesAllowed(),age!=='teen');
    assert.equal(app.signal.native,true);
    if (age==='local') assert.equal(app.requests.length,initialRequests,'iOS 15 never fabricates a transaction');
    const previousChanges=catalogChanges;
    app.signal.storeBlocked=true;
    document.hidden=true;visibility(); document.hidden=false;visibility();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(catalogChanges,previousChanges+1);
    assert.equal(await app.iosCommercialAccess('purchases'),false);
    assert.equal(await app.iosCommercialAccess('ads'),true);
    app.signal.storeBlocked=false;
    const calls = app.signal.calls;
    const before = reloads;
    for (const lost of age==='local' ? [false] : [false,true]) {
      document.hidden=true; visibility();
      assert.equal(await app.iosCommercialAccess('ads'),false);
      assert.equal(app.signal.native,false);
      let resolved = false;
      const callback = app.accountAccessReady().then(allowed => { resolved=true; return allowed; });
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(resolved,false, 'a provider callback waits for the foreground check');
      if (lost && age==='adult') app.signal.permitted=false;
      if (lost && age==='teen') app.signal.digest='b'.repeat(64);
      document.hidden=false; visibility();
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(starts,1);
      assert.equal(app.signal.calls,calls);
      assert.equal(await callback,!lost);
      assert.equal(reloads,before+Number(lost));
      assert.equal(await app.iosCommercialAccess('purchases'),!lost);
      assert.equal(await app.iosCommercialAccess('ads'),!lost);
      assert.equal(app.signal.native,!lost);
    }
  }
});

test('AdMob channels reject absent, demo, repeated or mixed public identifiers',()=>{
  const demo = commercialIds(true,{});
  const names = (app,continuation,credit) => ({ AIRPORT_CHAOS_ADMOB_IOS_APP_ID:app,
    AIRPORT_CHAOS_ADMOB_IOS_CONTINUATION_AD_UNIT_ID:continuation,AIRPORT_CHAOS_ADMOB_IOS_REWARDED_AD_UNIT_ID:credit });
  const id = 'ca-app-pub-'+'1'.repeat(16);
  const app = id+'~1234567891';
  const unit = id+'/1234567891';
  for (const settings of [{},names(demo.app,demo.continuation),names(app,unit,unit),names(app,demo.continuation)])
    assert.throws(()=>commercialIds(false,settings),/non-demo/);
  assert.equal(commercialIds(false,names(app,unit)).continuation,unit);
});

test('internal assets fail closed without iOS, even on another native platform',async()=>{
  for (const platform of ['web','android']) await assert.rejects(iosClient(platform),/requires the iOS bridge/);
});

test('internal config pairs a staged Release with an app-owned privacy resource',()=>{
  const read = path => readFileSync(new URL('../../ios/'+path,import.meta.url),'utf8');
  const settings = read('testflight-staging.xcconfig');
  assert.ok(settings.includes('AIRPORT_CHAOS_BACKEND_HOST = '+new URL(STAGING_BACKEND_ORIGIN).hostname));
  assert.match(settings,/AIRPORT_CHAOS_INTERNAL = YES/);
  assert.match(read('App/App.xcodeproj/project.pbxproj'),/PrivacyInfo\.xcprivacy in Resources/);
  assert.match(read('App/App/PrivacyInfo.xcprivacy'),/NSPrivacyAccessedAPICategoryUserDefaults[\s\S]+CA92\.1/);
});

test('internal sign-in uses only the ordinary Capacitor and Google Sign-In versions',()=>{
  const read = path => readFileSync(new URL('../../'+path,import.meta.url),'utf8');
  const normal = read('native-auth/Package.swift');
  const internal = read('ios/testflight-auth/Package.swift');
  const packages = source => [...source.matchAll(/\.package\(url: "([^"]+)", exact: "([^"]+)"\)/g)]
    .map(([,url,version])=>[url,version]);
  const shared = packages(normal).filter(([url])=>/\/(capacitor-swift-pm|GoogleSignIn-iOS)\.git$/.test(url));
  assert.equal(shared.length,2);
  assert.deepEqual(packages(internal),shared);
  assert.match(internal,/sources: \["NativeAuthPlugin\.swift"\]/);
  for (const sdk of ['GoogleMobileAds','GoogleUserMessagingPlatform','FirebaseMessaging']) {
    assert.ok(normal.includes(sdk));
    assert.ok(!internal.includes(sdk));
  }
  for (const delegate of ['AppDelegate','SceneDelegate']) {
    assert.match(read('ios/App/App/'+delegate+'.swift'),
      /#if AIRPORT_CHAOS_INTERNAL \|\| AIRPORT_CHAOS_APP_STORE \|\| AIRPORT_CHAOS_SANDBOX\s+import AirportChaosInternalAuth\s+#else\s+import AirportChaosNativeAuth\s+#endif/);
  }
});

test('internal plist generation drops ad and push declarations while preserving authentication', {skip:process.platform !== 'darwin'}, t=>{
  const root = mkdtempSync(join(tmpdir(),'airport-chaos-declarations-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const read = file => JSON.parse(execFileSync('/usr/bin/plutil',['-convert','json','-o','-',join(root,file)]));
  for (const file of ['Info.plist','App.entitlements','PrivacyInfo.xcprivacy']) {
    copyFileSync(new URL('../../ios/App/App/'+file,import.meta.url), join(root,file));
  }
  const original = read('Info.plist');
  const background = {...original, UIBackgroundModes:['remote-notification','audio'], NSUserTrackingUsageDescription:'fixture'};
  writeFileSync(join(root,'Info.plist'),JSON.stringify(background));
  prepareDeclarations(root);
  const info = read('Info.plist');
  for (const key of ['FirebaseAppDelegateProxyEnabled','FirebaseMessagingAutoInitEnabled',
    'GADApplicationIdentifier','SKAdNetworkItems','NSUserTrackingUsageDescription']) assert.ok(!(key in info));
  assert.deepEqual(info.UIBackgroundModes,['audio']);
  for (const key of ['CFBundleURLTypes','WKAppBoundDomains','AirportChaosBackendHost']) assert.deepEqual(info[key],original[key]);
  const entitlements = read('App.entitlements');
  assert.ok(!('aps-environment' in entitlements));
  assert.deepEqual(entitlements['com.apple.developer.applesignin'],['Default']);
  const manifest = read('PrivacyInfo.xcprivacy');
  assert.deepEqual(manifest.NSPrivacyAccessedAPITypes,[]);
  const types = manifest.NSPrivacyCollectedDataTypes;
  assert.deepEqual(types.map(entry => entry.NSPrivacyCollectedDataType).sort(),
    ['EmailAddress','GameplayContent','Name','PhotosorVideos','ProductInteraction','UserID']
      .map(category => 'NSPrivacyCollectedDataType' + category));
  for (const entry of types) {
    assert.equal(entry.NSPrivacyCollectedDataTypeLinked,true);
    assert.equal(entry.NSPrivacyCollectedDataTypeTracking,false);
    assert.deepEqual(entry.NSPrivacyCollectedDataTypePurposes,['NSPrivacyCollectedDataTypePurposeAppFunctionality']);
  }
  prepareDeclarations(root);
  assert.deepEqual(read('PrivacyInfo.xcprivacy'),manifest);
  writeFileSync(join(root,'Info.plist'),JSON.stringify({...info,CFBundleURLTypes:[]}));
  assert.throws(()=>prepareDeclarations(root),/Google Sign-In callback missing/);
});

test('Xcode rejects mixed channels, debug, remote content and unexpected bridges', {skip:process.platform !== 'darwin'}, t=>{
  const root = mkdtempSync(join(tmpdir(),'airport-chaos-internal-test-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const app = join(root,'App');
  mkdirSync(join(app,'public'),{recursive:true});
  const host = new URL(STAGING_BACKEND_ORIGIN).hostname;
  const script = fileURLToPath(new URL('../../ios/verify-testflight.sh',import.meta.url));
  const page = (channel, domain) => `<meta name="airport-chaos-channel" content="${channel}">
` +
    `<meta http-equiv="Content-Security-Policy" content="connect-src 'self' blob: data: https://${domain} wss://${domain}">`;
  const marker = page('testflight-staging',host);
  const settings = {
    SRCROOT:root, CONFIGURATION:'Release', AIRPORT_CHAOS_INTERNAL:'YES', AIRPORT_CHAOS_BACKEND_HOST:host,
    SWIFT_ACTIVE_COMPILATION_CONDITIONS:'AIRPORT_CHAOS_INTERNAL', CAPACITOR_DEBUG:'false', PATH:'/usr/bin:/bin',
  };
  const config = {
    airportChaosInternalOrigin:STAGING_BACKEND_ORIGIN, loggingBehavior:'none',
    ios:{limitsNavigationsToAppBoundDomains:true,handleApplicationNotifications:false},
    packageClassList:['AirportChaosNativeAuthPlugin','HapticsPlugin','CAPNetworkPlugin','SharePlugin'],
  };
  function check(env={},data=config,html=marker) {
    writeFileSync(join(app,'public/index.html'),html);
    writeFileSync(join(app,'capacitor.config.json'),JSON.stringify(data));
    return spawnSync('/bin/sh',[script],{env:{...settings,...env}}).status;
  }
  assert.equal(check(),0);
  const storeHost = new URL(PRODUCTION_BACKEND_ORIGIN).host;
  const storeEnv = {
    AIRPORT_CHAOS_APP_STORE:'YES', AIRPORT_CHAOS_INTERNAL:'NO', AIRPORT_CHAOS_DISPLAY_NAME:'Airport Chaos',
    AIRPORT_CHAOS_BACKEND_HOST:storeHost, SWIFT_ACTIVE_COMPILATION_CONDITIONS:'AIRPORT_CHAOS_APP_STORE',
  };
  const {airportChaosInternalOrigin, ...common} = config;
  const commercial = {...common,ios:{...common.ios,limitsNavigationsToAppBoundDomains:false},
    packageClassList:[...common.packageClassList,'AirportChaosNativePurchasePlugin','AirportChaosNativeRewardedAdPlugin','AirportChaosAgePlugin']};
  const appConfig = {...commercial,airportChaosAppStoreOrigin:PRODUCTION_BACKEND_ORIGIN};
  const writeAds = (appId, continuation, credit, delay=true) => writeFileSync(join(app,'Info.plist'),JSON.stringify({
    GADApplicationIdentifier:appId, GADDelayAppMeasurementInit:delay,
    AirportChaosAdMobContinuationUnit:continuation, AirportChaosAdMobCreditUnit:credit,
  }));
  const commercialPage = (name,domain) => page(name,domain)
    .replace(`wss://${domain}`, `wss://${domain}`+(name==='appstore-production' ? ` wss://${host}` : ''))
    .replace('connect-src',
    "script-src 'self' 'wasm-unsafe-eval'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src");
  const sandboxEnv = {AIRPORT_CHAOS_INTERNAL:'NO', AIRPORT_CHAOS_SANDBOX:'YES',
    AIRPORT_CHAOS_DISPLAY_NAME:'Airport Chaos Sandbox', SWIFT_ACTIVE_COMPILATION_CONDITIONS:'AIRPORT_CHAOS_SANDBOX'};
  const sandboxConfig = {...commercial,airportChaosSandboxOrigin:STAGING_BACKEND_ORIGIN};
  const sandboxPage = commercialPage('ios-sandbox',host);
  const demo = commercialIds(true);
  const publisher = 'ca-app-pub-'+'1'.repeat(16);
  const appId = publisher+'~'+'2'.repeat(10);
  const continuation = publisher+'/'+'3'.repeat(10);
  const credit = publisher+'/'+'4'.repeat(10);
  writeAds(demo.app,demo.continuation);
  assert.equal(check(sandboxEnv,sandboxConfig,sandboxPage),0);
  assert.equal(check(storeEnv,appConfig,commercialPage('appstore-production',storeHost)),1);
  writeAds(demo.app,continuation);
  assert.equal(check(sandboxEnv,sandboxConfig,sandboxPage),1);
  writeAds(demo.app,demo.continuation,credit);
  assert.equal(check(sandboxEnv,sandboxConfig,sandboxPage),1);
  writeAds(appId,continuation);
  assert.equal(check(sandboxEnv,sandboxConfig,sandboxPage),1);
  assert.equal(check(storeEnv,appConfig,page('appstore-production',storeHost)),1);
  const storePage = commercialPage('appstore-production',storeHost);
  assert.equal(check(storeEnv,appConfig,storePage),1);
  const seller = join(app,'public/app-ads.txt');
  writeFileSync(seller,'google.com, pub-'+'5'.repeat(16)+', DIRECT, f08c47fec0942fa0\n');
  assert.equal(check(storeEnv,appConfig,storePage),1);
  writeFileSync(seller,'google.com, pub-'+'1'.repeat(16)+', DIRECT, f08c47fec0942fa0\n');
  assert.equal(check(storeEnv,appConfig,storePage),0);
  assert.equal(check(storeEnv,appConfig,storePage.replace(` wss://${host}`,'')),1);
  assert.equal(check(storeEnv,appConfig,storePage.replace(` wss://${host}`,` https://${host} wss://${host}`)),1);
  assert.equal(check(storeEnv,appConfig,storePage.replace(` wss://${host}`,' wss://other.example')),1);
  assert.equal(check(storeEnv,appConfig,storePage+'<meta content="connect-src *">'),1);
  assert.equal(check(sandboxEnv,sandboxConfig,sandboxPage.replace(`wss://${host}`,`wss://${host} wss://${storeHost}`)),1);
  for (const fixture of [
    [appId], [appId,demo.continuation], [appId,publisher+'/'+'0'.repeat(10)],
    [appId,continuation,demo.continuation], [appId,continuation,continuation],
    [appId,continuation,false], [appId,continuation,credit,'true'], [publisher+'~'+'0'.repeat(10),continuation],
  ]) {
    writeAds(...fixture);
    assert.equal(check(storeEnv,appConfig,storePage),1);
  }
  writeAds(appId,continuation,credit);
  assert.equal(check(storeEnv,appConfig,storePage),0);
  assert.equal(check(storeEnv,appConfig,marker),1);
  assert.equal(check(storeEnv,appConfig,storePage+marker),1);
  assert.equal(check(storeEnv,appConfig,page('appstore-production',host)),1);
  assert.equal(check(storeEnv,{...appConfig,airportChaosInternalOrigin},storePage),1);
  assert.equal(check({},appConfig,storePage),1);
  for (const override of [{AIRPORT_CHAOS_INTERNAL:'YES'},{AIRPORT_CHAOS_BACKEND_HOST:host},
    {SWIFT_ACTIVE_COMPILATION_CONDITIONS:'DEBUG AIRPORT_CHAOS_APP_STORE'}, {CAPACITOR_DEBUG:'true'},
    {AIRPORT_CHAOS_DISPLAY_NAME:'Airport Chaos QA'}]) {
    assert.equal(check({...storeEnv,...override},appConfig,storePage),1);
  }
  assert.equal(check({AIRPORT_CHAOS_INTERNAL:'NO',SWIFT_ACTIVE_COMPILATION_CONDITIONS:''},{},'<html></html>'),0);
  assert.equal(check({AIRPORT_CHAOS_INTERNAL:'NO'},{},'<html></html>'),1);
  for (const override of [{AIRPORT_CHAOS_INTERNAL:'NO'},{AIRPORT_CHAOS_BACKEND_HOST:''},
    {AIRPORT_CHAOS_BACKEND_HOST:new URL(PRODUCTION_BACKEND_ORIGIN).hostname},{CONFIGURATION:'Debug'},
    {SWIFT_ACTIVE_COMPILATION_CONDITIONS:''},{CAPACITOR_DEBUG:'true'}]) assert.equal(check(override),1);
  assert.equal(check({},config,'<html></html>'),1);
  for (const override of [{server:{url:PRODUCTION_BACKEND_ORIGIN}},{airportChaosInternalOrigin:PRODUCTION_BACKEND_ORIGIN},
    {ios:{...config.ios,limitsNavigationsToAppBoundDomains:false}},
    {packageClassList:[...config.packageClassList,'NativePurchasePlugin']}]) assert.equal(check({},{...config,...override}),1);
});

test('public distribution stays on production and exports locally with a fixed build number', {skip:process.platform !== 'darwin'},()=>{
  const ios = fileURLToPath(new URL('../../ios/',import.meta.url));
  const settings = readFileSync(join(ios,'appstore-production.xcconfig'),'utf8');
  assert.ok(settings.includes('AIRPORT_CHAOS_BACKEND_HOST = '+new URL(PRODUCTION_BACKEND_ORIGIN).hostname));
  assert.match(settings,/AIRPORT_CHAOS_APP_STORE = YES/);
  assert.match(settings,/AIRPORT_CHAOS_INTERNAL = NO/);
  assert.match(settings,/CAPACITOR_DEBUG = false/);
  assert.doesNotMatch(settings,/DEBUG\s*=\s*true|staging|localhost/);
  const options = JSON.parse(execFileSync('/usr/bin/plutil',
    ['-convert','json','-o','-',join(ios,'appstore-export.plist')],{encoding:'utf8'}));
  assert.equal(options.method,'app-store-connect');
  assert.equal(options.destination,'export');
  assert.equal(options.manageAppVersionAndBuildNumber,false);
  assert.equal(options.testFlightInternalTestingOnly,false);
  const script = readFileSync(join(ios,'build-testflight.sh'),'utf8');
  assert.doesNotMatch(script,/-allowProvisioningUpdates|-allowProvisioningDeviceRegistration/);
  assert.match(script,/-exportArchive[\s\S]*appstore-export\.plist/);
});
