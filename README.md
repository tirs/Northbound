# Northbound

## Glacial Lake opening, version 0.1.0

Mara Voss and her search dog Kite are stranded beside a damaged aircraft. Recover the emergency kit, track the medical pack, treat Kite and get a fire going before the cold wins.

This is the playable opening of Chapter 1. The build ends at First light. The six-chapter campaign, complete progression system and final art and audio passes remain in development planning.

## Play

Open the separate Northbound.html in a desktop browser with WebGL 2 enabled. It contains the game code, fonts, textures and seven 3D assets. It needs no server. Browser policies can limit the persistence of local-file storage. Use the web build over HTTPS for an installable version and more reliable saves.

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

Kite can heel, scout, track, fetch, stay, guard or offer comfort. Track locates the medical supplies. Fetch becomes useful at the treeline. The fire warms Mara while she stays nearby. The closer the storm gets, the less visibility she has. The amber, white and blue meters show warmth, stamina and trust. Progress saves after objectives. A new game replaces the previous checkpoint when the introduction ends.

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

The optional Playwright smoke test exercises title, introduction, interactions, pack, command wheel and checkpoint reload with two viewport sizes. It requires Chromium with WebGL 2 support and an available localhost port 4173. It saves screenshots under test-results.

```sh
npx playwright install chromium
npm run build
npm run verify
```

## Implementation

- TypeScript and Vite bundle a WebGL 2 renderer. Babylon.js 9 and Havok were unavailable in the build environment. Neither dependency is included. Movement uses kinematic collision shapes and precomputed safe routes. A future engine port should preserve the GLB assets, animation names, game state and behavior tests.
- The backdrop is a panoramic image behind the navigable lake. Its reflection is sampled by the ice shader. Mara, Kite, the wreck, salvage, trees, rocks, fire and shelter are rendered in 3D. The menu illustration, distant mountains and ice surface texture are generated artwork.
- The camera has three opening shots and shorter views during interactions. Lighting includes a shadow map, directional sunlight, fog, simulated dusk, firelight, falling snow, smoke and breath. Adaptive resolution is the default. Full HD targets a 1920-pixel long edge and Ultra HD targets 3840. Performance depends on the hardware.
- Sound uses a live Web Audio mix of synthesized wind, footsteps, ice, fire and companion sounds. Dialogue appears as captions. Recorded voices, motion capture, strand-level fur and a finished score are outside this build.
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

The Blender 5.3 generators recreate the editable scenes locally. These commands regenerate the corresponding GLBs and can overwrite the generated blend files. Keep edits to the blend files under version control before regeneration.

```sh
blender -b --factory-startup --python assets/blender/mara.py
blender -b --factory-startup --python assets/blender/kite.py
blender -b --factory-startup --python assets/blender/wreck.py
blender -b --factory-startup --python assets/blender/camp.py
```

Each glTF model faces positive Z with Y up. Use embedded geometry, normals and vertex colors. Skins can have up to 52 joints. Keep movement clips in place. The engine handles root translation.

## Verification and limitations

The production build and 15 Node tests passed. Two simulated 42-action playthroughs reached First light in the bundled export at 800 by 450 and 844 by 390. These used a simulated DOM, software Mesa rendering and accelerated travel with intermediate draws skipped. The simulation tested the objective sequence, controls and checkpoint flow without external requests. It does not measure frame rate, browser layout or physical touch accuracy.

A separately rendered 23-second showcase uses scripted views of the game renderer at 1920 by 1080 and 24 fps. It uses the in-game sound generators in an offline mix. It is not a benchmark of real-time device performance.

Chromium could not launch in the build sandbox, and the connected browser blocked local-file navigation. Browser smoke tests, actual Web Audio playback, offline installation and physical phone and tablet performance remain unverified. Trees near camp and small decorative objects have simplified or absent collision. The close interaction camera may intersect scenery at unusual approach angles.

## Third-party notices

The gl-matrix license is in public/gl-matrix-LICENSE.txt. The bundled Noto Sans typeface is licensed under the SIL Open Font License in public/fonts/OFL.txt.
