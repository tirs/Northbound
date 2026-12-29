# Northbound release history

The first three playable milestones were imported into this repository from local development. The public snapshots include the playable assets and Blender generators. Local editor files are excluded because they can embed machine-specific paths.

## 0.5.0 | Mara’s narration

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
