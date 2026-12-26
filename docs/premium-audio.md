# Selected Sonniss 2026 audio

The web and Capacitor packages use **17 selected AAC mono clips** (48 kHz, 80 kbps) totaling **413,513 bytes**. The [clip ledger](../client/src/audio-clips.ts) records each original filename, WAV SHA-256, duration and exported size. The 17 audio files are byte-identical to the previous release candidate. Excluding 20 unused exports removes **256,902 bytes** per uncompressed asset tree, down from 670,415 bytes. No raw WAV collection ships.

## Release rights

The 37 original selections at `b1d5e13a` each matched a single entry in the 2026 Part 9 workbook. Keep the original workbook, WAVs, archived AAC exports and bundle PDF (SHA-256 prefix `8a26e0113e8b00a4`) private. The PDF reflects the [earlier terms](https://sonniss.com/gdc-bundle-license/previous-versions/). The [published agreement](https://sonniss.com/gdc-bundle-license/) selects the version on the download date over the bundled copy. Local acquisition evidence dates to November 14, 2026, supporting v2.0 effective August 27. If an earlier download is documented, use that date's terms.

**A · All 37 for game synchronization.** The downloader may modify and synchronize effects in commercial games and apps they work on, with no mandatory credit or additional fee. The finished game may be published normally. Team use on that project is covered. See rights b–d, restriction c and the [bundle FAQ](https://sonniss.com/gameaudiogdc/). Do not supply sounds for reuse, include them in a public source kit or train AI on them. Keep the [owner record](asset-licensing.md#owner-record) if the downloader acted personally.

**Current web delivery.** A browser requesting an individual AAC file for a game event is consistent with normal game delivery. The agreement specifies no mandatory encryption, URL structure or audio format. The relevant question is whether a file is incorporated in the game or supplied as a sound in its own right. No source-specific prohibition was found.

| Decision | Files under `/audio/sonniss-2026/` | Bytes |
| --- | --- | ---: |
| A · Current trigger, loop or fallback | `activation.m4a`, `attack.m4a`, `checkpoint.m4a`, `click.m4a`, `confirm.m4a`, `heavyHit.m4a`, `incoming.m4a`, `lake.m4a`, `lock.m4a`, `minorError.m4a`, `outdoor.m4a`, `portalEntry.m4a`, `portalHum.m4a`, `select.m4a`, `thunder.m4a`, `victory.m4a`, `wind.m4a` | 413,513 |
| Archived · [Registry](../client/src/audio-registry.ts) uses the production encodes | `back.m4a`, `error.m4a`, `purchase.m4a`, `reward.m4a`, `swipe.m4a` | 38,144 |
| Archived · [Preload](../client/src/audio-manager.ts) only | `toggle.m4a`, `credits.m4a`, `count.m4a`, `hit.m4a`, `damage.m4a`, `explosion.m4a`, `debris.m4a`, `crash.m4a`, `roar.m4a`, `portalExit.m4a` | 117,303 |
| Archived · Legacy monster hooks outside playable missions | `growl.m4a`, `cut.m4a`, `transit.m4a`, `giantExplosion.m4a`, `heavyExplosion.m4a` | 101,455 |

The [cache](../client/src/audio-buffer-cache.ts) still resolves the five UI fallback keys to `/audio/production/`. The preload-only files had no playback calls. The old `hit` cooldown comparison never requested a clip. The dynamic warning choices, storm, ambient loops, aircraft, portal, multiplayer and cinematic routes retain their existing audio.

Both [launch](../server/src/journey-attempts.ts) and [rejoin](../server/src/index.ts) require a playable [Journey slot](../shared/journey-categories.mjs). Only the [pursuit](../server/src/pursuit-warlord.ts) and [final battle](../server/src/final-warlord.ts) are playable monster encounters. Both use fireball barrages. Neither selects beam, clap, shockwave or smash audio. [Dr. Boss wiring](../client/src/main.ts) excludes legacy growl and destruction cues. The [Ashen model](../client/src/ashen-warlord-model.ts) never calls the old landing hook. The synthetic fallback remains available for inactive hooks. Review those hooks before adding other encounter types.

The [selection file](../scripts/audio/sonniss-selection.json) controls export. The generator refuses stray files. The [build](../client/vite.config.ts) checks that the distributed directory and ledger match the selection before Capacitor copies it. The [regression test](../server/src/premium-audio.test.ts) checks the exact names and combined AAC digest. Supplying a separate sound library would require prior written permission. Repackaging alone would not expand the grant.

The manager retains saved volume controls, the existing unlock and iOS lifecycle recovery, and synthesized fallbacks. UI clips load first; gameplay clips prepare with two decode workers during launch preparation. Hit/fire playback never downloads or decodes audio. Voices are capped at 16; warnings duck engines/music; loops stop on pause/background/ads, recover from logical state, and are released on leaving gameplay. Nearby opponent explosions use stereo position and distance attenuation. Creature vocalizations are not attached to individual bullet hits.

## Reproduce the exports

Requires local `ffmpeg` and `ffprobe`; no runtime dependency was added:

```sh
python3 scripts/audio/prepare-sonniss.py --source /path/to/airport-chaos/deletelater
```

The source folder may be in the main checkout when using a worktree. The script matches original names recursively, records hashes, trims silence, caps sections, normalizes levels, fades one-shots, crossfades loops and writes selected clips. The prior 38-file Chrome decode check predates the removal of the boost clip.

## Scope of the selection

This selection is one part of the game audio. It does not represent the separately mastered soundtrack, narration, effects or synthesized cues. The rights review did not change the mix or test listening quality.

## Phase 06 production registry

`audio-registry.ts` combines the selected clips with 74 registered events and 100 assets in the reviewed production registry. The M1 and M2 timelines retain their respective scene and narration offsets. The production directory contains 200 distinct encodes (9,716,545 bytes). The 17 Sonniss files are listed separately above.

```sh
python3 scripts/audio/package-production.py /path/to/phase04/production-asset-manifest.json
```

Prepare ready-to-play buffers with `prepareEvents` or `prepareAssets` during explicit setup. Request the next scene's assets as needed, and use the appropriate scope when preparing and playing them. `playRegisteredEvent` never loads or schedules a delayed replay. The caller can use the existing routed sound when the registered buffer is unavailable. Select an explicit asset for a scene layer, narration, an aircraft loop, or a timed warning variant. Use `startRegisteredLoop` for a prepared loop and its returned handle to update pitch and gain. Cancel the scope on exit. Existing legacy loops and engine state recover on foreground; registered scenes must restart continuous layers from their own playback state. One-shots are never replayed automatically.

Both audio families share one Web Audio graph, a 16-logical-voice limit, and a 64 MiB decoded cache with two in-flight workers. Priority voice admission retains narration and warnings, and their lifetimes control ducking. Unused cache entries can be evicted while active buffers stay pinned. Fetch attempts and queue waits expire. An in-progress browser decode cannot be interrupted, so it keeps its worker and reservation until it settles. The alternate codec is requested only when the preferred format fails.
