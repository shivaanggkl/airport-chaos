# Airport Chaos asset release review

Airport Chaos is operated by **Ecleva LLC**. The verified registered DBA is **Vaden Consultancy**. Vaden Software is the public brand.

Initial QA review `46ea1810`. Source follow-up on `307c8dbb`. Scope includes files copied to web and Capacitor by Vite, even when no longer played or selectable. Settings → Help → More Support links to [credits](../client/public/assets/ASSET-LICENSES.txt), [software notices](../client/public/assets/SOFTWARE-NOTICES.txt) and [map sources](../client/public/osm-data-license.txt). Keep those files in all distributions.

**Commercial web review · December 20, 2026.** Original review at QA `a642e031`, recorded in `b1d5e13a`. This update covers the revised web and Capacitor assets, including a free launch. Keep receipts, generation records and source evidence private. A hash establishes identity. Permission comes from the relevant grant and the rights to the inputs.

**A** commercial permission established · **B** permitted with attribution or notice obligations · **C** specific owner confirmation · **D** provider clarification if retaining the indicated use · **E** replacement recommended · **F** documentation improvement only. A gap in evidence does not establish infringement.

## Highest priority evidence

The release uses the Google Cloud character mix, the [17 integrated sound effects](premium-audio.md#release-rights) and [provider-supplied sign-in artwork](#provider-marks). Keep the notices, the [owner record](#owner-record) and map attribution with this review. Recheck changed inputs before publishing a different asset set.

### Ashen Warlord — A

[Both active monster missions](../shared/journey-categories.mjs) use `assets/models/monsters/ashen-warlord.glb` (`48604e27`). The [manifest](../assets/ashen-warlord/source-manifest.json) identifies the Studio export and shipped file. Their 21,545 unique vertices match. On November 5 UTC the Professional billing evidence precedes the matching ChatGPT input (02:44), high-resolution intermediate (02:47, 1,938,086 faces) and final rigged download (05:02). The order and Studio records support paid generation that day. The exact job start is inferred.

The [October 19](https://web.archive.org/web/20261019070631/https://www.tripo3d.ai/terms) and [November 12](https://web.archive.org/web/20261112000908/https://www.tripo3d.ai/terms) captures of Tripo's July 11, 2025 agreement bracket generation and have identical normalized text (SHA-256 prefix `b7f60b56a83949f2`). Sections 3.2 and 5.2.2 cover processed output and permit the paid user to modify, distribute, authorize others and earn revenue subject to the agreement. This covers incorporation in Airport Chaos on web and mobile. Preserve applicable notices, input rights and the service-use license to Tripo. Section 3.4 leaves separate third-party outputs subject to their own terms. See [Tripo's commercial guidance](https://www.tripo3d.ai/help/privacy-policy/how-to-use-tripo-models-commercially).

The original GLB already includes the 65-bone rig and all 13 clips. Each name matches a [Tripo biped preset](https://developers.tripo3d.ai/en/docs/animations-retarget) after removing the `.001` suffix. [Preparation](../scripts/prepare-ashen-mixamo.mjs) edits root motion and derives an emissive mask. No separately sourced rig or motion was identified. Joint names alone do not establish an Adobe import. No new receipt, exact job timestamp, vendor letter or extra motion license is indicated.

### Dr. Boss dialogue — A

[Four original lines](../scripts/cinematic/README.md) use Google Cloud Text-to-Speech stock male voice [`en-US-Chirp3-HD-Algieba`](https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd), distinct from the Studio-Q narrator. The [application and media guidance](https://docs.cloud.google.com/text-to-speech/docs/basics), [Cloud terms](https://cloud.google.com/terms/) and [service terms](https://cloud.google.com/terms/service-terms) support this fixed use of owner-controlled dialogue. The game contains the finished AAC mix only. No voice model, service credentials or runtime synthesis ship.

[Soundtrack](../client/public/media/stories/m19-dr-boss/soundtrack.m4a) SHA-256 `6e6ebf88c49ce2510d25eacac9e88019dcec029f62a8cec786b646222fb02201`. The 77.508-second mix retains the original score, effects, breath, cue windows and ducking. See the [current credits](../client/public/media/stories/m19-dr-boss/credits.txt).

#### Archived voice evidence — E if reused

The archived mix (`c0f12bfe711a4ce0`) and its original credits remain outside release packaging. [Piper 1.8.0](https://pypi.org/project/piper-tts/1.8.0/) ran offline. Its GPL license does not settle rights to a recording. The [ONNX file](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/libritts_r/medium/en_US-libritts_r-medium.onnx) matched the recorded SHA-256. The [configuration](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/libritts_r/medium/en_US-libritts_r-medium.onnx.json) maps speaker 899 to reader 2816.

[LibriTTS-R](https://www.openslr.org/141/) is CC BY 4.0. Retain the corpus and edit credits with the archived files. The [model card](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/libritts_r/medium/MODEL_CARD) also names a Lessac base. The [Lessac materials agreement §3.2](https://www.cstr.ed.ac.uk/projects/blizzard/2013/lessac_blizzard2013/license.html) limits those recordings to research. [Piper's maintainer](https://github.com/OHF-Voice/piper1-gpl/issues/333) specifically excludes this model from the commercial list. [Piper grants no separate model rights](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md). The repository MIT label and the dataset credit do not resolve that chain. Whether those restrictions reach the finished recordings is unsettled. [CC BY §2(b)](https://creativecommons.org/licenses/by/4.0/legalcode.en) gives no general release for personality rights. No separate reader release was found or established as universally required.

### Sonniss 2026 — A for synchronization

The [37-file review](premium-audio.md#release-rights) retains 17 integrated AAC files and archives 20 unused exports. The [license](https://sonniss.com/gdc-bundle-license/) permits ordinary distribution as a finished game. Do not supply a separate sound library.

## Archived monster assets

[Release packaging](../client/vite.config.ts) excludes both files from the web build and the Capacitor copies for iOS and Android. Keep the originals for development and regression tests. Resolve the evidence below before any future distribution.

| Archived asset | Evidence and conditions for reuse |
| --- | --- |
| `monsters/monster-arrival.glb` | Archived fixture, added in `2017d812`. Image to 3D AI download `a4c78db7d5f4a897c02e2626b8af14ea.glb` (2026-10-13 UTC) matches [supplied-source.glb](../assets/monster-arrival/supplied-source.glb) byte for byte (SHA-256 `9bec56b758a9ee360a72060221c012a0d02750f933b0913cf170608d97f34564`). The archived model has SHA-256 `6be14f18897d5be500fa059af85d6f6ad4f3a298853467ce8c297d1eb17aad2f`. [Preparation](../scripts/prepare-monster-arrival.py) reuses nine Blender actions. Original generation date unknown. Obtain the job, input art and mesh rights, action authorship and plan evidence. [Section 9](https://image-to-3d.ai/terms-of-service/) defers to [plan terms](https://image-to-3d.ai/pricing/). Verify the creation-date terms and either document paid commercial rights or supply the required CC BY 4.0 credit and edit notice for a qualifying free export. |
| `monsters/armored-apex.glb` | [Project generator](../scripts/build-armored-apex.py). Archived GLB SHA-256 `4ccf1c6060e33d6adb360476cd45abba49da9cbc6fe4630a17b1d832bfcde66b`. Armored Apex reference sheets `01_APPROVED_MASTER_FullBody.png` (`c991d38014678ba4`) and `02_Turnaround_Details_Actions_Overview.png` (`98ee049211973e20`) carry OpenAI metadata dated November 4, 2026. Confirm input rights and derivation of sheets 03–09. |

## Art covered by the release review

### Owner record

**A — Original artwork.** The owner confirms that original Airport Chaos art was created through ChatGPT and that the Tripo reference was owner-created. This record covers the original artwork, lettering drawn into it, variants, crops, encodes, story edits, and original project models and interface drawings in the inventory below. Ecleva LLC operates Airport Chaos under the public brand Vaden Software. Vaden Consultancy is the registered DBA. The [January 2026 OpenAI terms, Content](https://openai.com/policies/terms-of-use/) assign available output rights to the user, subject to input rights, non-uniqueness and applicable law. This supports commercial use without claiming exclusive copyright, third-party trademark rights or human-only creation. No per-image receipts are indicated.

**A — Company use.** On December 20, 2026 UTC the owner explicitly confirmed that Ecleva LLC has permission to commercially use the Airport Chaos assets created through the owner's personal accounts. This records permission for the project. Each provider's terms, third-party input rights and distribution limits still apply. No assignment of third-party rights or exclusivity is inferred.

**Inventory.** The private file index records 88 web illustrations, captures and help images, plus seven paint textures. Paths are relative to `client/public/media/` unless marked. Ranges include every number. The record covers original art only. Separate terms apply to embedded models, sounds, maps and provider marks.

| Folder | Covered files and source groups |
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
| `../assets/models/aircraft` | bluejay-crimson-red-gold.png, bluejay-royal-blue-gold-finish.png, bluejay-royal-blue-gold.png, bluejay-royal-sky.png, firehawk-stealth-surface.png, nightowl-champagne-luxury-finish.png, nightowl-champagne-luxury.png |
| Native | iOS AppIcon-512@2x.png and all three splash-2732x2732 PNGs. Android splash.png in all 11 variants, ic_launcher, ic_launcher_round, ic_launcher_foreground and adaptive background artwork in all densities and XML forms. |

The city concept SVGs contain local shapes and system text. No shipped web font binary or hosted font import was identified. The [Vite exclusions](../client/vite.config.ts) cover 20 media files including both launch movies and three separate Firehawk paint textures. Reassess excluded files only before reuse.

### Artwork evidence located

- **A · Cards and coin.** Missions, Free Fly, Sky Duel and the credit coin match ChatGPT downloads `missions-1246x922.webp` (`70e468abf210bdfa`), `free-fly-1246x922.webp` (`4d63861c8958e560`), `sky-duel-1246x922.webp` (`c4e6a6b59cc94ed7`) and `airport_chaos_m12_credit_coin.webp` (`58f2b5011fe3ef49`) byte for byte. Identifiers are SHA-256 prefixes.
- **A / F · City cards.** Palm Cliff and Tall Harbor correlate above 0.999 with OpenAI-tagged December 13 PNGs (`499d0127d2d992be`, `fad4c8e242b5be08`) at 48 × 48. Sky Plains and Brick Shore replacements in `afca45dd` show the same fictional destinations as the earlier private mockups with different skies, details and removed buttons. The mockups are not original masters for those JPEGs. The owner's statement covers the original illustrations. No external photograph, copied logo or stock credit was identified. Retain exact replacement masters if recovered.
- **A · Aircraft and previews.** The private Skytrainer 170 (`03-target-aircraft-design.jpeg`, `f1603eb0aab96033`), Falcon V16 (`03-target-falcon-v16.jpeg`, `1d5608b4bd1f7b06`) and Aeroliner 320 (`target-aeroliner-320.jpg`, `c8436df60fe56dea`) sheets are visual references. All three Bluejay archives agree. The other two archives have ChatGPT download metadata, which alone does not establish authorship. The reference sheets, photos and their wordmarks are not bundled textures. [Bluejay and cargo](../client/scripts/generate-airport-chaos-aircraft.mjs), [Firehawk's falcon](../client/scripts/build-firehawk-blender.py), [Nightowl's mountain and lettering](../client/scripts/build-nightowl2-blender.py) and [Giant Transport](../scripts/prepare-giant-transport.py) are built in project code. No imported manufacturer or airline livery was identified. The four early Poly models were superseded in `40617a8c`, which also updated garage and runway help images. Keep those historical credits with the old files if ever reused.
- **A · Cinematics.** [M1](../client/src/m19-origin-story.ts) and [M2](../client/src/m2-dr-boss-story.ts) show the project scientist, lab, transformation and Ashen Warlord. The M1 source board had 12 views. [Editing notes](../scripts/cinematic/README.md) record the cuts and composite. The same character design continues through the five M2 images. No outside character, identifiable performer or separate stock illustration was identified. The owner statement covers the original boards and frames. The voice has its own review above.
- **A / B · Captures.** Reviewed advertising images show the game, Airport Chaos or Vaden Software promotions and sample placements. No outside advertiser logo or readable personal account identifier was identified. Help and map captures retain the underlying asset and map notice obligations. The supplied artwork record does not grant rights to future sponsor artwork.

### Provider marks

- **B · Google.** The [sign-in interface](../client/src/pilot-menu.ts) uses the original Android + Web light square icon PNG at 4× from the [Google sign-in kit](https://developers.google.com/static/identity/images/signin-assets.zip), SHA-256 prefix `2bc2ae8e4c67de66`. [Styles](../client/src/style.css) display the centered 20 px G at its supplied proportions on white with Google Sans Medium. The [Google Fonts subset](https://fonts.googleapis.com/css2?family=Google+Sans:wght@500&display=swap&text=Continue%20with%20Google) ships with [SIL OFL 1.1](../client/public/brand/sign-in/OFL.txt). Follow the [branding guidelines](https://developers.google.com/identity/branding-guidelines).
- **B · Apple.** The English [Continue with Apple artwork](https://appleid.cdn-apple.com/appleid/button?height=46&width=228&color=black&border=false&type=continue&border_radius=0&scale=4&locale=en_US) is Apple's complete 4× PNG, SHA-256 prefix `53974c2dad84374d`. Bundle the unmodified result as [documented](https://developer.apple.com/documentation/signinwithapple/incorporating-sign-in-with-apple-into-other-platforms). Keep [Apple's presentation rules](https://developer.apple.com/design/human-interface-guidelines/sign-in-with-apple) for web and native shells.

Both marks identify the corresponding provider only. Neither a provider endorsement nor store approval is implied.

## Evidence retained

- **A · Kenney.** Original commit `95c1d050` records the kit licenses and the same files still ship. [Commercial](https://web.archive.org/web/20260914190553/https://kenney.nl/assets/city-kit-commercial) contains the terminal (`building-i`), control tower (same GLB as skyscraper E), skyscrapers A–E and corresponding color maps. [Industrial](https://web.archive.org/web/20260829183518/https://kenney.nl/assets/city-kit-industrial) covers the hangar (`building-h`) and color map. [Nature](https://web.archive.org/web/20260829184535/https://kenney.nl/assets/nature-kit) covers `tree_detailed`. All three archived pages identify CC0. [Kenney](https://kenney.nl/support) expressly allows commercial projects without attribution. Preserve existing courtesy credits. **F** Kit versions 2.1, 2.0 and 2.1 respectively come from original project records. Independent matching of every versioned source archive remains optional.
- **Audio.** All 200 shipped encodes match [the production registry](../client/src/production-audio-data.json). Private Phase 04 and upgrade mastering manifests matched both formats for 63 effects or music cues from 46 verified CC0 source hashes, 13 narration cues, 17 upgraded CC0 effects and the two-layer monster hit below. The Hub playlist matches the final production manifest and all three kontraamusic originals. [CC0](https://creativecommons.org/publicdomain/zero/1.0/) allows commercial reuse without a credit requirement. Keep the acquisition, source evidence and mastering manifests privately.
- **A · Narration and UI.** The Phase 05B owner-approved Google Cloud `en-US-Studio-Q` record matches all 13 original WAVs, masters and both shipped formats of cues 30–42. Verified the November 28 private evidence index against the [Cloud terms](https://cloud.google.com/terms/) dated November 18, [service terms](https://cloud.google.com/terms/service-terms) dated November 24, voice listing and [application and media use guidance](https://docs.cloud.google.com/text-to-speech/docs/basics). The project uses fixed audio of original lines with a standard voice. No separate attribution or per-play fee identified. [Card select](../scripts/audio/prepare-card-select.py) is synthesized locally.
- **B · OpenStreetMap.** Keep the [menu attribution and data links](../client/src/pilot-menu.ts), [notice](../client/public/osm-data-license.txt) and free machine-readable data for both cities. [Game attribution](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines#Computer_games_and_simulations) may appear in the menu. Apply [ODbL §§4.3–4.7](https://opendatacommons.org/licenses/odbl/1-0/) to derived databases separately from the game. At release check unrestricted access to the Dallas manifest, all 2,025 referenced files, overview map and Milwaukee JSON. **F** The original provider and snapshot dates were not recorded. Current Geofabrik tooling does not prove historical sourcing. **A** Sky Plains terrain uses unrestricted [USGS 3DEP](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services) data.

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

**B · Software notices.** At the reviewed revision the npm lock contains 102 non-development, non-link third-party package entries declaring MIT, Apache-2.0, ISC, 0BSD or BSD-2/3-Clause. The 25 additions since `307c8dbb` belong to the server-side AWS dependency chain. Preserve upstream notices when redistributing server software. Keep [web notices](../client/public/assets/SOFTWARE-NOTICES.txt) for three.js and its embedded [Earcut 3.0.1](https://github.com/mapbox/earcut/blob/v3.0.1/LICENSE), Capacitor, plugins, tslib and Vite runtime helpers. Retain copyright and permission text for [MIT](https://opensource.org/license/mit) code.

**F · Mobile only.** Prior review matched the 19 [Swift pins](../ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved) to local revisions. Before store distribution, compare the actual archives and Android dependency list to the notices. Check [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) NOTICE files and bundled licenses. Confirm binary SDK terms separately from wrapper licenses, especially Google Mobile Ads, UMP, Google Sign-In, Firebase Messaging and measurement binaries. Check [Android declarations](../native-auth/android/build.gradle) and [the shell](../android/app/build.gradle) for Google ID, Play Billing, ads, UMP, Firebase, AndroidX core, splash, activity, appcompat, fragment, coordinator, WebKit, credentials and Play Services Auth, plus Cordova. Verify the app's Help links reach unrestricted map downloads. No final signed archive or Android transitive inventory was reviewed here. Any new SDK rights gap must be resolved before distributing that binary.
