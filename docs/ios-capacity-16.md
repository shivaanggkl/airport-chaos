# US iOS capacity decision

**Hold six. 25 is unproven. Launching below target needs owner approval.** Six is the historical limit. The current commercial candidate failed the memory check at six. Maintain the same admission rules across every mode, including paid matches, reconnects and reservations.

## What was measured

The optimized staging acceptance run at `e1b1aa1e` used six active synthetic pilots in two 15-minute legs. The following are historical Render Starter observations, before the monetized release.

| Scenario | Loop p95 | Highest minute CPU (% quota) | Peak container MiB / 512 | Throttled periods | Throttle time | Missed 50 ms ticks | Payload kB/s |
|---|---:|---:|---:|---:|---:|---:|---:|
| Public Free Fly | 14.20 ms | 14.50 | 420 | 29 / 9,001 | 2.38 s | 20 | 205 |
| Mixed | 12.24 ms | 13.07 | 436 | 40 / 9,000 | 2.99 s | 6 | 90 |

No lost results, rejected movement or errors. Six of 13 public and five of six mixed 10-second windows with overruns also showed throttling. This does not establish causality. Earlier, **before optimization**, public 10 had 25.76 ms p95. Mixed 15 missed 48 and 31 ticks in repeated trials. No optimized 25-player Render result exists. A previous local build (07B.1) reached 16.47 ms public p95 at 25, 20.55 at 35 and 23.36 at 50.

## December 21 staging stop

At `01920dcf` (QA `32cd24c3`), six public / mixed / public repeat measured 11.58 / 11.08 / 11.45 ms p95. The repeat reached **396.31 MiB** for a minute against 384 MiB. Peak including cache was 435.26 MiB. CPU peaked at 13.65% of quota for a minute on that repeat. Stop before increasing load.

- From 03:23:47 to 03:28:17 UTC process RSS rose from 197.0 to 244.1 MiB while used JS heap went from 42.7 to 40.8 MiB. RSS stayed at 244.1 through 03:33:47. The 35.1 MiB SQLite database size does not measure SQLite RAM. Heap, other V8 storage, shared mappings and native allocations cannot be separated by subtracting used heap from RSS. No leak established.
- A nearby container sample measured 226.4 MiB anonymous, 157.2 MiB active files and about 13 MiB other working memory. Inactive files were excluded only from working memory. Process RSS overlaps these numbers. No backup worker ran in the failed leg. A separate backup under play finished in 4.72 s at 51.74% CPU and 281.86 MiB peak total after restart. This does not certify steady-state headroom.
- A later ten-second server window spanned at least 11.579 seconds on the driver, beyond the 1.5-second movement tolerance. Six server pilots versus three locally cannot certify the workload. Reject stale timing separately from inactivity and log the worst timer gap and clock skew. Historical data cannot identify the precise delay source. No change to gameplay, pilot workload or acceptance limits.
- A temporary staging **1c-2g** changes cost by +$18/month, prorated. Confirm both plan directions and the four-hour window. The private relay checks CPU quota and memory against the actual cgroup, aborting if either changes. Apply the original percentage thresholds and 80% rule. Never use a cold restart as capacity evidence.

## Protected staging resize

1. Use the normal [protected release](deployment-runbook.md) for every code change. For a plan-only restart, confirm the exact same deployed staging SHA, active maintenance, HTTP and WebSocket closure, no recent sessions, pending logins or games, and a ready staging controller. Check the disk and daily backup.
2. Run the staging release control helper over verified SSH with `staging "$runtime" restart "$runtime"`. The app stops timers, drains workers and holds the snapshot itself. **Never take an external SQLite writer lock while the application is running.** A recurring Journey cleanup attempted a write against such a lock during preparation and triggered a staging restart.
3. Require `held`, the matching revision, a fresh backup ID, adequate unexpired time, and an independent writer exclusion check. Transfer securely to encrypted storage, verify hashes, restore in isolation and check migration, business records and complete table digests against the source. Recheck that the same snapshot is held before resizing. An interrupted or expired hold cannot authorize the operation. No handoff seal is issued for a resize.
4. Apply only the approved staging capacity and compute change. Keep maintenance active until the same revision, actual CPU and RAM, capacity, private health, current database receipt, integrity and table digests all match. Archive and verify the snapshot. Repeat the procedure for the return to Starter and six slots, then verify public health and maintenance off.

## Prior staging evidence

On December 20, 2026, staging `742fcd4d` (QA `e0ec2bd2`) ran two six-pilot screens with 60 seconds of warm-up and 180 seconds measured per mode. These results predate the revised iOS age checks.

| Workload | Loop p95 | Highest minute CPU / Render RAM | Peak container including cache | Isolated missed ticks |
|---|---:|---:|---:|---:|
| Public Free Fly | 12.648 ms | 16.223% / 254.844 MiB | 389.66 MiB | 3 |
| Mixed | 12.050 ms | 15.788% / 260.305 MiB | 413.195 MiB | 2 |

No unexpected disconnects or lost results. The three duel receipts reconciled to zero net Credits. During mixed play, 390.98–392.03 MiB total usage exceeded the 387 MiB backup preflight ceiling (35.06 MiB database, zero WAL, 72 MiB reserve). No worker started. Keep the existing low-activity schedule, retry and memory guard. Before the next protected run check disk headroom (72.78% used at that observation), backup freshness and cache-inclusive memory. Measure the worker only when preflight permits. A successful idle backup cannot certify a backup during play. Keep six until the ladder and stability test below pass.

