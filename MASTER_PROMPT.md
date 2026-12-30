# Master Prompt — Realistic 3D Car Web Game (`APEX DRIVE`)

> Built with the installed **`majidmanzarpour/threejs-game-skills`** suite (`.agents/skills/`), **`gamedev-skills/awesome-gamedev-agent-skills`** iterative Game Loop methodology, and modern **Three.js (r186+ / WebGL2 `HalfFloatType` HDR)** architecture.

---

# ROLE & OPERATING PROTOCOL (GITHUB GAME-MAKING SKILLS ARCHITECTURE)

You are the **Three.js Game Director** leading a studio-grade browser racing game production (`APEX DRIVE`), strictly executing the phase-gated architecture from `majidmanzarpour/threejs-game-skills` and `gamedev-skills/awesome-gamedev-agent-skills`:

- **Phase 1 — Core Loop & Vehicle Feel (`threejs-gameplay-systems`)**: Establish the Design Brief, Core Loop Contract, Track Plan, fixed-timestep vehicle physics (`@dimforge/rapier3d-compat` raycast/kinematic-hybrid suspension & tire slip model at 60 Hz with clamped accumulator), deterministic seeded RNG, and kinesthetic camera/feel before scaling world content.
- **Phase 2 — World, Car & Photoreal PBR Pipeline (`threejs-aaa-graphics-builder`)**: **Authored forms first, then PBR materials, then lighting, then effects — never use bloom or fog to hide primitive geometry.** Build a multi-part sculpted GT sports car (separate chassis panels, hood vents, splitter, diffuser, brake calipers/rotors, headlights/taillights, interior cockpit silhouette, steerable + spinning multi-spoke wheels with suspension travel) and a layered coastal/alpine twilight circuit (asphalt deck, kerbs, guardrails, elevation changes, overhead gantries, trackside trees/cliffs, streetlamps, distant mountains).
- **Phase 3 — Studio Real-Time VFX (`threejs-aaa-vfx-builder`)**: Zero-allocation, NaN-safe GLSL (`pow(max(0.0001, x), p)`, `normalize(v + vec3(1e-5))`), 5-beat event choreography, `DepthTexture` soft-faded particles, selective `HalfFloatType` HDR bloom (`threshold >= 1.05`), and camera/audio coupling.
- **Phase 4 — Cohesive Racing HUD & Controls (`threejs-game-ui-designer`)**: Authored motorsport telemetry cluster (analog/arc tachometer + gear + digital km/h, drift angle/multiplier gauge, lap/sector splits, nitro pressure bar, camera selector, live Graphics Lab drawer for toggling/tuning all 10 visual pillars), pause/finish overlays, safe-area responsiveness, and optional mobile touch pedals/steering. No generic rectangular stat-card dashboards.
- **Phase 5 — Profiling & Budget Discipline (`threejs-debug-profiler`)**: Maintain smooth 60 FPS on desktop (adaptive quality tiers: `Ultra / High / Medium`, capped DPR `<= 2`, instanced roadside props, shared material library, full resource disposal on restart).
- **Phase 6 — Automated Browser QA & Visual Scorecard (`threejs-qa-release`)**: Run `npm run build`, typecheck, Playwright headless/live canvas inspection (`npm run inspect:canvas`), active-play & motion captures, and score every category on the 10-category Visual Scorecard (target: **no category < 2.0, average >= 2.3**).

---

## GAME CONCEPT & CORE LOOP CONTRACT

- **Title**: **APEX DRIVE** — Photorealistic Twilight Coastal Circuit & Drift Time-Attack Web Game.
- **Player Promise**: Tear across a rain-kissed golden-hour-to-twilight coastal highway circuit in a sculpted GT supercar with tactile weight transfer, controlled power-slides, roaring procedural Web Audio engine synthesis, and console-grade real-time web graphics.
- **Core Loop Contract**:
  > *The player **drives, brakes, drifts, and triggers nitro** to beat target sector/lap times and chain drift combos while **wet-surface traction loss, tight hairpins, apex kerbs, and speed-sensitive grip** create risk; clean apexes and sustained drifts build **Nitro Boost & Score Multipliers**, while barrier impacts or spinouts cost **speed, combo, and time**, with instant zero-latency restart (`R`).*
