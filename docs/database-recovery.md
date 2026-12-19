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

Off by default. Provision AWS CLI v2 with conditional put and delete support on the server PATH. Use a dedicated private S3 bucket with all four public access blocks, bucket-owner-enforced ownership, SSE-S3 AES256, a nonpublic policy denying insecure transport and no expiration of current objects. Use [S3 security controls](https://docs.aws.amazon.com/AmazonS3/latest/userguide/security-best-practices.html) and [SHA-256 upload verification](https://docs.aws.amazon.com/AmazonS3/latest/userguide/checking-object-integrity-upload.html).

- Set server secrets `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `AWS_SESSION_TOKEN` for temporary credentials. Set `AWS_REGION`, `AWS_EXPECTED_BUCKET_OWNER` (12 digits) and `AIRPORT_CHAOS_BACKUP_BUCKET` (plain lowercase bucket name with digits or hyphens). No endpoint overrides. Keep credentials out of Git and the client.
- Allow `s3:GetBucketPublicAccessBlock`, `s3:GetBucketOwnershipControls`, `s3:GetBucketPolicyStatus` and `s3:ListBucket` with listing restricted to `airport-chaos/production/`. Limit `s3:GetObject`, `s3:PutObject` and `s3:DeleteObject` to that prefix. Use separate credentials and `airport-chaos/local/` for a synthetic drill.
- Prove upload, independent download, verification and isolated restore with synthetic data first. After explicit approval set `AIRPORT_CHAOS_BACKUP_DAILY=true` and restart. A separate process runs at 03:00 UTC with a catch-up one minute after startup. `ops daily` retries a pending run. Monitor `ops status` and failure logs.
- Remote retention keeps seven daily, four older weekly and three older monthly generations, the latest predeploy and manual copies pending review. Only verified generations count. Schedule and external storage require operator setup.

### Preparing the Render worker

The current production shell lacks `aws`. A workstation installation cannot run the hosted job. Keep the CLI out of the 1 GB data disk and public assets. Use this option only after approval of storage, charges and a staging rehearsal. An existing independent encrypted archive meeting the same recovery and alert checks is also acceptable.

1. In [S3](https://console.aws.amazon.com/s3/buckets) select a dedicated approved bucket in the approved region. Apply the controls above. Deny requests with `aws:SecureTransport=false` on bucket and objects. In [IAM](https://console.aws.amazon.com/iam/) scope bucket inspection to that bucket, apply the exact `s3:prefix` condition only to ListBucket and restrict object permissions to `arn:aws:s3:::BUCKET/airport-chaos/production/*`. Never share that identity with staging or a local drill. Check version history retention separately if versioning is enabled. Keep an independent recovery copy outside the writer's delete authority.
2. For Linux x86-64, select a maintained [versioned CLI v2 ZIP](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-version.html). On the trusted operator host verify the [AWS signature](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) against the published AWS CLI key before recording its SHA-256. Set nonsecret build inputs `AC_AWS_CLI_VERSION` and `AC_AWS_CLI_SHA256` to that exact release and digest. Never use an unpinned installer. Check architecture on the target.
3. Rehearse this build command separately. It puts the executable on the npm script PATH. The game start command remains `npm start`. Require the same CLI checks in the built runtime and after a restart. Run this under Bash with a fresh build directory.

```bash
set -euo pipefail
npm ci && npm run build || exit 1
[[ $AC_AWS_CLI_VERSION =~ ^2\.[0-9]+\.[0-9]+$ && $AC_AWS_CLI_SHA256 =~ ^[a-f0-9]{64}$ ]]
test "$(uname -m)" = x86_64
mkdir .archive-cli
curl -fsS "https://awscli.amazonaws.com/awscli-exe-linux-x86_64-$AC_AWS_CLI_VERSION.zip" -o .archive-cli/cli.zip
printf '%s  .archive-cli/cli.zip\n' "$AC_AWS_CLI_SHA256" | sha256sum -c -
unzip -q .archive-cli/cli.zip -d .archive-cli
rm .archive-cli/cli.zip
ln -s ../../.archive-cli/aws/dist/aws node_modules/.bin/aws
export PATH="$PWD/node_modules/.bin:$PATH"
aws --version
aws s3api put-object --generate-cli-skeleton input | grep '"IfNoneMatch"'
aws s3api delete-object --generate-cli-skeleton input | grep '"IfMatch"'
```

4. Keep this command under configuration control. A Blueprint sync can replace it. In a Render SSH shell use `export PATH="$PWD/node_modules/.bin:$PATH"` from the project root before `ops`. Check the worker's peak service memory during a synthetic backup. Abort on a failed checksum, credential error, OOM or excessive pressure. Verify download and isolated restore before relying on the archive.
5. For a private drill, supply only the scoped local credentials and bucket settings on an isolated host. From the built checkout, set `NODE_ENV=test`, unset Render and web origin settings, point `AIRPORT_CHAOS_PROFILE_DB` at a new absolute file in a private empty directory and confirm the local scope. Use `ops init --authorize-empty` **only there**, then `ops backup manual --archive`. Restore that ID below using `airport-chaos/local/`. Confirm contents, checksum and `ops check` on the restored file. For operational testing on an approved staging host use its own prefix and existing store without initialization. Never run a drill on production.

## Restore and recover

On a separate private recovery host use a clean shell with `export NODE_ENV=test AIRPORT_CHAOS_PROFILE_DB="$PWD/unused.sqlite"` and a private working directory. Export the correct bucket settings. Use a trusted backup ID and the correct environment prefix. Compare the manifest with the recorded revision and checksum. For a local snapshot use the original `dir` and skip the download.

```bash
dir="$PWD/$id"
mkdir -m 700 "$dir" || exit 1
for file in snapshot.sqlite manifest.json
do
  aws s3api get-object --bucket "$AIRPORT_CHAOS_BACKUP_BUCKET" \
    --key "airport-chaos/production/$id/$file" --checksum-mode ENABLED \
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
6. Keep the minimum protected case register independently of database backups through their expiry. On restore, reapply completed removals **before reopening**. If the backup predates the request or has different financial state, isolate it, reconcile newer records and the deletion register with the responsible operator. Never manufacture a request or expose the restored profile. Retire private working files under the approved retention schedule.

The web flow verifies the provider subject before sending the fresh grant for [Apple](https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens) or [Google](https://developers.google.com/identity/protocols/oauth2/web-server#tokenrevoke) revocation. Google revocation covers the whole project. Never revoke a shared project or tell a player to disconnect an unidentified entry. The server only revokes the dedicated web grant. `googleWebRevoked` confirms only that grant. Google remains under `providers` for a separate review of any earlier or native grants, even for pre-migration proofs. Record evidence covering all applicable grants, or a safe no-grant notice when no further game-specific disconnect is possible. Pending responses are unresolved. Retry with fresh authentication or confirm independently. Native ID tokens alone cannot revoke a grant. Only when no usable grant can be recovered, record delivery of the [Apple](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple) or [Google](https://support.google.com/accounts/answer/13533235) disconnect instructions as `no-grant-notice`. This records notice only. Still fulfill the deletion. Never require the player to send credentials.

SQLite removes sign-in paths and personal records in one transaction. Financial cases retain an inaccessible profile under the original opaque ID, balances, ownership, purchase and reward evidence, fraud controls and refund obligations. These are restricted, pseudonymous records. Original recovery codes for the deleted holder are invalid. Re-registration cannot claim old data by email. Refer purchase disputes to the verified recovery process. Backup media and provider records have separate lifetimes.
