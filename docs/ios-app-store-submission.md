# Airport Chaos · US App Store submission

Ecleva LLC · `com.vadensoftware.airportchaos` · intended free US iPhone and iPad download with optional consumable purchases. **Submission pending.** Version 1.0 is a draft. [Manual release](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/select-an-app-store-version-release-option/) is selected and verified. Free Apps and Paid Apps agreements are active. US tax and banking setup was verified. These checks do not establish app availability, review approval or payment delivery.

- **1.0 (2)** — processed, Internal Only. Preserve for staging.
- **1.0 (3)** — earlier locally signed noncommercial export, never uploaded.
- **1.0 (4)** — new local build number. Recheck uploaded and processing builds before any separately authorized upload. Verify the actual commercial archive and signatures.

## In-App Purchases

All four US-only, repeatable Sky Token consumables were created and localized in App Store Connect. Each is in **Prepare for Submission**. Sandbox review instructions were saved for all four drafts. None was submitted.

| Sky Tokens | Verified US price | Review material still needed |
| ---: | ---: | --- |
| 100 | $1.00 | Genuine 100-token purchase screen |
| 500 | $5.00 | Genuine 500-token purchase screen |
| 1,200 | $12.00 | Genuine 1,200-token purchase screen |
| 2,400 | $24.00 | Genuine 2,400-token purchase screen |

