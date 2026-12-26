# Phase 07 gameplay audio coverage

Phase 07 uses the approved production manifest. The IDs below refer to that manifest. The existing AudioManager chooses the packaged AAC or OGG file and uses the established fallback when a prepared recording is unavailable.

| ID | Event | Playback trigger |
| --- | --- | --- |
| 01 | Player fire | Uses the same preloaded cue on local projectile emission in all modes, including Free Fly and training. |
| 02 | Aircraft or target hit | Confirmed contact from the local shot, including Giant and shooting targets. Rotates three impacts. |
| 03 | Player damage | Confirmed damage on contact, or on the existing delayed hit presentation |
| 04 | Enemy or target destroyed | Confirmed enemy destruction, target break, or Giant crash impact |
| 05 | Target lock | Plays unfa’s UI Confirm once when the confirmed target locks. [CC0 source](https://freesound.org/people/unfa/sounds/584184/) |
| 06 | Incoming attack | Existing lock, incoming fire, Giant warning, or territory danger. Shared three-second minimum interval and ducking. |
| 07 | Aircraft engine | Bluejay, Nightowl, Mammoth, or Firehawk loop. Speed, throttle, and boost drive the ramps. |
| 08 | Boost | Accepted activation edge |
| 09 | Player crash or destruction | Confirmed destruction or accepted local crash, once per aircraft life |
| 10 | Monster fireball launch | Confirmed release from the server, spatialized from the launch point |
| 11 | Monster fireball explosion | Confirmed terrain/obstacle impact or accepted damage to the aircraft |
| 12 | Bullet hits monster | Confirmed contact at the impact point. Rotates three impacts. |
| 13 | Monster roar | Existing live monster roar event |
| 14 | Monster footstep or running | Existing foot contacts. Rotates three steps with stronger, faster steps when running or charging. |
| 15 | Monster defeated | Confirmed defeat at the start of the defeat presentation |
| 16 | Mission clear | Confirmed Journey, training, Air Assault, Sky Duel, or city mission result. Dallas finale takes precedence. |
| 17 | Mission defeat | Confirmed failure presentation |
| 18A | Countdown tick | Visible 3, 2, and 1 in Journey, Sky Duel, and Air Assault |
| 18B | Countdown GO | Existing GO marker when displayed |
| 19A | Territory captured | Confirmed local ownership gain, unless the same update clears the mission |
| 19B | Territory stolen | Confirmed loss of local ownership |
| 19C | Capture progress | Confirmed 25%, 50%, or 75% milestone. A batched update plays only its highest newly crossed marker. |
| 19D | Hold completed | Confirmed defense threshold if play continues. Competitive holds currently clear the mission, so victory takes precedence. |
| 20A | Ring passed | Local accepted practice checkpoints or confirmed Journey crossings. Pitch increase is bounded. |
| 20B | Objective completed | Confirmed Airport Hop intermediate leg, Giant core exposure, challenge completion, or scored perfect landing |
| 20C | Final time | Existing active timer at 10 seconds and 5 through 1, once per marker |
| 21A | Sky Duel match found | Confirmed matchmaking, once per match, excluding reconnect hydration |
| 21B | Sky Duel round scored | Confirmed local nonfinal point |
| 21C | Sky Duel respawn | Same-match active spawn confirmation |
| 22A | Takeoff | Passenger Jet Liftoff by PostProdDog plays at runway wheel release. |
| 22B | Normal touchdown | Accepted normal landing |
| 22C | Hard touchdown | Accepted rough landing |
| 22D | Stall warning | Inactive. Flight has stall physics, but no existing stall-warning state. |
| 23A | Coin picked up | Confirmed coin-trail collection. Pitch increases within a fixed range. |
| 23B | Health picked up | Confirmed health gain from a heart |
| 23C | Repair picked up | Confirmed health gain from a repair source |
| 24A | Credits | Reconciled flight credit receipt or start of a verified hub wallet count-up. Reward claims own their cue. |
| 24B | Reward claimed | Verified daily, rewarded-ad, or weekly claim |
| 24C | Achievement unlocked | Confirmed pilot level or Dallas unlock |
| 25 | Dallas finale | Confirmed final Dallas victory presentation, including the result fallback |
| 26A | Button tap | Enabled standard control activation |
| 26B | Back | Back or close controls and the existing keyboard navigation event |
| 26C | Selection | Mode, city, time, mission, aircraft preview, or designated selection control |
| 26D | Swipe | Actual swipe-driven mode, city, or time card change |
| 26E | Error | Existing surfaced operation rejection |
| 27A | Aircraft unlocked | Confirmed aircraft unlock plays Level Up Synth by Qvantor, shared with 27B |
| 27B | Aircraft upgraded | Level Up Synth by Qvantor. Inactive until an aircraft upgrade flow exists. |
| 27C | Purchase successful | Verified non-unlock purchase through the store, cosmetic, or Sky Token flows |
| 27D | Aircraft equipped | Confirmed equipment change plays Energy Weapon Reload by Qvantor with the first 0.606 s removed |
| 28A | Portal travel | The approved cloud transition starts the full Velvet Wind Transition by Zeno Sounds once, with existing portal ambience |
| 28B | Friend notification | Inactive. Friends has no notification flow. |
| 28C | Sign-in successful | Confirmed native account response or verified OAuth return |
| 28D | Sign-in failed | Confirmed provider completion rejection or failure callback |
| 29A | Airport Hub music | Streams Outside The Box, Benjamin, and Epidemic in order, with three seconds of silence between tracks. |
| 29B | Gameplay music | All gameplay modes continue the #29A playlist on the same stream. Dedicated story scores take priority during their scenes. |
| 29C | Flight atmosphere | In-flight airflow, scaled by speed |
| 29D | App opening | First permitted audio unlock per session, with a short deadline to keep it tied to opening |

Approved cues replace the corresponding gunshot synthesis, impact and destruction recordings, engine oscillator, cockpit wind, synthesized menu music, generic checkpoint/reward sounds, and interaction cues in normal playback. Prepared legacy recordings and synthesis remain as recovery paths. Weather, outdoor ambience, and existing cinematic cues outside these mappings keep their established behavior. Screenplay timings, narration, and cinematic scores are reserved for Phase 08.

The first 29 categories cover 57 registered events and 69 distinct recordings. The AAC and OGG files for these categories total 8,808,751 bytes, including the three inactive recordings. All 224 Phase 06 production files still total 13,627,775 bytes. Playback uses the same 16-voice cap and 64 MiB decoded cache.
