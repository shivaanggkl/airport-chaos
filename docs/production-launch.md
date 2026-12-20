# First web launch from 045e7495

**Hold public release.** Read-only review on 2026-12-19. Require separate production authorization for the exact release pair below and complete the [web sign-in cutover checks](provider-auth-setup.md#google) before any production handoff.

## What was verified

- Render `airport-chaos`, Oregon, one Starter instance, 0.5 CPU, 512 MiB RAM, 1 GB disk at `/var/data`. File metadata showed a nonempty `player-profiles.sqlite` (rounded up to 7 MiB, 951 MiB free). No production database opened. Production origin, branch, mount, admin hash format and stable trial secret length check out. Shell Node 24.21.0 differs from configured 22.22.0. Check actual runtime and SQLite before cutover.
- HTTPS health returned 200 on [custom](https://fly.vadensoftware.com/health) and [service](https://airport-chaos.onrender.com/health) hosts. The old probe only reports liveness. The custom site, [terms](https://fly.vadensoftware.com/terms), [privacy](https://fly.vadensoftware.com/privacy), [refunds](https://fly.vadensoftware.com/refund) and [support](https://fly.vadensoftware.com/support) loaded. Trusted API preflight returned 204. No backend or socket override. The outgoing support page lacks the new deletion section. Confirm Settings → Account and [/support#account-deletion](https://fly.vadensoftware.com/support#account-deletion) on the candidate. Verify same-origin HTTPS and WSS after the protocol 27 to 37 change.
- Only the candidate enforces six active humans by default across modes. No override is set. Retain one instance. It rejects production tester grants and local debug overrides. Existing tester setting must be removed. No development, staging unlock or preview keys detected. Follow the [switch matrix](deployment-runbook.md#launch-switches), keeping the existing trial secret. No new sales, paid duels, ads, sponsor delivery or measurement, optional analytics, push or native purchases.
- Candidate sessions use hashed opaque tokens and HttpOnly, Secure cookies with SameSite Lax by default. Inspect the cross-site Apple return separately. Provider state, issuer, audience and nonce checks are in the release. Both provider configurations and callback URLs were present. Apple team and Services ID match, and its key parses. Google's visible client prefix matches. No real login, token exchange, gameplay, write, payment or refund was attempted.
- Operator rehearsal with a disposable copy of the old schema verified two distinct WAL-aware backups, health-only operation, writer exclusion, restore, seal, migration and restart. Schema 0 → 2, economy 3 → 5. Five synthetic pilots retained balances, history and 18 paint records. Existing [settlement fixtures](../server/src/stripe-settlement.integration.test.ts) cover delayed delivery, signatures, ownership, concurrent replay, rollback, partial and full refunds and restart. [Migration fixtures](../server/src/production-migration.test.ts) cover consumed receipts. Provider delivery and the actual production migration remain unverified.

## Owner decisions

Keep dated evidence privately. No credentials, player records or receipts in Git or chat.

| When | Action and reason |
|---|---|
| Before distributing files | Close the [rights exceptions](asset-licensing.md#highest-priority-evidence). Retain the grant effective Nov 5 for Ashen Warlord, rig, clips and web distribution. No further subscription receipts needed. Confirm the output and reader basis for four Dr. Boss lines and licensee plus separately downloadable AAC permission for 37 Sonniss clips. Attach the covering originals record, source grants for [art exceptions](asset-licensing.md#artwork-evidence-located), incorporated marks, narrator terms and City Kit grants. Withhold unresolved content pending approval. Archived monsters and the verified impact sound need no action. |
| Before public collection | Approve countries, audience, applicable child safeguards, retention periods by record type, guest verification, deletion responder and response timing in the [decision record](launch-review.md). Persistent guest IDs precede registration, names are visible and the waitlist accepts email even with paid ads off. There is no parental consent flow. Resolve any required controls and publish accurate periods before collection. See [FTC guidance](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions). Confirm the [reviewed deletion process](database-recovery.md#account-deletion), including provider revocation, disputes, retained financial evidence and replay of completed removals after recovery. |
| Before offering sign-in | Follow the [Google project cutover](provider-auth-setup.md#google). Leave the shared project unchanged. Verify the production homepage, support mailbox, terms and privacy links. Use [Google’s branding process](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification) for public name display. [Apple](https://developer.apple.com/account/resources/identifiers/list/serviceId) → Airport Chaos Web → Sign in with Apple already lists the domain and callback. During approved smoke checks use controlled existing accounts with each provider and verify the same pilot returns. Preserve existing account access. |
| Before handoff | [Stripe live Workbench](https://dashboard.stripe.com/workbench/webhooks) → Airport Chaos Firehawk Purchases. Match the signing secret privately to the deployed secret for `https://fly.vadensoftware.com/api/stripe/webhook`. The destination receives completed, async success, async failure and charge refunded. Follow the [sales-off reconciliation checks](sky-token-commerce.md#sales-off-cutover) and manually reconcile missing [event coverage](sky-token-commerce.md#verification-and-enablement) until verified. No new payment is required. |
| Before opening | Designate a recovery operator, encrypted off-host destination and incident mailbox. Approve [private daily archives](database-recovery.md#private-archive-and-schedule) and [external checks](service-monitoring.md#owner-setup-after-release-authorization). Production has no configured daily archive. The candidate bundles the S3 worker, disabled by default. Render inherits failure-only notices. Confirm delivery, recovery and private restore. Neither provider setup nor delivery has been activated here. |
| Before deployment | Authorize the specific main merge, exclusive window, temporary command, Blueprint freeze and launch settings below. Keep one release operator in control. Estimate 45–75 minutes unavailable in a 90-minute window, longer if recovery is needed. The 25-minute snapshot guard is a separate hard limit. |
| Later | Before sales, approve refund handling, verify [live pack settings](https://dashboard.stripe.com/products), quantity one and one-time USD type, test settlement and duplicates in isolation, then separately approve live activation. All four active default Price IDs and listed amounts matched the release ($1/$5/$12/$24 for 100/500/1,200/2,400). [Stripe signatures and retries](https://docs.stripe.com/webhooks) remain necessary with sales off. Confirm authority for any transactions under Vaden Software before using it as a contracting name. Ecleva LLC operates Airport Chaos, Vaden Consultancy is the DBA, Vaden Software is the public brand and support@vadensoftware.com is confirmed. |
| Mobile only | Complete the [publisher checklist](launch-review.md) including [Apple deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/), [Google Play deletion URL](https://support.google.com/googleplay/android-developer/answer/13327111), audience, privacy forms, platform rights, native sign-in and sandbox purchases if offered. Keep native sales disabled. |

## Scope and cost

The operator changes require no gameplay retest. Rehearse any new worker, build, archive and alert path with synthetic staging data under separate authorization, including restart and total memory during backup. The production-only helper rejects staging and must never be aimed at it. Revalidate any later app, permission-driven asset or policy change on staging.

No new recurring charge has been incurred. Use existing approved storage, mail and an independent runner if available. [Better Stack](https://betterstack.com/docs/uptime/check-frequency/) offers three-minute checks on its free plan. Allow about $0.05/month combined for the [two private Oregon S3 archives](database-recovery.md#oregon-archive-budget) at 7 MiB production and 36 MiB staging, or $0.21/month if both reach 100 MiB. This includes requests and 30 days of recovery versions, assuming same-region uploads and restores within the shared transfer allowance. Allow another $0.23/month for both [independent monitors](service-monitoring.md#hosted-checker) with available AWS allowances, or about $0.70 without them. At 7 and 36 MiB the combined estimate is $0.28 or $0.75 before tax and overages. Obtain approval for any new charges.

## Release pair

Maintain a separate private staging acceptance record (`Staging-acceptance.md` in the encrypted release directory) after each deployment. Include both full SHAs, outgoing staging SHA, date, backup and restoration result, validation scope, limitations and maintenance state. Staging acceptance never authorizes production.

Record the latest accepted full QA commit and its full staging merge commit in the release approval after reviewing the code and verifying the deployed staging revision and its checks. Include any backup, monitoring and operator changes. Set `approved_qa` and `approved_staging` from that record in Bash. Never derive approval from branch tips. Confirm the staging service still runs `approved_staging`. Stop on drift and repeat review and affected staging checks for any newer pair.

```bash
set -euo pipefail
umask 077
verify_release_pair() {
  [[ ${approved_qa:?} =~ ^[0-9a-f]{40}$ ]]
  [[ ${approved_staging:?} =~ ^[0-9a-f]{40}$ ]]
  test "$(git ls-remote --exit-code origin refs/heads/qa | cut -f1)" = "$approved_qa"
  test "$(git ls-remote --exit-code origin refs/heads/staging | cut -f1)" = "$approved_staging"
  test "$(git rev-parse "$approved_staging^2")" = "$approved_qa"
  git diff --exit-code "$approved_qa" "$approved_staging" --
}
```

## First production transition

Use the [shared runbook](deployment-runbook.md) in Bash with `set -euo pipefail`, `umask 077`, no command tracing and an encrypted private recovery host. Never reuse a rehearsal SHA, proof, staging backup or seal. Stop at any mismatch, unknown session, SSH warning or failed command. Keep traffic closed on failure.

1. **Before the window** verify the production identity and automatic main deploy. The [Blueprint](https://dashboard.render.com/blueprints) named airport-chaos-beta also has Auto Sync enabled on main. The approved tree changes two managed settings to `sync: false`. During the authorized freeze select Blueprint → Settings → Auto Sync → No to [prevent conflicting changes](https://render.com/docs/infrastructure-as-code). Keep the service commit trigger on. Require no jobs pending. Never apply a pending sync to the temporary command.
2. Start in the clean, reviewed local QA checkout with dependencies installed. Set `root` to a new empty absolute directory outside Git on the encrypted host, owner-only 0700. Load the [release pair](#release-pair) above. Skip shared step 1 and any staging push. Use the following inputs for **only the step 2 merge and build block**. The old production commit must be the first parent.

```bash
qa=$PWD
branch=main
scope=production
git fetch origin
verify_release_pair
source_sha=$approved_staging
test "$(git branch --show-current)" = qa
test -z "$(git status --porcelain)"
test "$(git rev-parse HEAD)" = "$approved_qa"
test "$(git rev-parse origin/qa)" = "$approved_qa"
test "$(git rev-parse origin/staging)" = "$source_sha"
test "$(git rev-parse origin/main)" = 045e74959206b8f35f6ca21fc66681c15752f6a7
test "$(git ls-remote --exit-code origin refs/heads/main | cut -f1)" = "$(git rev-parse origin/main)"
```

3. From the built candidate run `node "$qa/scripts/production-handoff.mjs" "$root/holder"`. Store the output privately. Confirm the generated command fits the [service settings](https://dashboard.render.com/web/srv-dahokh1594qs73ftqjdg/settings) and is preserved literally. Use the strict SSH function and identity checks from step 3. Check disk for **both** snapshots plus migration space, journals and reserve. Require one instance, healthy old image, time sync and an approved rollback operator.
4. Enable maintenance and complete the public and private drain in step 3. Check both domains, new upgrades, established sockets on the listening port, provider callbacks and pending operations. Wait through disconnect and request deadlines. Old health provides no drain count. Stop if quiescence cannot be verified. Keep private writers stopped.
5. **Before changing startup**, run the preliminary recovery copy below. This uses SQLite online backup and checks for concurrent writes. Transfer only the pair and verify off-host. No proof may be issued from this copy.

```bash
remote 'umask 077; exec node --input-type=module - backup' <"$root/holder/legacy.mjs" >"$root/legacy.json"
first=$(node -p 'require(process.argv[1]).id' "$root/legacy.json")
[[ "$first" =~ ^[0-9TZ-]{24}_[0-9a-f-]{36}$ ]] || exit 1
mkdir -m 700 "$root/$first"
for f in manifest.json snapshot.sqlite; do
  remote 'cat "$AIRPORT_CHAOS_PROFILE_DB.backups/'"$first/$f"'"' >"$root/$first/$f"
done
test "$(shasum -a 256 "$root/$first/snapshot.sqlite" | cut -d' ' -f1)" = "$(node -p 'require(process.argv[1]).sha256' "$root/legacy.json")"
offline_db="$root/unused.sqlite"
ops() { env -i PATH="$PATH" NODE_ENV=test AIRPORT_CHAOS_PROFILE_DB="$offline_db" node server/dist/database-ops.js "$@"; }
ops verify "$root/$first"
ops restore "$root/$first" "$root/legacy-restore"
```

6. Require the exact outgoing revision and schema 0. Run the [private receipt check](sky-token-commerce.md#private-price-and-receipt-checks) against the verified legacy restore before continuing. Install only the temporary health listener outside all web roots. Stop if the private directory already exists.

```bash
remote 'set -eu; umask 077; d=/var/data/.airport-chaos-handoff; mkdir -m 700 "$d"; cat >"$d/holder.mjs"' <"$root/holder/holder.mjs"
remote 'cd /var/data/.airport-chaos-handoff && sha256sum -c -' <"$root/holder/sha256"
```

7. In Render replace Start Command with the **exact single line** in `holder/start.txt`. Keep the original environment. Require successful same-SHA replacement with the old game stopped, correct mount, local health 200, root and API 503, no gameplay and a single ready private controller. Compare the digest using the block below. Never change checkout switches on the serving old game. That build can sell direct Firehawk when Token checkout is off.
8. Only on verified standby use [Environment → Save and deploy](https://render.com/docs/configure-environment-variables) for one same-SHA restart. Set both `AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED=false` and `AIRPORT_CHAOS_SKY_TOKEN_LIVE_ENABLED=false`, leave iOS and Android sales off, **remove** `REDSPEAR_TESTER_CODE_HASH`, keep `STRIPE_MODE=live`, credentials, origin and disk. Verify the [live Firehawk price binding](sky-token-commerce.md#sales-off-cutover) here. Check linked groups. Reconfirm the standby, effective switches and digest. If using the hosted worker, incorporate only the separately rehearsed archive settings and build steps before the lock. Verify every intervening same-SHA restart. No settings changes under lock.

```bash
remote 'umask 077; exec node --input-type=module - digest' <"$root/holder/legacy.mjs" >"$root/standby.json"
node -e 'const [a,b]=process.argv.slice(1).map(p=>require(p)); if (!a.committedStateSha256 || a.committedStateSha256!==b.committedStateSha256) process.exit(1)' "$root/legacy.json" "$root/standby.json"
```

9. Resume step 3 at **Every protected handoff** with `holder=$outgoing`. Require a fresh ID different from `$first`, actual SQLite exclusion, encrypted off-host transfer, verified manifest, isolated restore and migration. Compare the aggregate balances, deficits, ownership, receipts, deletion requests and account links against the original copy. Repeat the [private receipt check](sky-token-commerce.md#private-price-and-receipt-checks) on the migrated restore. Pause between the proof creation and upload commands. Check that the second manifest and proof match the held snapshot and the original logical digest. Identical database bytes are expected when unchanged.

```bash
test "$id" != "$first"
node - "$root/legacy.json" "$root/proof" "$dir/manifest.json" "$id" "$candidate" "$holder" <<'CHECK'
const fs = require('node:fs')
const [first, proof, manifest] = process.argv.slice(2,5).map(p => JSON.parse(fs.readFileSync(p, 'utf8')))
const [id, candidate, holder] = process.argv.slice(5)
if (!first.committedStateSha256 || proof.committedStateSha256 !== first.committedStateSha256 ||
    manifest.id !== id || manifest.id === first.id || manifest.kind !== 'predeploy' ||
    proof.scope !== 'production' || proof.candidate !== candidate || proof.holder !== holder ||
    manifest.revision !== holder || proof.createdAt !== Date.parse(manifest.createdAt) ||
    proof.backupSha256 !== manifest.sha256) process.exit(1)
CHECK
```

10. Only after all checks, follow step 4 for `main` once. Check sealed status, competing writer refusal and at least ten minutes remaining immediately before pushing. Observe the approved build, receipt, integrity and totals under maintenance. Use steps 8–9 for verification only. Restore `npm start` only on the accepted candidate under maintenance. Verify effective flags again since the temporary guards no longer run. Require matching receipt and health after any restart. Keep the Blueprint frozen until its preview preserves effective settings, approved build, runtime and storage. Never auto-apply drift.
11. Before reopening use an authorized session to check that `GET /api/sky-tokens/catalog` returns `checkoutEnabled: false`. Do not submit a purchase. Require a six-slot limit, verified off-host recovery, incident coverage, signed settlement handling and no missing financial records. Verify the private monitor requires authentication. Follow steps 9–10 with controlled accounts, verify both sign-ins, device refresh, WSS, flight, progress, reconnect, deletion link and provider retries. No paid action, destructive deletion or capacity test. Remove only approved synthetic data. Keep both private recovery copies through acceptance.

## Emergency stop

Enable [Maintenance Mode](https://render.com/docs/maintenance-mode), verify 503 on both hosts, stop private access, drain existing sessions and workers and suspend further releases. On the migrated release use shared step 3's private controller only for a reviewed recovery candidate. If the service cannot drain or writes threaten integrity, have the incident operator stop the writer under emergency authority and verify it stopped. Preserve the current disk, WAL, receipt and provider history. Never run initialization or discard later purchases. Follow [the recovery branches](deployment-runbook.md#10-watch-and-recover). Before migration keep the health-only service isolated. After migration prefer a forward correction. Never let 045e7495 write the upgraded store. Any destructive restore or additional release requires separate approval and reconciliation.
