# Service monitoring

## Available in the server

- `GET /health` returns only `200 ok` or `503 unavailable`. Readiness checks the mounted file identity, schema version and a single profile-table read. It caches the answer for five seconds. It does not test writes, integrity or providers. Full gameplay capacity keeps the menu healthy.
- `GET /admin/monitoring` returns aggregate JSON. The rate-limited gate accepts a dedicated monitoring bearer token or the operator's existing HTTP Basic credentials. Only operators should use `AIRPORT_CHAOS_ADMIN_PASSWORD_HASH` to access analytics. Over trusted HTTPS only, run `curl --fail --user admin "$ORIGIN/admin/monitoring"` and enter the password at the prompt. Keep access and results private.
- Poll once a minute. Compare counter **deltas**, including `admission.rejectedLaunches`. The checker resets comparisons when `startedAt` changes and uses `uptimeSeconds` for older releases. Occupancy counts active sessions, reservations and reconnect holds once each. `reservationToJoin` measures successful matching reservations through socket registration. It excludes earlier loading, failed attempts and time until controls respond.
- `lastWindow` appears after one minute. `serviceCpuPercentOfQuota` averages cgroup v2 CPU across the service, including workers that exited during the window. `serviceMemoryBytes` and `serviceMemoryPercentOfLimit` sample current usage including charged file cache. Short memory spikes can escape these samples. Process CPU and RSS remain available separately. Missing quotas or readings require platform metrics. Loop delay includes a 10 ms sampling interval.
- A null storage report means backup or disk status could not be read. `backupWorkerFailed` flags scheduler failures even if the worker could not update the private status file. Review logs alongside the durable daily status after a restart.

## Owner setup after release authorization

Nothing is activated by this repository. Approve recipients first. The recommended minute checker runs outside Render on AWS, independent of any personal computer. It probes the site, catalog, health and private aggregates. A separate watchdog alerts if the checker stops. A public uptime check alone cannot verify backup freshness. [GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) has a five-minute minimum that misses the existing minute sampling cadence.

### Hosted checker

Start with staging. Use the AWS Oregon region (`us-west-2`) and the name `airport-chaos-monitor-staging` for each resource. After separate authorization, repeat with `airport-chaos-monitor-production`, its own token, permissions, state, topic and watchdog. Use one checker per environment.

1. Generate 32 random bytes as **64 lowercase hex characters** in a private password manager. Save as the Lambda secret `MONITOR_TOKEN`. In a trusted Bash session with tracing off, compute the digest using the commands below. Set only the hex digest in the target Render service as `AIRPORT_CHAOS_MONITOR_TOKEN_HASH` at its approved protected rollout. Never reuse an admin password. The token grants no analytics or backup access.

   ```bash
   read -rsp 'Monitor token: ' token
   printf '%s' "$token" | openssl dgst -sha256
   unset token
   ```

