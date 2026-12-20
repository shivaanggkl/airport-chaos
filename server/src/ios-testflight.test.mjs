import { prepareDeclarations } from '../../ios/internal-declarations.mjs';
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
async function internalClient(platform) {
  const root = fileURLToPath(new URL('../../client/src/', import.meta.url));
  const modules = {
    fixture: `
      export * from './transport';
      export * from './player-storage';
      export * from './product-analytics';
      export * from './native-purchases';
      export * from './rewarded-ads';
      export * from './firehawk-checkout';
      export { requests } from '@capacitor/core';
    `,
    '@capacitor/core': `
      export const requests = [];
      export const Capacitor = {
        getPlatform: () => ${JSON.stringify(platform)},
        isNativePlatform: () => ${platform !== 'web'}
      };
      export const registerPlugin = name => ({
        request: async options => {
          requests.push({name, ...options});
          return {status:200, headers:{}, body:JSON.stringify({ticket:'x'.repeat(48)})};
        }
      });
    `,
    './audio-manager': 'export const audioManager = {};',
  };
  const entry = root + 'fixture.ts';
  const result = await build({
    root, configFile:false, envFile:false, publicDir:false, mode:'testflight', logLevel:'error',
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
  const app = await internalClient('ios');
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

test('internal assets fail closed without iOS, even on another native platform',async()=>{
  for (const platform of ['web','android']) await assert.rejects(internalClient(platform),/requires the iOS bridge/);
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
      /#if AIRPORT_CHAOS_INTERNAL\s+import AirportChaosInternalAuth\s+#else\s+import AirportChaosNativeAuth\s+#endif/);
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
  const marker = '<meta name="airport-chaos-channel" content="testflight-staging">';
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
