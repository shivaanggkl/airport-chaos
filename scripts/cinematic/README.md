# Dr. Boss Mission 1 image cinematic

The image sequence runs 77.508 seconds. Shots 1 and 2 run for three seconds each, and the remaining shots run for five seconds. The original shots 5, 8 and 9 were removed. Original shots 14 and 15 are one five-second transformation shot. The mix script keeps the original shot numbers for cue references. A 450 ms fade leads into black holds of 1.079 seconds after each of the collapse and combined transformation shots, and three seconds after the original shot 16. The sip is at 36–41 seconds. The shot definitions live in `client/src/m19-origin-story.ts`. The decoded soundtrack supplies the shared clock and is released when the 3D scene begins or on Skip.

## Artwork

The opening follows the supplied storyboard in order, with the original shots 5, 8 and 9 removed. The transformation and escape follow the sip, then the citywide alert.

The active artwork lives in `client/public/media/stories/m19-dr-boss/`.

## Soundtrack

Use the four private approved 48 kHz mono WAVs (`line0.wav`–`line3.wav`). All speech comes from [Google Cloud Text-to-Speech](https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd), stock voice `en-US-Chirp3-HD-Algieba`. Keep these takes and the original masters outside public assets. Do not regenerate speech during builds. The narrator is a different voice.

The spoken words follow the subtitles in [the story](../../client/src/m19-origin-story.ts). Direction, punctuation and emphasis affected the takes only. The first three use speaking rates 1.00, 1.10 and 1.03, the last 0.87. The edit tightens pauses, shapes pitch and tempo, and matches the original levels before the existing mix.

| Original shot | Time in seconds | Delivery |
| --- | --- | --- |
| 4 | 11.90–14.12 | Quiet confidence |
| 10 | 26.16–28.85 | Surprise, then disbelief |
| 11 | 31.18–32.90 | Faster, rising alarm |
| 13 | 42.78–44.55 | Frightened, fading after the breath |

The last take starts with 0.05–0.19 s of `exhausted-breathing.wav`, mono at 22.05 kHz, filtered at 120 Hz and 4.5 kHz, attenuated by 7 dB and faded in/out over 18/40 ms before conversion to 48 kHz.

Run `python3 scripts/cinematic/mix-m1-image-story.py /path/to/takes /path/to/phase04/masters client/public/media/stories/m19-dr-boss/soundtrack.m4a`. The local AAC file contains two mono stems. The AudioManager centers the dialogue/effects and score and routes them through Master, Combat, Music and mute. Neither voice inference nor asset generation runs in the app.

The `lab-swallow.wav` master uses the 1.560–2.130 s excerpt of UnderASpell's recording (Freesound 693250). Convert to 48 kHz mono, apply a 75 Hz high-pass and 8.5 kHz low-pass, attenuate by 4 dB, and use 12 ms and 47 ms edge fades.

The `lab-flask-drop.wav` master joins 0.306–1.033 s and 2.072–2.668 s from giddster's glass drop (Freesound 805561). Resample to 48 kHz mono, trim the two segments, apply a 2 ms fade on each side of the join, and concatenate with no inserted samples. The 1.323 s cue starts 0.48 s into the collapse (current shot 10).

The `blackout-simple-riser.wav` master is a 48 kHz mono copy of Simple Riser by SoundEffectsForAll (Freesound 840719). Play 0.081–3.060 s after the collapse dialogue at 44.55 s. The cue ends at 47.529 s, at the cut from the first black hold to the transformation. Repeat the same cut starting at 51.079 s during the transformation. It ends at 54.058 s as the monster reveal begins. The full recording starts around 58.916 s near the end of the reveal and ends at 62.508 s when the third black hold cuts to the monster leaving the lab.

The full monster reveal starts its roar on the cut at 54.058 s. It skips the first 0.22 s of the roar master and uses pitch-preserving stretch, EQ and compression to carry the roar through the five-second shot.

Keep the [credits](../../client/public/media/stories/m19-dr-boss/credits.txt) with the soundtrack. Verify the content revision and full mix hash in [the story test](../../server/src/m19-origin-story.test.mjs) after any approved remaster.

## Audio to-dos

- [x] Add the approved flask-on-floor sound to the collapse (current shot 10).
- [x] Carry the approved riser from the collapse and transformation through their black holds.
