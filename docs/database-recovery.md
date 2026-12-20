# Player database operations

Use a private operator shell on the host with the mounted disk. Before reopening any restored copy, reconcile [completed deletion cases](#account-deletion). Run from the release root after `npm run build` with Node 22.18+ and the [server environment](production-configuration.md) already exported. The CLI does not load dotenv. Confirm the release, mount and absolute `AIRPORT_CHAOS_PROFILE_DB` before every operation. Never use a web route, public folder or build worker for player data.

```bash
umask 077
ops() { node server/dist/database-ops.js "$@"; }
ops status
ops tester-count
ops backup manual
# Set id to the exact id printed by the backup command
dir="$AIRPORT_CHAOS_PROFILE_DB.backups/$id"
ops verify "$dir"
ops archive "$id"
```

- `status` reports migration, file and WAL sizes, available bytes, disk warning at 70%, critical at 85%, last attempt and latest verified copy. Alert on failed or stuck jobs, startup errors and daily copies missing or older than 26 hours. Check private logs if the disk cannot record status. `ops check` adds full integrity and foreign key checks for maintenance windows.
- `tester-count` counts distinct pilots with tester grants or retained tester unlock events. Expired evidence cannot prove ownership. Production redemption stays blocked. Preserve historical grants. Escalate ambiguous entitlements for owner review.
- [Online backup](https://sqlite.org/backup.html) includes committed WAL changes. Keep space for 110% of the database plus 32 MiB for a snapshot, additional space for restores, journals and writes. Increase capacity before the 1 GB disk fills. Monitor growth in ledgers, receipts, events and delivery history. Do not trim financial or reward history to make space.
- `archive` requires private storage below. It removes the local copy only after remote verification. If transfer fails keep the local pair and retry with the same ID. Use `ops status` and the private backup directory to find pending IDs. Move verified copies off the host promptly.

## Before releasing

1. Follow the [deployment runbook](deployment-runbook.md). Drain all writers and hold the outgoing database with the private snapshot guard. Public maintenance alone leaves background and private access possible.
2. Verify the predeploy pair off-host, restore and migrate an isolated copy, then issue evidence for the exact candidate. Keep the private copy through acceptance. A successful backup job alone never authorizes release.
3. Let the candidate migrate at startup. Verify `ops check`, schema 2, the exact receipt and business totals. A different revision needs fresh evidence even if the schema is current. Correct failures with traffic blocked. Never initialize over a missing or damaged store.
4. Only for a separately authorized **brand new** installation on a confirmed empty volume run `ops init --authorize-empty` once. The command refuses existing files and SQLite sidecars.

## Private archive and schedule

Off by default. The server clock triggers a low-priority Node worker with the pinned S3 SDK. No workstation, hosted CLI install, extra service, public route or change to the build command is needed. No provider setup is implied by a deployed build.

### Storage approval and setup

Proposed settings only. Obtain separate approval before setup. Replace `SCOPE` with `staging` or `production` and `BUCKET` with its matching bucket name throughout. Keep scheduling off throughout preparation.

1. In [S3 → General purpose buckets](https://console.aws.amazon.com/s3/buckets) create two separate buckets, e.g. `airport-chaos-staging-UNIQUE` and `airport-chaos-production-UNIQUE` with unique lowercase suffixes. Select Oregon (`us-west-2`), Bucket owner enforced (ACLs disabled), all four Block Public Access settings, SSE-S3 (AES256) and **Versioning enabled**. Use Standard storage. [Wait 15 minutes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/manage-versioning-examples.html) before writes.
   - Under Management → Lifecycle rules, filter on `airport-chaos/SCOPE/`. Permanently delete **noncurrent versions only** 30 days after they become noncurrent, leaving the newer-versions count blank. Remove expired delete markers only when no versions remain. Never expire current files. The application rotates verified pairs. Include this additional recovery window in the approved privacy and deletion schedule.
   - With [versioning](https://docs.aws.amazon.com/AmazonS3/latest/userguide/DeletingObjectVersions.html), a writer deletion creates a marker. The writer cannot purge prior versions or change retention. Check versioning and lifecycle before activation and during restore drills. This protects against writer mistakes for 30 days. Keep the encrypted predeploy copy separately under operator control in case of bucket or administrator loss.
2. Under Permissions → Bucket policy, deny insecure transport. Replace BUCKET below. Confirm policy status is nonpublic. The worker checks owner, public access blocks, policy status, ownership, returned encryption, object lengths and SHA-256 checksums. See [AWS bucket policies](https://docs.aws.amazon.com/AmazonS3/latest/userguide/amazon-s3-policy-keys.html) and [upload verification](https://docs.aws.amazon.com/AmazonS3/latest/userguide/checking-object-integrity-upload.html).

```json
{"Version":"2012-10-17","Statement":[{"Effect":"Deny","Principal":"*","Action":"s3:*","Resource":["arn:aws:s3:::BUCKET","arn:aws:s3:::BUCKET/*"],"Condition":{"Bool":{"aws:SecureTransport":"false"}}}]}
```

3. In [IAM → Policies](https://console.aws.amazon.com/iam/) use Create policy → JSON for the writer policy below. In Users → Create user make one dedicated `airport-chaos-SCOPE-writer` per environment, no console access or other permissions. Attach only its matching policy. Use Security credentials → Create access key → Application running outside AWS. Store the key pair directly in the matching private secret store. Never share credentials between buckets or with the recovery operator.

```json
{"Version":"2012-10-17","Statement":[
  {"Effect":"Allow","Action":["s3:GetBucketPublicAccessBlock","s3:GetBucketOwnershipControls","s3:GetBucketPolicyStatus"],"Resource":"arn:aws:s3:::BUCKET"},
  {"Effect":"Allow","Action":"s3:ListBucket","Resource":"arn:aws:s3:::BUCKET","Condition":{"StringEquals":{"s3:prefix":"airport-chaos/SCOPE/"}}},
  {"Effect":"Allow","Action":["s3:GetObject","s3:PutObject","s3:DeleteObject"],"Resource":"arn:aws:s3:::BUCKET/airport-chaos/SCOPE/*"}
]}
```

4. In IAM → Roles, create a separate `airport-chaos-SCOPE-recovery` role per bucket. For an IAM user, allow only the designated operator ARN to call `sts:AssumeRole` and require [MFA](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_condition-keys.html#condition-keys-multifactorauthpresent) in the trust policy with `"Condition":{"Bool":{"aws:MultiFactorAuthPresent":"true"}}`. Test denial without MFA, then use a fresh MFA session and a short-lived role session to verify access to the intended prefix and denial elsewhere. Never grant the writer permission to assume it or store recovery credentials on Render. Use only these [read permissions](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-with-s3-policy-actions.html).

```json
{"Version":"2012-10-17","Statement":[
  {"Effect":"Allow","Action":"s3:ListBucketVersions","Resource":"arn:aws:s3:::BUCKET","Condition":{"StringEquals":{"s3:prefix":"airport-chaos/SCOPE/"}}},
  {"Effect":"Allow","Action":["s3:GetObject","s3:GetObjectVersion"],"Resource":"arn:aws:s3:::BUCKET/airport-chaos/SCOPE/*"}
]}
```

5. Set `AWS_REGION=us-west-2`, `AWS_EXPECTED_BUCKET_OWNER` (12-digit AWS account ID), `AIRPORT_CHAOS_BACKUP_BUCKET`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` only in the corresponding private server secret store. If using `AWS_SESSION_TOKEN`, arrange renewal before expiry. No custom endpoints. Keep the schedule off until the drill passes.
6. For the disposable drill use a separate approved synthetic bucket and policies with `SCOPE=local`. In a clean isolated shell with **only synthetic** storage credentials, use an empty private directory and an absolute new `AIRPORT_CHAOS_PROFILE_DB`. Set `NODE_ENV=test`, no Render or web origin variables. Confirm local scope, run `ops init --authorize-empty` only on that disposable file, then `AIRPORT_CHAOS_BACKUP_DAILY=true ops daily`. Download with the local prefix below, verify, restore and compare data and balances. Repeat to prove no duplicate. Verify denied storage, retry and post-restart behavior before any live data. Never initialize an existing database.
   - Use the [IAM policy simulator](https://policysim.aws.amazon.com/) to confirm that the writer is denied `s3:DeleteObjectVersion` and cross-environment reads and writes. Practice recovering a rotated pair with the recovery role. Set `scope=local` and run `aws s3api list-object-versions --bucket "$AIRPORT_CHAOS_BACKUP_BUCKET" --prefix "airport-chaos/$scope/" --expected-bucket-owner "$AWS_EXPECTED_BUCKET_OWNER"` privately. For each file in the [recovery download](#restore-and-recover), add `--version-id "$version"` using that file’s own version ID for the same trusted backup. Verify both against the independently saved ID and checksum, then restore offline. Leave the bucket unchanged.
7. Verify [failure and recovery alerts](service-monitoring.md) first. Before activation, monitor a manual staging archive under the memory limits below. Save the ID and SHA-256 privately, download both files with the separate MFA role, restore offline and compare against the staging baseline. Confirm the manual job left `lastDaily` unchanged.
8. After storage and release approval, use the correct [Render service](https://dashboard.render.com/) → Environment with its own scoped settings, set `AIRPORT_CHAOS_BACKUP_DAILY=true` and use the protected deployment runbook. Monitor total service memory through startup catch-up. Wait for the scheduler without invoking `ops daily`. Check `ops status` for a new `lastDaily` and a verified offsite result, then match that timestamp, revision and ID to the daily manifest and independently verify the archived snapshot. Check the monitoring recovery notification. Never run a production drill on staging or vice versa.

### Oregon archive budget

Monthly estimates per bucket in USD after retention fills. Assume 30 daily jobs plus one archived predeploy, 15 current snapshots (7 daily + 4 weekly + 3 monthly + 1 predeploy) and about 31 noncurrent snapshots. [Oregon Standard rates](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3/current/us-west-2/index.json) are $0.023/GiB-month. Budget 100 PUT/LIST at $0.005 per thousand and 1,200 GET/HEAD at $0.0004 per thousand for checks, inventory and a restore, totaling $0.00098 per bucket.

| Snapshot | Stored GiB | Uploaded GiB | Storage | Total with requests |
|---|---:|---:|---:|---:|
| 7 MiB | 0.314 | 0.212 | $0.0072 | $0.0082 |
| 36 MiB | 1.617 | 1.090 | $0.0372 | $0.0382 |
| 100 MiB | 4.492 | 3.027 | $0.1033 | $0.1043 |

[Same-region Render uploads](https://render.com/docs/outbound-bandwidth) to [S3](https://aws.amazon.com/s3/pricing/) cost $0. Confirm both services are in Oregon. One monthly restore per bucket costs $0 in transfer within AWS’s [shared 100 GB monthly internet allowance](https://aws.amazon.com/blogs/aws/aws-free-tier-data-transfer-expansion-100-gb-from-regions-and-1-tb-from-amazon-cloudfront-per-month/). Add about $0.0103/month per additional 10 MiB of sustained snapshot size per bucket. Estimates exclude tax, extra manual archives, retries, tiny manifests and markers, lifecycle timing variance and transfers beyond the allowance.

### Schedule and retry

Leave automatic backup off until a private archive, alert delivery, and a monitored staging restore have passed. The existing 03:00 UTC daily boundary avoids double captures. At the normal cutoff the scheduler prefers a minute without connected players, waiting at most 15 minutes. Startup, retries and the memory limits take priority. The scheduler catches up one minute after startup, retries failures every 15 minutes and stops stalled workers after 15 minutes. A deferral raises the same private failure signal as a failed transfer. Investigate before the 26-hour stale alert. A missed period never counts as a success.

On a 512 MiB cgroup v2 host, read total usage from `memory.current`. Working usage subtracts only `inactive_file` from `memory.stat`. Use MiB throughout.

- Before spawn require at least 128 MiB working headroom and total usage **below** `459 - max(72, 36 + database + WAL, 2 × (database + WAL))`. A 36 MiB database with negligible WAL needs under 387 MiB total. A 100 MiB database needs under 259 MiB to allow for a cold source and its copy. This is an admission check, not certification. At this size a six-player rollback-journal drill encountered SQLite contention. Revalidate larger sizes under the actual journal mode before relying on them.
- Operator reads and the snapshot source allow a one-second wait for a busy database. Keep integrity errors fatal. During the scheduled job stop at 451 MiB total or above 402 MiB working. The parent samples every 50 ms and the worker also checks during SQLite copy. Sampling cannot guarantee a hard ceiling. Keep the separate 459/410 MiB drill aborts. GNU `dd` on Linux only advises eviction of clean snapshot pages. Monitor even if this hint succeeds.
- If deferred, check disk, total memory, WAL, credentials and policy. Leave sealed pending copies for automated retry. Manual commands lack the parent watchdog, so never use them to force a backup under pressure. If even quiet periods repeatedly lack room, arrange more memory before the recovery window is missed. Never raise cutoffs or reduce gameplay to fit.

Retain seven daily, four older weekly and three older monthly generations, the latest predeploy and manual archives pending review. Weeks start Monday. Confirm scheduled transfers and monitor recovery after each restart.

## Restore and recover

On a separate private recovery host use a clean shell with `export NODE_ENV=test AIRPORT_CHAOS_PROFILE_DB="$PWD/unused.sqlite"` and a private working directory. Install AWS CLI v2 on this recovery host. Export the correct read-only bucket settings. Use a trusted backup ID and the correct environment prefix. Compare the manifest with the recorded revision and checksum. For a local snapshot use the original `dir` and skip the download.

```bash
scope=production  # change to staging or local for the respective archive
dir="$PWD/$id"
mkdir -m 700 "$dir" || exit 1
for file in snapshot.sqlite manifest.json
do
  aws s3api get-object --bucket "$AIRPORT_CHAOS_BACKUP_BUCKET" \
    --key "airport-chaos/$scope/$id/$file" --checksum-mode ENABLED \
    --expected-bucket-owner "$AWS_EXPECTED_BUCKET_OWNER" "$dir/$file" >/dev/null || exit 1
done
```

Use a new directory on a private filesystem outside the backup tree. Rehearse offline with providers and network access disabled.

```bash
scratch="$PWD/recovery-$id"
ops verify "$dir" && ops restore "$dir" "$scratch" || exit 1
rehearse() {
  env -i PATH="$PATH" NODE_ENV=test AIRPORT_CHAOS_PROFILE_DB="$scratch/profiles.sqlite" \
    node server/dist/database-ops.js "$@"
}
rehearse migrate && rehearse check
```

**Live replacement requires explicit operator authorization.** The CLI only restores into a new directory.

1. For corruption or accidental loss freeze all traffic, webhooks, jobs and writers. Verify no open handles with `lsof` or `fuser`. Take a fresh verified copy if readable. Preserve the original database and matching [WAL and sidecars](https://www.sqlite.org/wal.html) (`-wal`, `-shm`, `-journal`) together, even if corrupt. Never mix generations.
2. Restore a fresh isolated copy on the target disk. Before resuming, reconcile everything since the snapshot against the preserved store, queued events and signed Stripe, Apple and Google history. Match transaction IDs, receipts, refunds, deficits, ownership, consumed rewards, referral payouts, duel reservations and settlements, account links and session revocations. Apply only verified missing events through idempotent handlers. Hold unresolved accounts and keep writes closed until totals and access are safe. Never re-credit by hand.
3. With writers still stopped, move the old file set to a private quarantine, confirm the active path and sidecars are vacant, then rename the verified standalone file into place without overwriting anything. Set service ownership and mode 0600. Use the matching release and its original receipt. For a new release repeat the protected handoff, then verify with `ops check`. Never fabricate a receipt. Compare totals, confirm recovery and reopen only after approval.
4. Prefer a forward fix after failed deployment. Old main (`045e7495`) reopened the migrated test copy but exposed Mammoth and changed the equipped Bluejay appearance. **App-only rollback is unsafe.** Use the matching predeploy database and application together, reconcile newer history and verify security controls before reopening. Keep the original files until acceptance.

## Recovery boundaries

The complete SQLite snapshot covers guests, identities and sessions, purchases, balances and grants, trials, cosmetics, tutorial, Journey, XP, rewards, events and rankings, referrals, duels, continuations, discoveries and travel, push settings, ads, sponsor records, waitlist and retained analytics. Schema 2 adds pending deletion requests and a minimal first-activation receipt. Raw events and inactive sessions expire after 180 days. The migration checks the schema 1 fingerprint first. Old schema 1 servers reject schema 2. Use a matching isolated copy for rollback and reconcile new requests as well as purchases. The seven-day reward cache limit excludes durable server receipts. Keep deployment secrets and external assets protected separately.

A valid session or verified linked sign-in can recover a pilot. A public ID alone cannot. Verify purchases through their provider for the associated entitlement only. Keep unlinked guests without proof intact and inaccessible. Historical Mammoth records remain stored with an available fallback for play. No automatic refunds or compensation.

## Account deletion

Restricted operator procedure. Use the shell, configuration and `ops` function at the top. No public endpoint accepts an operator approval. Never use real data for a rehearsal.

1. Assign a responder to the private dashboard's deletion count and oldest age. Read `pilot_id, account_id, requested_at` from `account_deletion_requests` only in protected storage. Keep case files outside Git in a private directory with mode 0700, files 0600. Give the requester the approved estimate and confirm completion through a verified channel. A user without access can contact Support. Resolve identity and restore access securely before in-game confirmation. A name, public ID, support email or receipt alone cannot authorize deletion. Escalate verified privacy requests without a recoverable session under the operator's documented process.
2. Set `private` to the protected case directory. Create `scope.json` with `{"pilotId":"…","accountId":"…"}` using the precise requested pair. Use `""` for a guest. Run `ops deletion-review < "$private/scope.json"`. Verify the authenticated request, dates, owner and current links privately. A stale guest request cannot erase a newly linked account. Old requests lacking fresh proof need reconfirmation. Resolve every hold. If a provider is listed under `revoked`, its web endpoint accepted the verified grant. For each provider under `providers`, independently confirm revocation or follow the no-grant instructions below. Never put a token into a case file.
3. Stop all writers including game sockets, login, callbacks, automatic restarts and push workers. Take and verify a protected backup. Reconcile every checkout against provider records, including pending Stripe sessions, asynchronous payments, native bindings even if expired, disputes, refunds, transfers and outstanding balances. Close outstanding checkouts safely or defer completion. Never treat an expired local timer as settlement. For pending referrals, resolve both parties' eligibility first and keep the approved resolution. No automatic award or transfer. Repeat review offline. A changed case requires fresh approval.
4. Create `approved.json` from the exact scope, adding `caseId` from the final review, `ownerVerified`, `financialReviewComplete` and `writersStopped` set to true only after those checks. Add `settlementRef` for registered accounts or expired bindings and `referralRef` for pending referrals. Set `revocations` to `{}` or supply each outstanding provider, for example `{"apple":{"status":"revoked","evidenceRef":"CASE_REFERENCE"}}`. References are distinct private record IDs of 8–64 letters, digits, underscores or hyphens. The CLI checks attestations. Only the operator can verify the external documents.
5. Run `ops deletion-apply --verified-offline < "$private/approved.json"` then `ops check`. Identical retries return `already-completed`. On a lock, integrity or approval failure keep the request, resolve the cause and repeat review. Check removed sessions, tickets, identities, push, public and gameplay records and reconcile unchanged ledger totals before reopening. Check for queued provider callbacks and separately verified support and marketing records. Never remove other contacts by a shared email match.
6. Maintain a private, independently protected reconciliation register outside the database, Git and recovery snapshots. Mark each [child safety hold](web-privacy.md#family-reports-and-actual-knowledge) or deletion in progress before acting. Save the final review's `marker` on successful completion, including an idempotent retry after interruption. Keep completed markers while their database counterparts exist. Protect these as pseudonymous data. Remove unnecessary identifying working files under the approved schedule.
7. Before reopening a restored database, verify the independent register’s authenticity, freshness, scope and completeness, including earlier removals. Its format is `{"environment":"staging","holds":0,"markers":[]}` for a verified empty staging register only. Use the actual environment, count of unresolved safety holds and list of completed marker hashes. Never infer them from the restore itself. Run `ops deletion-check < "$private/register.json"` against the configured stopped candidate. For an isolated migrated copy outside the mount, use the same read-only function from the release root with `copy` set to the absolute isolated filename and `source_environment` set independently to the source deployment environment.

   ```bash
   node --input-type=module -e '
     import { readFileSync } from "node:fs";
     import { checkPrivacyRestore } from "./server/dist/account-deletion.js";
     try {
       console.log(checkPrivacyRestore(process.argv[1], process.argv[2], JSON.parse(readFileSync(0,"utf8"))));
     } catch { console.error("Hold restore for privacy review"); process.exitCode = 1; }
   ' "$copy" "$source_environment" < "$private/register.json"
   ```

   This operator check compares markers only. It does not authorize a restore, verify the external register, check external erasure or modify any records. Stop on missing evidence, any hold or any mismatch. Reconcile pending requests, payments and provider state. Use a newer verified copy or reapply removals under verified authority before releasing the hold. Never invent a missing request, edit a marker or disclose a restored profile.

The web flow verifies the provider subject before sending the fresh grant for [Apple](https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens) or [Google](https://developers.google.com/identity/protocols/oauth2/web-server#tokenrevoke) revocation. Google revocation covers the whole project. Never revoke a shared project or tell a player to disconnect an unidentified entry. The server only revokes the dedicated web grant. `googleWebRevoked` confirms only that grant. Google remains under `providers` for a separate review of any earlier or native grants, even for pre-migration proofs. Record evidence covering all applicable grants, or a safe no-grant notice when no further game-specific disconnect is possible. Pending responses are unresolved. Retry with fresh authentication or confirm independently. Native ID tokens alone cannot revoke a grant. Only when no usable grant can be recovered, record delivery of the [Apple](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple) or [Google](https://support.google.com/accounts/answer/13533235) disconnect instructions as `no-grant-notice`. This records notice only. Still fulfill the deletion. Never require the player to send credentials.

SQLite removes sign-in paths and personal records in one transaction. Financial cases retain an inaccessible profile under the original opaque ID, balances, ownership, purchase and reward evidence, fraud controls and refund obligations. These are restricted, pseudonymous records. Original recovery codes for the deleted holder are invalid. Re-registration cannot claim old data by email. Refer purchase disputes to the verified recovery process. Backup media and provider records have separate lifetimes.