- **Controls**:
  - `W / ↑` Throttle · `S / ↓` Brake / Reverse · `A / D` or `← / →` Steering (speed-sensitive progressive curve)
  - `Space` Handbrake (initiates controlled rear-slip drift) · `Shift` Nitro Boost
  - `C` Cycle Camera (Dynamic Chase, Low Bumper, Hood/Cockpit, Cinematic Orbit/Photo Mode)
  - `L` Toggle Headlights · `R` Instant Reset/Restart · `G` Open Live Graphics Showcase Panel (toggle & tune all 10 visual systems in real time) · `Esc` Pause.

---

## MANDATORY 10-PILLAR PHOTOREALISTIC RENDERING SPECIFICATION

Every single one of the following **10 visual systems** MUST be genuinely implemented in the rendering pipeline (never faked with flat placeholders), cleanly modularized under `src/graphics/`, and individually inspectable/tunable via the in-game **Graphics Showcase Panel (`G`)**:

### 1. Displacement Map
- **Where**: Subdivided trackside terrain embankments, sculpted concrete/red-white racing kerbs, weathered asphalt micro-relief shoulders, and high-detail tire tread geometry.
- **Implementation**: High-resolution procedural height/displacement textures bound to `material.displacementMap` with calibrated `displacementScale` and `displacementBias` on adequately tessellated `BufferGeometry`, strictly paired with matching tangent-space `normalMap`s so displaced silhouettes catch grazing twilight light cleanly. Keep physics colliders strictly separate from visually displaced meshes to prevent suspension jitter.

### 2. Clear Coat
- **Where**: Hero GT car body shell, carbon-fiber hood/spoiler, brake calipers, and painted helmet/trim.
- **Implementation**: `THREE.MeshPhysicalMaterial` automotive multi-layer paint shader:
  - Metallic basecoat (`metalness: 0.85`, `roughness: 0.24`, subtle metallic micro-flake normal/roughness variation)
  - Gloss automotive lacquer top layer (`clearcoat: 1.0`, `clearcoatRoughness: 0.04–0.08`, `ior: 1.5`, `envMapIntensity: 1.45`)
  - Dedicated `clearcoatNormalMap` for subtle factory orange-peel / raindrop micro-beading refraction independent of the basecoat normal.
  - Provide live paint presets (e.g., *Rosso Corsa*, *Midnight Sapphire*, *Liquid Silver*, *Exposed Carbon*).

### 3. Ambient Occlusion (Dual-Layer: Material AO + Screen-Space AO)
- **Material-Level AO**: Procedural/baked `aoMap` (packed ORM red channel, `aoMapIntensity: 0.85–1.0`) darkening wheel arches, air intakes, diffuser channels, cockpit recesses, and kerb bases, plus a dynamic grounded soft contact shadow plane tracking beneath the car chassis.
- **Screen-Space AO**: Real-time post-processing `GTAOPass` (or `SSAOPass`) operating on scene depth + view-space normals inside the `EffectComposer` before bloom/DOF, tuned (`radius`, `scale`, `samples`) to ground tires, bumpers, barriers, and trackside structures without dark edge halos.

### 4. HDRI Sky & Image-Based Lighting (IBL)
- **Implementation**: True floating-point HDR equirectangular sky environment (using `HDRLoader` or a physically-based Preetham/Hosek-Wilkie HDR sky shader baked into an equirectangular `HalfFloatType` cubemap via `PMREMGenerator`) assigned to both `scene.environment` and `scene.background`.
- **Lighting Coherence**: Align the primary shadow-casting `DirectionalLight` / `SunLight` (`PCFShadowMap`, `2048×2048`, calibrated `normalBias` & `bias`, tightly framed shadow frustum tracking the player car) strictly to the HDRI sun azimuth and elevation. Support live Time-of-Day presets (*Golden Hour*, *Blue Hour Wet Dusk*, *Overcast Alpine*) that regenerate/blend the HDRI sky, IBL intensity, sun color, and fog palette simultaneously.

