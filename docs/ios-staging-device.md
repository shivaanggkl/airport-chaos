# Install the staging iPhone build

The Capacitor app bundles local web assets. `npm run cap:sync:ios:staging` builds those assets with the staging HTTPS API and WSS origin, then copies them into the existing iOS project. Xcode **Debug** pins the native HTTP bridge and app-bound domain to `airport-chaos-staging.onrender.com`; **Release** retains `fly.vadensoftware.com`. A mismatched JavaScript/native host fails closed for native API requests.

The staging iPhone build shows the production Hub's compact **Get Sky Tokens** panel after sign-in, using the staging catalog for pack quantities and prices. Garage also shows Sky Token aircraft and paint prices. Token purchase and unlock buttons stay disabled until Apple Sandbox commerce is configured and enabled on the staging server. The separate Store screen is not part of the approved Hub on either environment.

Staging uses a separate on-device player cache. Reinstalling the staging build over the production app therefore cannot reuse its cached pilot, Credits, or aircraft as staging data. Sign into a staging account to see its authoritative wallet and the Token preview; the original production cache remains available to a later production build.

From the repository root, with the paired iPhone connected:

```bash
npm run cap:sync:ios:staging
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -destination 'platform=iOS,id=00008150-001269A21132401C' -derivedDataPath /tmp/airport-chaos-staging-derived -allowProvisioningUpdates build
xcrun devicectl device install app --device 00008150-001269A21132401C /tmp/airport-chaos-staging-derived/Build/Products/Debug-iphoneos/App.app
xcrun devicectl device process launch --device 00008150-001269A21132401C com.vadensoftware.airportchaos
```

The device ID above is the paired `ShivaanggKl` iPhone; check `xcrun devicectl list devices` if it changes. This uses the existing bundle ID, so it replaces the installed Airport Chaos app on that phone. The production iOS path remains `npm run cap:sync:ios` followed by a **Release** build. Never reuse staging-synced web assets for a Release install.

## Internal TestFlight preparation

In a dedicated checkout with installed packages, keep a private, populated Swift package
cache at `.cache/internal/TestFlightPackages` or set `INTERNAL_PACKAGES` to a dedicated
copy. Never use a shared package cache as the working copy. Allow at least 7 GiB free,
monitor free space throughout and stop with a margin above 3 GiB. The web build writes
`client/dist`. New Xcode projects and outputs go under `.cache/internal/TestFlight-*/`.

```bash
npm run ios:testflight:build     # unsigned local check
npm run ios:testflight:archive   # local archive with existing signing and profile
```

Choose the relevant command. Both select the internal Release project, enforce pinned
offline Swift dependencies and override the host. Neither installs, updates provisioning
or uploads. Do not follow with a standard Capacitor sync. Ordinary Release uses the original
project, production host and full package without the override.

Internal sessions, API requests, sockets and invitations use `airport-chaos-staging.onrender.com`.
The generated app retains the original auth source, Google callback and Apple entitlement.
It excludes the push, ad and purchase plugins, Google Mobile Ads, UMP and Firebase Messaging.
Only generated copies drop ad identifiers, SKAdNetwork entries, tracking usage text,
Firebase flags, remote notifications and the push entitlement. The omitted push plugin
is the only direct app user of UserDefaults. Recheck the app reason when adding native code.
SDK manifests stay intact. Check actual signed entitlements separately from the profile.

Before an in-place update verify the app ID, signing team, target device and a recoverable
test login. Compare the pilot and saved progress before signing out. Never uninstall to
resolve a signing error. Verify actual provider returns, reconnect and device traffic
separately. The matching notification protocol must precede any future opt-in rollout.

In Xcode Organizer, select the exact archive and use Generate Privacy Report. Compare
the SDK declarations with actual traffic and the first-party data inventory. Verify
team access, app record, build number and distribution signing before separately authorized
TestFlight Internal Only distribution. A development archive alone cannot establish acceptance.
