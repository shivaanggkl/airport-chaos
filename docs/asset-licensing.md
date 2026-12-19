# Airport Chaos asset release review

QA baseline `46ea1810`. Scope includes files copied to web and Capacitor by Vite, even when no longer played or selectable. Settings → Help → More Support links to [credits](../client/public/assets/ASSET-LICENSES.txt), [software notices](../client/public/assets/SOFTWARE-NOTICES.txt) and [map sources](../client/public/osm-data-license.txt). Keep those files in all distributions.

**Commercial clearance remains open.** For each unresolved source, keep the original, creator or vendor, grant or assignment, date, input rights, commercial web and mobile distribution rights, modification terms and hash in the private release record. A matched hash verifies identity only.

## Highest priority evidence

| Asset | Evidence and required action |
| --- | --- |
| `monsters/ashen-warlord.glb` | Source and runtime hashes match [the manifest](../assets/ashen-warlord/source-manifest.json). Both identify Tripo as generator. Obtain the creation record, eligible paid entitlement or specific grant and input image rights under the [Tripo terms](https://www.tripo3d.ai/help/privacy-policy/how-to-use-tripo-models-commercially). Confirm the source of the rig and every animation in the manifest. [Mixamo permits commercial game use](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html). A Mixamo skeleton alone cannot establish origin or permission to redistribute downloadable clips. |
| `monsters/monster-arrival.glb` | [Preparation](../scripts/prepare-monster-arrival.py) reuses `assets/monster-arrival/supplied-source.glb`. Obtain the mesh, surface and reference art grant. The exporter metadata identifies a tool only. |
| `audio/production/monster-impact-combined.{m4a,ogg}` | The mastering record matches owner attachment `AC_12_Monster_Hit_Combined`, entry 12. Obtain the original mix or permissions for each layer. Earlier proposed sounds do not prove the source of this file. |
| Dr. Boss dialogue | [Story credits](../client/public/media/stories/m19-dr-boss/credits.txt) and the main credits name Piper, reader 2816, the [voice model](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/libritts_r/medium/MODEL_CARD), [LibriTTS-R](https://www.openslr.org/141/) and edits. Confirm commercial synthetic voice and personality rights with counsel separately from the corpus license. |
| `audio/sonniss-2026` | All 37 selected WAV hashes and exported clip sizes match [the clip ledger](../client/src/audio-clips.ts). The local 2026 PDF and [Sonniss terms](https://sonniss.com/gdc-bundle-license/) allow commercial synchronization without mandatory credit. Establish the licensee and confirm that serving these separately addressable AAC files and packaging them in apps satisfies the restriction on supplying individual sounds. |

## Art awaiting ownership records

Each name below needs a source record or a link to a covering project grant. For in-game captures, verify underlying artwork, advertiser marks, map credits and absence of private player information. For generated or supplied art, retain the original inputs and applicable tool terms. Paths use `client/public/media/` unless marked. Ranges include every number.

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

## Evidence retained

- **Project geometry.** [Aircraft generators and paints](../client/scripts/) cover trainer, cargo, private-jet and fighter. [Giant Transport](../scripts/prepare-giant-transport.py) has three detail levels. [Armored Apex](../scripts/build-armored-apex.py) was modeled from a reference. Retain project contributor assignments and clear the Apex and aircraft reference art. Terminal, tower, hangar, five skyscrapers, color maps and tree are recorded as Kenney City Kit Commercial 2.1, Industrial 2.0 and [Nature Kit 2.1](https://kenney.nl/assets/nature-kit). Retain the original kit licenses, particularly both City Kit versions documented only in the project credits.
- **Audio.** All 200 shipped encodes match [the production registry](../client/src/production-audio-data.json). Private Phase 04 and upgrade mastering manifests matched both formats for 63 effects or music cues from 46 verified CC0 source hashes, 13 narration cues, 17 upgraded CC0 effects and the owner mix above. The Hub playlist matches the final production manifest and all three kontraamusic originals. [CC0](https://creativecommons.org/publicdomain/zero/1.0/) allows commercial reuse without a credit requirement. Keep the acquisition, source evidence and mastering manifests privately.
- **Five separately documented edits.** [Equipment, liftoff and portal](phase07-audio-coverage.md) use [Qvantor](https://qvantor.itch.io/sci-fi-weapon-sfx-lasers-blasters-charge-ups-zaps), PostProdDog and [Zeno Sounds](https://freesound.org/people/zenosounds/sounds/877678/) respectively. [Lab swallow](../scripts/cinematic/README.md) uses UnderASpell. [M2 score](phase08-cinematic-audio.md) reuses the CC0 M1 score. Archive final edit-to-source hashes for these five. Keep author, URL, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and change notices for the portal on every platform. The retired Phase 04 menu and M2 tracks are absent from the current production registry.
- **Voice and UI.** Narration 30–42 matches Phase 05B Studio-Q masters. [Google permits media use subject to its terms](https://cloud.google.com/text-to-speech/docs/basics). Retain the applicable account terms. The separate M1 soundtrack matches the revision in `m19-origin-story.ts`. Its credits also name the bottle drop and riser. [Card select](../scripts/audio/prepare-card-select.py) is synthesized locally.
- **World data.** Sky Plains and Brick Shore credit OpenStreetMap and offer downloadable derived datasets. Keep [game attribution](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines#Computer_games_and_simulations) and [ODbL §§4.3–4.7](https://opendatacommons.org/licenses/odbl/1-0/) access and share-alike terms distinct from proprietary game content. Recover missing provider and snapshot dates for each extract if possible. Confirm unrestricted download paths on the release host and in native Help. Sky Plains terrain comes from [USGS 3DEP](https://www.usgs.gov/3d-elevation-program/), documented as public domain.

## Software distribution

The npm lock contains 77 non-development third-party entries, all declaring MIT, Apache-2.0, ISC, 0BSD or BSD-2/3-Clause. Preserve upstream notices when redistributing server software. Client notices include three.js and its embedded [Earcut 3.0.1](https://github.com/mapbox/earcut/blob/v3.0.1/LICENSE), Capacitor, plugins, tslib and Vite runtime helpers. Retain copyright and permission text for [MIT](https://opensource.org/license/mit) code.

All 19 [Swift pins](../ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved) matched local source revisions. The notice includes their package licenses. **Before mobile release**, compare the actual archives and transitive dependencies to these notices. Verify [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) NOTICE files and bundled third-party licenses. Confirm binary SDK terms independently of wrapper licenses, particularly Google Mobile Ads, UMP, Google Sign-In, Firebase Messaging and measurement binaries. Check [Android declarations](../native-auth/android/build.gradle) and [the shell](../android/app/build.gradle) for Google ID, Play Billing, ads, UMP, Firebase, AndroidX core, splash, activity, appcompat, fragment, coordinator, WebKit, credentials and Play Services Auth, plus Cordova. No final signed archive or Android transitive license inventory was verified.
