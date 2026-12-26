# Dr. Boss cinematic audio coverage

The photo cuts use the Phase 05B timings. Voice markers below are seconds from the start of each photo screenplay. The existing captions use the original dialogue, and each line plays its full Studio-Q recording.

| Mission and scene | Photo window | Narration window | Approved sound cues |
| --- | --- | --- | --- |
| M1 30 · Secret lab | 0–7.0 | 0.20–5.65 | Lab ambience begins and continues through scene 6 |
| M1 31 · Mixing liquids | 7.0–11.0 | 7.20–9.775 | Pour and one glass clink |
| M1 32 · Mixture turns red | 11.0–16.0 | 11.20–14.275 | Rising bubbles and final two-second riser |
| M1 33 · First sip | 16.0–23.0 | 16.20–20.30 | Sip, then ominous drone |
| M1 34 · Falls in pain | 23.0–29.0 | 23.20–26.625 | Lower lab bed, sustained drone, groan, then fall |
| M1 35 · Body grows | 29.0–35.0 | 29.20–31.90 | Transformation cut, accelerating heartbeat, body stretch, and final two-second riser |
| M1 36 · Monster revealed | 35.0–43.9 | 37.40–40.025 | Brief score dip, reveal boom, spoken reveal, then the signature roar |
| M1 37 · Escapes to Dallas | 43.9–50.9 | 44.10–47.85 | Three receding stomps and distant sirens |
| M2 38 · Returns to the lab | 0–6.0 | 0.20–2.80 | Low lab ambience and tired breathing |
| M2 39 · Drinks again | 6.0–11.0 | — | Two plays of the same swallow recording used in the M1 drinking shot |
| M2 40 · Power surge | 11.0–17.0 | 11.20–12.90 | Transformation cut, faster heartbeat, electric surge, and final two-second riser |
| M2 41 · Stronger than ever | 17.0–24.0 | 17.20–19.05 | Lab fades out. Heavy stretch, boom, and deeper reveal roar follow. |
| M2 42 · Returns to Dallas | 24.0–31.0 | 24.20–27.175 | Stronger stomps, rising sirens, and the final two-second roar |

- **44, M2 score.** The current M2 photo sequence uses [Unsolved Investigation by isaiah658](https://opengameart.org/content/unsolved-investigation), the same recording as the M1 opening. The existing `m2-score` files contain the first 31 seconds of the Phase 04 `m1-score.wav` master after pitch-preserving 0.76× tempo adjustment. The M2 gain envelope handles the transition out of the photo sequence.
- **45, narration.** All 13 Phase 05B mono Studio-Q masters play at their approved delivery speed. The same AudioManager ducks music and effects under speech and restores them smoothly. A missing recording keeps its caption and scene timing. It never starts midway through a new line.
- **46, transition.** One approved whoosh at the move into transformation in each screenplay.
- **47, runway handoff.** On the two current missions, the separate 3D continuation reaches the aircraft cut at 24 seconds and ends at 28 seconds. With no terrain-loading pause, the 3.42-second cue runs at total elapsed **74.9–78.32** for M1 and **55.0–58.42** for M2. The engine fades in underneath. The countdown starts afterward at **78.9** or **59.0** seconds. If the available runway window shortens, the cue is bounded by its end. Skip cancels the cue. Reduced-motion mode shows the photo sequence at its full timing and moves directly to the countdown.
- **Shared character.** M1 uses the same roar as gameplay. M2 uses the approved deeper roar and stomps. Both 3D continuations reuse the gameplay roar and footstep recordings. The transformations only occur in the photo stories.

## Performance and lifecycle

There are no new production files or runtime dependencies. Preload requests only one format unless decoding calls for fallback. The M1 audio set uses 30 recordings, including shared runway and continuation cues, for 1,774,085 AAC bytes or 1,480,160 OGG bytes. M2 uses 25 recordings for 1,257,608 AAC bytes or 1,123,162 OGG bytes. Estimated decoded totals at 48 kHz are 41.3 MiB and 28.2 MiB respectively, within the shared 64 MiB cache. The existing two decode workers and 16-voice limit still apply. Audio can add up to 1.5 seconds to initial preparation. The renderer still uses two decoded photo layers.

Photos, captions, zoom, fades, and audio markers use one sampled clock. Pause, ads, backgrounding, and interruptions stop the source nodes and preserve the story position. A usable audio context resumes sustained beds and an already-started line at its elapsed offset. Skip, retry, and exit dispose the active scope. Startup without audio permission continues with timed captions.

## Release verification

Timing and cleanup are covered by the focused tests. Physical iPhone and Android playback and subjective mix audition remain to be verified. The three known baseline fireball regressions remain open before release. M24 volley count and M20 range at boost speed with the private jet and fighter.
