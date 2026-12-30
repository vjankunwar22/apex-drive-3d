import * as THREE from 'three';
import { createRenderer, resizeRenderer } from '../core/Renderer';
import { InputController } from '../core/InputController';
import { TrackSpline } from '../core/TrackSpline';
import { VehiclePhysics } from '../physics/VehiclePhysics';
import { createProceduralTexturePack, type ProceduralTexturePack } from '../graphics/ProceduralTextures';
import { HdriSkySystem } from '../graphics/HdriSkySystem';
import { PlanarReflectionRoad } from '../graphics/PlanarReflectionRoad';
import { VolumetricFogSystem } from '../graphics/VolumetricFog';
import { ParticleSystem } from '../graphics/ParticleSystem';
import { PostProcessingPipeline } from '../graphics/PostProcessingPipeline';
import { GtCar } from '../entities/GtCar';
import { CircuitWorld } from '../world/CircuitWorld';
import { CameraRig } from '../systems/CameraRig';
import { AudioSystem } from '../systems/AudioSystem';
import { Hud } from '../systems/Hud';
import { createSeededRandom } from '../utils/random';
import {
  BIOME_PRESETS,
  HANDLING_PRESETS,
  PAINT_PRESETS,
  createDefaultGraphicsSettings,
  type BiomeId,
  type GraphicsSettings,
  type HandlingModeId,
  type PaintPresetId,
} from '../types/config';

