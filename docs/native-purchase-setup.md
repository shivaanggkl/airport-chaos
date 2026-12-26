# iOS Sky Token purchases

## App Store Connect

Ecleva LLC • Airport Chaos • `com.vadensoftware.airportchaos`. The Assignment 16 account check found the Paid Apps Agreement, banking and US tax active. The four localized US-only [consumable products](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/create-consumable-or-non-consumable-in-app-purchases/) are drafts in Prepare for Submission. These are repeatable purchases. Purchased Tokens do not expire or convert to cash. [Apple’s US price table](https://developer.apple.com/in-app-purchase/) supports whole dollars. Never substitute a nearby price.

| Product ID | US price | English display name | Description |
| --- | ---: | --- | --- |
| `com.vadensoftware.airportchaos.skytokens100` | $1.00 | 100 Sky Tokens | 100 Sky Tokens for aircraft and cosmetics. |
| `com.vadensoftware.airportchaos.skytokens500` | $5.00 | 500 Sky Tokens | 500 Sky Tokens for aircraft and cosmetics. |
| `com.vadensoftware.airportchaos.skytokens1200` | $12.00 | 1,200 Sky Tokens | 1,200 Sky Tokens for aircraft and cosmetics. |
| `com.vadensoftware.airportchaos.skytokens2400` | $24.00 | 2,400 Sky Tokens | 2,400 Sky Tokens for aircraft and cosmetics. |

**Review materials pending.** On a verified, eligible test account, open the Hub → Sky Tokens balance. Check each localized price returned by StoreKit. Capture [the actual purchase screen](https://developer.apple.com/help/app-store-connect/reference/in-app-purchases-and-subscriptions/in-app-purchase-information/) with the relevant quantity, price and Buy button fully visible for each product. Exclude personal details. Suggested review note for each item — Sign in with the provided review login. Tap the Sky Tokens balance on the Hub, choose the specified quantity, tap Buy and confirm Apple's sandbox prompt. The updated balance is tied to that signed-in pilot. The Garage shows eligible unlocks. Include the four products with the first approved submission. This setup does not authorize upload or submission.

## Age, family controls and recovery

Eligible teens and adults use the same four offers. A new order requires a signed-in pilot, enabled checkout, US StoreKit pricing, the app's [access checks](ios-privacy-release.md) and [Apple payment permission](https://developer.apple.com/documentation/storekit/appstore/canmakepayments). Screen Time or device management can disallow payments. Recheck before presenting the sheet. Apple handles Ask to Buy. Pending, cancelled or declined requests grant nothing. A [declined request](https://developer.apple.com/documentation/storekit/testing-ask-to-buy-in-xcode) may produce no transaction at all.

The [purchase token](https://developer.apple.com/documentation/storekit/product/purchaseoption/appaccounttoken(_:)) binds a signed transaction to the original order and pilot. An [approval delivered later](https://developer.apple.com/documentation/storekit/transaction/updates) can complete after restart or after new sales close. Verify it against the original order and account, grant once and finish after durable settlement. Never finish a transaction for another pilot. A purchase approval does not grant access to the game.

StoreKit 2 payments and recovery support iOS and iPadOS 15. [AppTransaction.shared](https://developer.apple.com/documentation/storekit/apptransaction/shared) and [appTransactionID](https://developer.apple.com/documentation/storekit/apptransaction/apptransactionid) require 16 or later. The SDK back-deploys that identifier to 16. The sandbox channel requires the signed sandbox environment before checkout, so 15 cannot use that channel for new purchases. A missing or empty identifier, account change or failed server check on a supported system cannot substitute for a valid withdrawal check.

## Separate server configurations

Use the existing [protected transition](ios-production-cutover.md). Only change switches after the legacy web application has stopped. Never enable a production-verification key on staging. Use server-only settings. The existing internal build has no StoreKit plugin.

| Setting | Dedicated sandbox on staging | Production after approval |
| --- | --- | --- |
| `AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT` | `sandbox` | `production` |
| `AIRPORT_CHAOS_SKY_TOKEN_IOS_SANDBOX_ENABLED` | `true` | `false` |
| `AIRPORT_CHAOS_SKY_TOKEN_IOS_ENABLED` | `false` | `true` |
| `AIRPORT_CHAOS_SKY_TOKEN_IOS_INDEPENDENT` | `false` | `true` |
| `AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED` and `AIRPORT_CHAOS_SKY_TOKEN_LIVE_ENABLED` | `false` | `false` |
| `AIRPORT_CHAOS_SKY_TOKEN_ANDROID_ENABLED` | `false` | `false` |

Use the numeric App Apple ID from App Information in `AIRPORT_CHAOS_APPLE_IAP_APP_APPLE_ID` and approved [Apple root certificates](https://www.apple.com/certificateauthority/) as comma-separated base64 DER in `AIRPORT_CHAOS_APPLE_IAP_ROOT_CERTIFICATES_BASE64`. Keep the account, origin, signing chain and environment consistent. Confirm [Paid Apps status](https://developer.apple.com/documentation/technotes/tn3186-troubleshooting-in-app-purchases-availability-in-the-sandbox). New iOS sales can be paused independently by switching off the respective iOS flag. Keep verification and recovery configured.

In App Information → [App Store Server Notifications](https://developer.apple.com/help/app-store-connect/configure-in-app-purchase-settings/enter-server-urls-for-app-store-server-notifications/) use **Version 2** separately for each server. Verify both with Apple test notifications after authorization.

- Sandbox — `https://airport-chaos-staging.onrender.com/api/store/apple/notifications`
- Production — `https://fly.vadensoftware.com/api/store/apple/notifications`

**Review isolation.** [App Review uses the sandbox](https://developer.apple.com/help/app-review/before-submitting-for-review/configure-in-app-purchases). The commercial bridge verifies the bundle and store with StoreKit. For sandbox installations only, it submits the signed app transaction over HTTPS without cookies to staging `/api/store/apple/review`. Staging verifies the Apple signature, environment, bundle, transaction digest and withdrawal state before allowing the staging route. A failed check on a supported system blocks access. iOS 15 lacks this review route. Never select a store by flag, login or redirect.

Use a separate authenticated staging test account. Review uses private in-memory session cookies and separate local storage keys, but signing in again to a known staging account reopens that staging pilot. Staging receipts, balances and purchases use only the staging database. Production rejects sandbox proofs. Do not copy pilots or transactions between environments or grant any reviewer exception. Recheck staging capacity and availability before review.

## Verification before submission

1. Use an authorized development build, an eligible pilot, a verified sandbox app transaction, US storefront and sandbox tester. Check all four exact prices with teen and adult eligibility. Test Screen Time denial, pending approval, cancellation, rejection and success. For [sandbox Ask to Buy](https://developer.apple.com/documentation/storekit/testing-ask-to-buy-in-the-sandbox-environment) use iOS or iPadOS 27.2+ → Settings → Developer → Sandbox Apple Account → Manage → Ask to Buy. Approve one pending order after a restart and decline another. Record opening balance, expected grant net of any existing deficit, receipt count, closing balance and unchanged Credits.
2. Interrupt after authorization, sign back into the same synthetic pilot, and verify [unfinished transactions](https://developer.apple.com/documentation/storekit/transaction/unfinished) are finished only after durable verification. Try a different pilot, a second device and a clean simulator installation. Confirm no duplicate grants, wrong-account delivery or ownership loss.
3. Exercise signed [one-time charge, refund, revoke and reversal events](https://developer.apple.com/documentation/appstoreservernotifications/notificationtype), including callback-first, delay and duplicate delivery. Verify [prorated refund percentages](https://developer.apple.com/documentation/appstoreservernotifications/revocationpercentage), deficit recovery and independently owned aircraft. Consumption requests never trigger automatic disclosure of usage.
4. Test [parental consent withdrawal](https://developer.apple.com/support/age-assurance/) independently. The server verifies the outer and nested app signatures and records a scoped digest in its existing notification ledger. The iOS consent check sends the same digest without a raw app transaction ID. A negative lookup cannot prove age or permission. Recheck after restoring a backup for any missed notifications. Review restoration of consent separately.

No provider sandbox, real-device purchase, refund delivery or installed-app recovery is established by synthetic tests alone.

## Historical Firehawk

Do not create, enable or sell direct Firehawk products. Preserve `com.vadensoftware.airportchaos.firehawk`, the Google `firehawk` ID and the existing `REDSPEAR_FIGHTER_PREMIUM` entitlement for verified historical recovery. The $24 legacy entitlement and $9.99 historical Stripe receipt are separate from the 2,400-Token pack.

## Existing Google Play recovery configuration (Android postponed)

- Product ID: `firehawk`
- Product type: one-time product, permanent/non-consumed entitlement
- Display name: `Firehawk`
- Description: `Permanently unlock the Firehawk aircraft in Airport Chaos.`
- United States price: exactly `$24.00 USD`

Keep the legacy verification and acknowledgement configuration available.
Preserve Real-time Developer Notifications through authenticated Pub/Sub at
`https://fly.vadensoftware.com/api/store/google/notifications` using an OIDC
service account.

The server needs the one-line service-account JSON in
`AIRPORT_CHAOS_GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, the exact push URL in
`AIRPORT_CHAOS_GOOGLE_PLAY_PUBSUB_AUDIENCE`, and the OIDC service-account email
in `AIRPORT_CHAOS_GOOGLE_PLAY_PUBSUB_SERVICE_ACCOUNT`.

## Web Stripe

Direct Firehawk checkout is retired. Follow the [sales-off cutover](sky-token-commerce.md#sales-off-cutover)
for existing test and live Prices and signed settlement. Preserve original
receipts and honor verified refunds at the price actually paid.
