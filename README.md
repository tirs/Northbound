# Northbound

## Across the Alaska Range | 0.9.0 campaign beta

Mara Voss and her search dog Kite have survived a crash on a frozen lake. There is a working transmitter on the far side of the range. Getting there means crossing a river, looking after each other and deciding how much time to spend on a stranger in the snow.

This compact single-player campaign runs from the crash to one of three endings. Each chapter is a bounded, playable area. The longer 8 to 12 hour story and final visual targets remain development goals.

[Release history](CHANGELOG.md) | [Source and issues](https://github.com/tirs/Northbound)

## Play

Open **Northbound-0.9.0.html** in a desktop browser with WebGL 2. This single file includes the game, 3D assets, fonts, dialogue, sound effects and Havok physics. For an installable web app, serve the production build over HTTPS. The game can then work offline once its service worker has finished caching the assets.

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
| Crouch or stand | C | Crouch button |
| Trail journal | J | Pause, then Trail journal |
| Pause or resume | Escape | Pause and Resume |
| Skip introduction | Space | Skip |
| Clean view | H | |
| Toggle sound | M | Settings |
| Replay the latest line | V | |

Kite can heel, scout, track, fetch, stay, guard or offer comfort. Track locates the medical supplies. Fetch becomes useful at the treeline. The fire warms Mara while she stays nearby. The closer the storm gets, the less visibility she has. The amber, white and blue meters show warmth, stamina and trust. Progress saves after objectives. A new game replaces the previous checkpoint when the introduction ends.

## Checkpoints

Use **Continue** to return to your latest checkpoint. The game reads earlier lake and Timberline saves if the browser makes them available. Some browsers isolate each downloaded HTML file. Choose **Export checkpoint** in Settings to keep a local JSON copy. To restore it, open Settings on the title screen, choose **Import checkpoint**, check the chapter and confirm. An invalid file leaves your save unchanged.

## Surviving the crossing

At **First light**, open **Field pack** to prepare, then choose **Continue to Timberline**. The same field pack, injuries, skills and bond with Kite carry into the forest. The game upgrades older lake checkpoints when it loads them. A new local HTML file can have a different storage area depending on the browser.

- **Condition** shows Mara’s health, warmth, stamina, hunger and morale alongside Kite’s health, stamina, trust, fear and scent focus. Food, first aid and the emergency blanket come from here.
- **Inventory** shows your supplies and how much of the 8 kg carrying capacity they use. Equipping harness pouches adds 1 kg.
- **Craft** is available at camp and at marked refuges. Make a splint or waterproof gaiters, cook a meal or dry your clothes.
- **Skills** lets you spend trail marks on two ranks each of Tracking, Field medicine, Navigation, Handling and Forage. Helping Kite and reaching milestones earn marks.

Gather cranberries and read the trail sign. The spruce bridge keeps your gear dry but costs stamina. At the ford, gaiters or Navigation reduce the risk of injury. Kite must make it to the far bank too. When you encounter the wolf, check his fear and stamina before asking him to stand guard. Giving the wolf room trades warmth and stamina for safety.

Read the cairn to finish **Above the Cut**. The camp summary records both choices. Open the pack here or continue into the canyon.

| Chapter | What to look for |
| --- | --- |
| 1. Glacial Lake | Salvage the emergency kit, tend to Kite, avoid thin ice and make camp. |
| 2. Timberline | Forage, choose the bridge or ford and get past the wolf. |
| 3. The Cut | Secure a handline, check wounds and give a feeding bear space. |
| 4. White Weather | Follow a scent, recover canvas, build a windbreak and find the refuge. |
| 5. Relay Station | Decide whether to return to Eli with the splint. Choose a radio channel and talk to Ruth about supplies. |
| 6. Last Ridge | Time the climb, check Kite’s harness, signal Jo and reach the landing site. |

Open the trail journal to review the route and major decisions. At later camps you can set a baited snare to collect food overnight or use spare spruce for a warmer signal fire. The last camp automatically sets a snare if bait and an offcut are still available.

### Endings and retry

**Station Light**, **Borrowed Coat** and **White Silence** have different shots, music and conclusions. Health, injury, cold, Kite’s fear and trust, and the decision at the sled all matter. A companion you helped can look after Kite if Mara needs evacuation. A failed attempt offers a retry from the relay camp. Replaying the final climb restores that night's supplies and decisions, so a second attempt costs no extra gear.

## Voice and environmental sound

**New game** starts the opening film and Mara’s first line. The track contains 31 spoken cues across four characters. Mara has 24 lines, with some repeated in later chapters. Eli and Ruth each have two lines and Jo has three. Your route determines which ones play. Some replies, radio text, menus and story summaries appear only in writing.

The [English dialogue track](public/audio/mara.mp3) was edited for pacing and level. [Dialogue timings](src/game/dialogue.ts) associate each caption with its speaker and recording. The game uses local playback without device speech synthesis. Press **V** to repeat a line. Interactions queue during speech. Opening the pack or pausing suspends playback, while a conversation continues as you consider a reply.

Settings include a sound switch, dialogue volume, captions and reduced camera motion. Use **Enable audio** if the browser suspends playback. If the dialogue cannot be decoded, captions stay on. The [field track](public/audio/wild.mp3) includes barks, snow steps, a distant howl and the river. Both tracks were generated with Sound and edited for the game. Web Audio softens the environment during speech and plays a short instrumental cue after each final exchange.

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

The production website is in dist. Host the contents on a static HTTPS origin, retaining relative paths. The generated service worker caches the six chapters and their shared dependencies for subsequent visits. The single-file export is Northbound.html in the project root. Only the hosted build registers a service worker.

Browser tests use Chromium with WebGL 2. They exercise the title, viewer, controls, checkpoint transfers, river crossing, conversations, all three endings and replay from the last camp. The audio tests disable device speech and check samples on the audio thread. The web tests use local ports 4173, 4174, 4182 and 4184. Pass a standalone file to the campaign test to run with networking disabled.

```sh
npx playwright install chromium
npm run standalone
npm run verify
npm run verify:timberline
npm run verify:offline
npm run verify:campaign -- Northbound.html
npm run verify:endings -- Northbound.html
```

## Implementation

- TypeScript and Vite bundle a custom WebGL 2 renderer. A separate Babylon.js 9 scene runs Havok capsule sweeps against major obstacles. The renderer and collision system use the same terrain coordinates. The terrain controls vertical motion. If WebAssembly SIMD is unavailable the game keeps its route and terrain limits, with fewer collisions. The standalone build bundles the same WebAssembly module as the website.
- The engine switches terrain and encounter geometry at chapter boundaries. The four upper valleys add a handline, avalanche debris, a weather shelter, a radio station, a rescue plane, a bear, moose, foxes, ravens and three people. The forest ford uses shallow wading. Ropes and ledges use contextual climbing and vault animations.
- The lake, slopes, characters, wreck, salvage and camp use real-time 3D geometry. Two panoramic textures form the distant range. Those peaks are visible scenery beyond the playable area. A second, mirrored camera pass draws the moving characters and aircraft on the ice. Surface roughness, submerged cracks, powder and viewing angle affect the reflection. Performance mode drops that extra camera pass and the forest shadow pass.
- The forest combines tapered trunks, wind-animated branches on crossed planes, distant spruce cutouts, dry sedge clumps, snow and stone meshes. The title illustration, mountain panoramas, ice, wear, skin, coat and foliage textures were generated for the project.
- Mara has a fitted face mesh, a skin texture with animated blinks, hair locks, a lined hood and equipment. Kite has a 32-bone rig with separate eyeballs, lids, jaw, tongue and tongue tip. The shader places a moving iris on each globe and blends the facial markings into the coat. The fur tufts follow the skin. The wreck contains a radial engine, visible cabin, shattered glazing, distorted panels and a displaced wing. The equipment, fur and cloth use authored animation and fixed attachments.
- Kite blends a 14-second idle, two gaits, barking and scent tracking with procedural gaze and his response to a whistle. The legs advance according to the distance traveled. The eyelids and head track elapsed time independently of running speed. The model files contain the base animations. The game adds the gaze and whistle response at runtime in src/game/attention.ts and src/engine/model.ts.
- Timberline switches terrain and vegetation at the chapter boundary. It adds a river with a shallow channel, a log bridge, a survey sign, berry bushes, a stone cairn and a canyon vista. The wolf uses a reshaped version of the canine mesh with its own animation state.
- The camera has four opening shots, depth-based focus in both portraits and shorter views during interactions. Lighting includes a shadow map, directional sunlight, fog, simulated dusk, firelight, falling snow, smoke and breath. Adaptive resolution is the default. Full HD targets a 1920-pixel long edge and Ultra HD targets 3840. Performance depends on the hardware.
- Web Audio mixes the field recordings with synthesized wind, footsteps, ice and fire. Dialogue and scene audio travel through separate gain stages before a shared output limiter. Lip sync, facial performance capture, strand-based fur simulation and a finished score remain outside this build.
- Saved data uses IndexedDB with a local storage fallback. When both are unavailable, Continue lasts until the tab closes. No account or remote service is required.

## Project map

| Directory | Contents |
| --- | --- |
| src/engine | GLB parsing, skeletal clips, camera, Havok, WebGL passes, shaders and audio |
| src/game | Objectives, controls for Kite, exposure, routes and persistence |
| src/world | Terrain, river, spruce forest, wildlife, people, landmarks and aircraft |
| src/rpg | Conditions, skills, crafting, inventory and milestone rewards |
| src/ui | Field pack, journal and responsive encounter layouts |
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

The renderer currently targets WebGL 2. WebGPU, full swimming, a complete day and night weather simulation and streamed texture compression remain open work. Fur is modeled in tufts, and the tongue, muzzle and eyes can still look stylized in a close-up. Trees near camp and small decorative objects have simplified or absent collision. The close interaction camera may intersect scenery at unusual approach angles.

## Third-party notices

Babylon.js and Havok notices are in public/engine-licenses.txt. The gl-matrix license is in public/gl-matrix-LICENSE.txt. The bundled Noto Sans typeface is licensed under the SIL Open Font License in public/fonts/OFL.txt.
