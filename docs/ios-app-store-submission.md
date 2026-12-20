# Airport Chaos · US App Store submission

Free iPhone and iPad release for Ecleva LLC, `com.vadensoftware.airportchaos`. At the read-only App Store Connect check, version 1.0 was a draft with **automatic release** selected. The only build was 1.0 (2), Internal Only, processing complete. Keep it for staging. Target **1.0 (3)** for the new public archive, rechecking uploaded and processing builds before upload. **Switch to manual release before submitting.**

## English (US) listing

| Field | Proposed entry |
| --- | --- |
| Name | Airport Chaos |
| Subtitle | Flight Missions & Free Fly |
| [Category](https://developer.apple.com/app-store/categories/) | Games → Action and Arcade. Leave the secondary category empty. |
| Keywords | airplane,pilot,arcade,combat,rings,sky,landings,jet,adventure,explore |
| Promotional text (optional) | Learn to fly in Brick Shore, chase targets over Sky Plains and take on Dr. Boss. Or pick Free Fly and explore at your own pace. |
| Support URL | https://fly.vadensoftware.com/support |
| Privacy Policy URL | https://fly.vadensoftware.com/privacy |
| Copyright | 2026 Ecleva LLC, subject to confirmation of the rights holder and year |

**Description**

Take off in Airport Chaos, an arcade flying game where every mission puts a different skill to the test.

Learn the controls in Brick Shore. Then head to Sky Plains for 27 missions and five bonus Coin Hunts. Fly through rings against the clock, line up shots on moving targets and face Dr. Boss in the final battle.

Want a break from combat? Pick Solo Free Fly to explore the city without a mission timer.

Play as a guest or sign in with Apple or Google. Guest progress depends on keeping your guest session. An internet connection is required, including for solo flights. If all six flight spots are taken, you can keep browsing and try again later.

**Before entering [version information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)** — Check the final menu routes in `client/src/bootstrap.ts` and mission counts in `shared/journey-categories.mjs`. Keep unavailable modes and offers out of the listing. After the authorized production cutover, open both links above, [Terms](https://fly.vadensoftware.com/terms) and [deletion help](https://fly.vadensoftware.com/support#account-deletion) without a session. Check support@vadensoftware.com is displayed and help works on mobile. Declare third-party content and confirm mobile rights before attesting to permission. Leave optional marketing URL and preview video blank.

## Age Ratings → proposed answers

Use [Apple’s definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/) for the actual release, including cinematics, online names and rankings.

| Answer | Content or capability |
| --- | --- |
| Frequent | Cartoon or fantasy violence and weapons (air combat, targets, monsters). Contests (skill rankings and events). |
| Infrequent | Horror or fear (Dr. Boss transformation and monster battles). |
| None | Realistic or graphic sadistic violence, profanity or crude humor, substance references, mature or suggestive themes, sexual content or nudity including graphic content, medical guidance. |
| No | Health or wellness advice, parental controls, age assurance, unrestricted web access, social media, [shared real-world location, dating and relationships](https://developer.apple.com/news/?id=yxkh08us), paid advertising, real-money gambling, loot boxes. Update age assurance if implemented. |
| No if direct communication is absent | Messaging or chat. No free-form chat identified. Check directed multiplayer challenges for communication between players before filing. |
| None if stakes are off | Simulated gambling. Reassess any accessible mode wagering noncash Credits before filing, even when real-money purchases are off. |
| Yes if custom names are public | Conservatively disclose limited user-generated text. `server/src/player-profiles.ts` permits player-selected pilot names on rankings. No social feed is needed for broad visibility. |

Confirm the final name and reporting controls against [guideline 1.2](https://developer.apple.com/app-store/review/guidelines/#user-generated-content). If treated as user-generated content, verify objectionable-content filtering, reporting, timely response, abusive-user blocking and published contact information. Personal-name masking alone does not establish these. Check any promotional contests separately under [guideline 5.3](https://developer.apple.com/app-store/review/guidelines/#gaming-gambling-and-lotteries), including sponsor, in-app rules and Apple non-involvement if applicable.

The intended audience is 13+ and the app is outside the Kids category. Review the [calculated US rating](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/) and older OS presentation. Raise the rating if below the applicable minimum in the terms. Retain any higher calculated rating. A rating does not verify a player’s age.

## Assets and binary

- **Icon** — `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` is an opaque 1024 × 1024 PNG. The signed export selects [AppIcon](https://developer.apple.com/help/app-store-connect/manage-app-information/add-an-app-icon/) for both iPhone and iPad and includes the corresponding icon files.
- **[Screenshots](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)** — Supply 1–10 landscape PNG or JPEG images for each required set. Use 2796 × 1290 or 2868 × 1320 for large Dynamic Island iPhone and 2752 × 2064 for 13-inch iPad (2732 × 2048 also accepted). Use genuine gameplay from each matching form factor. Capture a clean Solo Free Fly skyline, Rookie Rush rings and a Coin Hunt if available. Keep controls and required credits visible. Avoid private names, staging markers, locked offers and violent imagery. [Guideline 2.3](https://developer.apple.com/app-store/review/guidelines/#accurate-metadata) requires actual use and 4+ appropriate marketing material. Never stretch a phone image into an iPad capture.
- **SDK** — The project targets iOS and iPadOS 15.0 in landscape. Local Xcode 27.0 and SDK 27.0 meet the [current SDK 26 minimum](https://developer.apple.com/news/upcoming-requirements/). Recheck [submission requirements](https://developer.apple.com/app-store/submitting/) on upload day, including any new device image sizes.
- **[Export compliance](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption/)** — Encryption is used. The app uses system HTTPS, secure WebSockets and Apple/Google authentication. In 1.0 (3) the linked app and Capacitor import system SHA-256, and the app imports system trust evaluation. The packaged JavaScript and inspected binaries showed no additional cipher implementation. These are supporting checks, not an export classification. Proposed answer is neither additional algorithm type if the publisher confirms only Apple OS encryption is used. Apple requires no encryption documents in that case. Only declare [non-exempt encryption false](https://developer.apple.com/documentation/bundleresources/information-property-list/itsappusesnonexemptencryption) after documenting that determination. An absent key is not an exemption. If another implementation is present, complete Apple’s questionnaire for it before submission.

### Prepared gameplay images

The private release folder contains `Solo-Free-Fly-iPhone.jpg` (2796 × 1290) and `Solo-Free-Fly-iPad.jpg` (2752 × 2064). Each is a full-size RGB landscape capture of Sky Plains on its own simulator, iPhone 15 Pro Max and 13-inch iPad Pro respectively. The simulator fixture used an isolated local server, a synthetic returning pilot, a direct Solo launch and scripted throttle and pitch inputs. The renderer, HUD and physics were unchanged. No fixtures ship in the signed export. Recheck the images against the final visible build before submission. Additional mission images are optional.

### Local distribution build

Run `npm run ios:appstore:archive` from a clean isolated checkout with installed dependencies, the existing signed-in Xcode team and a private copy of the pinned offline SwiftPM graph in `INTERNAL_PACKAGES`. Use a fresh client output. The script uses the generated project, Release and `ios/appstore-production.xcconfig`. Automatic archive signing is followed by local App Store Connect export using `ios/appstore-export.plist`. It preserves the version and build number. No upload, provisioning changes or tester distribution are requested. Use only the generated `Distribution/App.ipa` for an authorized upload. Never use the Internal Only build or an unexported development app.

The verified 1.0 (3) export was 105,145,697 bytes, signed by Apple Distribution for Ecleva LLC. The store profile expires September 2, 2027. Recheck signatures, version availability, SDK requirements and the [manifest inventory](ios-privacy-release.md) after any rebuild. The iOS WebView uses `capacitor://localhost` for packaged local assets. HTTPS and WSS are restricted to `fly.vadensoftware.com`. TestFlight pilot data stays in staging and is never imported into production.

## App Review

**Notes to paste after verifying the production routes**

> Use landscape orientation and an internet connection. Select Play as Guest if prompted. Go to Missions → Brick Shore → Start Training. After training, choose Missions → Sky Plains → View Missions → 1 (Rookie Rush). For exploration, choose Free Fly and an available city. Use Skip Intro to skip a cinematic.
>
> Open Collection to equip owned aircraft and appearances. Optional sign-in is available from the pilot profile. Settings → Help opens policies and support. Signed-in players can use Settings → Account → Request Account Deletion, then Send Request and verify with the same provider. The app has six simultaneous flight spots. If full, use Try Again after five seconds or Back. This release has no new purchases, advertising or push prompts.

Provide a reachable review contact’s name, phone and email privately in App Review Information. Verify full access under [guideline 2.1](https://developer.apple.com/app-store/review/guidelines/#app-completeness). A reviewer can enter guest gameplay without login. For gated account features, provide a working non-expiring review account with provider instructions in the secure fields, including any additional access needed. If security or legal obligations preclude that, obtain Apple’s prior agreement for a full demo mode. Never include personal credentials, privileged accounts or a login bypass. Keep the backend available through review.

## Release controls for the authorized submission

1. Complete [production verification](ios-production-cutover.md) first, including guest play, sign-in, deletion, multiplayer availability, saved progress, disabled offers and the six-player limit. Compare the final archive’s privacy report and actual app data flows with the [App Privacy answers](ios-privacy-release.md).
2. In Pricing and Availability choose Free ($0), public distribution and [United States only](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/manage-availability-for-your-app-on-the-app-store/). For iOS and iPadOS only, verify compatible Mac and Apple Vision Pro availability are off.
3. After separate authorization, upload the App Store build, wait for processing, select it under 1.0 and resolve any compliance prompts. Enter metadata, screenshots, declarations and review access. Choose [Manually release this version](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/select-an-app-store-version-release-option/) before submitting for review.
4. On approval leave the version in Pending Developer Release until public release is authorized.
