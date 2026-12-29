# Northbound

## Glacial Lake and Timberline, version 0.6.0

Mara Voss and her search dog Kite are stranded beside a damaged aircraft. Recover the emergency kit, track the medical pack, treat Kite and get a fire going before the cold wins.

At First light, follow the survey trail through Timberline. Forage beneath the spruce, choose a crossing for Mara and Kite, and get past a wolf on the trail to the canyon. This build covers Chapters 1 and 2 of the planned six. Chapters 3 through 6, the three endings and final art and audio work are still ahead.

[Release history](CHANGELOG.md) | [Source and issues](https://github.com/tirs/Northbound)

## Play

Open the separate Northbound-0.6.0.html in a desktop browser with WebGL 2 enabled. It contains the game code, fonts, textures, Mara’s dialogue, environmental sounds and seven 3D assets. It needs no server. Browser policies can limit the persistence of local-file storage. Use the web build over HTTPS for an installable version and more reliable saves.

Scene viewer opens on Kite. Move the pointer across his face or tap either side of the screen. His eyes move first, followed by a small turn of his head. Whistle to get his attention. He pricks his ears, pauses his panting and tilts his head. Full body and Close-up switch between the two camera positions.

Select Mara, Kite, Aircraft, Forest or Lake, or press 1 through 5. Drag or use the arrow keys to orbit. Use the zoom slider or the mouse wheel for a tighter view. Select the same subject again to reset the angle. Save image captures the 3D view as a PNG at the current render resolution. Back or Escape returns to the menu. The viewer has a separate copy of the world and never writes a checkpoint.

Choose New game. The introduction lasts 17 seconds. Use the action button to check Kite. When an objective is far away, the same button switches to Guide me. Use it again to stop walking. You can also steer manually at any time. Go around the dark ice. If Mara gets soaked, move onto firm ground and open her pack for the blanket.

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Walk | W A S D | Left stick |
| Sprint | Hold Shift while moving | Push the stick to its edge |
| Rotate camera | Drag or use arrow keys | Drag the scene |
| Guide or interact | E | Action button |
| Command Kite | Q, then 1 through 7 | Paw button and command wheel |
| Open field pack | I | Pack button |
| Pause or resume | Escape | Pause and Resume |
| Skip introduction | Space | Skip |
| Clean view | H | |
| Toggle sound | M | Settings |
| Replay the latest line | V | |

Kite can heel, scout, track, fetch, stay, guard or offer comfort. Track locates the medical supplies. Fetch becomes useful at the treeline. The fire warms Mara while she stays nearby. The closer the storm gets, the less visibility she has. The amber, white and blue meters show warmth, stamina and trust. Progress saves after objectives. A new game replaces the previous checkpoint when the introduction ends.

## Surviving the crossing

At **First light**, open **Field pack** to prepare, then choose **Continue to Timberline**. The same field pack, injuries, skills and bond with Kite carry into the forest. The game upgrades older lake checkpoints when it loads them. A new local HTML file can have a different storage area depending on the browser.

- **Condition** shows Mara’s health, warmth, stamina, hunger and morale alongside Kite’s health, stamina, trust, fear and scent focus. Food, first aid and the emergency blanket come from here.
- **Inventory** shows your supplies and how much of the 8 kg carrying capacity they use.
- **Craft** is available at the lake fire and the canyon cairn. Make a splint or waterproof gaiters, cook a meal or dry your clothes.
- **Skills** lets you spend trail marks on two ranks each of Tracking, Field medicine, Navigation, Handling and Forage. Helping Kite and reaching milestones earn marks.

Gather cranberries and read the trail sign. The spruce bridge keeps your gear dry but costs stamina. At the ford, gaiters or Navigation reduce the risk of injury. Kite must make it to the far bank too. When you encounter the wolf, check his fear and stamina before asking him to stand guard. Giving the wolf room trades warmth and stamina for safety.

Read the cairn to finish **Above the Cut**. The summary records both choices. You can return to the title or keep exploring the ridge.

## Mara’s dialogue and environmental sound

**New game** starts the opening film and Mara’s first line automatically. The 24 recorded cues include three in the introduction, twelve tied to the lake objectives, one on checkpoint recovery and eight for Timberline. Only the chosen river route plays its line. Skipping the film takes you to the objectives. Checking Kite’s paw triggers the next line.

The same English performance plays in the offline HTML and web build. Menus, status messages and the command wheel remain text. Settings includes a master sound switch, independent voice volume and captions. Press **V** during play to repeat a line.

The [dialogue track](public/audio/mara.mp3) is a generated performance edited line by line for pacing, clarity and level. [Dialogue timing](src/game/dialogue.ts) maps each caption to the recording. The game decodes it locally without browser speech synthesis. Interactions queue during speech, and opening a menu pauses playback. Wind, footsteps and other effects soften while Mara speaks. The [field track](public/audio/wild.mp3) includes two barks, four snow steps, a distant howl and a water loop that grows louder as you approach the river. Both tracks were created with Sound.

If the browser suspends audio, **Enable audio** resumes playback. If the voice track cannot be decoded, subtitles remain available. Sound preferences persist across sessions when storage is available.

## Development

Use Node.js 22.22 or later in the Node 22 release line with npm. Prebuilt GLBs are tracked, so Blender is optional for web development.

```sh
npm ci
npm run dev
```

Build the static site and generate the standalone game with the following commands.

```sh
npm test
npm run standalone
npm run preview
```

The production website is in dist. Host the contents on a static HTTPS origin, retaining relative paths. The generated service worker caches both chapters for subsequent visits. The single-file export is Northbound.html in the project root. Only the hosted build registers a service worker.

The first Playwright test exercises the title, all five viewer scenes, PNG download, introduction, interactions, pack, command wheel and checkpoint reload with two viewport sizes. The second loads a Timberline checkpoint, checks the bridge after a reload and takes the wolf detour to the ridge. Both disable device speech and check the recorded dialogue on the audio thread, so a slow graphics frame cannot conceal a short line. The two scripts require Chromium with WebGL 2 support and localhost ports 4173 and 4174 respectively. The first saves screenshots under test-results.

```sh
npx playwright install chromium
npm run build
npm run verify
npm run verify:timberline
```

## Implementation

- TypeScript and Vite bundle a WebGL 2 renderer. Babylon.js 9 and Havok were unavailable in the build environment. Neither dependency is included. Movement uses kinematic collision shapes and precomputed safe routes. A future engine port should preserve the GLB assets, animation names, game state and behavior tests.
- The lake, slopes, characters, wreck, salvage and camp use real-time 3D geometry. Two panoramic textures form the distant range. Those peaks are visible scenery beyond the playable area. A second, mirrored camera pass draws the moving characters and aircraft on the ice. Surface roughness, submerged cracks, powder and viewing angle affect the reflection. Performance mode drops that extra camera pass and the forest shadow pass.
- The forest combines tapered trunks, wind-animated branches on crossed planes, distant spruce cutouts, dry sedge clumps, snow and stone meshes. The title illustration, mountain panoramas, ice, wear, skin, coat and foliage textures were generated for the project.
- Mara has a fitted face mesh, a skin texture with animated blinks, hair locks, a lined hood and equipment. Kite has a 32-bone rig with separate eyeballs, lids, jaw, tongue and tongue tip. The shader places a moving iris on each globe and blends the facial markings into the coat. The fur tufts follow the skin. The wreck contains a radial engine, visible cabin, shattered glazing, distorted panels and a displaced wing. The equipment, fur and cloth use authored animation and fixed attachments.
- Kite blends a 14-second idle, two gaits, barking and scent tracking with procedural gaze and his response to a whistle. The legs advance according to the distance traveled. The eyelids and head track elapsed time independently of running speed. The model files contain the base animations. The game adds the gaze and whistle response at runtime in src/game/attention.ts and src/engine/model.ts.
- Timberline switches terrain and vegetation at the chapter boundary. It adds a river with a shallow channel, a log bridge, a survey sign, berry bushes, a stone cairn and a canyon vista. The wolf uses a reshaped version of the canine mesh with its own animation state.
- The camera has four opening shots, depth-based focus in both portraits and shorter views during interactions. Lighting includes a shadow map, directional sunlight, fog, simulated dusk, firelight, falling snow, smoke and breath. Adaptive resolution is the default. Full HD targets a 1920-pixel long edge and Ultra HD targets 3840. Performance depends on the hardware.
- Web Audio mixes the field recordings with synthesized wind, footsteps, ice and fire. Mara’s recording and the scene use separate volume controls before a shared output limiter. Lip sync, facial performance capture, strand-based fur simulation and a finished score remain outside this build.
- Saved data uses IndexedDB with a local storage fallback. When both are unavailable, Continue lasts until the tab closes. No account or remote service is required.

## Project map

| Directory | Contents |
| --- | --- |
| src/engine | GLB parsing, skeletal clips, camera, WebGL passes, shaders and audio |
| src/game | Objectives, controls for Kite, exposure, routes and persistence |
| src/world | Terrain, river, spruce forest, trail markers and canyon geometry |
| src/rpg | Conditions, skills, crafting, inventory and milestone rewards |
| src/ui | Field pack and responsive encounter layouts |
| src/main.ts | Menus, loading, keyboard, touch and game loop |
| public | Runtime models, voice track, images, fonts, icons and web manifest |
| assets/blender | Four Blender scripts for the characters, wreck and equipment |
| scripts | Offline website cache and single-file packaging |
| tests | Logic, assets, offline packaging and browser playthroughs |

## Rebuilding the models

The Blender 5.3 generators recreate the editable scenes locally. The public repository includes the source scripts, textures and playable GLBs. Make a backup of any changes to your local scenes before regeneration.

```sh
blender -b --factory-startup --python assets/blender/mara.py
blender -b --factory-startup --python assets/blender/kite.py
blender -b --factory-startup --python assets/blender/wreck.py
blender -b --factory-startup --python assets/blender/camp.py
```

Each glTF model faces positive Z with Y up. Use embedded geometry, normals and vertex colors. The game assigns texture slots by material name in src/engine/model.ts. Keep TEXCOORD_0 for textured meshes. Mara uses face.png. Kite uses coat.png and mask.png. The renderer binds these textures from public/images. Opening the raw GLBs or Kite.blend separately shows the underlying vertex colors. Mara.blend also embeds the portrait. Skins can have up to 52 joints. Keep movement clips in place. The engine handles root translation.

## Verification and limitations

The Node tests cover both routes, wolf outcomes, saves, survival rules, terrain, dialogue timing, fallback captions, the audio mix and offline packaging. Browser tests use Chromium with desktop and emulated touch input. Browser emulation cannot establish performance on a physical phone or tablet. The installable build still needs on-device offline testing.

Fur is modeled in tufts, and the tongue, muzzle and eyes can still look stylized in a close-up. Trees near camp and small decorative objects have simplified or absent collision. The close interaction camera may intersect scenery at unusual approach angles.

## Third-party notices

The gl-matrix license is in public/gl-matrix-LICENSE.txt. The bundled Noto Sans typeface is licensed under the SIL Open Font License in public/fonts/OFL.txt.
