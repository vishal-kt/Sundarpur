# MASTER DEVELOPMENT PROMPT — INDIAN VILLAGE OPEN-WORLD 3D GAME

You are a senior 3D game engineer, Three.js specialist, gameplay programmer, technical artist, and performance engineer. Build a polished, playable, third-person open-world countryside game that runs directly in a desktop web browser.

Your task is to IMPLEMENT the game, not merely describe it, produce a mockup, or return a static scene.

## 1. Core deliverable and non-negotiable constraints

Create one self-contained file named `index.html` containing the complete game.

Requirements:
- The final `index.html` must be under **15 MB**.
- Use **Three.js** for rendering and JavaScript for gameplay.
- The game must run directly in a modern desktop browser. Prefer opening `index.html` directly with `file://`; if browser module restrictions make that impossible, provide the smallest possible local static-server command, but do not require a backend.
- No external 3D models, textures, images, audio files, fonts, asset packs, APIs, databases, or runtime network requests.
- No external asset URLs and no CDN dependency at runtime.
- All scene assets must be generated procedurally using Three.js geometry, materials, CanvasTexture generated at runtime, and shaders where useful.
- Bundle the required Three.js runtime into the HTML itself (for example, build/bundle the chosen Three.js version and inline the resulting library code). Do not leave an import map or remote script dependency. Keep the final file below 15 MB.
- No React, Vue, Angular, game engine, or build step should be required to play the delivered HTML.
- Use WebGLRenderer, sensible antialiasing, physically plausible lighting, shadows where affordable, fog, tone mapping, and responsive resizing.
- The final result must be an actual interactive game with a controllable player, collision, camera, world, HUD, minimap, and gameplay loop.
- Do not leave TODOs, pseudocode, placeholder buttons, or unimplemented advertised features.
- If a feature must be simplified to meet performance or file-size constraints, implement a working simplified version rather than omitting it.

Before coding, briefly outline your implementation plan and key technical decisions. Then implement the complete game and provide the final `index.html` plus concise run instructions.

## 2. Visual direction — understand the reference screenshot

Use the supplied screenshot as the primary visual composition reference, not as a source of external assets. Recreate its overall feeling and framing:

- A third-person rider viewed from behind, positioned near the lower centre of the screen.
- A broad, gently curving dirt track leading from the foreground into the middle distance.
- A reflective blue-green pond beside the road, with ducks or other water birds.
- Rolling green hills, grass, flower fields, scattered trees and distant atmospheric mountains.
- A large, memorable landmark on the horizon, framed by dramatic clouds.
- Tall windmills and electricity transmission structures as silhouettes against the sky.
- A colourful, bright, inviting open-world environment with cinematic depth.
- A clear, readable game HUD in the corners.

Translate this into an unmistakably Indian rural landscape. Do not make it look like a European village or a generic fantasy map.

### Indian countryside art direction

Build a fictional North Indian village inspired by the countryside of Uttar Pradesh. Keep it attractive, warm, lively, and slightly stylized-realistic.

Include:
- Broad mustard fields with small yellow flowers.
- Wheat fields and green crop plots in neat irregular rows.
- Earthen village roads with tyre tracks, small stones and dusty edges.
- A village pond with reeds, muddy banks, lily pads and animated water.
- Cows, buffaloes, calves, goats, chickens and street dogs.
- Neem, mango, banyan and peepal-inspired trees with varied silhouettes.
- Traditional village homes: plastered walls, brick details, courtyards, tiled or flat roofs, small verandas and painted doors.
- A small kirana shop / tea stall with a shaded front, benches and simple signboard.
- A hand pump, charpai, haystacks, clay pots, grain sacks and farm tools.
- Tractor, bullock cart, bicycles, parked motorbike and farm equipment as environmental props.
- Concrete electricity poles, overhead wires and at least one large transmission tower.
- A temple or old fort-like landmark on a distant rise. It can have a dramatic silhouette, but it must feel grounded in the Indian setting.
- Optional distant windmills or water-pumping structures, while retaining Indian village character.
- Birds in the sky and ducks on the pond.

Use tasteful details and avoid overcrowding. The world should feel like a place that can be explored, not a collection of unrelated objects.

## 3. World layout and level design

Create a compact but convincing open-world map, approximately 700 m × 700 m in game-world scale. The player should be able to explore freely without immediately reaching an invisible edge.

Organize the world into connected areas:

