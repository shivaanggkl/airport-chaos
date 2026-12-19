# Service monitoring

## Available in the server

- `GET /health` returns only `200 ok` or `503 unavailable`. Readiness checks the mounted file identity, schema version and a single profile-table read. It caches the answer for five seconds. It does not test writes, integrity or providers. Full gameplay capacity keeps the menu healthy.
- `GET /admin/monitoring` returns aggregate JSON through the same rate-limited HTTP Basic gate as analytics. Set `AIRPORT_CHAOS_ADMIN_PASSWORD_HASH` in the server secret store. Use a random high-entropy password and its SHA-256 hex digest. Over trusted HTTPS only, run `curl --fail --user admin "$ORIGIN/admin/monitoring"` and enter the password at the prompt. Keep access and results private.
- Poll once a minute. Compare counter **deltas**, including `admission.rejectedLaunches`. Reset comparisons on restart using `uptimeSeconds`. Occupancy counts active sessions, reservations and reconnect holds once each. `reservationToJoin` measures successful matching reservations through socket registration. It excludes earlier loading, failed attempts and time until controls respond.
- `lastWindow` appears after one minute. CPU is a window average and RSS is a process snapshot. Percentages of host limits require finite cgroup v2 quotas. Use platform metrics when absent. Loop delay includes a 10 ms sampling interval. A null storage report means backup or disk status could not be read.

## External alerts to configure before launch

Assign an on-call owner. Configure independent uptime checks, private metric collection, platform exit/OOM and startup-failure alerts, notification routing and test delivery. Keep admin credentials in a trusted operator collector. No automated paging or mobile crash reporting is enabled by this change.

| Severity | Suggested trigger | First action |
| --- | --- | --- |
| Critical | Two failed health probes 30 s apart, unexpected exit, fatal error or failed startup | Check host, release, memory and database mount. Protect writes and follow [database recovery](database-recovery.md) for storage faults. Never initialize a replacement. |
| Critical | Any SQLite error, verified webhook processing error, reward processing failure or dispute | Check storage and provider status. Reconcile receipts and outstanding settlements before resuming affected operations. Never issue a manual duplicate grant. |
| Critical | Disk ≥85%, failed backup or scheduled backup stale beyond 26 h | Run `node server/dist/database-ops.js status` privately. Follow [backup recovery](database-recovery.md). Verify off-host copy and isolated restore. |
| Warning | Any increase in analyticsFailures or missing report sections | Check SQLite errors, storage, schema and cleanup. Flag incomplete data. Never repeat player transactions to repair telemetry. |
| Warning | Disk ≥70%, unreadable storage status, backup running >1 h or missing daily schedule | Check space, private status file, scheduler and archive credentials before the next backup. |
| Warning | CPU >70% of quota, RSS >75% of limit or loop p95 >20 ms for three windows | Compare host throttling with joins and load. Investigate regressions before raising the limit. |
| Warning | ≥3 server, socket, unexpected disconnect or purchase errors in 5 min | Check release and transport health, provider configuration and callback rejections. Escalate persistent failures or settlement risk. |
| Warning | ≥10 auth failures, rejected handshakes, invalid messages, rate-limit hits or rejected callbacks in 5 min | Check identity and callback configuration, traffic and protections. Preserve validation and rate limits. |
| Warning | ≥3 joins over five seconds or full-server rejections in 5 min | Check occupancy, reconnect holds, latency and loading. Keep the verified admission limit. |

Counts may overlap. Purchase failures include rejected verification inputs. Reward failures cover daily and rewarded-ad server errors. Other handler exceptions surface in HTTP or WebSocket errors. Validate recovery with two healthy probes, fresh metrics and receipt or backup checks where applicable.
