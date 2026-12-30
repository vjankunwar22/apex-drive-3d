import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import type { BiomePreset, GraphicsSettings } from '../types/config';

/**
 * PILLAR 4 — HDRI Sky & Physically-Based Image-Based Lighting (IBL)
 * Uses Three.js physical atmospheric Sky baked via PMREMGenerator into a
 * true floating-point HDR environment map for realistic metallic & clearcoat
 * reflections, synchronized with a car-tracking shadow-casting sun light.
 */
export class HdriSkySystem {
  readonly sky = new Sky();
  readonly sunLight = new THREE.DirectionalLight('#ffaa5e', 3.4);
  readonly hemiLight = new THREE.HemisphereLight('#7e90c8', '#2d2420', 0.95);
  readonly sunDirection = new THREE.Vector3(0.4, 0.15, -0.9).normalize();

  private readonly pmremGenerator: THREE.PMREMGenerator;
  private readonly bakeScene = new THREE.Scene();
  private readonly bakeSky = new Sky();
  private readonly bakeSunMesh: THREE.Mesh;
  private readonly bakeHorizonBand: THREE.Mesh;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private fallbackColor = new THREE.Color('#1a2232');

  private lastBiomeId = '';
  private lastSunElevation = -999;

  constructor(
    renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
  ) {
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileEquirectangularShader();

    // Visible HDR Sky Dome
    this.sky.scale.setScalar(1800);
    this.scene.add(this.sky);

    // Separate offscreen sky scene for baking crisp HDRI PMREM reflections
    this.bakeSky.scale.setScalar(100);
    this.bakeScene.add(this.bakeSky);

    // High-energy HDR sun/moon disc inside the PMREM bake scene so clearcoat
    // paint gets razor-sharp specular highlights!
    this.bakeSunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 16, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(12, 8.5, 5.2) }),
    );
    this.bakeScene.add(this.bakeSunMesh);

    // Subtle glowing horizon strip for realistic car-body horizon reflections
    this.bakeHorizonBand = new THREE.Mesh(
      new THREE.CylinderGeometry(85, 85, 16, 32, 1, true),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.4, 0.85, 0.55),
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.45,
      }),
    );
    this.bakeHorizonBand.position.y = 3;
    this.bakeScene.add(this.bakeHorizonBand);

    // Primary Shadow-Casting Sun Light (1024x1024 tight frustum = crisp & 60 FPS)
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 160;
    const shadowExtent = 30;
    this.sunLight.shadow.camera.left = -shadowExtent;
    this.sunLight.shadow.camera.right = shadowExtent;
    this.sunLight.shadow.camera.top = shadowExtent;
    this.sunLight.shadow.camera.bottom = -shadowExtent;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.scene.add(this.hemiLight);
  }

  apply(biome: BiomePreset, settings: GraphicsSettings, forceRebake = false): void {
    const elevChanged = Math.abs(this.lastSunElevation - settings.sunElevation) > 0.15;
    const biomeChanged = this.lastBiomeId !== biome.id;

    // Compute coherent sun direction from elevation + biome azimuth
    const phi = THREE.MathUtils.degToRad(90 - settings.sunElevation);
    const theta = THREE.MathUtils.degToRad(biome.sunAzimuth);
    this.sunDirection.setFromSphericalCoords(1, phi, theta).normalize();

    const configureSkyUniforms = (targetSky: Sky) => {
      const u = targetSky.material.uniforms;
      u['turbidity'].value = biome.skyTurbidity;
      u['rayleigh'].value = biome.skyRayleigh;
      u['mieCoefficient'].value = biome.skyMieCoefficient;
      u['mieDirectionalG'].value = biome.skyMieDirectionalG;
      u['sunPosition'].value.copy(this.sunDirection);
    };

    configureSkyUniforms(this.sky);
    this.sky.visible = settings.hdriEnabled;

    // Update Lights
    this.sunLight.color.set(biome.sunColor);
    this.sunLight.intensity = biome.sunIntensity * (settings.hdriEnabled ? 1.0 : 0.72);
    this.hemiLight.color.set(biome.hemiSkyColor);
    this.hemiLight.groundColor.set(biome.hemiGroundColor);
    this.hemiLight.intensity = biome.hemiIntensity;

    // Re-bake HDRI PMREM when biome or sun elevation changes
    if (forceRebake || biomeChanged || elevChanged || !this.envRT) {
      configureSkyUniforms(this.bakeSky);

      const sunMat = this.bakeSunMesh.material as THREE.MeshBasicMaterial;
      const horizonMat = this.bakeHorizonBand.material as THREE.MeshBasicMaterial;

      this.bakeSunMesh.position.copy(this.sunDirection).multiplyScalar(75);
      if (biome.id === 'tokyo-night') {
        sunMat.color.setRGB(1.8, 3.0, 5.5);
        horizonMat.color.setRGB(1.1, 0.25, 0.9);
        horizonMat.opacity = 0.42;
        this.fallbackColor.set('#0a1020');
      } else if (biome.id === 'alpine-mist') {
        sunMat.color.setRGB(3.0, 3.4, 3.9);
        horizonMat.color.setRGB(0.75, 0.85, 0.98);
        horizonMat.opacity = 0.32;
        this.fallbackColor.set('#506274');
      } else {
        sunMat.color.setRGB(4.2, 2.6, 1.35);
        horizonMat.color.setRGB(1.25, 0.65, 0.35);
        horizonMat.opacity = 0.38;
        this.fallbackColor.set('#282436');
      }

      try {
        if (this.envRT) this.envRT.dispose();
        this.envRT = this.pmremGenerator.fromScene(this.bakeScene, 0.025);
      } catch {
        this.envRT = null;
      }
      this.lastBiomeId = biome.id;
      this.lastSunElevation = settings.sunElevation;
    }

    if (settings.hdriEnabled && this.envRT) {
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = settings.hdriEnvIntensity;
      this.scene.background = biome.id === 'tokyo-night' ? this.fallbackColor : null;
    } else {
      this.scene.environment = null;
      this.scene.environmentIntensity = 0;
      this.scene.background = this.fallbackColor;
    }
  }

  /**
   * Keep the 2048x2048 directional shadow frustum tightly centered around the car
   * for crisp automotive & barrier shadows everywhere on the 1.45 km circuit.
   */
  updateTarget(carPosition: THREE.Vector3): void {
    const sunHeightDir = Math.max(0.22, this.sunDirection.y);
    this.sunLight.position.set(
      carPosition.x + this.sunDirection.x * 78,
      sunHeightDir * 78,
      carPosition.z + this.sunDirection.z * 78,
    );
    this.sunLight.target.position.set(carPosition.x, 0, carPosition.z);
    this.sunLight.target.updateMatrixWorld();

    // Keep sky dome centered on player so horizon never clips
    this.sky.position.set(carPosition.x, 0, carPosition.z);
  }

  dispose(): void {
    if (this.envRT) this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.sky.geometry.dispose();
    (this.sky.material as THREE.Material).dispose();
    this.bakeSky.geometry.dispose();
    (this.bakeSky.material as THREE.Material).dispose();
    this.bakeSunMesh.geometry.dispose();
    (this.bakeSunMesh.material as THREE.Material).dispose();
    this.bakeHorizonBand.geometry.dispose();
    (this.bakeHorizonBand.material as THREE.Material).dispose();
  }
}
