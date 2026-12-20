# Airport Chaos release checklist

**Render review on 2026-12-18.** Read-only service metadata showed production on `main` and staging on `staging`, each with a disk at `/var/data`. The lists below cover direct service keys only. Values, linked environment groups, provider accounts, mounted files and live player data were not inspected. A listed key does not confirm a feature is enabled.

- Both services had `AIRPORT_CHAOS_GOOGLE_CLIENT_ID`, `AIRPORT_CHAOS_GOOGLE_CLIENT_SECRET`, `AIRPORT_CHAOS_GOOGLE_IOS_CLIENT_ID`, `AIRPORT_CHAOS_GOOGLE_REDIRECT_URI`, `AIRPORT_CHAOS_PROFILE_DB`, `AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED`, `AIRPORT_CHAOS_SKY_TOKEN_LIVE_ENABLED`, `AIRPORT_CHAOS_WEB_ORIGIN`, `NODE_VERSION`, `STRIPE_MODE`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`.
- Production alone had `AIRPORT_CHAOS_ADMIN_PASSWORD_HASH`, `AIRPORT_CHAOS_APPLE_CLIENT_ID`, `AIRPORT_CHAOS_APPLE_IAP_APP_APPLE_ID`, `AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT`, `AIRPORT_CHAOS_APPLE_IAP_ROOT_CERTIFICATES_BASE64`, `AIRPORT_CHAOS_APPLE_KEY_ID`, `AIRPORT_CHAOS_APPLE_PRIVATE_KEY`, `AIRPORT_CHAOS_APPLE_REDIRECT_URI`, `AIRPORT_CHAOS_APPLE_TEAM_ID`, `AIRPORT_CHAOS_GOOGLE_PLAY_PUBSUB_AUDIENCE`, `AIRPORT_CHAOS_TRIAL_IP_SECRET`, `REDSPEAR_TESTER_CODE_HASH`, `STRIPE_FIREHAWK_PRICE_ID`.
- Staging alone had `AIRPORT_CHAOS_SKY_DUEL_AI_TEST_ENABLED`, `AIRPORT_CHAOS_SKY_DUEL_STAKES_ENABLED`, `AIRPORT_CHAOS_SKY_TOKEN_ANDROID_ENABLED`, `AIRPORT_CHAOS_SKY_TOKEN_IOS_ENABLED`, `JOURNEY_STAGING_UNLOCK_ALL`.

**Release decision.** Use the later [read-only findings and feature matrix](deployment-runbook.md#launch-switches) for current differences. Recheck effective settings before rollout. Production redemption is blocked by the candidate even if the tester hash remains. Preserve historical grants.

All settings below are optional unless marked **Required**. Off means omit the switch or set it to false. Keep active verification credentials for refunds and recovery when disabling checkout. Never put secrets in client variables.

| Variable | Purpose | Production | Staging | Manual action |
|---|---|---|---|---|
| **Core infrastructure** | | | | |
| `NODE_VERSION`, `NODE_ENV`, `PORT` | **Required** Node runtime | Node 22+, `production`, platform port | Same | Verify runtime, use [Render defaults](https://render.com/docs/environment-variables) |
| `RENDER`, `RENDER_SERVICE_ID`, `RENDER_GIT_BRANCH`, `IS_PULL_REQUEST` | **Required on Render** service identity | Production service on main, no preview | Staging service on staging, no preview | Automatic. Review pinned IDs if replacing a service |
| `AIRPORT_CHAOS_WEB_ORIGIN` | **Required** web and socket origin | `https://fly.vadensoftware.com` | `https://airport-chaos-staging.onrender.com` | Verify exact origin, no trailing slash |
| `VITE_NATIVE_BACKEND_ORIGIN`, `VITE_WS_URL` | Native build check and developer socket | Omit both. Release iOS and Android use production HTTPS and WSS | Use explicit `--mode staging` and matching native QA configuration | Verify native host before packaging. Web uses page origin |
| **Authentication** | | | | |
| `AIRPORT_CHAOS_GOOGLE_CLIENT_ID`, `AIRPORT_CHAOS_GOOGLE_CLIENT_SECRET`, `AIRPORT_CHAOS_GOOGLE_IOS_CLIENT_ID`, `AIRPORT_CHAOS_GOOGLE_NATIVE_SERVER_CLIENT_ID` | Google sign-in | Dedicated web client and secret. Preserve the original backend audience for native and keep the iOS ID | Separate staging web and native audiences | [Switch together](provider-auth-setup.md#google) |
| `AIRPORT_CHAOS_APPLE_CLIENT_ID`, `AIRPORT_CHAOS_APPLE_TEAM_ID`, `AIRPORT_CHAOS_APPLE_KEY_ID`, `AIRPORT_CHAOS_APPLE_PRIVATE_KEY` | Apple web sign-in | Service ID, team, key ID and P-256 signing key | QA credentials or off | Set together. Native iOS uses the app audience |
| `AIRPORT_CHAOS_GOOGLE_REDIRECT_URI`, `AIRPORT_CHAOS_APPLE_REDIRECT_URI` | OAuth callbacks | Web origin plus `/api/auth/oauth/google/callback` or `/api/auth/oauth/apple/callback` | Same paths on staging origin | Match provider registrations |
| **Security** | | | | |
| `AIRPORT_CHAOS_ADMIN_PASSWORD_HASH` | Analytics access | SHA-256 hex of a high-entropy password, otherwise closed | Separate hash or off | Store privately |
| `AIRPORT_CHAOS_TRIAL_IP_SECRET` | New Firehawk trial network limit | Stable random secret, at least 32 characters | Separate secret or trials off | Verify both, avoid accidental rotation |
| **Database** | | | | |
| `AIRPORT_CHAOS_PROFILE_DB` | **Required** player storage | `/var/data/player-profiles.sqlite` | `/var/data/staging-player-profiles.sqlite` | Verify separate [persistent disks](https://render.com/docs/disks) and current data paths before rollout |
| `AIRPORT_CHAOS_BACKUP_DAILY`, `AIRPORT_CHAOS_BACKUP_BUCKET` | Private database archive | Off until approved | Off | Follow the [backup, migration and recovery guide](database-recovery.md) before rollout |
| `AIRPORT_CHAOS_PROFILE_DB_COMPACT_ONCE` | Local QA compaction | Ignored | Ignored | Leave unset on hosts |
| **Gameplay** | | | | |
| `AIRPORT_CHAOS_PUBLIC_ALIASES_ENABLED` | Server-generated pilot names on multiplayer messages and weekly rankings | Set `true` before relying on private names | Rehearse with `true` first | Off by default. Covers every client of this service. Check two pilots see generated labels while their own profiles retain edited names. Labels can repeat and change on process restart. |
| `AIRPORT_CHAOS_MAX_ACTIVE_PLAYERS` | One Node process across all cities | Unset or `6` | Same | Default 6, positive integers only. Keep one instance |
| `RENDER_GIT_COMMIT`, `AIRPORT_CHAOS_APP_REVISION` | Release identity for backups and startup | Render supplies full Git SHA | Same | Outside Render supply the latter for a production rehearsal. See the runbook |
| `AIRPORT_CHAOS_SKY_DUEL_STAKES_ENABLED` | Entry fees and settlement | Off until approved, exact `1` to enable | `1` only for isolated tests | Verify independently. Other game modes and progression need no commercial switches |
| **Payments** | | | | |
| `AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED`, `AIRPORT_CHAOS_SKY_TOKEN_LIVE_ENABLED` | New sales and live Stripe permission | Both off. Live Stripe needs both `true` | Master only for test checkout, live off | Confirm before release. Existing balances remain spendable |
| `STRIPE_MODE`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe checkout and signed events | Matching `live` set only | Matching `test` set only | Keep correct mode and webhook credentials for settlement and refunds |
| `STRIPE_FIREHAWK_PRICE_ID`, `STRIPE_SKY_TOKENS_100_PRICE_ID`, `STRIPE_SKY_TOKENS_500_PRICE_ID`, `STRIPE_SKY_TOKENS_1200_PRICE_ID`, `STRIPE_SKY_TOKENS_2400_PRICE_ID` | Legacy Firehawk verification and token catalog checks | Keep historical price where needed. Omit token overrides or match live catalog | Match test catalog | Verify old transactions. No new direct Firehawk sale |
| `AIRPORT_CHAOS_SKY_TOKEN_IOS_ENABLED`, `AIRPORT_CHAOS_SKY_TOKEN_ANDROID_ENABLED` | Separate native sales switches | Off pending approval. Android needs master, platform flag and verifier | No live checkout | Keep payment verification active for existing obligations |
| `AIRPORT_CHAOS_SKY_TOKEN_IOS_INDEPENDENT`, `AIRPORT_CHAOS_SKY_TOKEN_IOS_SANDBOX_ENABLED` | Independent StoreKit launch and sandbox switches | Off pending approval. Never enable the sandbox switch | Sandbox switch only after isolation checks | See [StoreKit configuration](native-purchase-setup.md) before enabling. Keep web checkout off |
| `AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT`, `AIRPORT_CHAOS_APPLE_IAP_APP_APPLE_ID`, `AIRPORT_CHAOS_APPLE_IAP_ROOT_CERTIFICATES_BASE64` | Apple receipt verification | `production`, numeric Apple ID, trusted Apple roots | `sandbox` and trusted roots | Verify app identity and roots before use |
| `AIRPORT_CHAOS_GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, `AIRPORT_CHAOS_GOOGLE_PLAY_PUBSUB_AUDIENCE`, `AIRPORT_CHAOS_GOOGLE_PLAY_PUBSUB_SERVICE_ACCOUNT` | Play receipts and refunds | Play service account, web origin plus `/api/store/google/notifications`, authorized push identity | Isolated test setup or off | Configure all three for sales. Production direct list has only the audience |
| **Advertisements** | | | | |
| `AIRPORT_CHAOS_REWARDED_ADS_ENABLED`, `AIRPORT_CHAOS_REWARDED_ADS_CONTINUATION_ENABLED` | Separate ad and mission continuation gates | Off | Off | Require [iOS AdMob checks](ios-admob.md) before activation |
| `AIRPORT_CHAOS_REWARDED_ADS_IOS_ENABLED`, `AIRPORT_CHAOS_REWARDED_ADS_ANDROID_ENABLED`, `AIRPORT_CHAOS_REWARDED_ADS_WEB_ENABLED` | Platform ad gates | Off | Off | Android local QA only. No web serving |
| `AIRPORT_CHAOS_REWARDED_ADS_TEST_ENABLED`, `AIRPORT_CHAOS_ADMOB_IOS_LIVE_APPROVED` | Environment separation | Demo only with test switch | Live approval off | Never enable both |
| `AIRPORT_CHAOS_ADMOB_IOS_APP_ID`, `AIRPORT_CHAOS_ADMOB_IOS_CONTINUATION_AD_UNIT_ID`, `AIRPORT_CHAOS_ADMOB_REWARD_AMOUNT`, `AIRPORT_CHAOS_ADMOB_REWARD_ITEM` | iOS publisher and signed callback metadata | Omit | Omit until verified | Continuation only, matching publisher required |
| `AIRPORT_CHAOS_ADMOB_IOS_REWARDED_AD_UNIT_ID`, `AIRPORT_CHAOS_ADMOB_ANDROID_REWARDED_AD_UNIT_ID` | Credit unit IDs | Official demos only | Omit | No live Credit offers pending non-transferability |
| **Sponsorships** | | | | |
| `SPONSORSHIP_PUBLIC_INQUIRIES_ENABLED`, `SPONSORSHIP_INQUIRIES_PER_IP_HOUR` | Business inquiries and rate limit | Off, default 3 per hour | Same | No switch needed for the email waitlist |
| `SPONSORSHIP_PAID_DELIVERY_ENABLED`, `SPONSORSHIP_PAID_HUB_ENABLED`, `SPONSORSHIP_PAID_CAMPAIGN_ID`, `SPONSORSHIP_GLOBAL_PAUSE` | Web Hub campaign | Off, pause true | Paid serving blocked | Only after signoff. Requires both flags, exact approved campaign, current evidence, active dates and pause false |
| `AIRPORT_CHAOS_SPONSOR_ASSET_ROOT`, `SPONSORSHIP_EXTERNAL_LINKS_ENABLED` | Private campaign files and outbound links | Private folder under disk for paid delivery. Links independently off | No paid delivery | Verify approved files, links and audience separately |
| `SPONSORSHIP_QA_SERVING_ENABLED`, `SPONSORSHIP_PAID_WORLD_ENABLED`, `SPONSORSHIP_ESTIMATE_EVENTS_ENABLED` | QA campaigns, world placements and measurement | Off | Off | Local QA with isolated temporary storage only |
| **Notifications** | | | | |
| `AIRPORT_CHAOS_PUSH_ENABLED`, `AIRPORT_CHAOS_FCM_PROJECT`, `AIRPORT_CHAOS_FCM_CREDENTIALS` | Native push | Off until approved. Requires matching project and server-only RSA service account | Delivery blocked | Verify project and identity independently |
| **Development and QA** | | | | |
| `AIRPORT_CHAOS_DEV_QA`, `AIRPORT_CHAOS_LOCAL_QA_UNLOCK_ALL`, `AIRPORT_CHAOS_MISSION_DEBUG` | Local diagnostics, forced events and unlocks | Ignored | Ignored | Local development or test only. QA requires `1`, unlocks also require `true` and a disposable `/tmp/airport-chaos-*.sqlite` database |
| `JOURNEY_STAGING_UNLOCK_ALL`, `REDSPEAR_TESTER_CODE_HASH` | Journey testing and Firehawk redemption | Ignored. Remove tester key | Optional `true` or per-pilot access. Optional SHA-256 tester hash | Use isolated testing accounts. Local QA can use its own tester hash |
| `VITE_STAGING_TOKEN_STORE_PREVIEW`, `AIRPORT_CHAOS_SKY_DUEL_AI_TEST_ENABLED` | Preview and obsolete AI flag | Omit | Preview only in explicit iOS staging builds. AI key unused | Remove stale AI key. Keep [Vite variables](https://vite.dev/guide/env-and-mode) public only |
