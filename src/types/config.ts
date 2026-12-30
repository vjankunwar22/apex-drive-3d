export type BiomeId = 'golden-twilight' | 'tokyo-night' | 'alpine-mist';
export type HandlingModeId = 'simcade-drift' | 'strict-grip' | 'arcade-nitro';
export type PaintPresetId = 'rosso-corsa' | 'midnight-sapphire' | 'liquid-titanium' | 'exposed-carbon';
export type CameraModeId = 'chase' | 'bumper' | 'hood' | 'cinematic';
export type ColorGradingLook = 'filmic-golden' | 'tokyo-neon' | 'alpine-neutral' | 'raw-sim';

export interface BiomePreset {
  id: BiomeId;
  label: string;
  sunElevation: number; // degrees
  sunAzimuth: number; // degrees
  skyTurbidity: number;
  skyRayleigh: number;
  skyMieCoefficient: number;
  skyMieDirectionalG: number;
  sunColor: string;
  sunIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  envIntensity: number;
  fogColor: string;
  fogHorizonColor: string;
  fogDensity: number;
  fogHeightFalloff: number;
  wetness: number;
  rainIntensity: number;
  streetLightColor: string;
  streetLightIntensity: number;
  neonPrimary: string;
  neonSecondary: string;
  defaultLook: ColorGradingLook;
  defaultExposure: number;
  headlightsDefaultOn: boolean;
}

export interface HandlingPreset {
  id: HandlingModeId;
  label: string;
  shortDesc: string;
  maxSpeedKmh: number;
  engineForce: number;
  brakeForce: number;
  lateralGrip: number;
  driftLateralGrip: number;
  handbrakeGrip: number;
  driftYawAssist: number;
  steerSpeed: number;
  nitroMultiplier: number;
  downforce: number;
  suspensionRoll: number;
  suspensionPitch: number;
}

export interface PaintPreset {
  id: PaintPresetId;
  label: string;
  swatch: string;
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  caliperColor: string;
  isCarbon: boolean;
}

export interface GraphicsSettings {
  // 1. Displacement Map
  displacementEnabled: boolean;
  displacementScale: number;
  // 2. Clear Coat
  clearCoatEnabled: boolean;
  clearCoatIntensity: number;
  clearCoatRoughness: number;
  // 3. Ambient Occlusion
  aoEnabled: boolean;
  aoIntensity: number;
  aoRadius: number;
  // 4. HDRI Sky
  hdriEnabled: boolean;
  hdriEnvIntensity: number;
  sunElevation: number;
  // 5. Roughness Map
  roughnessMapEnabled: boolean;
  roadWetness: number;
  // 6. Planar Reflection
  planarReflectionEnabled: boolean;
  planarReflectionIntensity: number;
  // 7. Particle System
  particlesEnabled: boolean;
  particleDensity: number;
  // 8. Volumetric Fog
  volumetricFogEnabled: boolean;
  fogDensity: number;
  volumetricBeamIntensity: number;
  // 9. Depth of Field
  dofEnabled: boolean;
  dofAutoFocus: boolean;
  dofAperture: number;
  dofFocusDistance: number;
  // 10. Color Grading
  colorGradingEnabled: boolean;
  colorGradingLook: ColorGradingLook;
  exposure: number;
  bloomStrength: number;
  vignette: number;
}

export const BIOME_PRESETS: Record<BiomeId, BiomePreset> = {
  'golden-twilight': {
    id: 'golden-twilight',
    label: 'Coastal Golden Twilight',
    sunElevation: 5.5,
    sunAzimuth: 142,
    skyTurbidity: 6.5,
    skyRayleigh: 2.2,
    skyMieCoefficient: 0.0045,
    skyMieDirectionalG: 0.82,
    sunColor: '#ffaa64',
    sunIntensity: 1.55,
    hemiSkyColor: '#7288bf',
    hemiGroundColor: '#251e1c',
    hemiIntensity: 0.55,
    envIntensity: 0.85,
    fogColor: '#312b3d',
    fogHorizonColor: '#9e5d3b',
    fogDensity: 0.0042,
    fogHeightFalloff: 0.055,
    wetness: 0.74,
    rainIntensity: 0.16,
    streetLightColor: '#ffbe70',
    streetLightIntensity: 0.85,
    neonPrimary: '#ff7d30',
    neonSecondary: '#35d6f5',
    defaultLook: 'filmic-golden',
    defaultExposure: 0.84,
    headlightsDefaultOn: true,
  },
  'tokyo-night': {
    id: 'tokyo-night',
    label: 'Neon Tokyo Wet Night',
    sunElevation: -2.5,
    sunAzimuth: 215,
    skyTurbidity: 3.5,
    skyRayleigh: 1.0,
    skyMieCoefficient: 0.003,
    skyMieDirectionalG: 0.76,
    sunColor: '#668ce8',
    sunIntensity: 0.72,
    hemiSkyColor: '#24366b',
    hemiGroundColor: '#0f1119',
    hemiIntensity: 0.48,
    envIntensity: 0.78,
    fogColor: '#0c1324',
    fogHorizonColor: '#1c2c52',
    fogDensity: 0.0056,
    fogHeightFalloff: 0.048,
    wetness: 0.92,
    rainIntensity: 0.8,
    streetLightColor: '#86c8ff',
    streetLightIntensity: 1.0,
    neonPrimary: '#ff2b84',
    neonSecondary: '#00d8f0',
    defaultLook: 'tokyo-neon',
    defaultExposure: 0.94,
    headlightsDefaultOn: true,
  },
  'alpine-mist': {
    id: 'alpine-mist',
    label: 'Alpine Overcast Mist',
    sunElevation: 19,
    sunAzimuth: 68,
    skyTurbidity: 1.8,
    skyRayleigh: 0.9,
    skyMieCoefficient: 0.002,
    skyMieDirectionalG: 0.64,
    sunColor: '#d0e0f2',
    sunIntensity: 1.15,
    hemiSkyColor: '#8aa2bc',
    hemiGroundColor: '#20262b',
    hemiIntensity: 0.55,
    envIntensity: 0.75,
    fogColor: '#4e5f70',
    fogHorizonColor: '#687b8e',
    fogDensity: 0.0048,
    fogHeightFalloff: 0.048,
    wetness: 0.62,
    rainIntensity: 0.3,
    streetLightColor: '#ffe3b5',
    streetLightIntensity: 0.55,
    neonPrimary: '#30c77e',
    neonSecondary: '#74c8f0',
    defaultLook: 'alpine-neutral',
    defaultExposure: 0.78,
    headlightsDefaultOn: true,
  },
};

