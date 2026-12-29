# Northbound release history

The first three playable milestones were imported into this repository from local development. The public snapshots include the playable assets and Blender generators. Local editor files are excluded because they can embed machine-specific paths.

## 0.9.0 | Across the Alaska Range

- Added The Cut, White Weather, Relay Station and Last Ridge. All six chapters are playable.
- Added decisions about a canyon crossing, first aid, a bear, shelter, navigation, a rescue, radio contact, supplies, the final climb, Kite’s harness and the signal to the pilot.
- Added three ending scenes, separate musical cues and a retry that restores the relay camp checkpoint.
- Introduced spoken roles for Eli, Ruth and Jo alongside Mara’s existing dialogue. Included all 31 cues in both builds.
- Added crouching, a trail journal, harness pouches, crafting and checkpoint import and export.
- Added Babylon.js 9 and Havok collision checks, chapter-specific weather, terrain, wildlife, rope animations, rescue aircraft and conversation shots.
- Tested both river routes, checkpoint migration, offline play, sound playback and all three endings.

## [0.6.0 | Timberline](https://github.com/tirs/Northbound/commit/17d6eb931533bd4abbcec2b563359c7a58791d1c)

- Replaced Mara’s opening narration with shorter spoken reactions. The game now plays 24 event cues across both chapters, including separate river route lines and checkpoint recovery.
- Added a playable forest trail from First light to the canyon, with foraging, a spruce bridge, a shallow ford, a wolf encounter and a ridge campsite.
- Added health, hunger, morale, injury care, companion condition, weighted supplies, camp crafting and five trainable skills. Equipment and skills change crossing and wolf outcomes.
- Preserved lake saves and added checkpoints for the journey through Timberline.
- Mixed recorded snow steps, barks, a distant howl and moving water into the game. Both audio tracks are included in the web cache and standalone game.
- Added tests for the field pack, both river routes, the wolf, wildlife and environmental sounds, save migration and browser play through the ridge.

## [0.5.0 | Mara’s narration](https://github.com/tirs/Northbound/commit/ad8ba121ffc67b732834567f64eb6f7cadd99be6)

- Embedded an original English voice performance in the hosted game and single-file build. The story plays automatically from the opening shot to First light, with a separate line on checkpoint recovery.
- Replaced device voice selection, recording imports and previews with a single volume slider. Sound, captions and the replay key remain available.
- Queued close interactions, synchronized subtitles with playback and preserved the recording position through menus. Moved Kite’s opening bark into the gap between lines.
- Added tests for recorded playback without installed voices, the full objective sequence, resume and offline caching.

## [0.4.0 | Dialogue playback](https://github.com/tirs/Northbound/commit/36baf566815ba089397d671083824b464331932a)

- Added 11 event-driven story lines with captions, local device speech and support for actor recordings.
- Added an English voice selector, preview, independent volume, reading speed and replay.
- Reduced background volume while speech is active. Added cancellation for scene changes and tests for late loading, missing voices and interrupted playback.

## [0.3.0 | Kite](https://github.com/tirs/Northbound/commit/75323467d22cba0553ca6c1410f8ef2bbd6aaf06)

- Added independent eye, lid, jaw and tongue movement, head tracking and whistle reactions.
- Matched stride timing to distance traveled and kept Kite beside Mara while running.

## [0.2.0 | Glacial Lake](https://github.com/tirs/Northbound/commit/4a4d71ab2c6ae380c4cfdd5316e34f12b5eafdc6)

- Reworked the aircraft, Mara, Kite, foliage and lake reflections.
- Added a five-subject scene viewer and image capture.

## [0.1.0 | First playable opening](https://github.com/tirs/Northbound/commit/145fe774b868455f1d74d8fc8c1ec977a8663713)

- Introduced the crash site, survival objectives, commands, checkpoints, weather and camp.
- Added keyboard, touch and standalone web builds.
