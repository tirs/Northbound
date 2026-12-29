# Northbound

## Glacial Lake opening, version 0.4.0

Mara Voss and her search dog Kite are stranded beside a damaged aircraft. Recover the emergency kit, track the medical pack, treat Kite and get a fire going before the cold wins.

This is the playable opening of Chapter 1. The build ends at First light. The six-chapter campaign, complete progression system and final art and audio passes remain in development planning.

[Release history](CHANGELOG.md) | [Source and issues](https://github.com/tirs/Northbound)

## Play

Open the separate Northbound-0.4.0.html in a desktop browser with WebGL 2 enabled. It contains the game code, fonts, textures and seven 3D assets. It needs no server. Browser policies can limit the persistence of local-file storage. Use the web build over HTTPS for an installable version and more reliable saves.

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

## Spoken dialogue

Mara has eleven story cues, including two in the opening sequence. The sound mix lowers wind, fire and movement while she speaks. To listen immediately, open **Scene viewer**, choose **Mara**, then **Hear Mara**. Press **V** during play to repeat the last line. Pausing, muting or skipping stops speech.

Under **Settings**, open **Mara’s voice** to choose and preview an English voice, set the reading speed or adjust the voice volume independently. Automatic selection favors installed natural and enhanced English voices. The available voices, pronunciation and timbre depend on the browser and device. This build includes no fixed studio performance. It only selects voices the browser identifies as local. If an English voice is unavailable, the game keeps dialogue visible.

### Using actor recordings

Select **Load actor recordings** to use local audio for some or all lines. File names and their exact text are listed in the voice settings and in [dialogue.ts](src/game/dialogue.ts). For instance, use `shelter.wav` for “We need shelter before dark.” Test this cue with **Hear Mara**. The settings preview always auditions the device voice.

- Select the files together. Each selection replaces the current set for this session only.
- Use a browser-decodable WAV, MP3, OGG or M4A file. Keep each line under 12 seconds and at most 8 MB. The player stops a recording after 12 seconds.
- Missing takes use the selected device voice. A decoding problem leaves captions visible. The game does not upload recordings or save them to checkpoints.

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

The production website is in dist. Host the contents on a static HTTPS origin, retaining relative paths. The generated service worker caches the opening for subsequent visits. The single-file export is Northbound.html in the project root. Only the hosted build registers a service worker.

The optional Playwright smoke test exercises the title, all five viewer scenes, PNG download, introduction, interactions, pack, command wheel and checkpoint reload with two viewport sizes. It requires Chromium with WebGL 2 support and an available localhost port 4173. It saves screenshots under test-results.

```sh
npx playwright install chromium
npm run build
npm run verify
```

## Implementation

- TypeScript and Vite bundle a WebGL 2 renderer. Babylon.js 9 and Havok were unavailable in the build environment. Neither dependency is included. Movement uses kinematic collision shapes and precomputed safe routes. A future engine port should preserve the GLB assets, animation names, game state and behavior tests.
- The lake, slopes, characters, wreck, salvage and camp use real-time 3D geometry. Two panoramic textures form the distant range. Those peaks are visible scenery beyond the playable area. A second, mirrored camera pass draws the moving characters and aircraft on the ice. Surface roughness, submerged cracks, powder and viewing angle affect the reflection. Performance mode drops that extra camera pass and the forest shadow pass.
- The forest combines tapered trunks, wind-animated branches on crossed planes, distant spruce cutouts, dry sedge clumps, snow and stone meshes. The title illustration, mountain panoramas, ice, wear, skin, coat and foliage textures were generated for the project.
- Mara has a fitted face mesh, a skin texture with animated blinks, hair locks, a lined hood and equipment. Kite has a 32-bone rig with separate eyeballs, lids, jaw, tongue and tongue tip. The shader places a moving iris on each globe and blends the facial markings into the coat. The fur tufts follow the skin. The wreck contains a radial engine, visible cabin, shattered glazing, distorted panels and a displaced wing. The equipment, fur and cloth use authored animation and fixed attachments.
- Kite blends a 14-second idle, two gaits, barking and scent tracking with procedural gaze and his response to a whistle. The legs advance according to the distance traveled. The eyelids and head track elapsed time independently of running speed. The model files contain the base animations. The game adds the gaze and whistle response at runtime in src/game/attention.ts and src/engine/model.ts.
- The camera has four opening shots, depth-based focus in both portraits and shorter views during interactions. Lighting includes a shadow map, directional sunlight, fog, simulated dusk, firelight, falling snow, smoke and breath. Adaptive resolution is the default. Full HD targets a 1920-pixel long edge and Ultra HD targets 3840. Performance depends on the hardware.
- Sound uses a live Web Audio mix of synthesized wind, footsteps, ice, fire and companion sounds. Spoken captions and imported recordings share the scene mixer’s background attenuation. Lip sync, facial performance capture, strand-based fur simulation and a finished score remain outside this build.
- Saved data uses IndexedDB with a local storage fallback. When both are unavailable, Continue lasts until the tab closes. No account or remote service is required.

## Project map

| Directory | Contents |
| --- | --- |
| src/engine | GLB parsing, skeletal clips, camera, WebGL passes, shaders and audio |
| src/game | Objectives, controls for Kite, exposure, routes and persistence |
| src/world | Deterministic terrain, spruce forest and rock geometry |
| src/main.ts | Menus, loading, keyboard, touch and game loop |
| public | Runtime models, images, fonts, icons and web manifest |
| assets/blender | Four Blender scripts for the characters, wreck and equipment |
| scripts | Offline website cache and single-file packaging |
| tests | Logic and asset tests, plus a separate browser smoke test |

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

The production build and 45 Node tests passed. Two simulated playthroughs reached First light in the bundled export at 800 by 450 and 844 by 390. These used a simulated DOM, software Mesa rendering and accelerated travel with intermediate draws skipped. The simulation tested the five viewer subjects, rotation, zoom, whistle, camera framing, objective sequence, controls and checkpoint flow without external requests. The desktop simulation dispatched all eleven cues to a mock speech service. The touch simulation had no speech service. These tests verify event sequencing and fallback behavior. They cannot assess the sound of a particular device voice, frame rate, browser layout or physical touch accuracy.

Fur is modeled in tufts, and the tongue, muzzle and eyes can still look stylized in a close-up.

Chromium could not launch in the build sandbox, and the connected browser blocked local-file navigation. Browser smoke tests, the native image download dialog, actual Web Audio playback, offline installation and physical phone and tablet performance remain unverified. Trees near camp and small decorative objects have simplified or absent collision. The close interaction camera may intersect scenery at unusual approach angles.

## Third-party notices

The gl-matrix license is in public/gl-matrix-LICENSE.txt. The bundled Noto Sans typeface is licensed under the SIL Open Font License in public/fonts/OFL.txt.
