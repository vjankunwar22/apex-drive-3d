/// <reference types="vite/client" />

interface ThreeGameDiagnostics {
  frame: number;
  elapsed: number;
  score: number;
  targetScore: number;
  complete: boolean;
  biome: string;
  handling: string;
  camera: string;
  fps: number;
  player: {
    position: { x: number; y: number; z: number };
    speed: number;
    speedKmh: number;
    gear: number;
    drifting: boolean;
  };
  pillars: {
    displacementMap: boolean;
    clearCoat: boolean;
    ambientOcclusion: boolean;
    hdriSky: boolean;
    roughnessMap: boolean;
    planarReflection: boolean;
    particleSystem: boolean;
    volumetricFog: boolean;
    depthOfField: boolean;
    colorGrading: boolean;
  };
  renderer: {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
  };
  canvas: {
    clientWidth: number;
    clientHeight: number;
    width: number;
    height: number;
    dpr: number;
  };
}

interface ThreeGameTestHooks {
  seed(value: number): void | Promise<void>;
  setState(name: string): { state: string } | Promise<{ state: string }>;
  setPausedForScreenshot(paused: boolean): void | Promise<void>;
  setReducedMotion(enabled: boolean): void | Promise<void>;
  hideDebugUi(hidden: boolean): void | Promise<void>;
}

interface Window {
  __THREE_GAME_DIAGNOSTICS__?: ThreeGameDiagnostics;
  __THREE_GAME_TEST_HOOKS__?: ThreeGameTestHooks;
}