1. **Village entrance:** A dirt road, a welcome sign in English/Hindi-style lettering, a few homes, a tea stall and trees.
2. **Central village:** A small cluster of homes, a kirana shop, hand pump, charpais, a courtyard, parked bicycles and villagers' animals.
3. **Farm belt:** Mustard and wheat fields, irrigation channels, haystacks, a tractor and farm paths.
4. **Pond area:** A prominent pond close to a curved dirt road, reeds, ducks, a small ghat/steps and trees.
5. **Open countryside:** Rolling green hills, scattered trees, power lines, a transmission tower and distant mountains.
6. **Landmark area:** A distant Indian temple/fort on a hill, visible from several points in the map.
7. **Optional river or canal:** A narrow watercourse with a small crossing or bridge.

### Road design
- Main road should curve naturally around the pond and connect the village to the farms.
- Add smaller branching paths to homes, fields and the pond.
- Use custom BufferGeometry or a suitable procedural mesh for roads, including slight elevation changes.
- Use a dirt material made procedurally with canvas or shader noise; do not use an external texture.
- Road width should be wide enough for a bicycle and tractor.
- Add subtle wheel tracks, scattered stones and grassy shoulders.
- Avoid a perfectly straight grid layout.

### Terrain
- Generate a smooth height field with layered noise or deterministic mathematical functions.
- Create rolling hills, shallow dips, pond basin and raised areas.
- Ensure buildings and major roads sit sensibly on the terrain.
- Use a deterministic random seed so the same world is generated every time.
- Use instancing for repeated grass, flowers, crops, trees and small props.
- Add distance-based detail reduction and fog to hide the world boundary naturally.

## 4. Player character and vehicle

The reference shows a rider on a bicycle. Make the bicycle the primary way to travel.

### Main character
Create a recognizable third-person rural explorer using procedural geometry:
- Human-shaped body with torso, head, arms, legs and hands.
- Indian-inspired everyday clothing: shirt or kurta, dark trousers and practical footwear.
- A scarf or light cloth accessory that moves subtly while riding.
- Hair/head shape and simple facial features; the character is viewed mainly from behind, so prioritize silhouette and proportions.
- Use separate body parts and pivots so movement can be animated.
- Add idle, pedalling, turning and braking animations.
- Character must remain correctly seated and aligned with the bicycle.

Do not use a primitive sphere as the entire character. Build a coherent low-poly/stylized human model from multiple shapes.

### Bicycle
Build a detailed procedural bicycle:
- Two wheels with rims, spokes, tyres and hubs.
- Frame tubes, handlebar, fork, seat, pedals, chain approximation and rear carrier.
- Front wheel turns with steering.
- Wheels rotate according to travel speed.
- Pedals and legs animate while moving.
- Bicycle leans slightly into turns.
- Suspension is not necessary, but add subtle motion over uneven terrain.
- Bicycle must cast a shadow when shadows are enabled.

### Optional future vehicle support
Structure vehicle logic so a tractor or motorbike can be added later, but do not sacrifice the bicycle implementation. If feasible, add one parked tractor as scenery only in this version.

## 5. Camera and controls — GTA-inspired third-person feel

Use a smooth over-the-shoulder / chase camera behind the rider.

### Mouse
- Click the game viewport to lock the pointer using Pointer Lock API.
- Mouse movement rotates camera yaw and pitch.
- Clamp pitch to prevent flipping or looking beneath the ground.
- Camera follows smoothly using damping/lerp.
- Camera collision should prevent it from clipping through walls, trees or terrain as much as practical.
- Press Escape to release pointer lock and show/pause the pause overlay.
- Provide a visible hint explaining how to click to capture the mouse.

### Keyboard controls
Implement these controls and show them in an in-game help panel:

| Input | Action |
|---|---|
| W / Arrow Up | Pedal / accelerate forward |
| S / Arrow Down | Brake; reverse slowly when stopped |
| A / Arrow Left | Steer left |
| D / Arrow Right | Steer right |
| Mouse | Rotate camera |
| Shift | Sprint / faster pedalling boost |
| Space | Handbrake / quick brake |
| E | Interact with nearby object or animal |
| C | Toggle camera distance / view |
| M | Toggle larger map |
| H | Toggle controls/help |
| P or Escape | Pause / resume |
| R | Reset bicycle to safe position |

