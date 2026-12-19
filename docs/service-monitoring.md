# Service monitoring

## Available in the server

- `GET /health` returns only `200 ok` or `503 unavailable`. Readiness checks the mounted file identity, schema version and a single profile-table read. It caches the answer for five seconds. It does not test writes, integrity or providers. Full gameplay capacity keeps the menu healthy.
- `GET /admin/monitoring` returns aggregate JSON through the same rate-limited HTTP Basic gate as analytics. Set `AIRPORT_CHAOS_ADMIN_PASSWORD_HASH` in the server secret store. Use a random high-entropy password and its SHA-256 hex digest. Over trusted HTTPS only, run `curl --fail --user admin "$ORIGIN/admin/monitoring"` and enter the password at the prompt. Keep access and results private.
- Poll once a minute. Compare counter **deltas**, including `admission.rejectedLaunches`. Reset comparisons on restart using `uptimeSeconds`. Occupancy counts active sessions, reservations and reconnect holds once each. `reservationToJoin` measures successful matching reservations through socket registration. It excludes earlier loading, failed attempts and time until controls respond.
- `lastWindow` appears after one minute. CPU is a window average and RSS is a process snapshot. Percentages of host limits require finite cgroup v2 quotas. Use platform metrics when absent. Loop delay includes a 10 ms sampling interval. A null storage report means backup or disk status could not be read.

## Owner setup after release authorization

Nothing is activated by this repository. Name a primary responder and backup, confirm both receive alerts and record an escalation path. First confirm the intended production release serves `https://fly.vadensoftware.com/health` directly with `200 ok`.

