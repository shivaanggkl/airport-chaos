# Airport Chaos web deployment runbook

For the first release from `045e7495`, start with [production launch gates and ordered overrides](production-launch.md). Use only the shared steps referenced there. Staging acceptance applies only to the exact reviewed QA and staging commits.

Use only during an approved exclusive window for the specific target. Each hosted branch needs separate authorization. A [Render commit-triggered deploy](https://render.com/docs/deploys) begins on each push. Both Starter services have one instance, one 1 GB [persistent disk](https://render.com/docs/disks) at `/var/data` and a service interruption during replacement. No manual second deploy.

Reserve separate exclusive windows of 60 minutes for staging and 90 minutes for production. Allow 10–15 minutes for drain and checks, 10–15 for backup and isolated rehearsal, 5–10 for build and replacement, 15–25 for checks, plus contingency. Recent build/deploy records were about 118–127 seconds on staging and 93 seconds on main. Actual database transfer and recovery times are unknown. Stop if the guard or window will expire before handoff.

## Launch switches

Read-only review of effective host settings, with recommendations for the **new web release**. Configuration presence alone proves neither provider identity nor live delivery. See [key names and environment rules](production-configuration.md). No live purchase, refund, sign-in, push or alert was tested.

| Feature | Implemented | Local evidence | Production configuration observed | Launch | Dependency |
|---|---|---|---|---|---|
| Stripe web checkout | Yes | Mocked signatures, ownership, retries, refunds | **Both sales switches on**, live mode, destination active, signing secret previously matched privately. Recheck at handoff | **OFF** | Close new checkout. Retain signed recovery and settlement |
| Sky Token packs, 100 / 500 / 1,200 / 2,400 | Yes | USD $1 / $5 / $12 / $24 fixtures | Live default Price IDs and listed amounts match | OFF | Verify account, one-time USD prices, quantity and receipts before enabling |
| Aircraft and cosmetics | Yes | Catalog, spend, equip, replay, historical grants | Internal wallet, no external checkout required for held funds | ON | Confirm migrated balances and ownership |
| Firehawk trial | Yes | Five minutes, pilot and network restrictions | Secret configured in production, absent on staging | ON in production | Keep stable secret and network attribution. Staging stays OFF |
| Rewarded ads and continuation | Verification logic | Synthetic completion, retry and denial | Gates off | OFF | Approved provider, age treatment, consent and device checks |
| Sponsorship and marketing email | Public launch lock | Closed frontend, waitlist and inquiry APIs | Recheck previous version | OFF | A future reviewed release must also clear the launch lock. Verify both routes report unavailable. |
| Sponsorship measurement | Gated | Synthetic counters | Off | OFF | Audience, purpose, consent and retention approval |
| Push notifications | Gated | Local preference and delivery logic | Off | OFF | Platform credentials, opt-in and delivery tests |
| Referrals | Yes | Qualification, single payout | Internal rules | ON | Verify attribution after migration |
| Paid Sky Duel | Yes | Reservation, reconnect, payout and refund | Off on main, on in staging | OFF | Separate approval for stakes. Keep practice free |
| Optional analytics | Paused | Exclusion, retention and deletion | Disabled in candidate code | OFF | Review audience and purposes first. Authoritative business records continue |
| Apple / Google purchases | Verification paths | Mocked receipts, restoration and revocation | Sale flags absent, provider bindings unverified | OFF | Signed store builds, environment checks and sandbox validation |

## 1. Freeze QA and verify the release

After approval, use Bash, Node 22.18+ and a clean checkout. Compare full SHAs using `git ls-remote --heads origin refs/heads/{qa,staging,main}`. Record the approved QA tip, outgoing service revision and branch head separately. The first handoff pins both full deployed SHAs in [the release guard](../server/src/staging-cutover.ts). Stop on drift. Verify `qa` still has no deploy hook and `approved` is the full signed-off local SHA.

```bash
set -euo pipefail
umask 077
git fetch origin
test "$(git branch --show-current)" = qa
test -z "$(git status --porcelain)"
test "$(git rev-parse HEAD)" = "$approved"
git merge-base --is-ancestor origin/qa HEAD
git log --oneline origin/qa..HEAD
git diff --check origin/qa HEAD
git push origin HEAD:refs/heads/qa
test "$(git ls-remote origin refs/heads/qa | cut -f1)" = "$approved"
```

## 2. Prepare the staging candidate

Use a fresh private directory on an approved encrypted recovery host outside the repo and sync folders. Set `root` to that directory. For staging use `branch=staging`, `scope=staging`, `source_sha=$approved`. For step 7 use `branch=main`, `scope=production` and the accepted **staging merge SHA** as `source_sha`. Use a new directory per release. Stop on conflicts or if protection rules would substitute another SHA.

```bash
outgoing=$(git rev-parse "origin/$branch")
holder=$outgoing
# One-time v1 recovery only. The rejected deployment never committed.
if [[ $scope == staging && $outgoing == 96d5481071e121c8123ea28db94768e27bc50e9a ]]; then
  holder=67b2374e02cb43ae7cba784240e2677b5a2a02b3
  test "$(git rev-parse "$holder^")" = "$outgoing"
fi
git worktree add --detach "$root/candidate" "$holder"
cd "$root/candidate"
git merge --no-ff --no-commit "$source_sha"
if [[ $holder != "$outgoing" ]]; then
  git restore --source="$source_sha" --staged --worktree server/package.json
fi
git diff --cached --exit-code "$source_sha" --
git commit -m "Merge reviewed release into $branch"
candidate=$(git rev-parse HEAD)
git diff --exit-code "$source_sha" HEAD --
npm ci && npm run build
```

For production, record the full `candidate` SHA, both parents and build result. Require release sign-off on this exact merge before maintenance or handoff.

Verify the branch, service ID, full outgoing SHA, database mount, healthy status, time synchronization and free space. Budget at least 110% of the database plus 32 MiB for the snapshot, plus journals, deployment headroom and isolated space off-host. Build and start commands stay `npm ci && npm run build` and `npm start`. Keep Node production mode and one instance. Confirm webhook retries and an independent recovery operator before interrupting traffic.

## 3. Protect staging and capture a checkpoint

Use the Render Connect SSH address for this exact service as `target`. Compare the agent public identity, pinned service and [official host fingerprint](https://render.com/docs/ssh#renders-public-key-fingerprints). The earlier automatic host-key proof warning was absent on strict read-only checks of both services. Its cause remains unexplained. Stop on any new warning, key mismatch, unexpected stderr, or identity change. Never accept a new key automatically.

```bash
remote() {
  ssh -F /dev/null -T -i "$HOME/.ssh/airport_chaos_render.pub" \
    -oIdentitiesOnly=yes -oBatchMode=yes -oStrictHostKeyChecking=yes -oUpdateHostKeys=no \
    -oPasswordAuthentication=no -oKbdInteractiveAuthentication=no -oForwardAgent=no \
    -oClearAllForwardings=yes -oConnectTimeout=10 "$target" "$@"
}
live=$outgoing
if [[ $holder != "$outgoing" ]]; then
  live=2ef2d68b561240ae7dc3e0183473f34c06cbef61
fi
test "$(remote 'printf %s "$RENDER_GIT_COMMIT"')" = "$live"

```

In Render → target service → Settings, enable [Maintenance Mode](https://render.com/docs/maintenance-mode). Check the custom and service hosts for 503 on public shell, health and API, and refused new WS upgrades. The old process, existing connections and private access can remain live. Drain pilots, confirm zero active sockets or matches, stop private writers, jobs and callbacks, and inspect outstanding operations. If drain cannot be confirmed, abort. Maintenance alone cannot guarantee write protection.

**One-time v1 recovery only.** The original 4be48277 scheduled cleanup writes even when idle. Never take the long lock against that application. The first health-only stop from 2ef2d68b left no seal. 96d54810 refused the upgrade and Render returned to that standby. Before moving to its forward replacement, require that exact live standby, the rejected branch head, no committed migration, matching original v1 receipt and complete data digest. Archive the failed proof and marker privately under maintenance. Use a new snapshot and candidate. After public isolation, wait out request deadlines, check private session/match counts, remaining continuations, payment callbacks, jobs and database activity. Confirm a previous recovery copy, the original image and health. Compare a private logical digest immediately before and after the swap. If clear, push only the pinned standby from the candidate checkout.

```bash
if [[ $holder != "$outgoing" ]]; then
  test "$branch" = staging
  test "$(git ls-remote origin refs/heads/staging | cut -f1)" = "$outgoing"
  git push origin "$holder:refs/heads/staging"
fi
```

[Render stops the previous disk owner before starting its replacement](https://render.com/docs/disks#disk-limitations-and-considerations). Require the standby SHA live, the original service ID and mount, no old process, internal health 200, all application requests rejected and an unchanged database with its original v1 receipt. The standby runs only the private release controller and health listener. It never imports the game. The launch script returns to normal in the candidate. Other legacy runtimes, including old main, need their own separately authorized, pinned first transition. Never use the staging standby on main.

**Every protected handoff.** Use the candidate checkout and verified SSH. The control socket is local to the holder. The controller refuses occupied flights, blocks new HTTP and WebSocket work, waits for pending operations, cancels timers, drains workers and then acquires SQLite write exclusion. The marker prevents the outgoing revision from restarting into gameplay. No SSH session needs to remain open.

```bash
test "$(remote 'printf %s "$RENDER_GIT_COMMIT"')" = "$holder"
control() { remote "exec python3 -IS - $scope $holder $*" <scripts/release-control.py; }
control status  # require ready
control pause "$candidate"
control status  # wait for held with the exact holder, candidate, ID and expiry
```

Stop on failure, interruption, expiry or missing lock. Verify a separate zero-timeout BEGIN IMMEDIATE fails with SQLITE_BUSY. Record the ID privately as `id`. Recheck status before installing proof and pushing. The 25-minute guard lives inside the holder. Transfer only the two files over verified SSH. Keep the evidence and results on encrypted private storage.

```bash
[[ "$id" =~ ^[0-9TZ-]{24}_[0-9a-f-]{36}$ ]] || exit 1
dir="$root/$id"
mkdir -m 700 "$dir"
for file in manifest.json snapshot.sqlite; do
  remote 'cat "$AIRPORT_CHAOS_PROFILE_DB.backups/'"$id/$file"'"' >"$dir/$file"
done
offline_db="$root/unused.sqlite"
ops() {
  env -i PATH="$PATH" NODE_ENV=test AIRPORT_CHAOS_PROFILE_DB="$offline_db" \
    node server/dist/database-ops.js "$@"
}
ops verify "$dir"
ops restore "$dir" "$root/restore"
offline_db="$root/restore/profiles.sqlite"
ops migrate
ops check
```

Require verified checksum and integrity, correct outgoing revision, schema 2 after rehearsal and matching business data. Compare private aggregates on `snapshot.sqlite` and `restore/profiles.sqlite` using read-only SQLite. Check account/profile counts, total Credits, Tokens and deficits, ownership, payments and reward receipts. Compare with the post-start store before reopening. Investigate every difference, including expected default-paint grants and documented retention. Never paste player records into reports.

```sql
SELECT count(*),sum(credits),sum(sky_tokens),sum(sky_token_deficit) FROM player_profiles;
SELECT (SELECT count(*) FROM accounts),(SELECT count(*) FROM wallet_transactions),
 (SELECT count(*) FROM aircraft_entitlement_sources),(SELECT count(*) FROM pilot_cosmetics),
 (SELECT count(*) FROM firehawk_purchases),(SELECT count(*) FROM sky_token_purchases),
 (SELECT count(*) FROM profile_reward_receipts);
```

Only after approval of those results, issue the private proof below. It expires 25 minutes after snapshot creation. The incoming server recomputes the logical database digest inside the migration transaction. The operator is responsible for verifying off-host custody. Stop on a pre-existing proof. Preserve failed attempts separately.

```bash
ops cutover-evidence "$dir" "$scope" "$candidate" >"$root/proof"
remote 'set -eu; umask 077; dst="$AIRPORT_CHAOS_PROFILE_DB.cutover-'"$candidate"'.json"
  tmp=$(mktemp "$dst.tmp.XXXXXX")
  cat >"$tmp"
  chmod 600 "$tmp"
  ln "$tmp" "$dst"
  rm "$tmp"' <"$root/proof"
```

## 4. Authorize the handoff and deploy once

Use the private controller for the final acknowledgement. A shutdown signal may never reach the Node process. The holder checks the snapshot, timestamps, marker and live database digest before sealing. Never create a seal manually.

```bash
control handoff "$candidate"  # require sealed, matching ID, SHA and expiry
control status              # confirm sealed and repeat the competing-writer check
```

Confirm the guard still holds, at least 10 minutes remain on it and no competing deploy is queued. Stop if the old instance exits early. Run from the candidate directory only with explicit deployment authorization.

```bash
test "$(git rev-parse HEAD)" = "$candidate"
if [[ $branch == main ]]; then
  verify_release_pair
  test "$(git rev-parse "$candidate^1")" = "$holder"
  test "$(git rev-parse "$candidate^2")" = "$approved_staging"
  git diff --exit-code "$approved_staging" "$candidate" --
fi
test "$(git ls-remote origin "refs/heads/$branch" | cut -f1)" = "$holder"
git push origin "HEAD:refs/heads/$branch"
test "$(git ls-remote origin "refs/heads/$branch" | cut -f1)" = "$candidate"
```

Watch Render Events through build, outgoing stop and new start. Require the **same SHA**. The sealed holder keeps SQLite locked until replacement. An expired guard or a restart of the outgoing holder invalidates authorization. The incoming transaction requires both files, matching revision marker, fresh timestamps, backup hash and the exact logical database digest. If the guard drops early, halt promotion, cancel a pending build where possible and keep maintenance on until the database and deployment are verified. A new release records `release_cutover` in the same transaction as the upgrade. A subsequent restart of that revision needs no file. Never run a manual migration against active storage.

## 5. Verify staging

- Under maintenance reconnect with strict SSH. Verify Render SHA, expected disk and `node server/dist/database-ops.js check` from the project root. Expect `current`, version 2 and verified integrity. Check `SELECT value FROM profile_store_metadata WHERE key='release_cutover'` privately for `staging:<candidate>`. Verify the rehearsal totals and `curl -fsS "http://127.0.0.1:$PORT/health"` returns only `ok`.
- Reopen only inside the exclusive window. Confirm HTTPS, store catalog, authentication, browser refresh, protocol 37 WSS, guest progression, tutorial, Free Fly, Journey retry, portal and reconnect using authorized synthetic pilots. Check Settings, support, sign-out and balances. Use staging Stripe **test** mode only. Leave staging trials off. Confirm actual unlock flags before interpreting progression.
- Admit six active pilots across modes, reject number seven with 503, `SERVER_FULL` and retry delay. Check menu and Store access, Back, manual retry after a slot frees, 15-second hold and 30-second unused reservation expiry. Verify no progress, fee or trial changes. Close all test flights. No stress test or capacity increase. Keep the backup until acceptance.

## 6. Approve production configuration

- Get separate web release approval. Close [audience, privacy, retention, deletion and waitlist decisions](launch-review.md) and [shipping rights](asset-licensing.md). Ecleva LLC operates Airport Chaos. Vaden Consultancy is the registered DBA. Vaden Software is the public brand. The support mailbox is confirmed. No new registration or blanket legal clearance is assumed.
- Render → production → Environment. Both checkout switches were true during review. Set `AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED=false` and `AIRPORT_CHAOS_SKY_TOKEN_LIVE_ENABLED=false` for the initial launch. Remove `REDSPEAR_TESTER_CODE_HASH`. Old main reads that setting directly. Preserve grants and settlement credentials. Recheck the effective settings, including linked groups, against the matrix. Change settings only after verifying the isolated health-only holder on the old SHA. Disabling Token checkout while the old game is serving can expose direct Firehawk sales. Never enable incomplete integrations.
- Verify the Google Cloud OAuth and Apple Developer web client registrations against `https://fly.vadensoftware.com/api/auth/oauth/google/callback` and `https://fly.vadensoftware.com/api/auth/oauth/apple/callback`. Google settings were present on both hosts. Apple web settings were complete only on production. Check account ownership, separate credentials and return URLs privately. Test enabled flows with controlled accounts. Leave unverified providers unavailable only if existing users retain secure recovery.
- Stripe → Workbench → Webhooks. Match the authorized account, mode, event destination and endpoint-specific signing secret privately to `/api/stripe/webhook` on each host. Test and live secrets are distinct. Use existing signed delivery evidence for outstanding obligations. Resolve mismatches before processing payments. No new purchases are required to launch with sales off.
- Verify `main`, production origin and `/var/data/player-profiles.sqlite` against staging's `/var/data/staging-player-profiles.sqlite` and `https://airport-chaos-staging.onrender.com`. No development switches, staging credentials, native backend overrides or preview keys. Both public HTTPS health probes returned 200 on the outgoing builds. This does not prove candidate health or provider behavior.
- No daily archive or bucket was configured on either service. Establish verified private off-host recovery, daily coverage and failure response before opening. Follow [archive and restore](database-recovery.md#private-archive-and-schedule) using existing approved storage. If using another process, prove equivalent retention, checksums, recovery and stale alerts. Never treat a local copy on Render as disaster recovery.
- Assign a responder and test delivery after approval using [monitor setup](service-monitoring.md#owner-setup-after-release-authorization). Use Render failure notifications and the existing private checker for the website, API, database, capacity, failures and backups. Confirm authenticated access and denied anonymous access. No paid monitor required.

## 7. Production checkpoint

Require separate production authorization for each release. For subsequent production releases, load the [release pair](production-launch.md#release-pair), fetch origin and run `verify_release_pair` before step 2. Set `source_sha=$approved_staging`. Step 4 rechecks the pair and candidate before pushing main.

Old main lacks this drain. Follow the [first production transition](production-launch.md#first-production-transition) after separate approval. Stop unless the health-only service, custody, identity, two distinct snapshots and data checks all pass. For later releases repeat steps 2–3 with `branch=main` and `scope=production` in a separate window. Use the verified staging merge as source, production target and a **new production backup and proof**. Preserve the outgoing image reference, environment revision, independent recovery copy and reconciliation record. Abort on schema mismatch, abnormal storage, any unresolved drain, a missing receipt from an expected prior release or a failed rehearsal.

## 8. Production deployment

Repeat step 4 for main exactly once. Keep maintenance on through migration and internal checks. Do not promote a different tree or let a queued deployment change the verified revision.

## 9. Release checks

Repeat step 5 internal checks with `production:<candidate>`. Only after acceptance of these checks, end maintenance and verify HTTPS, the three read-only probes, secure sessions, enabled callbacks, WSS and a short approved gameplay smoke. Do not create payments or saturate production. Main moves from protocol 27 to 37. Refresh open tabs, ensure old clients cannot continue under the old protocol, HTML is uncached, fingerprinted assets load and missing chunks return 404. Never clear pilot storage as a cache fix.

## 10. Watch and recover

Poll every minute for 24 hours. Check immediately and at 15 minutes, 1, 6 and 24 hours. Use [thresholds, deduplication and escalation](service-monitoring.md#triage). Investigate CPU over 70%, memory over 75% or event-loop p95 over 20 ms for three windows, abnormal disconnects, capacity rejections or economy spikes. Check disk at 70% and escalate at 85%. Verify the first independent daily restore. Escalate any failed backup or gap beyond 26 hours.

**Abort and protect writes** for repeated failed health checks, unexpected restart, wrong environment, occupancy above six, incorrect balances, duplicate grants, broken authentication, data loss or migration failure. Keep the latest good snapshot. Suspend affected transactions, review provider retries and preserve sanitized incident evidence.

- Before the new receipt commits, verify rollback of the transaction, old schema and matching data. Cancel the pending deployment. For the first production transition keep the old game offline, even on an unmigrated disk. Retain the verified health-only standby while recovering. For later releases only resume the matching old image and disk after rechecking security and flags. After canceling a pending build, keep traffic closed. Preserve proof, marker and seal as private incident evidence. On the outgoing holder, check the exact disk, revision, integrity, previous receipt and data. Move the failed candidate proof and any matching seal out of their live paths. For a normal outgoing revision, move only its matching `.paused-<holder>` aside and use a controlled service restart. For the first standby, use the original v1 image only after verifying the untouched v1 store. Do not force-reset the Git branch. Confirm release of the lock, internal checks and a single healthy instance before reopening. Every retry requires a fresh snapshot and candidate. Normal restart resumes persisted deadlines, one-time receipts and due backup jobs. Never backdate or replay a payment manually.
- After commit, prefer a forward correction with a fresh checkpoint. Old staging expects v1. Old main can expose hidden aircraft and alter paint selections on migrated data. A Render application rollback does not restore SQLite. If startup failed after commit, leave traffic closed and inspect the receipt before retrying that SHA.
- If replacement is unavoidable, require separate restoration approval. Follow [offline recovery](database-recovery.md#restore-and-recover). Preserve the entire current database with matching sidecars. Reconcile newer purchases, refunds, rewards, progress, sessions and completed deletions before restoring the matching application and storage together. Keep evidence, recheck integrity and repeat the relevant smoke checks. Never overwrite legitimate later transactions.