Important:
- Prevent browser scrolling when gameplay keys are pressed.
- Handle keydown and keyup correctly; movement must stop on key release.
- Handle window blur and pointer-lock loss safely.
- Do not make the player accelerate uncontrollably.
- Add acceleration, friction, braking, speed limits and steering response.
- Make controls responsive but not twitchy.

### Gameplay movement
- Bicycle accelerates gradually.
- Steering response scales with speed.
- Turning at high speed causes a small controlled lean.
- Braking reduces speed smoothly.
- Reverse is slow and only available near zero speed.
- Player and bicycle follow the terrain height.
- Use collision checks against buildings, large trees, rocks, fences and other solid props.
- Prevent the bicycle from passing through the pond or leaving the playable area.
- Add a reset action if the player gets stuck.

## 6. Camera presentation

- Default camera: behind and slightly above the rider, with the rider visible from head to wheels.
- Keep the rider near the lower-centre portion of the screen.
- Use a perspective camera with a cinematic but playable field of view.
- Add smooth camera follow, damping and a little speed-based camera pullback.
- Camera should not rotate with every tiny steering movement; use smooth interpolation.
- Provide at least two camera distances toggled with C.
- Optional subtle camera bob at higher speed, but do not make the view nauseating.
- Ensure the character does not fill too much of the screen or disappear behind the HUD.

## 7. Animals and ambient life

Animals are essential to the Indian village identity. They must be visible, animated and placed naturally.

Create procedural low-poly models with separate body parts and simple rigs/transform animations.

### Required animals
- Cows: several body colour patterns, horns, ears, tail and four legs.
- Buffaloes: dark bodies, curved horns, slow grazing or standing animation.
- Dogs: at least two street dogs, with tail movement and occasional walking.
- Goats: small groups near homes or fields.
- Chickens: small groups near courtyards.
- Ducks: swimming on the pond.

### Behaviour
Use lightweight finite-state behaviour:
- Idle / stand.
- Graze / peck.
- Walk within a small home area.
- Turn toward the player when close.
- Dogs may wander and occasionally sit.
- Animals should not wander into the pond or far outside their designated area.
- Keep their movement gentle and believable.
- Do not allow animals to block the player permanently.
- Use simple proximity detection for interactions.

When the player approaches and presses E:
- Display a contextual message, such as “Cow — grazing peacefully” or “Dog — resting in the shade”.
- Optionally play a synthesized, low-volume sound using Web Audio API only if implemented cleanly.
- No external audio files.

## 8. Environment animation and atmosphere

Make the world feel alive:
- Wind moves crop tops, flowers and tree foliage gently.
- Clouds drift slowly.
- Water has animated ripples and subtle reflections or a convincing procedural approximation.
- Ducks glide slowly and leave subtle wake rings.
- Windmill blades rotate slowly.
- Birds move across the sky in small flocks.
- Electricity wires may have a subtle sag, but must remain static enough to avoid visual noise.
- Grass and flowers sway with small vertex or group motion.
- Add a few floating dust motes near the road in sunlight.
- Add a warm directional sun, ambient sky light and soft fog.
- Use a bright daytime sky with blue tones, soft white clouds and atmospheric distance haze.
- Add optional time-of-day presets only if they do not compromise the core scene. Default must be clear, sunny daytime.

Avoid excessive bloom, overexposure, heavy motion blur or dark colour grading. The scene should remain readable.

## 9. HUD and GTA-style interface

Create a clean game HUD that does not obscure the scene.

### Bottom-left speedometer
- Circular or semi-circular speed gauge.
- Display current speed in km/h.
- Needle or progress arc responds to bicycle speed.
- Include a clear numeric speed readout.
- Use a small bicycle icon or label if practical.
- Avoid displaying a car-style high-speed range; bicycle speeds should be believable.

### Bottom-right minimap
- Circular minimap with a border and subtle background.
- Show player position as a directional arrow.
- Show the main road, pond, village cluster, fields and landmark as simplified shapes.
- Rotate the map with player heading or keep north fixed with a rotating player arrow; choose one and make it clear.
- Add a north indicator.
- Add a small legend or nearby landmark labels when the map is expanded.
- The minimap must represent the actual generated world layout, not random decorative dots.
- Press M to expand/collapse the map.
- Implement the map using a 2D canvas overlay or a second top-down Three.js render. Prefer a lightweight 2D canvas for performance.

