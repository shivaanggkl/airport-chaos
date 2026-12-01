# Phase 09 audio QA

## Changes

The 75-event registry still contains the same 112 approved recordings in both codecs. All 224 files match their packaged hashes and total **13,627,775 bytes**. Playback gains now reflect cue priority and the measured levels of related takes. Rapid fire is quieter, lock and impact variants stay closer in level, and navigation remains lighter than confirmed rewards. The cinematic envelopes keep the original narration delivery and mix priorities.

The cache accounts for pinned playback buffers, pending PCM reservations, and the synthesized noise buffer under the same 64 MiB ceiling. Engine and airflow playback reuse their loop handles and skip tiny parameter changes. The 16-voice limit is unchanged. Narration buffers now prepare ahead of effects, with enough lookahead to survive a short dropped frame. A line may start a fraction late only if its full recording still fits before the cut. The runway cue stays in the cache while flight audio loads after the photo story.

M24 still launches 12 distinct fireballs together. The outdated test expected three and now checks all 12, including origin and spread. M20 now uses 9,000 simulation units per second for its three fireballs. At the authored release point the old speed could neither catch the boosted Firehawk nor intercept the boosted Nightowl reliably within its existing range. The warning, damage, spread, range cap, and swept collision rules are unchanged. The tests still require a real hit against steady boost and a miss after a dodge or building obstruction.

## Local owner listening checklist

Open [the local Mission Journey](http://127.0.0.1:5190/?entry=journey) on this Mac. This build uses an isolated local QA profile and unlocks Dallas and the aircraft for testing. Use headphones first, then repeat the critical cues on your usual device speakers. Start with default audio settings. Purchases and real ad claims are unnecessary for this check.

| Where | What to listen for |
| --- | --- |
| Pilot Hub, Mission Journey, and Garage | Opening cue once, smooth menu music, quiet taps and page changes, and one cue per confirmed selection. |
| Solo and multiplayer Free Fly | Fly Bluejay, Nightowl, Mammoth, and Firehawk. Accelerate, boost, return to idle, then land. Listen for smooth pitch and volume, a seamless engine/airflow bed, and distinct normal and hard landings. Follow a portal if available and check that the old engine and ambience do not linger. |
| Combat, Air Assault, and Sky Duel | Hold fire, lock and unlock a target, take a hit, and destroy an opponent. Warnings should cut through sustained fire without becoming harsh. In Duel, check match found, a nonfinal local point, respawn, and the result. Use an authorized test opponent for the two-pilot flow. |
| Rings, bonus rounds, and territories | Listen for rising ring and coin feedback, distinct capture progress/ownership loss, and one clear or fail cue. Pick up health and use a repair spot. A bonus pickup should not sound like a second reward claim. |
| Rewards and wallet | Listen for a single reward or credit cue when the interface confirms it. Move the Master, Music, Engine, Combat, and UI sliders individually and verify mute and unmute. |
| Dr. Boss M1 and M2 | Let both photo stories finish once. Every word should be easy to understand through the reveal effects. The score should carry across photo cuts. Listen for the engine at the runway cut and for the countdown after the runway cue. Replay each and skip midway through narration. No speech or score should continue in gameplay. |
| Lifecycle | Pause and resume during a spoken line. Retry after a crash, background then return, and verify app interruption recovery. If an authorized test ad is available, verify audio clears during the ad and restores afterward. |

## Release follow-up

The three requested fireball regressions pass. Additional pre-existing territory, portal, and monster regression failures reproduced against the unchanged gameplay baseline. The local playable server uses a regenerated collision package in an isolated directory because the checked-in package did not match the baseline server coverage. The shared checkout and QA worktree were preserved.

## Measured validation

The matched Chrome benchmark used the Phase 08 and Phase 09 audio engines with the same local Dallas combat renderer, Apple M1 Metal, 844 × 390 at DPR 1, 10 opponents, and identical scripted gunfire and engine activity. Each build ran two nine-second trials with the first two seconds excluded.

| Metric | Phase 08 | Phase 09 |
| --- | --- | --- |
| Frame p95 | 17.5 / 17.5 ms | 17.8 / 17.6 ms |
| Decoded cache after warm workload | 35.05 MiB | 35.05 MiB |
| Production audio requests during measured combat | 0 / 0 | 0 / 0 |
| Sampled cold audio unlock | 253 ms | 8 ms |
| Sampled cold unlock and explicit flight preparation | 555 ms | 242 ms |

Overall render-thread CPU timings varied between trials. The cold-start figures are one local Chrome sample per build, with 94 audio requests per preparation run. An independent 16-voice Chrome stress run reached **32.0 MiB** tracked audio, with zero audio requests during the burst. The Android WebView emulator reached **34.8 MiB**. Pause, ad interruption, and gameplay reset each left zero active voices in the stress runs. A 16-voice offline overload test using the production Chrome mix graph measured **−2.34 dBFS** on the 4× resampled output.

| Environment | Coverage |
| --- | --- |
| Chrome on macOS | All 112 AAC recordings and 13 narrations decoded. AAC and OGG both supported. Live mixer, pressure, and cleanup probes passed. Full M1 and M2 photo playback started all 13 narration lines and one continuous score per mission. Both live handoffs started the countdown about four seconds after the runway cue, with the Bluejay engine active. |
| Safari on macOS | All 112 AAC recordings and 13 narrations decoded. Both codec probes passed. |
| iOS 17.5 Simulator | All 112 AAC recordings and 13 narrations decoded. The OGG probe failed and AAC worked. |
| Android API 36 emulator, WebView | All 112 AAC recordings and 13 narrations decoded. Both codec probes and live pressure/cleanup checks passed. |
| Firefox | The desktop test binary hit a macOS sandbox and renderer startup failure. Full browser validation remains open. |
| Physical iPhone and Android | Unverified. The paired iPhone launch timed out, and no physical Android device was attached. |

All 73 focused audio, story, and requested fireball tests passed, along with the web build and server type check. Real-server Air Assault and two-player Sky Duel integration passed. Eleven additional M23/M24, territory, and portal checks also failed on the unchanged baseline. In the portal regression the handoff test expected 250 credits and received zero.
