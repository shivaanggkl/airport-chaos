# Dr. Boss Mission 1 image cinematic

All 19 shots run for five seconds. The final shot shows Dallas activating its citywide alert. After shot 16, a 450 ms fade leads into a three-second black hold. The sip is at 55–60 seconds. The shot definitions live in `client/src/m19-origin-story.ts`. Each shot sets a duration, starting and ending frame, localized effects and any subtitle window. The image sequence retains two active artwork layers. The decoded soundtrack supplies the shared clock and is released when the 3D scene begins or on Skip.

## Artwork

The opening uses the 12 supplied storyboard views in order. The lab exterior, seated workbench view, formula-book view and three reactions use the supplied clean stills. Gameplay captures 4–8 and 12 use the original lab, reaction and sip artwork with the matching camera crops. The six transformation and escape shots follow the sip, then the citywide alert.

The active artwork lives in `client/public/media/stories/m19-dr-boss/`.

## Soundtrack

Render the four lines from shots 4, 8, 9 and 13 in order into mono `line0.wav` through `line3.wav`. The production character voice uses Piper 1.8.0, `en_US-libritts_r-medium`, speaker index 899 (LibriTTS-R reader 2816, listed as male in the corpus metadata), with length scales 1.09, 1.13, 1.12 and 1.08, with .14 seconds of sentence silence before trimming. The last take uses “Ah!” for the spoken scream. The model hash is `10bb85e071d616fcf4071f369f1799d0491492ab3c5d552ec19fb548fac13195`.

Run `python3 scripts/cinematic/mix-m1-image-story.py /path/to/takes /path/to/phase04/masters client/public/media/stories/m19-dr-boss/soundtrack.m4a`. The local AAC file contains two mono stems. The AudioManager centers the dialogue/effects and score and routes them through Master, Combat, Music and mute. Neither voice inference nor asset generation runs in the app.

The source records accompany the compressed soundtrack. [Piper model card](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/libritts_r/medium/MODEL_CARD) · [LibriTTS-R](https://www.openslr.org/141/)
