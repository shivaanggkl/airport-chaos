# Dr. Boss Mission 1 image cinematic

The image sequence runs 77.508 seconds. Shots 1 and 2 run for three seconds each, and the remaining shots run for five seconds. The original shots 5, 8 and 9 were removed. Original shots 14 and 15 are one five-second transformation shot. The mix script keeps the original shot numbers for cue references. A 450 ms fade leads into black holds of 1.079 seconds after each of the collapse and combined transformation shots, and three seconds after the original shot 16. The sip is at 36–41 seconds. The shot definitions live in `client/src/m19-origin-story.ts`. The decoded soundtrack supplies the shared clock and is released when the 3D scene begins or on Skip.

## Artwork

The opening follows the supplied storyboard in order, with the original shots 5, 8 and 9 removed. The transformation and escape follow the sip, then the citywide alert.

The active artwork lives in `client/public/media/stories/m19-dr-boss/`.

## Soundtrack

Render the four lines from original shots 4, 10, 11 and 13 in order into mono `line0.wav` through `line3.wav`. Use Piper 1.8.0 with `en_US-libritts_r-medium`, speaker index 899 (LibriTTS-R reader 2816), and zero sentence silence. The model hash is `10bb85e071d616fcf4071f369f1799d0491492ab3c5d552ec19fb548fac13195`.

- For shot 4, render “If I got this right,” at length scale 1.06 and “it'll turn green.” at 1.04, both at noise scale 0.6. Apply `volume=-1.4dB,apad=pad_dur=0.23` to the first clause and `asetrate=22760,aresample=22050,atempo=0.969,volume=0.6dB` to the second. Concatenate the two clauses as `line0.wav`.
- Original shot 10 uses “What is happening?!” at length/noise scales 1.04/0.66 and “This is not what I expected.” at 1.06/0.57. Apply `asetrate=22900,aresample=22050,apad=pad_dur=0.24` to the first take and `asetrate=21750,aresample=22050,volume=-2.1dB` to the second before joining.
- Original shot 11 uses “Where's all that energy… coming from?” at length/noise scales 1.04/0.61, with `atempo=1.13` to fit the existing cue.
- For shot 13, render “What's happening…” at length/noise scales 1.21/0.66 and “to me?” at 1.35/0.61. Apply `asetrate=20100,aresample=22050,apad=pad_dur=0.12,volume=-1.2dB` to the first phrase and `asetrate=18600,aresample=22050,volume=-2dB` to the second. Precede them with 0.05–0.19 s of `exhausted-breathing.wav`, downmixed to mono at 22.05 kHz, filtered at 120 Hz and 4.5 kHz, attenuated by 7 dB, and faded in/out over 18/40 ms. Concatenate the breath and both phrases as `line3.wav`.

Run `python3 scripts/cinematic/mix-m1-image-story.py /path/to/takes /path/to/phase04/masters client/public/media/stories/m19-dr-boss/soundtrack.m4a`. The local AAC file contains two mono stems. The AudioManager centers the dialogue/effects and score and routes them through Master, Combat, Music and mute. Neither voice inference nor asset generation runs in the app.

The `lab-swallow.wav` master uses the 1.560–2.130 s excerpt of UnderASpell's recording (Freesound 693250). Convert to 48 kHz mono, apply a 75 Hz high-pass and 8.5 kHz low-pass, attenuate by 4 dB, and use 12 ms and 47 ms edge fades.

The `lab-flask-drop.wav` master joins 0.306–1.033 s and 2.072–2.668 s from giddster's glass drop (Freesound 805561). Resample to 48 kHz mono, trim the two segments, apply a 2 ms fade on each side of the join, and concatenate with no inserted samples. The 1.323 s cue starts 0.48 s into the collapse (current shot 10).

The `blackout-simple-riser.wav` master is a 48 kHz mono copy of Simple Riser by SoundEffectsForAll (Freesound 840719). Play 0.081–3.060 s after the collapse dialogue at 44.55 s. The cue ends at 47.529 s, at the cut from the first black hold to the transformation. Repeat the same cut starting at 51.079 s during the transformation. It ends at 54.058 s as the monster reveal begins. The full recording starts around 58.916 s near the end of the reveal and ends at 62.508 s when the third black hold cuts to the monster leaving the lab.

The full monster reveal starts its roar on the cut at 54.058 s. It skips the first 0.22 s of the roar master and uses pitch-preserving stretch, EQ and compression to carry the roar through the five-second shot.

The source records accompany the compressed soundtrack. [Piper model card](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/libritts_r/medium/MODEL_CARD) · [LibriTTS-R](https://www.openslr.org/141/)

## Audio to-dos

- [x] Add the approved flask-on-floor sound to the collapse (current shot 10).
- [x] Carry the approved riser from the collapse and transformation through their black holds.