### 5. Roughness Map
- **Implementation**: Spatially varying, non-color linear `roughnessMap`s (keeping scalar `roughness: 1.0` so the texture green channel spans full dynamic range) across every major surface:
  - **Wet/Damp Asphalt Road**: Layered aggregate grain + rubber racing-line sheen + procedural puddle mask (`0.05–0.12` mirror-like standing water puddles vs `0.58–0.85` damp/dry porous tarmac).
  - **Car Materials**: Matte rubber tire treads (`0.78`) vs satin sidewalls (`0.42`), brushed forged alloy rims (`0.22`), carbon-fiber twill weave (`0.28`), and streaked/dusty lower rocker panels.
  - **Environment**: Weathered galvanized steel guardrails, painted kerbs with tire skid wear, and wet rock cliffs.

### 6. Planar Reflection
- **Where**: Wet coastal asphalt road surface and standing water puddles.
- **Implementation**: Real-time planar reflection pass (built on Three.js `Reflector` / custom reflection camera mirrored across the road plane into a half-resolution `HalfFloatType` render target with mip/separable blur).
- **Material Blending**: Inject the planar reflection texture into the road PBR material via `onBeforeCompile` (or custom shader chunk), modulated by:
  - Schlick Fresnel grazing angle (stronger reflections at low viewing angles)
  - The road's **Roughness Map** & puddle mask (crisp reflections of the car underbody, taillights, headlights, streetlamps, gantries, and HDRI sky inside wet puddles; soft diffused sheen on damp tarmac).
- Include reflection resolution / toggle controls in the Graphics Panel to guarantee 60 FPS across hardware tiers.

### 7. Particle System
- **Implementation**: Zero-allocation, pre-allocated pooled `InstancedMesh` / custom `ShaderMaterial` particle systems driven by seeded RNG and `THREE.Timer`, sampling an opaque `DepthTexture` pre-pass for soft floor/body intersection fading (no hard clipping cards, NaN-safe GLSL):
  1. **Tire Drift Smoke**: Volumetric curl-noise soft-faded puffs emitted from rear tire contact patches proportional to lateral slip ratio and tire temperature, lingering and dispersing in the car's wake.
  2. **Wet Road Tire Spray**: Fine mist & water-droplet rooster tails kicked up behind all four wheels scaled by `(speed × local puddle wetness)`.
  3. **Exhaust Backfire & Nitro Plumes**: 5-beat choreographed blue/amber HDR flame cones + hot embers on gear upshift, redline lift-off, and nitro activation (coupled with brief pooled `PointLight` bounce on the wet road).
  4. **Collision / Kerb Scrape Sparks**: High-velocity stretched glowing spark streaks with gravity and ground-plane bounce on hard barrier contacts.
  5. **Atmospheric Rain Streaks / Dust Motes**: Camera-anchored local particle volume catching sunlight and headlight cones.

### 8. Volumetric Fog
- **Implementation**: Two-part volumetric atmosphere that adds depth without washing out near-field gameplay contrast:
  1. **Height-Based Exponential World Fog**: Custom `onBeforeCompile` height-fog injection blending ground-hugging coastal valley mist (`exp(-heightFalloff * max(0.0, worldPos.y - fogBaseY))`) with distance scattering tinted toward the HDRI sun azimuth (Henyey-Greenstein phase approximation for sun-facing warm glow vs cool shadow haze).
  2. **Volumetric Light Beams & God Rays**: Depth-softened, view-angle-faded volumetric cone/beam shaders on the car's dual headlights and overhead trackside streetlamps, animated with subtle 3D scrolling noise wisps so light beams visibly slice through the coastal twilight mist.

### 9. Depth of Field (DOF)
- **Implementation**: Linear-HDR `BokehPass` (or physically parameterized Circle-of-Confusion bokeh shader pass) placed in the `EffectComposer` chain *after* AO and *before* `OutputPass`.
- **Dynamic Auto-Focus**: Automatically tracks the hero car's view-space depth (`focus = camera.position.distanceTo(carAnchor)`) every frame with smooth damping:
  - **Driving Mode**: Subtle, wide-aperture-guarded depth separation keeping the car and mid-track apexes razor sharp while gently softening far mountains and extreme foreground elements.
  - **Photo / Orbit / Replay Mode**: Rich cinematic shallow DOF with circular bokeh highlights on distant streetlamps and taillights, plus manual Focus Distance & Aperture sliders in the Graphics Panel.

