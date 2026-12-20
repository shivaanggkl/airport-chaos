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

Use a separate checkout for each variant. Keep separate, prepopulated local Swift package
directories for internal and ordinary builds. Set `INTERNAL_PACKAGES` to the absolute path
of the internal cache. The web build writes `client/dist` in its own checkout. Preparation
creates a new project under `.cache/internal/` without replacing ordinary iOS resources.

```bash
: "${INTERNAL_PACKAGES:?Use an isolated populated Swift package directory}"
prepared="$(npm run --silent ios:testflight:prepare)" || exit 1
internal="$(printf '%s\n' "$prepared" | tail -n 1)"
case "$internal" in "$PWD"/.cache/internal/TestFlight-*) ;; *) exit 1 ;; esac
xcodebuild -project "$internal/ios/App/App.xcodeproj" -scheme App -configuration Release \
  -xcconfig "$internal/ios/testflight-staging.xcconfig" -destination 'generic/platform=iOS' \
  -derivedDataPath "$internal/DerivedData" -clonedSourcePackagesDirPath "$INTERNAL_PACKAGES" \
  -disableAutomaticPackageResolution -onlyUsePackageVersionsFromResolvedFile -skipPackageUpdates \
  -disablePackageRepositoryCache -scmProvider system CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build
```

Use the generated project with its matching override. Never sync it with the ordinary Capacitor command.
It stages the same sign-in source, callback schemes and locked Google Sign-In dependencies in a
separate Swift module. It omits Google Mobile Ads, User Messaging Platform, Firebase Messaging
and the ad, push and purchase bridges. The shared plist and entitlements template still contain
ad and push declarations. Ordinary Release uses the original project and full package without
the override. Mixed channels fail the build.

Internal API, realtime, invites and the pilot cache use `airport-chaos-staging.onrender.com`.
Optional analytics and sponsorships stay off. Deploy the matching notification protocol before
any future opt-in rollout. The paused client makes no registration requests.

Before distribution, verify the signed archive again. Check the root `PrivacyInfo.xcprivacy`
(app-private UserDefaults, CA92.1), backend host and app-bound domains, bundled web channel,
bridge allowlist, entitlements and device traffic. The app keeps its existing bundle identifier.
Review App Privacy separately. The manifest covers required-reason APIs, not the full server data inventory.
