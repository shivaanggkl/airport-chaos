// Only modify the generated lightweight project's copies. Keep the original
// Release declarations and all third-party SDK manifests intact.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

// Public iOS client fingerprints. Never use the web client ID as an iOS callback.
const googleIosPins = {
  staging: '7c8c456de3ca61fb66a463014481aa7f6635c7975c35106feeaf47778a32e9c4',
  production: '9c9ee4a67694297885cec00d8e3fd30b68f4ce0c1ced5c0bf422b563248a23ce',
};

export function googleCallbacks(store, env = process.env) {
  return (store ? ['staging', 'production'] : ['staging']).map(lane => {
    const id = env[`AIRPORT_CHAOS_GOOGLE_IOS_${lane.toUpperCase()}_CLIENT_ID`] ?? '';
    if (!/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(id) ||
        createHash('sha256').update(id).digest('hex') !== googleIosPins[lane]) {
      throw new Error(`Expected the dedicated ${lane} Google iOS client.`);
    }
    return {
      CFBundleURLName: 'com.vadensoftware.airportchaos.google.' + lane,
      CFBundleURLSchemes: [id.split('.').reverse().join('.')],
    };
  });
}

export function verifyGoogleCallbacks(infoFile, store) {
  const info = JSON.parse(execFileSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', infoFile]));
  if (!isDeepStrictEqual(info.CFBundleURLTypes, googleCallbacks(store))) {
    throw new Error('Unexpected Google Sign-In callbacks in iOS package.');
  }
}

export function commercialIds(sandbox, env = process.env) {
  if (sandbox) return { app: 'ca-app-pub-3940256099942544~1458002511', continuation: 'ca-app-pub-3940256099942544/1712485313' };
  const app = env.AIRPORT_CHAOS_ADMOB_IOS_APP_ID ?? '';
  const credit = env.AIRPORT_CHAOS_ADMOB_IOS_REWARDED_AD_UNIT_ID;
  const continuation = env.AIRPORT_CHAOS_ADMOB_IOS_CONTINUATION_AD_UNIT_ID;
  const publisher = /^ca-app-pub-(?!3940256099942544|0{16})[0-9]{16}~(?!0{10})[0-9]{10}$/.test(app) && app.split('~')[0];
  const valid = unit => publisher && unit?.startsWith(publisher + '/') && /\/(?!0{10})[0-9]{10}$/.test(unit) && unit.length === publisher.length + 11;
  if (!valid(continuation) || (credit !== undefined && (!valid(credit) || credit === continuation))) {
    throw new Error('Verified non-demo iOS publisher app and distinct rewarded units required.');
  }
  return { app, credit, continuation };
}

export function prepareDeclarations(app, { commercial = false, sandbox = false, callbacks } = {}) {
  function edit(name, transform) {
    const file = join(app, name);
    const plist = JSON.parse(execFileSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', file]));
    transform(plist);
    execFileSync('/usr/bin/plutil', ['-convert', 'xml1', '-o', file, '-'], { input: JSON.stringify(plist) });
  }

  edit('Info.plist', info => {
    for (const key of ['GADApplicationIdentifier', 'SKAdNetworkItems', 'NSUserTrackingUsageDescription',
      'FirebaseAppDelegateProxyEnabled', 'FirebaseMessagingAutoInitEnabled']) delete info[key];
    if (commercial) {
      const ids = commercialIds(sandbox);
      delete info.WKAppBoundDomains;
      info.GADApplicationIdentifier = ids.app;
      info.GADDelayAppMeasurementInit = true;
      info.AirportChaosAdMobContinuationUnit = ids.continuation;
      if (ids.credit) info.AirportChaosAdMobCreditUnit = ids.credit;
    }
    if (info.UIBackgroundModes) {
      info.UIBackgroundModes = info.UIBackgroundModes.filter(mode => mode !== 'remote-notification');
      if (!info.UIBackgroundModes.length) delete info.UIBackgroundModes;
    }
    const urls = info.CFBundleURLTypes;
    if (urls?.length !== 1 || urls[0].CFBundleURLSchemes?.length !== 1 ||
        urls[0].CFBundleURLSchemes[0] !== '$(AIRPORT_CHAOS_GOOGLE_IOS_REVERSED_CLIENT_ID)') {
      throw new Error('Google Sign-In callback missing.');
    }
    if (callbacks) info.CFBundleURLTypes = callbacks;
  });
  edit('App.entitlements', entitlements => {
    delete entitlements['aps-environment'];
    if (commercial) entitlements['com.apple.developer.declared-age-range'] = true;
    if (!entitlements['com.apple.developer.applesignin']?.includes('Default')) {
      throw new Error('Apple sign-in entitlement missing.');
    }
  });
  edit('PrivacyInfo.xcprivacy', manifest => {
    // The server persists provider names, emails and a Google avatar
    // URL, account and guest IDs, save games, checkpoints and reward activity.
    // SDK collection and purposes are declared by each bundled SDK separately.
    const collected = manifest.NSPrivacyCollectedDataTypes ??= [];
    for (const category of ['Name', 'EmailAddress', 'PhotosorVideos', 'UserID', 'GameplayContent', 'ProductInteraction']) {
      const type = 'NSPrivacyCollectedDataType' + category;
      if (collected.some(entry => entry.NSPrivacyCollectedDataType === type)) continue;
      collected.push({
        NSPrivacyCollectedDataType: type,
        NSPrivacyCollectedDataTypeLinked: true,
        NSPrivacyCollectedDataTypeTracking: false,
        NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
      });
    }
    if (commercial) {
      for (const [type, purpose] of [['PurchaseHistory', 'AppFunctionality'], ['EmailAddress', 'DeveloperAdvertising'],
        ['AdvertisingData', 'AppFunctionality'], ['AdvertisingData', 'ThirdPartyAdvertising']]) {
        const key = 'NSPrivacyCollectedDataType' + type;
        const value = 'NSPrivacyCollectedDataTypePurpose' + purpose;
        const existing = collected.find(entry => entry.NSPrivacyCollectedDataType === key);
        if (existing) {
          if (!existing.NSPrivacyCollectedDataTypePurposes.includes(value)) existing.NSPrivacyCollectedDataTypePurposes.push(value);
        } else collected.push({ NSPrivacyCollectedDataType: key, NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: [value] });
      }
      return; // The commercial ad plugin sets an app-private restricted-data preference.
    }
    // Only the excluded push plugin directly uses UserDefaults in the internal build.
    // Keep other reasons and any new categories. SDKs supply their own reasons.
    const types = manifest.NSPrivacyAccessedAPITypes;
    for (const entry of types) {
      if (entry.NSPrivacyAccessedAPIType === 'NSPrivacyAccessedAPICategoryUserDefaults') {
        entry.NSPrivacyAccessedAPITypeReasons = entry.NSPrivacyAccessedAPITypeReasons.filter(reason => reason !== 'CA92.1');
      }
    }
    manifest.NSPrivacyAccessedAPITypes = types.filter(entry => entry.NSPrivacyAccessedAPITypeReasons.length);
  });
}