1. **Uptime.** In [Better Stack Uptime](https://betterstack.com/docs/uptime/monitoring-start/) choose Monitors → Create monitor → HTTP status code, use only the public health URL above, expect 2xx, choose email and set the [free three-minute interval](https://betterstack.com/docs/uptime/check-frequency/). Use no credentials or headers. Test delivery with a separate disposable failing monitor on an owner-controlled test endpoint. Confirm incident and recovery, then remove that monitor.
2. **Server.** In Render, check [Integrations → Notifications](https://render.com/docs/notifications) for email delivery. Check the Airport Chaos service → Settings → Notifications for at least failure alerts. Keep existing wider coverage. This covers deployment failures, unhealthy services and disk usage above 80%. Under service Settings → [Health Checks](https://render.com/docs/health-checks) use `/health` only after confirming readiness, since failures can trigger restarts. Confirm delivery from a controlled nonproduction incident. Check Events, Logs and [Metrics](https://render.com/docs/service-metrics) for exits, out-of-memory kills, `[server] Fatal application error.`, CPU, memory and disk. Brief restarts can escape uptime alerts.
3. **Crashes.** Keep each signed archive and symbols. Review [Xcode → Window → Organizer → Crashes](https://developer.apple.com/documentation/xcode/diagnosing-issues-using-crash-reports-and-device-logs) by release daily and after rollout. Check device logs for memory terminations. Where distributed, enable [Play Console → Manage account → Email notifications → ANRs and crashes](https://support.google.com/googleplay/android-developer/answer/3433208?hl=en) and review Android vitals → Crashes & ANRs. Coverage depends on distribution and report sharing. Google alerts on significant changes. Browser JavaScript failures and WebView freezes have no automatic crash collector. Keep support reports limited to release, platform, time and reproduction steps.

### Private backup and critical error alerts

Use one trusted, always-on Linux host independent of Render with Node 22+, working cron mail delivery and a dedicated unprivileged account. Install the reviewed `scripts/check-service.mjs` and `shared/native-transport.mjs` under the same root, owned by a trusted administrator. Never give the admin password to an uptime vendor. It also grants analytics access. In Bash with tracing disabled, store it outside Git under the cron account.

```bash
umask 077
install -d -m 700 "$HOME/.config/airport-chaos-monitor"
read -rsp 'Admin password: ' password
printf '%s' "$password" > "$HOME/.config/airport-chaos-monitor/password"
unset password
chmod 600 "$HOME/.config/airport-chaos-monitor/password"
```

In `crontab -e` substitute the real mailbox and absolute paths. Verify a test message arrives, then **replace** `--test-mail` with `--production` only after authorizing live checks. The test uses no network.

```cron
MAILTO=oncall@example.invalid
* * * * * /usr/bin/node /opt/airport-chaos/scripts/check-service.mjs --test-mail
```

The helper checks the production website (`/` with the game loader), public API (`/api/store/catalog` with aircraft) and SQLite readiness (`/health`) independently over HTTPS. It rejects redirects, allows five seconds per probe and retries failed public probes once after 30 seconds. These checks create no sessions or transactions. Only `/admin/monitoring` receives credentials. An admin rejection pauses private checks for at least 15 minutes.

Cron sends each new alert label immediately and repeats it at most every 30 minutes while unresolved. Each incident clears independently after two clear polls at least 30 seconds apart. An unrelated open warning no longer hides recovery or a subsequent outage. Missing telemetry cannot clear the affected pressure, disk or backup alert. Verify service recovery on receipt. Process RSS excludes separate workers, so check total service memory in Render as well. Exit codes are 0 for healthy, 1 for alerts and 2 for local failures. Local configuration failures go directly to cron until corrected. Check that private `state.json` advances every minute. Monitor this job independently with the existing host watchdog or check the timestamp daily. A stopped checker cannot send mail.

Keep dated evidence of test delivery, a fresh `lastDaily`, private restore rehearsal and crash dashboard access. If there is no trusted host or working mail delivery, private alerting remains pending. Until then check `/admin/monitoring` and [database status](database-recovery.md) manually. Only a verified off-host daily backup updates `lastDaily`. A recent manual backup alone cannot clear that requirement.

## Triage

The helper compares private aggregate counters over five minutes, preserving up to six samples. Compare estimated process restarts with planned deployments. Counters reset on restart, so inspect platform events for incidents between polls. Keep host and server clocks synchronized. For an offline rehearsal use `node --test scripts/check-service.test.mjs` and `./node_modules/.bin/tsx --test server/src/service-monitor.test.ts`.

| Severity | Suggested trigger | First action |
| --- | --- | --- |
| Critical | Two failures of a public probe, private readiness false, unexpected restart, fatal error or failed startup | Check host, release, memory and database mount. Protect writes and follow [database recovery](database-recovery.md) for storage faults. Never initialize a replacement. |
| Critical | Occupancy exceeds the server limit | Check admission, reservations and reconnects. Confirm the expected six-slot limit. |
| Critical | Any SQLite error, verified webhook processing error, reward processing failure or dispute | Check storage and provider status. Reconcile receipts and outstanding settlements before resuming affected operations. Never issue a manual duplicate grant. |
| Critical | Disk ≥85%, failed backup or scheduled backup stale beyond 26 h | Run `node server/dist/database-ops.js status` privately. Follow [backup recovery](database-recovery.md). Verify off-host copy and isolated restore. |
| Warning | Any increase in analyticsFailures or missing report sections | Check SQLite errors, storage, schema and cleanup. Flag incomplete data. Never repeat player transactions to repair telemetry. |
| Warning | Disk ≥70%, unreadable storage status, backup running >1 h or missing daily schedule | Check space, private status file, scheduler and archive credentials before the next backup. |
| Warning | CPU >70% of quota, RSS >75% of limit or loop p95 >20 ms for three windows | Compare host throttling with joins and load. Investigate regressions before raising the limit. |
| Warning | ≥3 server, socket, unexpected disconnect, purchase or payment failure events per counter in 5 min | Check release and transport health, provider configuration and callback rejections. Escalate persistent failures or settlement risk. |
| Warning | ≥10 auth failures, rejected handshakes, invalid messages, rate-limit hits, rejected reward claims or rejected callbacks per counter in 5 min | Check gameplay traffic, reward eligibility, identity and callbacks. Preserve validation and rate limits. Investigate before taking any player action. |
| Warning | Full occupancy at three consecutive polls, ≥3 joins over five seconds or ≥3 full-server rejections in 5 min | Check occupancy, reconnect holds, latency and loading. Keep the verified admission limit. |

Counts may overlap. Purchase failures include rejected verification inputs. Signed Stripe `payment_intent.payment_failed` and `checkout.session.async_payment_failed` count deliveries, including retries, only if sent. Check the provider for unreported events. Reward failures count daily and rewarded-ad server errors. Rejected claims count 400, 409 and 429 responses on daily rewards and ad requests, including normal cooldown conflicts. These signals flag unusual activity without establishing fraud. Confirm recovery with fresh metrics and receipt or backup reconciliation before closing incidents.
