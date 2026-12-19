# Airport Chaos asset release review

Airport Chaos is operated by **Ecleva LLC**. The verified registered DBA is **Vaden Consultancy**. Vaden Software is the public brand.

Initial QA review `46ea1810`. Source follow-up on `307c8dbb`. Scope includes files copied to web and Capacitor by Vite, even when no longer played or selectable. Settings → Help → More Support links to [credits](../client/public/assets/ASSET-LICENSES.txt), [software notices](../client/public/assets/SOFTWARE-NOTICES.txt) and [map sources](../client/public/osm-data-license.txt). Keep those files in all distributions.

**Commercial clearance remains open.** For each unresolved source, keep the original, creator or vendor, grant or assignment, date, input rights, commercial web and mobile distribution rights, modification terms and hash in the private release record. A matched hash verifies identity only.

## Highest priority evidence

[Monster Pursuit and Final Monster Battle](../shared/journey-categories.mjs) both use Ashen Warlord, the only monster model shipped under `assets/models/monsters/`. The export date does not establish the generation date. The two Tripo billing records were checked privately. No further receipt download is needed.

| Asset | Evidence and required action |
| --- | --- |
| `monsters/ashen-warlord.glb` | [Active model](../shared/ashen-warlord-model.mjs), added in `48604e27`. Tripo Studio download `ashen-warlord-m19.glb` (2026-11-05 UTC) and shipped GLB match [both manifest hashes](../assets/ashen-warlord/source-manifest.json). The dated Tripo export path and embedded mesh ID agree. The owner confirmed the ChatGPT reference artwork and Tripo generation. The original, production geometry and Professional subscription evidence were matched. Retain the applicable creation-time grant covering the model, rig, clips and distribution in game files. [Paid-use guidance](https://www.tripo3d.ai/help/privacy-policy/how-to-use-tripo-models-commercially) supports commercial use, but the [November 13 terms](https://www.tripo3d.ai/terms) postdate export. Written Tripo support confirmation is optional if the grant is otherwise established. |
| Dr. Boss dialogue | [Story credits](../client/public/media/stories/m19-dr-boss/credits.txt) and [the mix record](../scripts/cinematic/README.md) identify Piper 1.8.0, `en_US-libritts_r-medium` (model SHA-256 in record), speaker 899, reader 2816, four edited lines (`line0.wav`–`line3.wav`, original shots 4, 10, 11 and 13 in `stories/m19-dr-boss/soundtrack.m4a`). The [model card](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/libritts_r/medium/MODEL_CARD) identifies the [LibriTTS-R](https://www.openslr.org/141/) dataset license as CC BY 4.0. Obtain the model’s applicable commercial output terms and document the basis for use of the synthetic voice, including any required reader permission. |
| `audio/sonniss-2026` | All 37 selected WAV hashes and exported clip sizes match [the clip ledger](../client/src/audio-clips.ts). The local 2026 PDF and [Sonniss terms](https://sonniss.com/gdc-bundle-license/) allow commercial synchronization without mandatory credit. Establish the licensee and confirm that serving these separately addressable AAC files and packaging them in apps satisfies the restriction on supplying individual sounds. |

## Archived monster assets

[Release packaging](../client/vite.config.ts) excludes both files from the web build and the Capacitor copies for iOS and Android. Keep the originals for development and regression tests. Resolve the evidence below before any future distribution.

| Archived asset | Evidence and conditions for reuse |
| --- | --- |
| `monsters/monster-arrival.glb` | Archived fixture, added in `2017d812`. Image to 3D AI download `a4c78db7d5f4a897c02e2626b8af14ea.glb` (2026-10-13 UTC) matches [supplied-source.glb](../assets/monster-arrival/supplied-source.glb) byte for byte (SHA-256 `9bec56b758a9ee360a72060221c012a0d02750f933b0913cf170608d97f34564`). The archived model has SHA-256 `6be14f18897d5be500fa059af85d6f6ad4f3a298853467ce8c297d1eb17aad2f`. [Preparation](../scripts/prepare-monster-arrival.py) reuses nine Blender actions. Original generation date unknown. Obtain the job, input art and mesh rights, action authorship and plan evidence. [Section 9](https://image-to-3d.ai/terms-of-service/) defers to [plan terms](https://image-to-3d.ai/pricing/). Verify the creation-date terms and either document paid commercial rights or supply the required CC BY 4.0 credit and edit notice for a qualifying free export. |
| `monsters/armored-apex.glb` | [Project generator](../scripts/build-armored-apex.py). Archived GLB SHA-256 `4ccf1c6060e33d6adb360476cd45abba49da9cbc6fe4630a17b1d832bfcde66b`. Armored Apex reference sheets `01_APPROVED_MASTER_FullBody.png` (`c991d38014678ba4`) and `02_Turnaround_Details_Actions_Overview.png` (`98ee049211973e20`) carry OpenAI metadata dated November 4, 2026. Confirm input rights and derivation of sheets 03–09. |

## Art covered by the release review

The owner confirmed creation of original artwork through ChatGPT. Keep one covering project record for those originals. Resolve exceptions for supplied inputs, third-party marks or assets outside that scope. For in-game captures, verify underlying artwork, advertiser marks, map credits and absence of private player information. For generated or supplied art, retain the original inputs and applicable tool terms. Paths use `client/public/media/` unless marked. Ranges include every number.

| Folder | Files to confirm |
| --- | --- |
| `../brand` | airport-chaos-logo-transparent.avif, airport-chaos-logo.avif, airport-chaos-logo.png |
| advertise | dfw-terminal.jpg, firehawk-airport.jpg, firehawk-blimp.jpg, firehawk-highway.jpg, firehawk-rooftop.jpg, hub-current.jpg, hub.jpg, love-field.jpg |
| cities | california-coming-soon.svg, new-york-coming-soon.svg |
| city-journey | brick-shore-card.jpg, dallas.jpg, day-card.png, day.jpg, dusk-card.png, dusk.jpg, evening-card.png, evening.png, hangar.jpg, palm-cliff-card.jpg, sky-plains-card.jpg, tall-harbor-card.jpg |
| hub | advertise.avif, aircraft.png, credits.avif, dallas-sunset.avif, free-fly-card.webp, friends.avif, mission-medal.png, missions-card.webp, rewards.png, sky-token-pack-1200.jpg, sky-token-pack-2400.jpg, sky-token-pack-500.jpg, sky-tokens.avif, store.png, watch-ad.jpg, watch-and-earn.jpg |
| hud, menu, missions | altitude.png, health.png, speed.png, airport-runway.jpg, credit-coin.webp |
| multiplayer | air-assault-card.jpg, city-control-card.png, fleet-war-card.png, sky-duel-card.webp, squad-battle-card.png |
| rank-helmets | ace-v2.avif, aviator-v2.avif, elite-v2.avif, legend-v2.avif, pathfinder-v2.avif, rookie-v2.avif, sky_commander-v2.avif |
| store-aircraft | cargo.avif, fighter.avif, firehawk-inferno.avif, mammoth-arctic-rescue.avif, mammoth-desert-sand.avif, mammoth-sand.avif, privateJet.avif, trainer.avif |
| stories/m19-dr-boss | 1–8.jpg, citywide-alert.jpg, storyboard-01–03.jpg, storyboard-10–11.jpg and underlying supplied storyboard views |
| stories/m2-dr-boss-return | 1–5.jpg |
| `client/src/help-assets` | garage.avif, map.avif, runway.avif |
| Native | iOS AppIcon-512@2x.png and all three splash-2732x2732 PNGs. Android splash.png in all 11 variants, ic_launcher, ic_launcher_round, ic_launcher_foreground and adaptive background artwork in all densities and XML forms. |

No bundled font binaries or hosted font imports found. Verify rights for any lettering embedded in images and the origin of inline SVGs. Check the sign-in marks in `client/src/pilot-menu.ts` against [Google](https://developers.google.com/identity/branding-guidelines) and [Apple](https://developer.apple.com/design/human-interface-guidelines/sign-in-with-apple) rules. [Vite](../client/vite.config.ts) excludes 20 media files including both launch movies and three additional Firehawk paint files. Review those separately before reuse.

### Artwork evidence located

Identifiers below are SHA-256 prefixes for matching private originals. Download origin, embedded metadata and image similarity identify leads only. Document creator and input rights, applicable tool terms and the release grant for each set.

- **Cards and coin.** The shipped Missions, Free Fly, Sky Duel and credit coin WebPs match ChatGPT downloads `missions-1246x922.webp` (`70e468abf210bdfa`), `free-fly-1246x922.webp` (`4d63861c8958e560`), `sky-duel-1246x922.webp` (`c4e6a6b59cc94ed7`) and `airport_chaos_m12_credit_coin.webp` (`58f2b5011fe3ef49`) byte for byte. Obtain the creation records or covering license for the designs and any incorporated assets.
- **City cards.** Palm Cliff and Tall Harbor closely match generated PNGs `499d0127d2d992be` and `fad4c8e242b5be08` (RGB correlation above 0.999 at 48 × 48, OpenAI metadata dated December 13, 2026). Confirm inputs and original jobs. For Sky Plains and Brick Shore, recover the actual replacement images supplied in `afca45dd`. The same-named local PNGs do not establish their origin.
- **Aircraft.** Bluejay `03-target-aircraft-design.jpeg`, Firehawk `03-target-falcon-v16.jpeg` and Nightowl `target-aeroliner-320.jpg` in the reference packs need creator or grant records covering any incorporated designs.
- **Cinematics.** The [M1 credit](../client/public/media/stories/m19-dr-boss/credits.txt) names Airport Chaos and twelve supplied views. The [edit record](../scripts/cinematic/README.md) documents cuts and the transformation composite. Link those views, the remaining M1 images and all five M2 frames to original artwork and assignments or generation records. Keep source permissions for any incorporated characters or likenesses.

## Evidence retained

- **Project geometry.** [Aircraft generators and paints](../client/scripts/) cover trainer, cargo, private-jet and fighter. [Giant Transport](../scripts/prepare-giant-transport.py) has three detail levels. Retain project contributor assignments and clear the aircraft reference art. Terminal, tower, hangar, five skyscrapers, color maps and tree are recorded as Kenney City Kit Commercial 2.1, Industrial 2.0 and [Nature Kit 2.1](https://kenney.nl/assets/nature-kit). Retain the original kit licenses, particularly both City Kit versions documented only in the project credits.
- **Audio.** All 200 shipped encodes match [the production registry](../client/src/production-audio-data.json). Private Phase 04 and upgrade mastering manifests matched both formats for 63 effects or music cues from 46 verified CC0 source hashes, 13 narration cues, 17 upgraded CC0 effects and the two-layer monster hit below. The Hub playlist matches the final production manifest and all three kontraamusic originals. [CC0](https://creativecommons.org/publicdomain/zero/1.0/) allows commercial reuse without a credit requirement. Keep the acquisition, source evidence and mastering manifests privately.
- **Voice and UI.** Phase 05B `narrator-source.json` matches the license evidence index, 13 original Google Cloud en-US-Studio-Q WAVs, 13 edited masters and both shipped formats of narration 30–42 by SHA-256. [Google permits media use subject to its terms](https://cloud.google.com/text-to-speech/docs/basics). Retain the applicable account terms and licensee record. The separate M1 soundtrack matches the revision in `m19-origin-story.ts`. Its credits also name the bottle drop and riser. [Card select](../scripts/audio/prepare-card-select.py) is synthesized locally.
- **World data.** Sky Plains and Brick Shore credit OpenStreetMap and offer downloadable derived datasets. Keep [game attribution](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines#Computer_games_and_simulations) and [ODbL §§4.3–4.7](https://opendatacommons.org/licenses/odbl/1-0/) access and share-alike terms distinct from proprietary game content. Recover missing provider and snapshot dates for each extract if possible. Confirm unrestricted download paths on the release host and in native Help. Sky Plains terrain comes from [USGS 3DEP](https://www.usgs.gov/3d-elevation-program/), documented as public domain.

### Additional audio edits

Each original below is linked by decoded waveform alignment to its documented edit. For standalone cues both delivered file hashes match the [registry](../client/src/production-audio-data.json) under the listed key. The retired Phase 04 menu and M2 tracks are absent. Keep the portal author, URL, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and change notice on every platform.

| Original and license | Original SHA-256 | Release evidence |
| --- | --- | --- |
| [Qvantor, Energy Weapon Reload](https://freesound.org/people/Qvantor/sounds/881269/), CC0 | `871686bf71df19dd59e82fbf603467d65eb2c1c9525b4510e96823c36673fc3f` | [aircraft-equipped](phase07-audio-coverage.md), 0.606 s offset |
| [PostProdDog, Passenger jet liftoff](https://freesound.org/people/PostProdDog/sounds/536510/), CC0 | `eb3f6e82c3e63e8d88a885f97930293503c6e230bb7211a5a2e1c1de8217c4cb` | `aircraft-jet-liftoff`, 2.75 s excerpt at 9.4 s |
| [Zeno Sounds, Velvet Wind Transition](https://freesound.org/people/zenosounds/sounds/877678/), CC BY 4.0 | `3633f4dbef63760e65222ea2caf64a1c95e4e833ccb6ce8ae62a246a91452444` | `portal-velvet-wind`, full recording at lower gain |
| [UnderASpell, Swallowing Liquid 3](https://freesound.org/people/UnderASpell/sounds/693250/), CC0 | `17ec88c900c12606085e0d062c7dca0f3cfd24f133e4f08536c8b10d18847999` | 1.56 s offset to lab swallow master. [M1 dialogue stem](../scripts/cinematic/mix-m1-image-story.py) at 36.63 s and 38.04 s (0.92×), soundtrack SHA-256 `c0f12bfe711a4ce0c855d9f482aa10b1573b5f47efb9b1732a12b24a0b5954a4` |
| [isaiah658, Unsolved Investigation](https://opengameart.org/content/unsolved-investigation), CC0 per acquisition record | `47c7db1ed04ba0e4ea62d2543aca3f961694bc0feca1b79126bef3f691371042` | [m2-score](phase08-cinematic-audio.md), first 31 s of M1 master at 0.76× tempo. Correlation above 0.999 in both formats |

### Monster hit verified in QA

Both Freesound listings for qubodup’s Meat Slime Hit show CC0 on the sound itself. The November 28, 2026 downloads match the artist, titles and source hosts. The credited upstream sounds [127449](https://freesound.org/people/qubodup/sounds/127449/), [211605](https://freesound.org/people/qubodup/sounds/211605/) and [211621](https://freesound.org/people/qubodup/sounds/211621/) also show CC0.

| Source or delivery file | SHA-256 |
| --- | --- |
| [Layer 1](https://freesound.org/people/qubodup/sounds/877025/) FLAC | `107cb5224c2ee3948c17fed252b3fcf51d04a4a971bafc383c3955ec63f1bb4a` |
| [Layer 3](https://freesound.org/people/qubodup/sounds/877027/) FLAC | `c9c1f8ad2da55d81d1de3fc2e6ac2724770b78247d70626326f7882998d83297` |
| `AC_12_Monster_Hit_Combined.wav` and entry 12 master | `1d7b5cd0f6a200930a123bd9542f714597986d071db417a5b57ed6f21cfb6fd3` |
| `audio/production/monster-impact-combined.m4a` | `f60a12e8903d861c19a59f418e0d85441a2e95d9b27e72b1d394476168092e6b` |
| `audio/production/monster-impact-combined.ogg` | `1112c8e54b9222adeb47bfc33bd1b58c049c3670ea3a7a122522dafa26905e0f` |

The owner confirmed Layer 1 at 100% and Layer 3 at 40%. An independent reconstruction from the original 48 kHz FLACs at those levels matched 18,336 of 18,384 WAV samples exactly. The other 48 differed by one 24-bit step. The reconstruction used inferred second-order Butterworth filters at 35 Hz high-pass and 8,500 Hz low-pass, a 24-sample linear fade-in, a 432-sample half-cosine fade-out and gain 0.64856072 before rounding down. The private upgrade mastering manifest independently confirms the WAV was encoded directly and both shipped files match entry 12 byte for byte.

## Software distribution

The npm lock contains 77 non-development third-party entries, all declaring MIT, Apache-2.0, ISC, 0BSD or BSD-2/3-Clause. Preserve upstream notices when redistributing server software. Client notices include three.js and its embedded [Earcut 3.0.1](https://github.com/mapbox/earcut/blob/v3.0.1/LICENSE), Capacitor, plugins, tslib and Vite runtime helpers. Retain copyright and permission text for [MIT](https://opensource.org/license/mit) code.

All 19 [Swift pins](../ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved) matched local source revisions. The notice includes their package licenses. **Before mobile release**, compare the actual archives and transitive dependencies to these notices. Verify [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) NOTICE files and bundled third-party licenses. Confirm binary SDK terms independently of wrapper licenses, particularly Google Mobile Ads, UMP, Google Sign-In, Firebase Messaging and measurement binaries. Check [Android declarations](../native-auth/android/build.gradle) and [the shell](../android/app/build.gradle) for Google ID, Play Billing, ads, UMP, Firebase, AndroidX core, splash, activity, appcompat, fragment, coordinator, WebKit, credentials and Play Services Auth, plus Cordova. No final signed archive or Android transitive license inventory was verified.
