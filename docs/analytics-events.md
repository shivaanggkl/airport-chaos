# Product analytics event contract

The existing `AnalyticsStore` writes bounded events to the protected SQLite analytics tables. The authenticated `/admin/analytics` view reads those events and the authoritative account, referral, purchase, and wallet tables. Client telemetry describes intent only. It cannot grant rewards or change game state.

| Owner | Events | Moment and properties |
| --- | --- | --- |
| Client intent | `hub_viewed`, `fly_clicked`, `rewards_viewed`, `garage_opened` | One real entry or click; no user-supplied properties. |
| Client intent | `city_selected`, `aircraft_selected`, `aircraft_viewed` | Actual selection; only bounded `cityId` or `aircraftType`. |
| Client intent | `daily_reward_claim_clicked`, `rewarded_ad_offer_viewed`, `rewarded_ad_no_fill` | Player action or provider availability; never reward proof. |
| Client intent | `referral_screen_viewed`, `referral_share_started`, `referral_link_copied`, `firehawk_purchase_clicked` | Actual player actions. |
| Server account | `account_created`, `referral_signup_attributed` | New account committed; acquisition is `referral` or `unknown`. |
| Server flight | `flight_started`, `flight_activated`, `flight_landed`, `flight_crashed`, `flight_ended` | Real normal-flight session; activation is one durable 60-second airborne milestone per pilot. `flight_ended` carries bounded duration, airborne time, distance, score, gameplay Credits, kills, landings, and missions. |
| Server rewards | `daily_reward_available`, `daily_reward_claimed`, `rewarded_ad_verified`, `rewarded_ad_reward_granted` | Available state once per claim cycle; successful wallet commit or verified provider grant. Amount and reward day are server-derived. |
| Server referral | `referral_qualified`, `referral_inviter_rewarded`, `referral_new_player_rewarded`, `referral_cap_reached` | Atomic referral payout result; emitted once, including when the inviter is offline. |
| Server ownership | `aircraft_unlocked`, `combat_kill`, `mission_completed`, `territory_captured` | Authoritative committed outcome. |
| Firehawk | `firehawk_viewed`, `firehawk_trial_started`, `firehawk_trial_completed`, `firehawk_purchase_started`, `firehawk_purchase_succeeded`, `firehawk_purchase_failed`, `firehawk_restore_succeeded` | View/click is intent; trial, purchase, and restore outcomes follow server validation. |

All names are lowercase snake case. Existing legacy event names remain queryable, and active Firehawk call sites normalize to canonical names when written. Server events use opaque pilot and flight IDs. An opaque browser visit ID links Hub and flight events in `journey_id`. Platform is `desktop_web`, `mobile_web`, `ios`, `android`, or `unknown`; city and aircraft use their existing identifiers. No email, pilot name, provider subject, token, IP, or payment credential belongs in event metadata.

## Reading the private reports

- Use the [admin gate](service-monitoring.md) over HTTPS. The validated server deployment fixes the scope. Request hosts and query parameters cannot select production. Keep separate databases for production, staging, local QA and isolated tests (NODE_ENV=test). The iPhone QA app using staging contributes to staging. Ledger and account totals belong to the entire server database. Never mix test players into a live database. Earlier host-based tags and historical synthetic traffic cannot be reliably reclassified.
- DAU, WAU and MAU count distinct pilot IDs over rolling 1, 7 and 30 days. New means first observed in the retained 180-day history. Guest resets can create a new pilot. D1 and D7 use linked signups in the last 30 days with a full following observation day. D30 uses signups 31–61 days ago. A return means a recorded session, Hub visit or launch in the corresponding 24-hour window. Gameplay returns require a flight.
- Gameplay session time covers socket start through end or last heartbeat. Flight time covers closed flights. Mode counts start at this release. Training inactivity is an estimate. Journey counts actual starts and current outcomes by attempt and bonus slot. A subsequent start is a retry, including replays. Resuming the same attempt keeps its identity. Equipped cosmetics are current saved selections.
- Credit and Token flows come from wallet entries. Live conversion counts distinct signups with at least one verified payment since signup, even if refunded later. Sales use the last 30 days of receipts and their cumulative reversals. Separate sandbox activity. Missing currency amounts and native revocations require provider reconciliation. No inferred native revenue, fees or payouts. Referral conversion uses the same referred signup cohort for both counts.
- Ad verification and continuation awards are separate from clicks. Sponsor figures estimate activity from eligible web events and retain aggregate UTC dates. The local QA measurement gate requires explicit flags. It does not establish consent. Server Full frequency uses changes in the private rejection count over elapsed uptime. Reset the interval after a restart.

## Privacy operations

The server prunes raw events and inactive sessions older than 180 days at startup and every six hours. Only a pilot ID remains for first-activation deduplication. Sponsor event IDs expire after 48 hours. Trial network hashes expire after 24 hours. Both are swept at startup and periodically. Older pilot-linked network records no longer receive writes. Define approved retention for those records, aggregates, support, security, financial records and backups. First-party telemetry currently runs without a separate opt-in. Before release review consent, child audience, vendor disclosures, device storage and logs with counsel.

The Settings request is intake only. Assign a restricted operator to check the pending count and oldest age in analytics. Only an authorized operator may review account_deletion_requests inside the protected database. An empty account ID means a guest request. Verify the current authenticated owner and matching link privately. Never extend a guest request to a subsequently linked account or authorize erasure from a public ID alone.

Before accepting live requests, approve and rehearse fulfillment. Revoke active sessions and linked provider tokens where required, remove or anonymize profile and related social, gameplay, referral, notification, analytics and support data, preserve mandatory financial receipts and resolve active disputes. Review separately supplied waitlist addresses. Close the request after verified fulfillment and prevent restored backups from reviving deleted profiles. No automatic erasure, provider revocation or live cleanup was performed.