Show each [purchase in the app](https://developer.apple.com/help/app-store-connect/reference/in-app-purchases-and-subscriptions/in-app-purchase-information/) using its sandbox StoreKit price, quantity and Buy button, without personal information. Keep these separate from marketing screenshots. Verify eligible signed-in teen and adult flows, including [Ask to Buy](https://developer.apple.com/documentation/storekit/testing-ask-to-buy-in-xcode), account binding, fulfillment, recovery and refunds. Check the saved review notes against the actual sandbox route. Include all four with the first app submission. Follow the [StoreKit checks](native-purchase-setup.md) before claiming completion.

## English (US) listing

| Field | Proposed entry |
| --- | --- |
| Name | Airport Chaos |
| Subtitle | Flight Missions & Free Fly |
| [Category](https://developer.apple.com/app-store/categories/) | Games → Action. Arcade was unavailable in the live category list. Secondary category left empty. |
| Keywords | airplane,pilot,arcade,combat,rings,sky,landings,jet,adventure,explore |
| Promotional text (optional) | Learn to fly in Brick Shore, chase targets over Sky Plains and take on Dr. Boss. Or pick Free Fly and explore at your own pace. |
| Support URL | https://fly.vadensoftware.com/support |
| Marketing URL | https://fly.vadensoftware.com/ — verify the [seller file](ios-admob.md#publisher-setup) on the crawled host before ad activation. |
| Privacy Policy URL | https://fly.vadensoftware.com/privacy |
| Copyright | 2026 Ecleva LLC, subject to confirmation of the rights holder and year |

**Description**

Take off in Airport Chaos, an arcade flying game where every mission puts a different skill to the test.

Learn the controls in Brick Shore. Then head to Sky Plains for 27 missions and five bonus Coin Hunts. Fly through rings against the clock, line up shots on moving targets and face Dr. Boss in the final battle.

Want a break from combat? Pick Solo Free Fly to explore the city without a mission timer.

Play as a guest or sign in with Apple or Google. Keep your guest session to keep access to guest progress. An internet connection is required, including for solo flights. If all flight spots are taken, you can keep browsing and try again later.

For players aged 13 and older. The app checks age eligibility before play. Family settings and local rules may limit access to some features. Eligible signed-in players can buy Sky Tokens for aircraft and cosmetics. Purchases are optional and may require a parent or guardian’s approval.

**Before submitting [version information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)** — Check the final menu routes in `client/src/bootstrap.ts` and mission counts in `shared/journey-categories.mjs`. Keep unavailable modes and offers out of the listing. After the authorized production cutover, open both links above, [Terms](https://fly.vadensoftware.com/terms) and [deletion help](https://fly.vadensoftware.com/support#account-deletion) without a session. Check support@vadensoftware.com is displayed and help works on mobile. Declare third-party content and confirm mobile rights before attesting to permission. For [AdMob verification](ios-admob.md), use the approved developer page as the Marketing URL once verified. Keep the optional preview video blank.

## Age Ratings → proposed answers

Use [Apple’s definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/) for the actual release, including cinematics, online names and rankings.

| Answer | Content or capability |
| --- | --- |
| Frequent | Cartoon or fantasy violence and weapons (air combat, targets, monsters). Contests (skill rankings and events). |
| Infrequent | Horror or fear (Dr. Boss transformation and monster battles). |
| None | Realistic or graphic sadistic violence, profanity or crude humor, substance references, mature or suggestive themes, sexual content or nudity including graphic content, medical guidance. |
| No | Health or wellness advice, unrestricted web access, social media, [shared real-world location, dating and relationships](https://developer.apple.com/news/?id=yxkh08us), real-money gambling, loot boxes. |
| Yes | Apple includes Declared Age Range under Age Assurance. Confirm final signing and explain any local screening path in review notes. A self-reported band alone does not establish verification. |
| Check actual controls | Assess parental controls separately from age screening, Screen Time communication limits and approval of significant changes. |
| Yes if available | Paid advertising, including optional rewarded videos and paid sponsorship placements. Check the final reachable configuration. |
| No if direct communication is absent | Messaging or chat. No free-form chat identified. Check directed multiplayer challenges for communication between players before filing. |
| Review before answering | Simulated gambling. Assess Sky Duel’s 500-Credit entry and 1,000-Credit winner award, skill basis and lack of cash-out separately from skill contests. Keep purchased Tokens separate. |
| Yes if custom names are public | Verify server-generated aliases in live play, challenges and every leaderboard. Disclose any user-supplied names or other content still visible to players. |

Confirm the final name and reporting controls against [guideline 1.2](https://developer.apple.com/app-store/review/guidelines/#user-generated-content). If treated as user-generated content, verify objectionable-content filtering, reporting, timely response, abusive-user blocking and published contact information. Personal-name masking alone does not establish these. Check any promotional contests separately under [guideline 5.3](https://developer.apple.com/app-store/review/guidelines/#gaming-gambling-and-lotteries), including sponsor, in-app rules and Apple non-involvement if applicable.

The intended audience is 13+ and the app is outside the Kids category. Review the [calculated US rating](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/) and older OS presentation. Raise the rating if below the applicable minimum in the terms. Retain any higher calculated rating. A rating does not verify a player’s age.

## Assets and binary

- **Icon** — `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` is an opaque 1024 × 1024 PNG. The earlier signed build 3 selects [AppIcon](https://developer.apple.com/help/app-store-connect/manage-app-information/add-an-app-icon/) for both iPhone and iPad and includes the corresponding icon files.
- **[Screenshots](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)** — Supply 1–10 landscape PNG or JPEG images for each required set. Use 2796 × 1290 or 2868 × 1320 for large Dynamic Island iPhone and 2752 × 2064 for 13-inch iPad (2732 × 2048 also accepted). Use genuine gameplay from each matching form factor. Capture a clean Solo Free Fly skyline, Rookie Rush rings and a Coin Hunt if available. Keep controls and required credits visible. Avoid private names, staging markers, locked offers and violent imagery. [Guideline 2.3](https://developer.apple.com/app-store/review/guidelines/#accurate-metadata) requires actual use and 4+ appropriate marketing material. Never stretch a phone image into an iPad capture.
- **SDK** — The deployment target remains iOS and iPadOS 15.0 in landscape. Local Xcode 27.0 and SDK 27.0 meet the [current SDK 26 minimum](https://developer.apple.com/news/upcoming-requirements/). The build SDK does not set the oldest supported OS. Verify [version-specific eligibility](ios-privacy-release.md#access-family-controls-and-withdrawal), signatures and actual launch on supported devices. Resolve any advertised but unusable OS versions before submission. Recheck [submission requirements](https://developer.apple.com/app-store/submitting/) on upload day, including any new device image sizes.
- **[Export compliance](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption/)** — Encryption is used. The app uses system HTTPS, secure WebSockets and Apple/Google authentication. In 1.0 (3) the linked app and Capacitor import system SHA-256, and the app imports system trust evaluation. The packaged JavaScript and inspected binaries showed no additional cipher implementation. Repeat the inventory for build 4, including the new advertising, consent and transaction code. Earlier checks cannot establish the new export classification. Proposed answer is neither additional algorithm type if the publisher confirms only Apple OS encryption is used. Apple requires no encryption documents in that case. Only declare [non-exempt encryption false](https://developer.apple.com/documentation/bundleresources/information-property-list/itsappusesnonexemptencryption) after documenting that determination. An absent key is not an exemption. If another implementation is present, complete Apple’s questionnaire for it before submission.

### Prepared gameplay images

The private release folder contains `Solo-Free-Fly-iPhone.jpg` (2796 × 1290) and `Solo-Free-Fly-iPad.jpg` (2752 × 2064). Each is a full-size RGB landscape capture of Sky Plains on its own simulator, iPhone 15 Pro Max and 13-inch iPad Pro respectively. The simulator fixture used an isolated local server, a synthetic returning pilot, a direct Solo launch and scripted throttle and pitch inputs. The renderer, HUD and physics were unchanged. No fixtures ship in the signed export. Recheck the images against the final visible build before submission. Additional mission images are optional.

### Local distribution build

Run `npm run ios:appstore:archive` from a clean isolated checkout with installed dependencies, the authorized Xcode team and a private copy of the pinned offline SwiftPM graph in `INTERNAL_PACKAGES`. Use a fresh client output. The script uses the generated project, Release and `ios/appstore-production.xcconfig`. Automatic archive signing is followed by local App Store Connect export using `ios/appstore-export.plist`. It preserves the version and build number. No upload, provisioning changes or tester distribution are requested. Use only the generated `Distribution/App.ipa` for an authorized upload. Never use the Internal Only build or an unexported development app.

The previous 1.0 (3) export was 105,145,697 bytes, signed by Apple Distribution for Ecleva LLC. That profile expires September 2, 2027. Recheck signatures, version availability, SDK requirements and the [manifest inventory](ios-privacy-release.md) after any rebuild. The iOS WebView uses `capacitor://localhost` for packaged local assets. Verify production game HTTPS and WSS use `fly.vadensoftware.com`. Check Apple, Google and optional ad SDK destinations separately. Keep staging pilot data isolated from production.

The [Xcode preflight](../ios/verify-testflight.sh) checks the generated AdMob app and reward units for channel and publisher consistency. Compare the exported app and unit values privately against the intended AdMob inventory. Passing the format checks establishes neither provider approval nor permission to serve Credit ads.

## App Review

**Purchase review needs a device rehearsal.** [Apple tests purchases in sandbox](https://developer.apple.com/help/app-review/before-submitting-for-review/configure-in-app-purchases). On iOS 16+, the commercial app can use the isolated staging backend after both StoreKit and staging verify the sandbox app transaction. Use a dedicated eligible staging sign-in. The review cookie store starts empty and ads are unavailable. Keep staging available and separate from production through review. Before submission, verify the actual distribution build, sign-in, all four purchases, interrupted recovery, receipt replay and withdrawal checks. A development build alone cannot prove this route. See [native purchase setup](native-purchase-setup.md).

**Draft notes — verify production routes and complete the purchase instructions before submission**

> Use landscape orientation, an internet connection and an eligible Apple Account. Complete the age and family permission checks presented on the device. Guest play also requires eligibility. Select Play as Guest if prompted. Go to Missions → Brick Shore → Start Training. After training, choose Missions → Sky Plains → View Missions → 1 (Rookie Rush). For exploration, choose Free Fly and an available city. Use Skip Intro to skip a cinematic.
>
> Open Collection to equip owned aircraft and appearances. Optional sign-in is available from the pilot profile. Settings → Help opens policies and support. Signed-in players can use Settings → Account → Request Account Deletion, then Send Request and verify with the same provider. If full, use Try Again after the retry interval or Back. No push prompts are planned.
>
> Use the eligible signed-in review account for the optional Sky Token packs. Tap the Sky Tokens balance in the Hub and select a pack. Apple may require family approval. The server verifies each completed purchase for that pilot. Any outstanding refunded Token deficit is settled before the remaining Tokens become spendable. Review the four consumable items included with the app.
>
> Settings → Help → More Support → Report a video ad opens an email draft. Video Ad Privacy Options appears there when Google requires it. If sponsorship enrollment is available, use Hub → Advertise → Join Waitlist to view the optional email form.

Provide a reachable review contact’s name, phone and email privately in App Review Information. Verify full access under [guideline 2.1](https://developer.apple.com/app-store/review/guidelines/#app-completeness). Supply the verified tap path to StoreKit and explain which ad placements, privacy choices, ad reporting and sponsor waitlist are reachable. Do not bypass age, family or withdrawal checks for review. Provide a working non-expiring review account with provider instructions in the secure fields. Isolate sandbox settlement and balances from real accounts. If security or legal obligations preclude review access, obtain Apple’s prior agreement for a full demo mode. Never include personal credentials, privileged accounts or a login bypass. Keep the backend available through review.

## Release controls for the authorized submission

1. Complete [production verification](ios-production-cutover.md) first, including eligible guest play, sign-in, deletion, saved progress, multiplayer, approved offers and verified capacity. Complete the [commercial App Privacy answers](ios-privacy-release.md), including linked Purchase History, consent withdrawal, SDK tracking and ad data. Resolve age assurance, minor consent, public aliases, questionnaire and [rewarded ad holds](ios-admob.md) before offering affected features.
2. Draft verified at $0 with [United States only](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/manage-availability-for-your-app-on-the-app-store/). Mac and Vision Pro opt-ins cleared for this iOS-only release. Recheck before submission.
3. After separate authorization, upload the App Store build, wait for processing, select it under 1.0 and resolve any compliance prompts. Finish draft metadata, genuine screenshots, declarations and review access. Attach all four prepared consumables for review. Reconfirm the existing manual release selection. Submission requires separate authorization.
4. On approval leave the version in Pending Developer Release until public release is authorized.