const BIOME_ORDER: BiomeId[] = ['golden-twilight', 'tokyo-night', 'alpine-mist'];
const HANDLING_ORDER: HandlingModeId[] = ['simcade-drift', 'strict-grip', 'arcade-nitro'];

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(52, 1, 0.2, 2200);

  private readonly track = new TrackSpline();
  private readonly physics: VehiclePhysics;
  private readonly textures: ProceduralTexturePack;
  private readonly hdriSky: HdriSkySystem;
  private readonly volumetricFog: VolumetricFogSystem;
  private readonly planarRoad: PlanarReflectionRoad;
  private readonly particles: ParticleSystem;
  private readonly postProcessing: PostProcessingPipeline;
  private readonly car: GtCar;
  private readonly world: CircuitWorld;
  private readonly cameraRig: CameraRig;
  private readonly audio = new AudioSystem();
  private readonly input: InputController;
  private readonly hud: Hud;

  private currentBiomeId: BiomeId = 'golden-twilight';
  private currentHandlingId: HandlingModeId = 'simcade-drift';
  private currentPaintId: PaintPresetId = 'rosso-corsa';
  private readonly settings: GraphicsSettings;

  private rng = createSeededRandom(42);
  private frame = 0;
  private elapsed = 0;
  private fps = 60;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private backfireDecay = 0;
  private impactPulse = 0;

  private started = false;
  private paused = false;
  private pausedForScreenshot = false;
  private reducedMotion = false;
  private maxDpr = 1.25;

  private readonly scratchWheelPos = new THREE.Vector3();
  private readonly scratchExhaustPos = new THREE.Vector3();
  private readonly scratchBackDir = new THREE.Vector3();
  private readonly reflectionHidden: THREE.Object3D[] = [];

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = createRenderer(canvas);
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 0.84;

    const initialBiome = BIOME_PRESETS[this.currentBiomeId];
    this.settings = createDefaultGraphicsSettings(initialBiome);

    this.physics = new VehiclePhysics(this.track);
    this.textures = createProceduralTexturePack();

    // Initialize all 10 Photorealistic Visual Pillars
    this.hdriSky = new HdriSkySystem(this.renderer, this.scene);
    this.volumetricFog = new VolumetricFogSystem(this.scene);
    this.planarRoad = new PlanarReflectionRoad(
      this.renderer,
      this.textures.asphaltMap,
      this.textures.asphaltNormalMap,
      this.textures.asphaltRoughnessMap,
      this.textures.asphaltAoMap,
      this.textures.asphaltDisplacementMap,
    );
    this.particles = new ParticleSystem(
      this.textures.smokeParticleMap,
      this.textures.sparkParticleMap,
      this.rng,
    );

    this.car = new GtCar(
      this.textures,
      this.volumetricFog.getHeadlightBeamMaterial(),
      PAINT_PRESETS[this.currentPaintId],
    );
    this.world = new CircuitWorld(
      this.track,
      this.textures,
      this.planarRoad,
      this.volumetricFog.getStreetLampBeamMaterial(),
      this.rng,
    );

    this.scene.add(this.world.group);
    this.scene.add(this.car.root);
    this.scene.add(this.particles.group);

    // Exclude additive cones from planar reflection to keep puddle reflections ultra-clean
    this.reflectionHidden.push(this.car.volumetricBeamsGroup, this.world.volumetricConesGroup);

    this.cameraRig = new CameraRig(this.camera, canvas);

    resizeRenderer(this.renderer, this.camera, this.maxDpr);
    this.postProcessing = new PostProcessingPipeline(this.renderer, this.scene, this.camera);

    this.input = new InputController({
      onCycleCamera: () => this.cycleCamera(),
      onToggleHeadlights: () => this.toggleHeadlights(),
      onReset: () => this.resetRun(),
      onToggleGraphicsLab: () => this.hud.toggleGraphicsLab(),
      onToggleRouteMap: () => this.hud.toggleRouteMap(),
      onTogglePause: () => this.togglePause(),
      onSelectBiomeIndex: (i) => this.selectBiome(BIOME_ORDER[i % BIOME_ORDER.length]),
      onSelectHandlingIndex: (i) => this.selectHandling(HANDLING_ORDER[i % HANDLING_ORDER.length]),
      onUserGesture: () => {
        this.audio.unlock();
        if (!this.started) {
          this.startPlay();
        }
      },
    });

    this.hud = new Hud(this.track, this.settings, {
      onSelectBiome: (id) => this.selectBiome(id),
      onSelectHandling: (id) => this.selectHandling(id),
      onSelectPaint: (id) => this.selectPaint(id),
      onCycleCamera: () => this.cycleCamera(),
      onToggleHeadlights: () => this.toggleHeadlights(),
      onToggleMute: () => this.toggleMute(),
      onReset: () => this.resetRun(),
      onStartPlay: () => this.startPlay(),
      onResume: () => this.setPaused(false),
      onTeleportChowk: (chowkId) => this.teleportToChowk(chowkId),
      onSettingsChanged: () => this.applyAllGraphicsSettings(),
    });

    // Apply initial biome, car sync & camera snap
    this.applyAllGraphicsSettings(true);
    this.car.syncFromTelemetry(this.physics.telemetry, 0);
    this.hdriSky.updateTarget(this.physics.telemetry.position);
    this.cameraRig.snapTo(this.physics.telemetry);
    this.syncHudPresets();
    this.installTestHooks();
    this.publishDiagnostics();
  }

  start(): void {
    let lastTime = performance.now();
    this.renderer.setAnimationLoop((now: number) => {
      // Use direct rAF timestamp with safe fallback (resilient against Brave timer coarsening)
      const current = typeof now === 'number' && now > 0 ? now : performance.now();
      const rawDt = (current - lastTime) / 1000;
      lastTime = current;
      const dt = rawDt > 0 && rawDt < 0.25 ? Math.min(rawDt, 0.05) : 1 / 60;
      this.update(dt);
      this.render();
    });
  }

  private startPlay(): void {
    this.audio.unlock();
    this.started = true;
    this.hud.setStartOverlayVisible(false);
    this.hud.showToast('KATHMANDU RING ROAD — Hold SPACE to Drift · M for Full Map');
  }

  private teleportToChowk(chowkId: string): void {
    const dest = this.track.getChowkSpawn(chowkId);
    if (!dest) return;
    if (!this.started) this.startPlay();
    this.physics.teleportTo(dest.position, dest.heading);
    this.particles.clear();
    this.car.syncFromTelemetry(this.physics.telemetry, 0);
    this.cameraRig.snapTo(this.physics.telemetry);
    this.hud.showToast(`📍 ${dest.chowk.name} — ${dest.chowk.landmarkName}`);
  }

  private togglePause(): void {
    if (!this.started) return;
    this.setPaused(!this.paused);
  }

  private setPaused(paused: boolean): void {
    this.paused = paused;
    this.hud.setPauseOverlayVisible(paused);
  }

  private selectBiome(id: BiomeId): void {
    this.currentBiomeId = id;
    const biome = BIOME_PRESETS[id];
    this.settings.sunElevation = biome.sunElevation;
    this.settings.hdriEnvIntensity = biome.envIntensity;
    this.settings.roadWetness = biome.wetness;
    this.settings.fogDensity = biome.fogDensity;
    this.settings.colorGradingLook = biome.defaultLook;
    this.settings.exposure = biome.defaultExposure;
    this.car.setHeadlights(biome.headlightsDefaultOn, this.settings.volumetricFogEnabled);
    this.applyAllGraphicsSettings(true);
    this.hud.syncControlsFromSettings();
    this.syncHudPresets();
    this.hud.showToast(`Atmosphere: ${biome.label}`);
  }

  private selectHandling(id: HandlingModeId): void {
    this.currentHandlingId = id;
    const preset = HANDLING_PRESETS[id];
    this.syncHudPresets();
    this.hud.showToast(`Physics: ${preset.label} — ${preset.shortDesc}`);
  }

  private selectPaint(id: PaintPresetId): void {
    this.currentPaintId = id;
    const paint = PAINT_PRESETS[id];
    this.car.applyPaint(paint);
    this.settings.clearCoatIntensity = paint.clearcoat;
    this.settings.clearCoatRoughness = paint.clearcoatRoughness;
    this.applyAllGraphicsSettings(false);
    this.hud.syncControlsFromSettings();
    this.syncHudPresets();
    this.hud.showToast(`Clear Coat Paint: ${paint.label}`);
  }

  private cycleCamera(): void {
    const next = this.cameraRig.cycleMode();
    this.syncHudPresets();
    this.hud.showToast(`Camera: ${next.toUpperCase()}`);
  }

  private toggleHeadlights(): void {
    const next = !this.car.isHeadlightsOn();
    this.car.setHeadlights(next, this.settings.volumetricFogEnabled);
    this.syncHudPresets();
  }

  private toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.syncHudPresets();
  }

  private resetRun(): void {
    this.physics.reset(true);
    this.particles.clear();
    this.car.syncFromTelemetry(this.physics.telemetry, 0);
    this.cameraRig.snapTo(this.physics.telemetry);
    this.hud.showToast('Car Reset to Start Grid');
  }

  private syncHudPresets(): void {
    this.hud.syncActivePresets(
      this.currentBiomeId,
      this.currentHandlingId,
      this.currentPaintId,
      this.cameraRig.getMode(),
      this.car.isHeadlightsOn(),
      this.audio.isMuted(),
    );
  }

  private applyAllGraphicsSettings(forceSkyRebake = false): void {
    const biome = BIOME_PRESETS[this.currentBiomeId];
    this.hdriSky.apply(biome, this.settings, forceSkyRebake);
    this.volumetricFog.apply(biome, this.settings);
    this.planarRoad.applySettings(this.settings);
    this.world.applyBiomeAndSettings(biome, this.settings);
    this.car.applyGraphicsSettings(this.settings);
    this.particles.setConfig(
      this.settings.particlesEnabled,
      this.settings.particleDensity,
      biome.rainIntensity,
    );
    this.postProcessing.applySettings(this.settings);
  }

  private update(dt: number): void {
    this.frame += 1;

    // Resize renderer & composer smoothly when viewport changes
    if (resizeRenderer(this.renderer, this.camera, this.maxDpr)) {
      const w = Math.max(1, Math.floor(this.canvas.clientWidth));
      const h = Math.max(1, Math.floor(this.canvas.clientHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
      this.postProcessing.setSize(w, h, dpr);
    }

    // Track FPS
    this.fpsAccum += dt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.4) {
      this.fps = this.fpsFrames / this.fpsAccum;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (this.pausedForScreenshot) {
      this.publishDiagnostics();
      return;
    }

    const activeDt = this.paused ? 0 : dt;
    const animDt = this.reducedMotion ? 0 : activeDt;
    this.elapsed += animDt;

    // Input & Physics
    const drivingInput = this.input.update(activeDt);
    if (this.started && !this.paused) {
      this.physics.step(
        activeDt,
        drivingInput,
        HANDLING_PRESETS[this.currentHandlingId],
        this.settings.roadWetness,
      );
    }

    const tel = this.physics.telemetry;
    const events = this.physics.events;

    if (events.backfireIntensity > 0) {
      this.backfireDecay = Math.max(this.backfireDecay, events.backfireIntensity);
    }
    this.backfireDecay = Math.max(0, this.backfireDecay - activeDt * 4.5);

    if (events.impactIntensity > 0) {
      this.impactPulse = Math.max(this.impactPulse, events.impactIntensity);
      this.cameraRig.addTrauma(events.impactIntensity * 0.85);
      this.particles.emitCollisionSparks(
        events.impactPoint.x,
        events.impactPoint.y,
        events.impactPoint.z,
        events.impactIntensity,
      );
    }
    this.impactPulse = Math.max(0, this.impactPulse - activeDt * 3.8);

    if (events.lapCompleted) {
      this.hud.showToast(`LAP ${tel.lap - 1} COMPLETE!`);
    }

    // Sync GT Car Transform & Lights
    this.car.syncFromTelemetry(tel, this.backfireDecay);

    // Emit Pillar 7 Particles (Tire Drift Smoke, Wet Spray, Exhaust Flames)
    if (!this.paused && !this.reducedMotion) {
      // Rear wheels (indices 2, 3) emit billowing drift smoke
      if (tel.slipRatio > 0.14 && tel.speedMs > 5) {
        for (const wi of [2, 3]) {
          this.car.getWheelWorldPosition(wi, this.scratchWheelPos);
          this.particles.emitTireSmoke(
            this.scratchWheelPos.x,
            this.scratchWheelPos.y,
            this.scratchWheelPos.z,
            tel.velocity.x,
            tel.velocity.z,
            tel.slipRatio,
            activeDt,
          );
        }
      }

      // All 4 wheels emit wet asphalt mist spray at speed
      if (tel.wetnessFactor > 0.28 && tel.speedMs > 9) {
        for (let wi = 0; wi < 4; wi++) {
          this.car.getWheelWorldPosition(wi, this.scratchWheelPos);
          this.particles.emitWetSpray(
            this.scratchWheelPos.x,
            this.scratchWheelPos.y,
            this.scratchWheelPos.z,
            tel.velocity.x,
            tel.velocity.z,
            tel.wetnessFactor,
            tel.speedMs,
            activeDt,
          );
        }
      }

      // Twin exhaust tips emit HDR backfire / nitro flames
      if (tel.nitroActive || this.backfireDecay > 0.15) {
        this.car.getBackwardDirection(this.scratchBackDir);
        for (const ei of [0, 1]) {
          this.car.getExhaustWorldPosition(ei, this.scratchExhaustPos);
          this.particles.emitExhaustFlame(
            this.scratchExhaustPos.x,
            this.scratchExhaustPos.y,
            this.scratchExhaustPos.z,
            this.scratchBackDir.x,
            this.scratchBackDir.z,
            tel.nitroActive,
            tel.nitroActive ? 1.0 : this.backfireDecay,
          );
        }
      }

      this.particles.update(animDt, tel.position, tel.velocity);
    }

    // Update HDRI Sun Shadow Frustum, Volumetric Fog & Camera Rig using interpolated renderPosition
    this.hdriSky.updateTarget(tel.renderPosition);
    this.volumetricFog.update(this.elapsed, tel.renderPosition);
    this.cameraRig.update(activeDt, tel, this.elapsed, this.reducedMotion);

    // Update Post-Processing Dynamic DOF Auto-Focus & Chromatic Pulse
    this.postProcessing.updateDynamicEffects(
      activeDt,
      this.camera,
      tel.renderPosition,
      this.settings,
      this.cameraRig.getMode() === 'cinematic',
      tel.nitroActive,
      this.impactPulse,
    );

    // Update Procedural Web Audio + Telemetry HUD & Live Kathmandu GPS Minimap
    const nav = this.track.getNearestChowk(tel.renderPosition.x, tel.renderPosition.z);
    this.audio.update(tel, events, this.paused || !this.started);
    this.hud.update(
      tel,
      this.fps,
      dt,
      nav.current,
      nav.next,
      nav.distToNext,
      drivingInput.handbrake,
      drivingInput.nitro,
    );
    this.publishDiagnostics();
  }

  private render(): void {
    // Pass 1: Real-time Pillar 6 Planar Reflection of the wet road plane (Y = 0)
    this.planarRoad.renderReflection(
      this.renderer,
      this.scene,
      this.camera,
      this.reflectionHidden,
    );

    // Pass 2: Full Linear-HDR Post-Processing Composer (GTAO -> Bloom -> Bokeh DOF -> Color Grading -> SMAA -> Output)
    this.postProcessing.render();
  }

  private installTestHooks(): void {
    window.__THREE_GAME_TEST_HOOKS__ = {
      seed: (value: number) => {
        this.rng = createSeededRandom(value);
        this.particles.setRng(this.rng);
      },
      setState: (name: string) => {
        if (name === 'active-play') {
          this.started = true;
          this.paused = false;
          this.hud.setStartOverlayVisible(false);
          this.hud.setPauseOverlayVisible(false);
          this.selectBiome('golden-twilight');
          this.cameraRig.setMode('chase');
          this.physics.setShowcaseState(0.08, 168, 14);
          this.car.syncFromTelemetry(this.physics.telemetry, 0.8);
          this.cameraRig.snapTo(this.physics.telemetry);
        } else if (name === 'tokyo-night') {
          this.started = true;
          this.paused = false;
          this.hud.setStartOverlayVisible(false);
          this.selectBiome('tokyo-night');
          this.selectPaint('midnight-sapphire');
          this.cameraRig.setMode('chase');
          this.physics.setShowcaseState(0.24, 195, 18);
          this.car.syncFromTelemetry(this.physics.telemetry, 1.0);
          this.cameraRig.snapTo(this.physics.telemetry);
        } else if (name === 'alpine-photo') {
          this.started = true;
          this.paused = false;
          this.hud.setStartOverlayVisible(false);
          this.selectBiome('alpine-mist');
          this.selectPaint('liquid-titanium');
          this.cameraRig.setMode('cinematic');
          this.physics.setShowcaseState(0.55, 110, 0);
          this.car.syncFromTelemetry(this.physics.telemetry, 0);
          this.cameraRig.snapTo(this.physics.telemetry);
        } else if (name === 'graphics-lab') {
          this.started = true;
          this.paused = false;
          this.hud.setStartOverlayVisible(false);
          this.hud.setGraphicsLabOpen(true);
        } else if (name === 'complete') {
          this.started = true;
          this.paused = false;
          this.hud.setStartOverlayVisible(false);
          this.physics.telemetry.lap = 2;
          this.physics.telemetry.bestLapTime = 42.84;
          this.physics.telemetry.driftScore = 4820;
        } else {
          throw new Error(`Unknown test state: ${name}`);
        }
        this.hdriSky.updateTarget(this.physics.telemetry.position);
        this.volumetricFog.update(this.elapsed, this.physics.telemetry.position);
        this.postProcessing.updateDynamicEffects(
          0.016,
          this.camera,
          this.physics.telemetry.position,
          this.settings,
          this.cameraRig.getMode() === 'cinematic',
          this.physics.telemetry.nitroActive,
          0,
        );
        const nav = this.track.getNearestChowk(
          this.physics.telemetry.renderPosition.x,
          this.physics.telemetry.renderPosition.z,
        );
        this.hud.update(
          this.physics.telemetry,
          60,
          0.016,
          nav.current,
          nav.next,
          nav.distToNext,
          false,
          false,
        );
        this.render();
        this.publishDiagnostics();
        return { state: name };
      },
      setPausedForScreenshot: (paused: boolean) => {
        this.pausedForScreenshot = paused;
      },
      setReducedMotion: (enabled: boolean) => {
        this.reducedMotion = enabled;
        this.render();
        this.publishDiagnostics();
      },
      hideDebugUi: (hidden: boolean) => {
        if (hidden) this.hud.setGraphicsLabOpen(false);
      },
    };
  }

  private publishDiagnostics(): void {
    const info = this.renderer.info;
    const tel = this.physics.telemetry;
    window.__THREE_GAME_DIAGNOSTICS__ = {
      frame: this.frame,
      elapsed: this.elapsed,
      score: tel.driftScore,
      targetScore: 5000,
      complete: tel.lap > 1,
      biome: this.currentBiomeId,
      handling: this.currentHandlingId,
      camera: this.cameraRig.getMode(),
      fps: Math.round(this.fps),
      player: {
        position: { x: tel.position.x, y: tel.position.y, z: tel.position.z },
        speed: tel.speedMs,
        speedKmh: Math.round(tel.speedKmh),
        gear: tel.gear,
        drifting: tel.drifting,
      },
      pillars: {
        displacementMap: this.settings.displacementEnabled,
        clearCoat: this.settings.clearCoatEnabled,
        ambientOcclusion: this.settings.aoEnabled,
        hdriSky: this.settings.hdriEnabled,
        roughnessMap: this.settings.roughnessMapEnabled,
        planarReflection: this.settings.planarReflectionEnabled,
        particleSystem: this.settings.particlesEnabled,
        volumetricFog: this.settings.volumetricFogEnabled,
        depthOfField: this.settings.dofEnabled,
        colorGrading: this.settings.colorGradingEnabled,
      },
      renderer: {
        calls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
      },
      canvas: {
        clientWidth: this.canvas.clientWidth,
        clientHeight: this.canvas.clientHeight,
        width: this.canvas.width,
        height: this.canvas.height,
        dpr: Math.min(window.devicePixelRatio || 1, this.maxDpr),
      },
    };
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.input.dispose();
    this.cameraRig.dispose();
    this.audio.dispose();
    this.particles.dispose();
    this.planarRoad.dispose();
    this.volumetricFog.dispose();
    this.hdriSky.dispose();
    this.postProcessing.dispose();
    this.car.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    window.__THREE_GAME_DIAGNOSTICS__ = undefined;
    window.__THREE_GAME_TEST_HOOKS__ = undefined;
  }
}