## Local capacity screen

Compiled server at `de184048` on an 8 GB Mac with loopback-only synthetic pilots, disposable SQLite files, no remote traffic. Each screen used 30 s warm-up plus 60 s measurement (90 s during backup). Mixed means public flight, Journey, Air Assault and paired Sky Duel. Percent CPU uses the previous 0.5-CPU normalization. RSS is peak **process** memory sampled every ten seconds. These are short local measurements. Render throttling, total container memory and true available headroom cannot be derived from them.

| Players / workload | Loop p95 / p99 ms | Peak minute CPU % | RSS MiB | Missed ticks | Sends/s | kB/s out | DB growth KiB |
|---|---:|---:|---:|---:|---:|---:|---:|
| 6 public, host busy | 11.73 / 17.01 | 12.9 | 52.2 | 5 | 524 | 224 | 16 |
| 6 public, quiet | 11.53 / 13.92 | 13.8 | 100.0 | 0 | 524 | 227 | 24 |
| 6 mixed | 11.56 / 14.01 | 15.4 | 95.8 | 1 | 203 | 108 | 12 |
| 6 mixed + backup | 11.48 / 12.77 | 15.4 | 67.1 | 0 | 174 | 85 | 16 |
| 10 public | 11.58 / 15.68 | 16.9 | 136.0 | 0 | 1054 | 445 | 52 |
| 10 mixed | 11.60 / 13.90 | 19.5 | 107.4 | 0 | 440 | 200 | 40 |
| 15 public | 12.09 / 19.99 | 22.6 | 134.2 | 1 | 2155 | 926 | 68 |
| 15 mixed | 12.00 / 16.57 | 27.3 | 131.4 | 1 | 829 | 383 | 64 |

All completed screens kept their stated population, with accepted movement and actual fire messages. No unexpected disconnects, rejected movement, database locks, missing results or ledger discrepancies. Other unit tests overlapped the last mixed 15 window. Its one missed tick occurred earlier.

**Stopped before 20.** After 15 the host failed the quiet check for three minutes. Sampled swap activity reached 280 MiB/s and one-minute load reached 10.31 with no game benchmark running. The test requires three successive 10 s windows below 28 MiB/s and 5.5 load. The server limit cannot be inferred from this stop. No fresh 20–50 or qualifying 30-minute target run. Training, practice, monster fights, portal transfers and reconnects still need measurement under representative load.

- The first public run stalled across four consecutive windows amid host contention. Testing paused. The same run on a quieter host had no stalls. At ten public pilots, SQLite transactions took 20.4 ms/s and projectile updates 10.4 ms/s (overlapping). Player state accounted for 14.6 of 26.7 MB sent. Earlier local profiling at 35 measured 92 ms/s sending and 4.6 ms/s encoding.
- At six mixed the daily scheduler backed up 36.7 MiB to mock storage. Checksum and isolated restore passed. Worker sampled peak RSS was 100.4 MiB with 323 ms CPU. Two duels settled. The interrupted third refunded exactly once. Net duel credits were unchanged. Six timed rewards and one Journey reward accounted for +400 Credits. This did not measure real AWS or Render overhead.
- Keep prediction and rendering on device. Keep hits, AI outcomes, progress and credits authoritative. A separate socket regression found both Solo pilots receiving public projectile updates despite neither receiving the spawn. With the recipient fix both received zero. Public fire remained visible.

## Before changing the limit

1. Use disposable data on Starter-equivalent isolation or protected exclusive staging, with the private driver off-host. Preserve recovery and rate limits. Never test production.
2. Run both workloads at 6 → 10 → 15 → 20 → 25 → 30 → 32 → 35 → 50 after reviewing each prior level. Use 60 s warm-up, 180 s measurement and 10 s windows. The local check after building is `node scripts/performance-local.mjs mixed 6 180 60 --combat-passes` (or `public`). The requested limit affects only the synthetic subprocess.
3. Observe [abort rules](../scripts/staging-capacity.mjs). Require ≤20 ms p95, ≤70% sustained CPU and ≤75% sustained memory. Stop on sustained overruns, incomplete activity, server/driver saturation, delivery loss, disconnects or ledger drift. Compare hosted quota throttling, memory and database growth. Repeat borderline levels.
4. At 80% of the worse passing scenario, launching at 25 needs ≥32 tested. Then prove 25 for 30 minutes split evenly between public and mixed play, with active backup and clean recovery. Include Solo, training, practice, monsters, portals and reconnects. No public launch below 25 without owner approval.

## Monthly costs and growth

- [Render](https://render.com/pricing) per service plus disk ($0.25/GB) and bandwidth. Starter $7 (0.5 CPU/512 MB), Standard $25 (1 CPU/2 GB), 2c-4g $85 (2 CPU/4 GB). Do not change the service plan without approval. More cores alone cannot parallelize one Node event loop.
- [WebSocket egress](https://render.com/docs/outbound-bandwidth) at six was 61–129 GB per 1,000 moving pilot-hours. At $0.15/GB after allowances that is $9–19 excluding protocol overhead, assets and other traffic. Larger rooms change the cost.
- A test pass at 50 would cap admission at 40. To run 50, 100 or 250, separately authorize isolated tests of at least 63, 125 or 313 respectively. Profile sends and SQLite latency first. Beyond one process, partition simulations and coordinate global admission and settlement. [Render disk services cannot scale horizontally](https://render.com/docs/disks).