### Other HUD elements
- Top-left: small fictional village name, e.g. “SUNDARPUR” or “NANDGAON”.
- Top-right: compact time/weather indicator, if implemented.
- Bottom or side: contextual interaction prompt when near an animal or object.
- Brief control hint on first launch.
- Pause overlay with Resume, Restart and Controls.
- Optional objective text: “Explore the village”.
- Keep typography crisp and readable.
- Use CSS and generated canvas graphics; do not load fonts externally.

## 10. Interactions and small gameplay loop

The game should have a simple purpose beyond riding around.

Implement:
- Free exploration as the main mode.
- Proximity-based interaction with animals, the tea stall, hand pump, pond edge and selected landmarks.
- A small discovery counter: discover the village, pond, farm, temple/fort and tea stall.
- When the player reaches a landmark, show a short notification and mark it discovered on the map.
- Add a simple “Explore Sundarpur” objective.
- Keep the experience relaxing and exploratory, not combat-focused.
- No weapons, crime, missions involving violence or complex NPC dialogue are needed.

## 11. Technical architecture

Keep the code organized even though it is one HTML file. Use clear sections and classes/functions inside the script.

Suggested structure:
- `Game`: initialization, main loop, resize, pause/resume and cleanup.
- `World`: terrain, roads, pond, fields, village layout and landmarks.
- `Player`: character, bicycle, movement and animation.
- `CameraController`: chase camera, mouse look, camera collision and presets.
- `InputManager`: keyboard, mouse and pointer-lock handling.
- `AnimalManager`: animal models, simple AI and interactions.
- `Environment`: trees, grass, crops, flowers, clouds, windmills and birds.
- `HUD`: speedometer, minimap, notifications, controls and pause screen.
- `CollisionWorld`: simple spatial grid or bounding-volume collision checks.
- `AudioManager`: optional Web Audio API-generated ambience, with a mute control.

Use delta time in the animation loop. Clamp unusually large delta times after tab switching to avoid physics jumps.

### Performance requirements
Target:
- Smooth playability at 60 FPS on a reasonably modern integrated-GPU laptop at 1080p where possible.
- Graceful fallback to 30 FPS or reduced detail on weaker hardware.
- Avoid creating new geometries/materials every frame.
- Reuse geometries and materials.
- Use InstancedMesh for repeated grass, flowers, crops, fence posts and distant trees.
- Use a small number of draw calls.
- Use shadow maps selectively; do not enable expensive shadows on every tiny object.
- Use LOD or distance-based visibility for far-away props.
- Limit particle count.
- Avoid hundreds of individual DOM elements.
- Use a capped pixel ratio, such as `Math.min(devicePixelRatio, 1.5)`.
- Add a quality setting: Low / Medium / High, adjusting render scale, shadows, foliage density and draw distance.
- Dispose of resources if rebuilding or restarting the world.
- Ensure there are no major memory leaks.

### Collision implementation
A lightweight collision system is enough:
- Use circles, spheres, capsules or simple bounding boxes.
- Keep a spatial grid for nearby colliders if needed.
- Collide with buildings, large trees, fences, rocks and pond boundaries.
- Do not use a full physics engine unless absolutely necessary; if used, it must be bundled inline and remain within the file-size limit.
- The bicycle should remain grounded and stable.

### Rendering details
- Use ACESFilmicToneMapping or an equivalent tasteful tone-mapping setup.
- Set output colour space correctly.
- Use procedural materials with colour variation.
- Add fog that blends with the sky.
- Use a sky dome or shader with a blue gradient and procedural cloud forms.
- Use simple custom shaders only where they add visible value and are robust across browsers.
- Ensure all important surfaces have sensible normals and no obvious z-fighting.

## 12. Procedural modelling quality bar

Do not create the entire world from cubes. Use varied silhouettes and layered detail.

Examples:
- Trees: trunk + branching limbs + multiple irregular foliage clusters; vary height, shape and colour.
- Houses: walls, roof, veranda, doors, windows, trim, steps and small details.
- Cows: torso, chest, neck, head, muzzle, ears, horns, legs, hooves and tail.
- Dogs: torso, chest, head, muzzle, ears, four legs and tail.
- Bicycle: frame, fork, wheels, spokes, handlebar, seat and pedals.
- Crops: repeated stalks with leaves and seed/flower heads, instanced efficiently.
- Pond: shallow shore gradient, underwater tint, surface, ripples, reeds and lily pads.
- Transmission tower: tapered lattice structure built from beams, with cross braces and insulators.
- Temple/fort: layered silhouette, central shikhara/dome, smaller towers, entry and steps.
- Windmill: tower, hub and four blades.