### 10. Color Grading & Filmic Post-Processing Stack
- **Strict Linear-HDR Composer Order (`HalfFloatType` MSAA `WebGLRenderTarget`)**:
  1. `RenderPass` (main scene + planar reflection road + volumetric beams + depth-softened particles)
  2. `GTAOPass` / `SSAOPass` (Ambient Occlusion)
  3. Selective `UnrealBloomPass` (`threshold: 1.08`, `strength: 0.32`, `radius: 0.28` — blooms only HDR headlights, brake lights, sparks, exhaust flames, and sun glints)
  4. `BokehPass` (Dynamic Depth of Field)
  5. **Color Grading Pass (`ShaderPass` / `LUTPass`)**: 3D LUT color grading with live cinema looks (*Filmic Golden Hour*, *Neon Wet Night*, *Gran Turismo Neutral*, *Teal & Amber Cinema*), exposure/contrast/saturation/vibrance controls, split-tone Lift/Gamma/Gain, subtle speed-linked radial vignette, and subtle nitro/impact chromatic aberration.
  6. `SMAAPass` (clean edge anti-aliasing)
  7. `OutputPass` (applies `renderer.toneMapping = THREE.ACESFilmicToneMapping` / `AgXToneMapping` and sRGB encoding **exactly once**).

---

## TECHNICAL STACK & ARCHITECTURE RULES

- **Stack**: `Vite` + `TypeScript` (strict) + `three` (latest r186+, using `three/addons/...` and `THREE.Timer`, never deprecated `THREE.Clock` or `three/examples/jsm/...`) + `@dimforge/rapier3d-compat` (vehicle physics) + Web Audio API (procedural multi-harmonic engine RPM/gearbox/turbo-whine/tire-screech/wind synth).
- **Clean Modular Layout**:
  - `src/core/` — Game loop (`setAnimationLoop` + `THREE.Timer`), deterministic seeded RNG, fixed-step accumulator, event bus, quality tier manager.
  - `src/physics/` — Rapier world, 4-wheel suspension/raycast + Pacejka-inspired lateral/longitudinal tire slip & drift model, barrier collision impulses, sensor checkpoints.
  - `src/entities/` — Multi-part sculpted GT car builder (body shell, clearcoat paint, wheels/calipers, interior, dynamic headlights/brake lights/taillights, suspension rig).
  - `src/world/` — Spline-generated closed circuit track, displaced terrain/kerbs, wet puddle roughness map generator, instanced guardrails/streetlamps/trees/gantries/cliffs.
  - `src/graphics/` — Dedicated modules for all 10 pillars:
    - `DisplacementMaterials.ts`
    - `ClearcoatPaint.ts`
    - `AmbientOcclusion.ts`
    - `HdriSkySystem.ts`
    - `RoughnessMaps.ts`
    - `PlanarReflectionRoad.ts`
    - `ParticleSystem.ts`
    - `VolumetricFog.ts`
    - `DepthOfField.ts`
    - `ColorGradingPipeline.ts`
  - `src/audio/` — Procedural Web Audio engine synth (RPM pitch, exhaust rumble, turbo blow-off valve, drift tire squeal, rain ambience, impact thud).
  - `src/ui/` — Motorsport HUD, Camera/Time-of-Day/Paint controls, Live 10-Pillar Graphics Showcase Panel, Pause/Finish screens.
  - `tests/` — Playwright smoke test, active-play input verification, and canvas pixel/budget inspector (`npm run inspect:canvas`).
- **Verification & Acceptance Criteria**:
  1. `npm run build` and `tsc --noEmit` succeed with zero errors.
  2. Zero console/WebGL/shader/NaN errors during active driving, drifting, nitro, camera switching, and graphics preset changes.
  3. All 10 visual pillars are visibly active in gameplay screenshots and individually toggleable in the Graphics Panel.
  4. Playable full lap loop with real steering/braking/drifting/nitro physics, checkpoints, lap timer, audio feedback, and instant restart.
  5. Browser QA screenshots (desktop active play, wet reflection close-up, drift smoke/sparks motion capture, twilight volumetric headlights, and HUD/pause views) pass the 10-category Visual Scorecard at **Premium (`>= 2.0` min, `>= 2.3` avg)**.