export const HANDLING_PRESETS: Record<HandlingModeId, HandlingPreset> = {
  'simcade-drift': {
    id: 'simcade-drift',
    label: 'Sim-Cade Drift',
    shortDesc: 'Balanced weight transfer + sweeping power-slides',
    maxSpeedKmh: 285,
    engineForce: 39,
    brakeForce: 48,
    lateralGrip: 9.2,
    driftLateralGrip: 3.6,
    handbrakeGrip: 2.1,
    driftYawAssist: 1.38,
    steerSpeed: 2.85,
    nitroMultiplier: 1.42,
    downforce: 0.0032,
    suspensionRoll: 1.0,
    suspensionPitch: 1.0,
  },
  'strict-grip': {
    id: 'strict-grip',
    label: 'Strict Grip Sim',
    shortDesc: 'Precision apex bite + realistic trail braking',
    maxSpeedKmh: 298,
    engineForce: 42,
    brakeForce: 54,
    lateralGrip: 13.4,
    driftLateralGrip: 7.4,
    handbrakeGrip: 3.8,
    driftYawAssist: 0.92,
    steerSpeed: 2.45,
    nitroMultiplier: 1.28,
    downforce: 0.0046,
    suspensionRoll: 0.78,
    suspensionPitch: 0.82,
  },
  'arcade-nitro': {
    id: 'arcade-nitro',
    label: 'Arcade Nitro Mix',
    shortDesc: 'Hyper acceleration + effortless high-speed drift',
    maxSpeedKmh: 335,
    engineForce: 50,
    brakeForce: 58,
    lateralGrip: 10.6,
    driftLateralGrip: 4.1,
    handbrakeGrip: 2.4,
    driftYawAssist: 1.55,
    steerSpeed: 3.3,
    nitroMultiplier: 1.62,
    downforce: 0.005,
    suspensionRoll: 1.15,
    suspensionPitch: 1.15,
  },
};

export const PAINT_PRESETS: Record<PaintPresetId, PaintPreset> = {
  'rosso-corsa': {
    id: 'rosso-corsa',
    label: 'Rosso Corsa',
    swatch: '#d61d24',
    color: '#c8161e',
    metalness: 0.72,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.045,
    caliperColor: '#ffcb2e',
    isCarbon: false,
  },
  'midnight-sapphire': {
    id: 'midnight-sapphire',
    label: 'Midnight Sapphire',
    swatch: '#1642a8',
    color: '#0e328a',
    metalness: 0.86,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    caliperColor: '#ff4929',
    isCarbon: false,
  },
  'liquid-titanium': {
    id: 'liquid-titanium',
    label: 'Liquid Titanium',
    swatch: '#b8c3cf',
    color: '#b7c2ce',
    metalness: 0.94,
    roughness: 0.19,
    clearcoat: 1.0,
    clearcoatRoughness: 0.035,
    caliperColor: '#00d4ff',
    isCarbon: false,
  },
  'exposed-carbon': {
    id: 'exposed-carbon',
    label: 'Exposed Carbon',
    swatch: '#262b31',
    color: '#282d33',
    metalness: 0.55,
    roughness: 0.28,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    caliperColor: '#8dff2b',
    isCarbon: true,
  },
};

export function createDefaultGraphicsSettings(biome: BiomePreset): GraphicsSettings {
  return {
    displacementEnabled: true,
    displacementScale: 0.45,
    clearCoatEnabled: true,
    clearCoatIntensity: 1.0,
    clearCoatRoughness: 0.045,
    aoEnabled: true,
    aoIntensity: 0.95,
    aoRadius: 0.55,
    hdriEnabled: true,
    hdriEnvIntensity: biome.envIntensity,
    sunElevation: biome.sunElevation,
    roughnessMapEnabled: true,
    roadWetness: biome.wetness,
    planarReflectionEnabled: true,
    planarReflectionIntensity: 0.68,
    particlesEnabled: true,
    particleDensity: 1.0,
    volumetricFogEnabled: true,
    fogDensity: biome.fogDensity,
    volumetricBeamIntensity: 0.65,
    dofEnabled: true,
    dofAutoFocus: true,
    dofAperture: 0.00012,
    dofFocusDistance: 10.5,
    colorGradingEnabled: true,
    colorGradingLook: biome.defaultLook,
    exposure: biome.defaultExposure,
    bloomStrength: 0.14,
    vignette: 0.32,
  };
}
