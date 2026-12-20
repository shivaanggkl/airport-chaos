// Only modify the generated internal project's copies. Keep the original
// Release declarations and all third-party SDK manifests intact.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export function prepareDeclarations(app) {
  function edit(name, transform) {
    const file = join(app, name);
    const plist = JSON.parse(execFileSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', file]));
    transform(plist);
    execFileSync('/usr/bin/plutil', ['-convert', 'xml1', '-o', file, '-'], { input: JSON.stringify(plist) });
  }

  edit('Info.plist', info => {
    for (const key of ['GADApplicationIdentifier', 'SKAdNetworkItems', 'NSUserTrackingUsageDescription',
      'FirebaseAppDelegateProxyEnabled', 'FirebaseMessagingAutoInitEnabled']) delete info[key];
    if (info.UIBackgroundModes) {
      info.UIBackgroundModes = info.UIBackgroundModes.filter(mode => mode !== 'remote-notification');
      if (!info.UIBackgroundModes.length) delete info.UIBackgroundModes;
    }
    if (!info.CFBundleURLTypes?.some(entry =>
      entry.CFBundleURLSchemes?.includes('$(AIRPORT_CHAOS_GOOGLE_IOS_REVERSED_CLIENT_ID)'))) {
      throw new Error('Google Sign-In callback missing.');
    }
  });
  edit('App.entitlements', entitlements => {
    delete entitlements['aps-environment'];
    if (!entitlements['com.apple.developer.applesignin']?.includes('Default')) {
      throw new Error('Apple sign-in entitlement missing.');
    }
  });
  edit('PrivacyInfo.xcprivacy', manifest => {
    // The staging server persists provider names, emails and a Google avatar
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
    // Only the excluded push plugin directly uses UserDefaults in app code.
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
