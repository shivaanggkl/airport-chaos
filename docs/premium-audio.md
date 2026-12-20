# Selected Sonniss 2026 audio

The web and Capacitor packages include 37 selected AAC mono clips (48 kHz, 80 kbps) totaling **670,415 bytes**. No raw WAV collection ships. [The clip ledger](../client/src/audio-clips.ts) records each original filename, WAV SHA-256, duration and exported size. The earlier count included `boost.m4a`, removed in `1495a576`.

## Release rights

The 37 sources each matched a single entry in the 2026 Part 9 workbook and the [selection file](../scripts/audio/sonniss-selection.json). Keep the original workbook, WAVs and bundle PDF (SHA-256 prefix `8a26e0113e8b00a4`) private. The PDF reflects the [earlier terms](https://sonniss.com/gdc-bundle-license/previous-versions/). The [published agreement](https://sonniss.com/gdc-bundle-license/) selects the version on the download date over the bundled copy. Local acquisition evidence dates to November 14, 2026, supporting v2.0 effective August 27. If an earlier download is documented, use that date's terms.

**A · All 37 for game synchronization.** The downloader may modify and synchronize effects in commercial games and apps they work on, with no mandatory credit or additional fee. The finished game may be published normally. Team use on that project is covered. See rights b–d, restriction c and the [bundle FAQ](https://sonniss.com/gameaudiogdc/). Do not supply sounds for reuse, include them in a public source kit or train AI on them. Keep the [owner record](asset-licensing.md#owner-record) if the downloader acted personally.

**Current web delivery.** A browser requesting an individual AAC file for a game event is consistent with normal game delivery. The agreement specifies no mandatory encryption, URL structure or audio format. The relevant question is whether a file is incorporated in the game or supplied as a sound in its own right. No source-specific prohibition was found. The following is a static trace at `a642e031`, not an assertion that every cue was heard.

| Route | Keys under `/audio/sonniss-2026/` (append `.m4a`) | Bytes |
| --- | --- | ---: |
| A · Current trigger, loop or fallback | `activation`, `attack`, `checkpoint`, `click`, `confirm`, `heavyHit`, `incoming`, `lake`, `lock`, `minorError`, `outdoor`, `portalEntry`, `portalHum`, `select`, `thunder`, `victory`, `wind` | 413,513 |
| D if retained · Another file wins in the [registry](../client/src/audio-registry.ts) | `back`, `error`, `purchase`, `reward`, `swipe` | 38,144 |
| D if retained · [Preload](../client/src/audio-manager.ts) found without playback | `toggle`, `credits`, `count`, `hit`, `damage`, `explosion`, `debris`, `crash`, `roar`, `portalExit` | 117,303 |
| D if retained · Legacy hooks without an established current mission trigger | `growl`, `cut`, `transit`, `giantExplosion`, `heavyExplosion` | 101,455 |

The [cache](../client/src/audio-buffer-cache.ts) resolves keys after production overrides. A cooldown comparison for `hit` does not play that file. The [active mission wiring](../client/src/main.ts) gates older warning and destruction cues. The [pursuit](../server/src/pursuit-warlord.ts) and [final battle](../server/src/final-warlord.ts) use fireballs. The [Ashen model](../client/src/ashen-warlord-model.ts) declares a landing callback without an identified invocation.

**D is conditional.** No violation established. For the 20 uncertain exports, document an actual incorporation path or, with approval, omit verified-unused exports and their preloads from release builds. Keep active production replacements and private originals. If all 20 are unused, this avoids 256,902 bytes at $0 license cost. Only if retaining unused downloads, clarify whether the finished-project exception covers those files. Supplying a sound library would require prior written permission.

**Optional packaging.** After that decision, the 17 traced files could be embedded byte-for-byte in two internal resources loaded with the existing UI and gameplay phases (31,108 and 382,405 bytes of AAC plus index). Slice by offset for the same decoder. This avoids transcoding and preserves quality. Measure cold start, cache behavior and first-use latency before adopting it. A pack, renamed path or app bundle does not expand the grant. No repackaging or performance test was performed.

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

`audio-registry.ts` combines the selected clips with 74 registered events and 100 assets in the reviewed production registry. The M1 and M2 timelines retain their respective scene and narration offsets. The production directory contains 200 distinct encodes (9,716,545 bytes). The 37 Sonniss files are listed separately above.

```sh
python3 scripts/audio/package-production.py /path/to/phase04/production-asset-manifest.json
```

Prepare ready-to-play buffers with `prepareEvents` or `prepareAssets` during explicit setup. Request the next scene's assets as needed, and use the appropriate scope when preparing and playing them. `playRegisteredEvent` never loads or schedules a delayed replay. The caller can use the existing routed sound when the registered buffer is unavailable. Select an explicit asset for a scene layer, narration, an aircraft loop, or a timed warning variant. Use `startRegisteredLoop` for a prepared loop and its returned handle to update pitch and gain. Cancel the scope on exit. Existing legacy loops and engine state recover on foreground; registered scenes must restart continuous layers from their own playback state. One-shots are never replayed automatically.

Both audio families share one Web Audio graph, a 16-logical-voice limit, and a 64 MiB decoded cache with two in-flight workers. Priority voice admission retains narration and warnings, and their lifetimes control ducking. Unused cache entries can be evicted while active buffers stay pinned. Fetch attempts and queue waits expire. An in-progress browser decode cannot be interrupted, so it keeps its worker and reservation until it settles. The alternate codec is requested only when the preferred format fails.