Stylization should be cohesive. Aim for a polished stylized-realistic game look rather than primitive debug geometry.

## 13. Sound — optional but valuable

If feasible, use Web Audio API to synthesize subtle ambient sounds:
- Soft countryside wind.
- Birds chirping.
- Pond ambience.
- Bicycle bell on a key press, e.g. B.
- Very subtle bicycle chain / rolling sound while moving.

All sound must be generated in code. Include a mute toggle and respect browser autoplay restrictions. The game must remain fully playable with sound disabled.

## 14. User experience and accessibility

- Add a loading screen with progress or staged initialization.
- Add a start screen with game title: “SUNDARPUR — Village Ride”.
- Include a Play button; do not start pointer lock until the player clicks Play.
- Explain mouse capture and Escape behaviour.
- Provide a control reference panel.
- Include pause/resume and restart.
- Make HUD legible at common desktop resolutions.
- Support window resizing.
- Do not require account creation, network access or permissions other than optional pointer lock.
- Add a simple touch-friendly fallback only if practical; primary target is keyboard and mouse desktop play.

## 15. Acceptance checklist — test before delivery

Do not claim completion until these are checked:

### File and runtime
- [ ] There is exactly one final playable `index.html`.
- [ ] File size is below 15 MB.
- [ ] No external network requests are required.
- [ ] No missing assets or console-breaking errors.
- [ ] Game starts in a modern desktop browser.
- [ ] Resize works correctly.

### World and visuals
- [ ] Indian village environment is immediately recognizable.
- [ ] Main curved dirt road, pond, farms, trees, homes and distant landmark are present.
- [ ] Cows, buffaloes, dogs and other animals are visible.
- [ ] Windmills / electricity structures and power lines are present.
- [ ] Lighting, fog, sky and water create depth.
- [ ] World has enough detail without severe frame-rate drops.

### Gameplay
- [ ] Player is visible from a third-person camera.
- [ ] Bicycle is properly modelled.
- [ ] W/A/S/D and arrow controls work.
- [ ] Mouse camera works after clicking Play.
- [ ] Braking, acceleration, steering and reverse work.
- [ ] Player stays grounded and collides with major obstacles.
- [ ] Reset works if stuck.
- [ ] E interaction works near an animal or landmark.
- [ ] Pause, resume and restart work.

### HUD
- [ ] Speedometer reflects actual speed.
- [ ] Minimap reflects actual map layout and player position.
- [ ] Expanded map toggle works.
- [ ] Controls/help panel works.
- [ ] Notifications and discovery markers work.

### Performance
- [ ] No obvious memory leak during extended play.
- [ ] No per-frame geometry/material creation.
- [ ] Quality settings work.
- [ ] Frame rate is acceptable on a typical laptop.

## 16. Development priorities and fallback strategy

Prioritize in this order:

1. A stable Three.js scene and terrain.
2. A good-looking Indian village composition.
3. A properly controllable bicycle and third-person camera.
4. The road, pond, farms and distant landmark.
5. Animals and simple behaviour.
6. HUD, speedometer and functional minimap.
7. Interactions and discovery loop.
8. Extra polish, audio and optional effects.

If time or performance becomes constrained:
- Reduce small prop density before reducing the quality of the main road, pond, player or bicycle.
- Use simplified but recognizable animal models rather than omitting animals.
- Use a canvas minimap rather than a costly second scene render.
- Use procedural sky/clouds rather than external sky textures.
- Preserve the single-file and offline requirements.
- Never replace the playable game with a static screenshot or a non-interactive flythrough.

## 17. Final response expected from the coding agent

When finished, provide:
1. The complete `index.html` file.
2. Its exact file size.
3. A concise list of implemented features.
4. Exact instructions to run it locally.
5. Any known limitations stated honestly.
6. Confirmation that external assets/network requests are not needed.

**Final instruction:** Build the complete game now. Make sensible engineering decisions without asking me to choose every small detail. The visual target is a beautiful Indian village countryside ride with the camera, road, pond and horizon composition of the supplied screenshot, combined with GTA-inspired third-person keyboard-and-mouse controls and a functional minimap. Deliver a genuinely playable, polished prototype in one HTML file under 15 MB.