2. In [DynamoDB](https://us-west-2.console.aws.amazon.com/dynamodbv2/home?region=us-west-2), create one Standard, on-demand table with partition key `environment` (String), no sort key, indexes or streams. In [SNS](https://us-west-2.console.aws.amazon.com/sns/v3/home?region=us-west-2), create a Standard topic, add the approved email subscriptions and [confirm them in each inbox](https://docs.aws.amazon.com/sns/latest/dg/sns-email-notifications.html).
3. On [Healthchecks.io](https://healthchecks.io/docs/), create a simple one-minute check with three minutes of grace. Attach email for both down and up transitions. Keep the UUID from its HTTPS ping URL private. The checker sends an [empty POST](https://healthchecks.io/docs/http_api/) only after a completed poll, durable state write and any required mail submission. The watchdog receives no game credentials, reports or email content.
4. From the reviewed repository root create a fresh zip in a private directory. Include only these files. The [Node.js Lambda runtime](https://docs.aws.amazon.com/lambda/latest/dg/lambda-nodejs.html) includes AWS SDK v3.

   ```bash
   dir=$(mktemp -d)
   zip "$dir/monitor.zip" scripts/check-service-lambda.mjs scripts/check-service.mjs shared/native-transport.mjs
   printf '%s\n' "$dir/monitor.zip"
   ```

5. In [Lambda](https://us-west-2.console.aws.amazon.com/lambda/home?region=us-west-2), upload this zip to a Node.js 22.x or 24.x x86_64 function. Set handler `scripts/check-service-lambda.handler`, 256 MB, 55-second timeout, zero asynchronous retries, no function URL and no VPC. Grant its Lambda execution role only `dynamodb:GetItem` and `dynamodb:PutItem` on that table and `sns:Publish` on that topic. Restrict access to encrypted function settings. Set `MONITOR_ENV=staging` (or `production`), `ALERT_TOPIC` to the topic ARN, `WATCHDOG_ID` to the UUID only, and `MONITOR_TOKEN` to the private token. Never supply AWS keys or admin secrets.
6. After recipient and activation approval, use [EventBridge Scheduler](https://docs.aws.amazon.com/lambda/latest/dg/with-eventbridge-scheduler.html) → recurring → `rate(1 minute)`, flexible window off, retries off, empty input. Grant the scheduler only `lambda:InvokeFunction` on this function. Confirm the first heartbeat, advancing state, and successful private access. Use staging only to test with a temporary incorrect monitor token, then restore the correct token. Expect one access alert, a 15-minute authentication pause and recovery after two good checks. Pause scheduling for over four minutes and resume to verify independent missing-run and recovery emails. Check actual inboxes. An accepted SNS publish cannot prove delivery. Unconfirmed subscriptions or spam filters can still lose mail.

The checker keeps pending notifications until SNS acknowledges submission. Conditional writes reject competing updates. A crash after submission but before recording acknowledgement can repeat mail. If the watchdog trips, check scheduler, function errors, table access, SNS delivery and heartbeat settings before declaring recovery. A daily backup disabled during preparation will alert by design. Do not enable backups just to silence it.

### Staging commissioning and shutdown

- Keep the schedule disabled until the sole approved internal email subscription is confirmed. Use a tagged schedule group and restrict its role trust to the account and group ARN. Compare the uploaded ZIP checksum with the reviewed package. Keep the watchdog paused until the first successful invocation.
- Apply the monitor digest and staging-only archive settings with daily backups **off**. Use **Save only** and the [protected handoff](deployment-runbook.md) for the reviewed staging candidate. Confirm two advancing table revisions, an authenticated sample, no pending delivery and an up heartbeat. A manual ping tests only the watchdog. Check the inbox for the incident and the recovery separately.
- If a check fails, first distinguish a stale table (scheduler, invocation or permissions) from a fresh table with an open incident (service, authentication or storage). Check SNS subscription status for missing mail. Never delete the state row to clear an incident. Keep the monitor running through the separately gated [daily backup rollout](database-recovery.md#schedule-and-retry).
- For rotation, generate a fresh staging token in private storage. Coordinate the protected digest rollout with updating Lambda. Verify recovery after the authentication backoff. Replace a disclosed heartbeat identifier at both ends and repeat the interruption drill.
- To retire the monitor after approved shutdown, verify the final backup and replacement coverage, disable the staging schedule, wait for the last invocation and pause its watchdog. Retain incident evidence. Remove only the dedicated group, function, table, topic, roles and check after cleanup approval. Keep recovery access and billing alerts intact.

**Monthly estimate in USD.** Per environment in 30 days, 43,200 strongly consistent reads and writes at 4 KiB per item cost about $0.1134 in [DynamoDB](https://aws.amazon.com/dynamodb/pricing/on-demand/) ($0.125 per million read units, $0.625 per million write units, four write units per poll). Allow extra writes for incidents. With unused [Lambda](https://aws.amazon.com/lambda/pricing/), [Scheduler](https://aws.amazon.com/eventbridge/pricing/) and [SNS](https://aws.amazon.com/sns/faqs/) allowances and [free Healthchecks](https://healthchecks.io/pricing/), budget about **$0.23 for both environments**. Without AWS allowances at one second per run and 100 email deliveries per environment, budget about **$0.70 total** before tax, logs, extra retries and bandwidth overages. A permanently failing website adds a 30-second retry wait. Check Render outbound usage as it includes the site and API responses.

### Optional additional checks

1. **Uptime.** In [Better Stack Uptime](https://betterstack.com/docs/uptime/monitoring-start/) choose Monitors → Create monitor → HTTP status code, use only the public health URL above, expect 2xx, choose email and set the [free three-minute interval](https://betterstack.com/docs/uptime/check-frequency/). Use no credentials or headers. Test delivery with a separate disposable failing monitor on an owner-controlled test endpoint. Confirm incident and recovery, then remove that monitor.
2. **Server.** In Render, check [Integrations → Notifications](https://render.com/docs/notifications) for email delivery. Check the Airport Chaos service → Settings → Notifications for at least failure alerts. Keep existing wider coverage. This covers deployment failures, unhealthy services and disk usage above 80%. Under service Settings → [Health Checks](https://render.com/docs/health-checks) use `/health` only after confirming readiness, since failures can trigger restarts. Confirm delivery from a controlled nonproduction incident. Check Events, Logs and [Metrics](https://render.com/docs/service-metrics) for exits, out-of-memory kills, `[server] Fatal application error.`, CPU, memory and disk. Brief restarts can escape uptime alerts.
3. **Crashes.** Keep each signed archive and symbols. Review [Xcode → Window → Organizer → Crashes](https://developer.apple.com/documentation/xcode/diagnosing-issues-using-crash-reports-and-device-logs) by release daily and after rollout. Check device logs for memory terminations. Where distributed, enable [Play Console → Manage account → Email notifications → ANRs and crashes](https://support.google.com/googleplay/android-developer/answer/3433208?hl=en) and review Android vitals → Crashes & ANRs. Coverage depends on distribution and report sharing. Google alerts on significant changes. Browser JavaScript failures and WebView freezes have no automatic crash collector. Keep support reports limited to release, platform, time and reproduction steps.

### Alternative if a trusted Linux host and mail queue already exist

Use a trusted, always-on Linux host independent of the monitored service. Use Node 22+, cron, `flock`, a working mail queue and a dedicated unprivileged account. Install the reviewed `scripts/check-service.mjs` and `shared/native-transport.mjs` under `/opt/airport-chaos`, owned by a trusted administrator. Never give the admin password to an uptime vendor. It also grants analytics access.

After authorization, set up staging first. Use only a staging password and an approved test mailbox. In Bash with tracing disabled, run as the cron account.

```bash
umask 077
dir="$HOME/.config/airport-chaos-monitor-staging"
install -d -m 700 "$dir"
read -rsp 'Admin password: ' password
printf '%s' "$password" > "$dir/password"
read -rp 'Approved mailbox: ' recipient
printf '%s\n' "$recipient" > "$dir/recipient"
unset password recipient
chmod 600 "$dir/password" "$dir/recipient"
```

First run the offline tests below. Only after recipient approval, check the real local queue and inbox using synthetic messages. This sends one test incident and one recovery without calling the game.

```bash
cd /opt/airport-chaos
node --input-type=module <<'JS'
import { readFileSync } from 'node:fs';
import { notifications, queueMail } from './scripts/check-service.mjs';
const to = readFileSync(process.env.HOME + '/.config/airport-chaos-monitor-staging/recipient', 'utf8').trim();
const state = {};
for (const [minute, alerts] of [['HEALTH FAILED'], ['HEALTH FAILED'], [], []].entries()) {
  const due = notifications(state, alerts, minute * 60000);
  if (due.length) queueMail('staging TEST', to, due);
}
JS
```

Verify both arrive. In `crontab -e` use an approved mailbox for local failures and confirm binary paths. `--sendmail` submits to `/usr/sbin/sendmail`, saves undelivered alerts and recoveries in private state and retries on subsequent polls. Queue acceptance alone cannot verify inbox delivery. Monitor queue failures and bounces. A crash after queue acceptance and before saving can cause a repeat.

```cron
MAILTO=oncall@example.invalid
* * * * * /usr/bin/flock -n "$HOME/.config/airport-chaos-monitor-staging/lock" /usr/bin/node /opt/airport-chaos/scripts/check-service.mjs --staging --sendmail
```

For production only after separate approval, repeat setup with `$HOME/.config/airport-chaos-monitor`, its own production password, recipient and lock, and `--production --sendmail`. Never share credentials or copy state. The older stdout mode without `--sendmail` relies on cron mail delivery without queue acknowledgement. `--test-mail` prints a test line for that mode. Resolve any queued incidents before changing modes.

The helper pins each environment to its configured HTTPS origin. It checks the website (`/` with the game loader), public API (`/api/store/catalog` with aircraft) and SQLite readiness (`/health`) independently. It rejects redirects, allows five seconds per probe and retries failed public probes once after 30 seconds. These checks create no sessions or transactions. Only `/admin/monitoring` receives credentials. An admin rejection pauses private checks for at least 15 minutes.

The checker issues each new alert immediately and reminds at most every 30 minutes while unresolved. Each incident clears independently after two clear polls at least 30 seconds apart. Missing telemetry cannot clear the affected pressure, disk or backup alert. Verify service recovery on receipt. Exit codes are 0 for healthy, 1 for alerts and 2 for local failures. Local configuration failures go directly to cron until corrected. Check that private `state.json` advances every minute. Monitor this job independently with the existing host watchdog or check the timestamp daily. A stopped checker cannot send mail.

Keep dated evidence of test delivery, a fresh `lastDaily`, private restore rehearsal and crash dashboard access. If there is no trusted host or working mail delivery, private alerting remains pending. Until then check `/admin/monitoring` and [database status](database-recovery.md) manually. Only a verified off-host daily backup updates `lastDaily`. A recent manual backup alone cannot clear that requirement.

## Triage

The helper compares private aggregate counters over five minutes, preserving up to six samples. Compare restarts with planned deployments. Counters reset on restart, so inspect platform events for incidents between polls. Keep host and server clocks synchronized. For an offline rehearsal in the repository use `node --test scripts/check-service.test.mjs` and `./node_modules/.bin/tsx --test server/src/service-monitor.test.ts`. The tests simulate queue acceptance and rejection without sending mail.

| Severity | Suggested trigger | First action |
| --- | --- | --- |
| Critical | Two failures of a public probe, private readiness false, unexpected restart, fatal error or failed startup | Check host, release, memory and database mount. Protect writes and follow [database recovery](database-recovery.md) for storage faults. Never initialize a replacement. |
| Critical | Occupancy exceeds the server limit | Check admission, reservations and reconnects. Confirm the expected six-slot limit. |
| Critical | Any SQLite error, verified webhook processing error, reward processing failure or dispute | Check storage and provider status. Reconcile receipts and outstanding settlements before resuming affected operations. Never issue a manual duplicate grant. |
| Critical | Disk ≥85%, failed backup or scheduled backup stale beyond 26 h | Run `node server/dist/database-ops.js status` privately. Follow [backup recovery](database-recovery.md). Verify off-host copy and isolated restore. |
| Warning | Any increase in analyticsFailures or missing report sections | Check SQLite errors, storage, schema and cleanup. Flag incomplete data. Never repeat player transactions to repair telemetry. |
| Warning | Disk ≥70%, unreadable storage status, backup running >1 h or missing daily schedule | Check space, private status file, scheduler and archive credentials before the next backup. |
| Warning | Service CPU >70% of quota, service memory >75% of limit or loop p95 >20 ms for three windows | Compare host throttling, file cache, backup activity, joins and load. Investigate regressions while keeping the capacity limit. |
| Warning | ≥3 server, socket, unexpected disconnect, purchase or payment failure events per counter in 5 min | Check release and transport health, provider configuration and callback rejections. Escalate persistent failures or settlement risk. |
| Warning | ≥10 auth failures, rejected handshakes, invalid messages, rate-limit hits, rejected reward claims or rejected callbacks per counter in 5 min | Check gameplay traffic, reward eligibility, identity and callbacks. Preserve validation and rate limits. Investigate before taking any player action. |
| Warning | Full occupancy at three consecutive polls, ≥3 joins over five seconds or ≥3 full-server rejections in 5 min | Check occupancy, reconnect holds, latency and loading. Keep the verified admission limit. |

Counts may overlap. Purchase failures include rejected verification inputs. Signed Stripe `payment_intent.payment_failed` and `checkout.session.async_payment_failed` count deliveries, including retries, only if sent. Check the provider for unreported events. Reward failures count daily and rewarded-ad server errors. Rejected claims count 400, 409 and 429 responses on daily rewards and ad requests, including normal cooldown conflicts. These signals flag unusual activity without establishing fraud. Confirm recovery with fresh metrics and receipt or backup reconciliation before closing incidents.
