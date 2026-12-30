import * as THREE from 'three';
import type { BiomePreset, GraphicsSettings } from '../types/config';

/**
 * PILLAR 8 — Volumetric Fog & Volumetric Light Shafts (God Rays / Headlight Cones)
 * Combines:
 * 1) Exponential atmospheric fog + height-aware valley mist scattering
 * 2) Soft view-angle-faded 3D volumetric beam cones with animated 3D mist noise
 *    for both the GT car's twin headlights and trackside streetlamps.
 */
export class VolumetricFogSystem {
  readonly fog = new THREE.FogExp2('#3a3346', 0.0046);
  readonly beamUniforms = {
    uTime: { value: 0 },
    uBeamIntensity: { value: 1.0 },
    uFogDensity: { value: 0.0046 },
    uFogColor: { value: new THREE.Color('#3a3346') },
  };

  private readonly headlightBeamMaterial: THREE.ShaderMaterial;
  private readonly streetLampBeamMaterial: THREE.ShaderMaterial;
  private readonly valleyMistMesh: THREE.Mesh;
  private readonly valleyMistMaterial: THREE.ShaderMaterial;

  constructor(private readonly scene: THREE.Scene) {
    this.scene.fog = this.fog;

    this.headlightBeamMaterial = this.createBeamMaterial('#eef7ff', 0.44);
    this.streetLampBeamMaterial = this.createBeamMaterial('#ffbe6b', 0.24);

    // Low-lying layered coastal/alpine valley volumetric mist sheet
    this.valleyMistMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: this.beamUniforms.uTime,
        uColor: { value: new THREE.Color('#d47c4a') },
        uDensity: { value: 0.28 },
        uCarPos: { value: new THREE.Vector3() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uDensity;
        uniform vec3 uCarPos;
        varying vec3 vWorldPos;
        varying vec2 vUv;

        void main() {
          float dist = length(vWorldPos.xz - uCarPos.xz);
          // Keep immediate road around the car crystal clear; thicken mist in the mid/far valley
          float nearFade = smoothstep(26.0, 95.0, dist);
          float farFade = 1.0 - smoothstep(260.0, 420.0, dist);
          float wisp1 = sin(vWorldPos.x * 0.032 + uTime * 0.25) * cos(vWorldPos.z * 0.028 - uTime * 0.18);
          float wisp2 = sin((vWorldPos.x + vWorldPos.z) * 0.019 - uTime * 0.14);
          float mist = clamp(0.55 + wisp1 * 0.28 + wisp2 * 0.22, 0.0, 1.0);
          float alpha = nearFade * farFade * mist * uDensity;
          if (alpha < 0.005) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });

    this.valleyMistMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(880, 880, 1, 1),
      this.valleyMistMaterial,
    );
    this.valleyMistMesh.rotation.x = -Math.PI / 2;
    this.valleyMistMesh.position.set(110, 2.2, 20);
    this.scene.add(this.valleyMistMesh);
  }

  private createBeamMaterial(hexColor: string, baseOpacity: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: this.beamUniforms.uTime,
        uBeamIntensity: this.beamUniforms.uBeamIntensity,
        uColor: { value: new THREE.Color(hexColor) },
        uBaseOpacity: { value: baseOpacity },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal + vec3(1e-5));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uBeamIntensity;
        uniform vec3 uColor;
        uniform float uBaseOpacity;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;

        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos + vec3(1e-5));
          // Soft edge fade so volumetric cones never have hard silhouette lines
          float edgeSoft = pow(max(0.0001, abs(dot(normalize(vNormalW), viewDir))), 1.75);
          // Fade out smoothly along beam length (vUv.y: 1 = emitter tip, 0 = far end)
          float along = smoothstep(0.0, 0.78, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
          // Subtle scrolling volumetric mist wisps inside the light shaft
          float wisp = 0.78 + 0.22 * sin(vWorldPos.x * 0.65 + vWorldPos.z * 0.65 - uTime * 2.2)
                            * cos(vWorldPos.y * 1.1 + uTime * 1.3);
          float alpha = edgeSoft * along * wisp * uBaseOpacity * uBeamIntensity;
          if (alpha < 0.002) discard;
          gl_FragColor = vec4(uColor * (0.72 * alpha), alpha);
        }
      `,
    });
  }

  getHeadlightBeamMaterial(): THREE.ShaderMaterial {
    return this.headlightBeamMaterial;
  }

  getStreetLampBeamMaterial(): THREE.ShaderMaterial {
    return this.streetLampBeamMaterial;
  }

  apply(biome: BiomePreset, settings: GraphicsSettings): void {
    this.fog.color.set(biome.fogColor);
    this.fog.density = settings.volumetricFogEnabled ? settings.fogDensity : 0.0;
    this.scene.fog = settings.volumetricFogEnabled ? this.fog : null;

    this.beamUniforms.uBeamIntensity.value = settings.volumetricFogEnabled
      ? settings.volumetricBeamIntensity
      : 0.0;
    this.beamUniforms.uFogDensity.value = settings.fogDensity;
    this.beamUniforms.uFogColor.value.set(biome.fogHorizonColor);

    this.streetLampBeamMaterial.uniforms.uColor.value.set(biome.streetLightColor);
    this.streetLampBeamMaterial.uniforms.uBaseOpacity.value =
      biome.id === 'tokyo-night' ? 0.19 : biome.id === 'golden-twilight' ? 0.13 : 0.09;

    this.headlightBeamMaterial.uniforms.uBaseOpacity.value =
      biome.id === 'tokyo-night' ? 0.24 : biome.id === 'golden-twilight' ? 0.17 : 0.12;

    this.valleyMistMaterial.uniforms.uColor.value.set(biome.fogHorizonColor);
    this.valleyMistMaterial.uniforms.uDensity.value = settings.volumetricFogEnabled
      ? THREE.MathUtils.clamp(settings.fogDensity * 26, 0.04, 0.14)
      : 0.0;
    this.valleyMistMesh.visible = settings.volumetricFogEnabled;
  }

  update(elapsed: number, carPos: THREE.Vector3): void {
    this.beamUniforms.uTime.value = elapsed;
    this.valleyMistMaterial.uniforms.uCarPos.value.copy(carPos);
  }

  dispose(): void {
    this.headlightBeamMaterial.dispose();
    this.streetLampBeamMaterial.dispose();
    this.valleyMistMesh.geometry.dispose();
    this.valleyMistMaterial.dispose();
  }
}
