# Sky Token commerce rollout

Commerce is disabled by default. The web release permanently rejects new direct Firehawk checkouts. Main at `045e7495` can fall back to those sales when Token checkout is disabled. Apply the [first production transition](production-launch.md#first-production-transition) before changing those switches. Keep historical Stripe, Apple, and Google purchase verification configured for restores and refunds.

## Sales-off cutover

1. With separate production approval, follow the [protected handoff](production-launch.md#first-production-transition). After stopping the old game, recheck live Stripe for open or unpaid completed sessions, payments, refunds, disputes and failed deliveries. Hosted sessions can outlive the switch. Match game metadata and line-item products or prices, then follow the PaymentIntent and charge. Amounts and account-wide alert counts alone cannot identify a game sale.
2. Only after maintenance, writer drain and verified replacement of the legacy process by the health-only standby, stage **one** Render environment update. Disable both web sales switches, leave native sales off and replace the test `STRIPE_FIREHAWK_PRICE_ID` with the existing **live** one-time USD $24 Firehawk Price. Keep live credentials, webhook secret and origin. Verify the effective values and unchanged database on standby before the final lock. A failed release stays isolated.
3. On the authorized isolated restore, compare both sides of each historical receipt before and after migration. Match `firehawk_purchases` to `firehawk_purchase_ledger` by live mode, Stripe provider, Checkout Session and PaymentIntent. A full refund must retain both records with original amount and currency, cumulative refund equal to the sale, both statuses refunded, no usable recovery code and no entitlement solely from that refund. Preserve independent ownership sources. Compare Token receipts, wallet history, balances and deficits too. Missing or conflicting evidence requires review before reopening. A code update cannot backfill a missed event.
4. Recheck Stripe after maintenance, including delayed and retried events. Confirm signed settlement still works, the authenticated catalog reports checkout off and existing balances remain spendable. Keep sales off through rollback. Never resume the old game against a migrated database or under the new switches.

### Private price and receipt checks

Only with separate live approval, use [Stripe Products](https://dashboard.stripe.com/products) on Ecleva LLC in live mode. Confirm the Firehawk product identity and both Price objects privately. Verify the original $9.99 Price against the historical Checkout line item and the $24 Price against the account-linked checkout configuration. Require one unit, the expected product, live mode, one-time USD and exact cents. The default Price may be the old one. Do not use a Token Price, create a Price or accept a list of prices by amount. Stop on ambiguity.

Only the $24 Price belongs in the delayed checkout verifier. Existing $9.99 ownership and refund handling use the original receipt and verified PaymentIntent. Never replay an old unaffiliated checkout to grant ownership. Review any unrecorded transaction privately.

Verify the successful charge, full successful refund and absence of a second settlement in Stripe. Save the expected evidence outside Git on the encrypted operator host, mode 0600, as a private JSON object with `sessionId`, `paymentIntentId`, original `pilotId` and original `accountId`. Use null for an absent original account. Supply both `currentPilotId` and `currentAccountId` only for a separately verified transfer. Never infer ownership from email or a pilot ID alone.

Run from the approved candidate, first after step 5 of the [first production transition](production-launch.md#first-production-transition), then on the second isolated restore after migration in step 9 **before proof upload**. Set `copy=legacy-restore` then `copy=restore`. Use a closed, verified restore in an owner-only directory with no SQLite sidecars. If sidecars remain, stop and prepare a consistent isolated snapshot. Never discard journals.

```bash
umask 077
env -i PATH="$PATH" node scripts/reconcile-firehawk.mjs \
  --isolated-copy "$root/$copy/profiles.sqlite" < "$privateEvidence" > "$root/$copy-check.json"
```

Require exit 0 and PASS twice. Exit 1 means REVIEW, including an unproven legacy account. Exit 2 means BLOCKED. Pause on either, preserve evidence privately and require separate resolution. Never edit, repair or grant from this check. Retain the normal before/after financial comparison.

### Interim webhook reconciliation

Keep the four existing subscriptions. After separate approval, add these to the test destination first, verify signed delivery and then configure live independently.

- Refund updates — `refund.created`, `refund.updated`, `charge.refund.updated`
- Failure monitoring — `refund.failed`, `payment_intent.payment_failed`
- Manual disputes — `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`

Until verified, compare [Stripe payments](https://dashboard.stripe.com/payments) and [Workbench deliveries](https://dashboard.stripe.com/workbench/webhooks) at freeze, before reopening, after maintenance retries and daily while obligations remain open. Match by Session, PaymentIntent and charge, total only successful refunds, and verify one matching settlement or reversal in the authorized isolated records. Track pending, failed, disputed and unmatched items privately until resolved. Preserve the review window and last verified event time. Never assume missing event history proves successful delivery.

## Products

Create these **consumable, repeatable** products in App Store Connect and Google Play Console. Native storefront prices may be localized. Stripe test and live Price IDs are mapped to these packs in `server/src/sky-token-payments.ts`.

| Pack | Tokens | USD base | Apple product ID | Google product ID |
| --- | ---: | ---: | --- | --- |
| SKY_TOKENS_100 | 100 | $1 | `com.vadensoftware.airportchaos.skytokens100` | `sky_tokens_100` |
| SKY_TOKENS_500 | 500 | $5 | `com.vadensoftware.airportchaos.skytokens500` | `sky_tokens_500` |
| SKY_TOKENS_1200 | 1,200 | $12 | `com.vadensoftware.airportchaos.skytokens1200` | `sky_tokens_1200` |
| SKY_TOKENS_2400 | 2,400 | $24 | `com.vadensoftware.airportchaos.skytokens2400` | `sky_tokens_2400` |

The shared catalog in `shared/sky-token-economy.mjs` is the quantity and product-ID source. Keep the small native plugin product allowlists aligned with it when products change.

For a support case, run `node scripts/inspect-sky-token-purchase.mjs <profile-db> <stripe|apple|google> <provider-transaction-id>` against an authorized database copy to inspect the purchase, matching Token ledger entries, and current wallet without exposing a public history endpoint.

## Verification and enablement

### Isolated Render staging

Create a separate Render Blueprint from `render.staging.yaml` on a staging-only Git branch. Do not attach that Blueprint to the production `airport-chaos` service. The staging service has its own persistent disk and SQLite profile database; accounts, wallets, purchase records, and analytics therefore start empty and stay separate from production. Create a test account through the normal email/password signup flow.

Confirm that Render assigned `https://airport-chaos-staging.onrender.com` before using the Blueprint's configured `AIRPORT_CHAOS_WEB_ORIGIN`. If Render assigns another hostname, update **only the staging service's** origin to its actual HTTPS URL. Set `STRIPE_SECRET_KEY` to the Stripe **test** key in the staging service's secret environment settings. The staging Blueprint sets `STRIPE_MODE=test`, enables the general Sky Token flag, and keeps live/native flags false; checkout stays closed until a valid test `STRIPE_WEBHOOK_SECRET` is added. Do not copy production credentials or data to staging.

Once the staging URL is live, register its existing `/api/stripe/webhook` route as a **test-mode** Stripe destination for the checkout and refund events listed below, then set the resulting test signing secret on staging and redeploy. Verify a fresh test account can start Checkout, both success/cancel links return to staging, and a verified webhook updates only the staging wallet. Production's feature flags and webhook configuration remain separate.

- In test/staging, set `STRIPE_MODE=test`, a test `STRIPE_SECRET_KEY`, a test `STRIPE_WEBHOOK_SECRET`, and an explicit non-production `AIRPORT_CHAOS_WEB_ORIGIN`. Register `AIRPORT_CHAOS_WEB_ORIGIN/api/stripe/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `charge.refunded` and the [eight additional events](#interim-webhook-reconciliation). Dispute events never authorize automated adjustments. Checkout returns to the same configured origin. The existing webhook verifies signatures and rejects the wrong Stripe mode.
- Production uses `STRIPE_MODE=live`, live credentials, and `AIRPORT_CHAOS_WEB_ORIGIN=https://fly.vadensoftware.com`. Use the same event list on the live endpoint after approval. Retain the existing signing secret for that destination. Keep `AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED=false` and `AIRPORT_CHAOS_SKY_TOKEN_LIVE_ENABLED=false` until test purchase and refund QA passes. Any legacy `STRIPE_SKY_TOKENS_*_PRICE_ID` environment values must match the selected catalog exactly.
- Configure Apple App Store Server Notifications V2 at `/api/store/apple/notifications`, with the existing StoreKit verification certificates and environment.
- Configure Google Play real-time developer notifications, including voided purchases, at `/api/store/google/notifications` with the existing authenticated Pub/Sub push setup and Play service account.
- Enable `AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED` only in an isolated test/staging deployment for test purchase, retry, refund, reinstall, cross-device balance, and historical Firehawk restore QA. Keep production and native platform flags off until their own provider checks pass.
- Run a production purchase/refund reconciliation through provider dashboards after rollout. The game never credits Tokens from a client-only purchase callback.
