# Airport Chaos iOS rewarded ads

**Keep live serving off.** The publisher account still needs the owner's acceptance of terms. No verified publisher app ID, ad units or seller file were available. Keep Apple purchases, sponsorships, the existing Internal Only build and Android independent.

## Before the listing is public

1. In [AdMob](https://admob.google.com/), the authorized owner must review terms and business/payment details for Ecleva LLC. Use Apps → Add app → iOS → [unpublished](https://support.google.com/admob/answer/9989980) for Airport Chaos, bundle `com.vadensoftware.airportchaos`. Check for an existing record first. No extra mediation SDKs or networks.
2. Create separate **Rewarded** units for Mission Continue and Watch & Earn. Use provider amount `1`, item `reward`, [server-side verification](https://developers.google.com/admob/ios/ssv) and the approved HTTPS host plus `/api/rewarded-ads/admob/ssv`. The production host is `fly.vadensoftware.com`. Never point a test at the production wallet. Google signs the opaque attempt reference. The server validates the unit, item, amount, transaction, player-bound attempt, expiry, eligibility and receipt. Only signed evidence settles a reward. A continuation grants zero Credits and may be redeemed once under the existing checkpoint rules.
3. In Privacy & messaging configure applicable US state choices and the published privacy notice. Keep publisher personalization off. Review audience, sensitive categories, age-appropriate creatives and the [privacy declarations](#privacy-and-sdk-inventory) before activation. Do not configure ATT solicitation as a side effect of consent setup.
4. In Apps → View all apps → app-ads.txt, copy the **exact** verified seller snippet. In App Store Connect the US English Marketing URL must point to the owned Airport Chaos developer page. For a page on `fly.vadensoftware.com`, the existing static handler serves `client/public/app-ads.txt` as `https://fly.vadensoftware.com/app-ads.txt` after authorized deployment. Check the [host AdMob actually crawls](https://support.google.com/admob/answer/9776740), TLS, permitted robots access, redirects, HTTP 200 and exact plain text. Never publish a placeholder.
5. After public listing, link the store record, request [verification](https://support.google.com/admob/answer/14538460), wait for readiness approval and check Policy Center. Full serving cannot be certified in advance.

## Offer controls

- A new hosted iOS ad requires a signed-in pilot. The commercial bridge requires a verified adult signal, foreground presentation and UMP permission. Checkpoint recovery and signed callbacks use their own existing pilot and receipt checks. Do not treat a client request as server proof of age.
- Local QA uses the existing debug switches. A supervised staging demo requires the dedicated commercial test build, the [Google sample app ID](https://developers.google.com/admob/ios/quick-start) and [rewarded test unit](https://developers.google.com/admob/ios/test-ads), plus `AIRPORT_CHAOS_REWARDED_ADS_TEST_ENABLED=1`, master and iOS switches. Demo units have no publisher callback configuration. They cannot prove real SSV or authorize local grants. Keep synthetic settlement isolated. Never ask testers to click live ads.
- For a separately authorized production continuation, match the app ID and continuation unit across the signed bundle and [server settings](production-configuration.md). Verify the publisher, metadata and live SSV binding first. Only then allow `AIRPORT_CHAOS_ADMOB_IOS_LIVE_APPROVED=1` with master, iOS and continuation enabled and test mode off. No web or Android activation. Do not switch units or disable settlement while legitimate attempts remain open.
- **Credit video hold.** The QA rules still grant 50, 75, 100, then 150 Credits per free-claim hour. In an isolated wallet a pilot at 450 could not enter Sky Duel. A synthetic +50 grant funded entry and the other winner received 1,000. The owner declined separating ad-earned Credits. Keep one shared Credit balance and preserve all existing eligibility, reward amounts, cooldowns, duel stakes and payouts. The pooled reward raises an unresolved question under [Google’s non-transferability requirement](https://support.google.com/admob/answer/7313578). Keep live Credit videos blocked pending provider clearance for these exact rules. Do not treat permission for the separate, zero-Credit continuation as approval for Credit rewards.

For Mission Continue, [Google’s SSV tester](https://developers.google.com/admob/ios/ssv) can check callback delivery when a publisher unit is available. Use only an isolated test destination. [The handler](../server/src/index.ts) can acknowledge a signed but unmatched callback with HTTP 200. Confirm an eligible synthetic checkpoint, one receipt, one successful resume and zero ad Credits before reporting end-to-end success. Keep staging on the official demo unit.

## Google policy inquiry • draft for owner approval, unsent

After owner approval, sign in with the Ecleva LLC publisher account and use [AdMob Help → Contact us](https://support.google.com/admob/gethelp). Choose the closest policy category and the private publisher support option offered. [Available channels depend on the account](https://support.google.com/admob/answer/9948073). A community reply cannot clear this launch decision.

> **Subject — Can rewarded Credits fund entry to a skill-based duel?**
>
> Ecleva LLC is preparing Airport Chaos for US iOS. Players earn Credits through gameplay. Our proposed optional Watch & Earn videos add 50, 75, 100 and 150 Credits in a one-hour window to that same balance. Players cannot buy Credits directly, convert purchased Sky Tokens into Credits, gift or trade Credits, redeem them for cash or withdraw money.
>
> Sky Duel is a skill-based flight combat match. Each player pays 500 Credits. The server awards the 1,000-Credit pool to the winner by score or forfeit. Draws and cancellations refund both entries. A player with 450 Credits could earn 50 from a video, enter and lose to another player who then receives the pool.
>
> Does this exact shared-balance design meet AdMob’s [non-transferability requirement](https://support.google.com/admob/answer/7313578), or does the opponent’s potential payout count as a transfer?

## Privacy and SDK inventory

The pinned [Google Mobile Ads 13.9.0](https://github.com/googleads/swift-package-manager-google-mobile-ads/tree/13.9.0) and [UMP 3.1.0](https://github.com/googleads/swift-package-manager-google-user-messaging-platform/tree/3.1.0) matched cached iOS arm64 frameworks and package revisions. The [notices](../client/public/assets/SOFTWARE-NOTICES.txt) retain Apache 2.0 for both Google LLC wrappers. [Google SDK terms](https://developers.google.com/admob/ios/terms) also apply.

| Manifest | Data and purposes | Required API reasons |
|---|---|---|
| Google Mobile Ads | Linked device ID **marked for tracking**, coarse location, advertising data and interactions. Unlinked performance and diagnostics. Third-party advertising, developer advertising and analytics. Unlinked crashes for analytics. | UserDefaults CA92.1, disk space E174.1, system boot time 35F9.1 |
| UMP | Unlinked coarse location, interactions and performance for app functionality. | UserDefaults CA92.1 |

Preserve both manifests. Reconcile [Google’s disclosures](https://developers.google.com/admob/ios/privacy/data-disclosure), the signed archive and device traffic. The app uses app-private UserDefaults CA92.1 for [restricted data processing](https://developers.google.com/admob/ios/privacy/us-states), disables personalization and publisher first-party ID, caps content at General and requests non-personalized ads. These are controls, not proof of zero tracking. No ATT request is added. Verify no cross-app tracking before enabling, including after refusal. If tracking is required, stop for separate approval and [Apple consent requirements](https://developer.apple.com/app-store/user-privacy-and-data-use/).

Check Settings → Help → More Support for required video privacy choices and inappropriate-ad reporting. The report opens an email draft to support@vadensoftware.com. It does not send automatically. Test form refusal, timeout, no inventory, interruption, audio restoration, opt-out, delayed SSV and checkpoint recovery on a real iPhone. [Prior App-Bound failures](advertising-p8.md#ios-controlled-isolation) match [Google’s warning](https://developers.google.com/admob/ios/privacy/strategies). Require working ad playback, equivalent WebView protections and measured startup, memory and frame times before release.
