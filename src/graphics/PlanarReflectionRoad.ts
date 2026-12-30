import * as THREE from 'three';
import type { GraphicsSettings } from '../types/config';

/**
 * PILLAR 6 — Real-Time Planar Reflection on Wet Asphalt Road
 * Renders a live mirrored HalfFloatType pass of the scene from below Y = 0
 * with a clip plane at Y = 0.02, then blends the planar reflection into the
 * road's PBR MeshStandardMaterial modulated by Schlick Fresnel + the road's
 * Pillar 5 Roughness Map & dynamic puddle wetness mask!
 */
export class PlanarReflectionRoad {
  readonly renderTarget: THREE.WebGLRenderTarget;
  readonly material: THREE.MeshStandardMaterial;

  private readonly reflectionCamera = new THREE.PerspectiveCamera();
  private readonly clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.02);
  private readonly textureMatrix = new THREE.Matrix4();
  private readonly biasMatrix = new THREE.Matrix4().set(
    0.5, 0.0, 0.0, 0.5,
    0.0, 0.5, 0.0, 0.5,
    0.0, 0.0, 0.5, 0.5,
    0.0, 0.0, 0.0, 1.0,
  );
  private readonly scratchLookAt = new THREE.Vector3();
  private readonly scratchUp = new THREE.Vector3();
  private readonly scratchFwd = new THREE.Vector3();

  private readonly uniforms = {
    uPlanarTex: { value: null as THREE.Texture | null },
    uPlanarMatrix: { value: new THREE.Matrix4() },
    uPlanarStrength: { value: 0.78 },
    uRoadWetness: { value: 0.76 },
    uUseRoughnessMap: { value: 1.0 },
  };

  private roadMesh: THREE.Mesh | null = null;
  private enabled = true;

  constructor(
    renderer: THREE.WebGLRenderer,
    asphaltMap: THREE.CanvasTexture,
    asphaltNormalMap: THREE.CanvasTexture,
    asphaltRoughnessMap: THREE.CanvasTexture,
    asphaltAoMap: THREE.CanvasTexture,
    asphaltDisplacementMap: THREE.CanvasTexture,
  ) {
    const supportsHalfFloat =
      renderer.capabilities.isWebGL2 &&
      (renderer.extensions.has('EXT_color_buffer_half_float') ||
        renderer.extensions.has('EXT_color_buffer_float'));

    this.renderTarget = new THREE.WebGLRenderTarget(384, 384, {
      type: supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.uniforms.uPlanarTex.value = this.renderTarget.texture;
    this.uniforms.uPlanarMatrix.value = this.textureMatrix;

    this.material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: asphaltMap,
      normalMap: asphaltNormalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 1.0, // Full dynamic range from roughnessMap
      roughnessMap: asphaltRoughnessMap,
      metalness: 0.08,
      aoMap: asphaltAoMap,
      aoMapIntensity: 0.9,
      displacementMap: asphaltDisplacementMap,
      displacementScale: 0.035,
      displacementBias: -0.015,
      envMapIntensity: 1.15,
    });

    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.uPlanarTex = this.uniforms.uPlanarTex;
      shader.uniforms.uPlanarMatrix = this.uniforms.uPlanarMatrix;
      shader.uniforms.uPlanarStrength = this.uniforms.uPlanarStrength;
      shader.uniforms.uRoadWetness = this.uniforms.uRoadWetness;
      shader.uniforms.uUseRoughnessMap = this.uniforms.uUseRoughnessMap;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform mat4 uPlanarMatrix;
          varying vec4 vPlanarCoord;
          varying vec3 vPlanarWorldPos;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 planarWp = modelMatrix * vec4(transformed, 1.0);
          vPlanarWorldPos = planarWp.xyz;
          vPlanarCoord = uPlanarMatrix * planarWp;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uPlanarTex;
          uniform float uPlanarStrength;
          uniform float uRoadWetness;
          uniform float uUseRoughnessMap;
          varying vec4 vPlanarCoord;
          varying vec3 vPlanarWorldPos;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = roughness;
          #ifdef USE_ROUGHNESSMAP
            vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
            float mapRough = mix(0.58, texelRoughness.g, uUseRoughnessMap);
            // Modulate puddle smoothness with live Road Wetness slider
            float wetBoost = clamp(uRoadWetness, 0.0, 1.0);
            roughnessFactor *= clamp(mix(mapRough + 0.28, mapRough * 0.68, wetBoost), 0.04, 0.96);
          #endif`,
        )
        .replace(
          '#include <dithering_fragment>',
          `if (uPlanarStrength > 0.001 && vPlanarCoord.w > 0.001) {
            vec2 refUv = vPlanarCoord.xy / vPlanarCoord.w;
            // Subtle water-ripple normal distortion scaled by roughness
            vec2 ripple = vec2(
              sin(vPlanarWorldPos.x * 2.1 + vPlanarWorldPos.z * 1.4),
              cos(vPlanarWorldPos.z * 2.3 - vPlanarWorldPos.x * 1.2)
            ) * (0.0018 + roughnessFactor * 0.006);
            vec2 sampleUv = clamp(refUv + ripple, vec2(0.002), vec2(0.998));

            // 5-tap roughness-adaptive blur so damp tarmac softens reflections while puddles stay crisp
            float blurRad = roughnessFactor * 0.0075;
            vec3 refCol = texture2D(uPlanarTex, sampleUv).rgb * 0.4;
            refCol += texture2D(uPlanarTex, clamp(sampleUv + vec2(blurRad, 0.0), vec2(0.002), vec2(0.998))).rgb * 0.15;
            refCol += texture2D(uPlanarTex, clamp(sampleUv - vec2(blurRad, 0.0), vec2(0.002), vec2(0.998))).rgb * 0.15;
            refCol += texture2D(uPlanarTex, clamp(sampleUv + vec2(0.0, blurRad), vec2(0.002), vec2(0.998))).rgb * 0.15;
            refCol += texture2D(uPlanarTex, clamp(sampleUv - vec2(0.0, blurRad), vec2(0.002), vec2(0.998))).rgb * 0.15;
            // Prevent bright sky specular reflections in puddles from blowing out HDR bloom
            refCol = min(refCol, vec3(1.85));

            vec3 viewDirW = normalize(cameraPosition - vPlanarWorldPos + vec3(1e-5));
            float ndotv = clamp(viewDirW.y, 0.0, 1.0);
            float fresnel = 0.08 + 0.92 * pow(max(0.0001, 1.0 - ndotv), 3.4);

            // Smooth puddles reflect strongly; dry tarmac barely reflects
            float smoothness = clamp(1.0 - roughnessFactor, 0.0, 1.0);
            float puddleReflect = pow(max(0.0001, smoothness), 1.45);
            float reflWeight = clamp(fresnel * puddleReflect * uPlanarStrength * (0.35 + 0.85 * uRoadWetness), 0.0, 0.88);

            // Slight wet darkening under mirror puddles + crisp additive/mix planar reflection
            gl_FragColor.rgb = mix(gl_FragColor.rgb * (1.0 - puddleReflect * 0.22 * uRoadWetness), refCol, reflWeight);
          }
          #include <dithering_fragment>`,
        );
    };
  }

  attachRoadMesh(mesh: THREE.Mesh): void {
    this.roadMesh = mesh;
  }

  applySettings(settings: GraphicsSettings): void {
    this.enabled = settings.planarReflectionEnabled;
    this.uniforms.uPlanarStrength.value = settings.planarReflectionEnabled
      ? settings.planarReflectionIntensity
      : 0.0;
    this.uniforms.uRoadWetness.value = settings.roadWetness;
    this.uniforms.uUseRoughnessMap.value = settings.roughnessMapEnabled ? 1.0 : 0.0;
    this.material.aoMapIntensity = settings.aoEnabled ? settings.aoIntensity * 0.9 : 0.0;
    this.material.displacementScale = settings.displacementEnabled
      ? settings.displacementScale * 0.075
      : 0.0;
  }

  /**
   * Captures the live mirrored reflection of the scene above Y = 0 into the
   * HalfFloatType planar reflection target before the main frame renders.
   */
  renderReflection(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    hiddenObjects: THREE.Object3D[] = [],
  ): void {
    if (!this.enabled || !this.roadMesh) return;

    // Mirror main camera across Y = 0 plane
    this.reflectionCamera.fov = camera.fov;
    this.reflectionCamera.aspect = camera.aspect;
    this.reflectionCamera.near = camera.near;
    this.reflectionCamera.far = Math.min(camera.far, 750);
    this.reflectionCamera.updateProjectionMatrix();

    this.reflectionCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
    camera.getWorldDirection(this.scratchFwd);
    this.scratchLookAt.set(
      camera.position.x + this.scratchFwd.x * 20,
      -(camera.position.y + this.scratchFwd.y * 20),
      camera.position.z + this.scratchFwd.z * 20,
    );
    this.scratchUp.copy(camera.up).applyQuaternion(camera.quaternion);
    this.scratchUp.y = -this.scratchUp.y;
    this.reflectionCamera.up.copy(this.scratchUp);
    this.reflectionCamera.lookAt(this.scratchLookAt);
    this.reflectionCamera.updateMatrixWorld();

    // Build projective lookup matrix: bias * projection * inverse(world)
    this.textureMatrix.copy(this.biasMatrix);
    this.textureMatrix.multiply(this.reflectionCamera.projectionMatrix);
    this.textureMatrix.multiply(this.reflectionCamera.matrixWorldInverse);

    // Hide road + optional objects during reflection pass to prevent self-reflection
    const prevRoadVisible = this.roadMesh.visible;
    this.roadMesh.visible = false;
    const prevHidden = hiddenObjects.map((o) => o.visible);
    for (const o of hiddenObjects) o.visible = false;

    const prevTarget = renderer.getRenderTarget();
    const prevXr = renderer.xr.enabled;
    const prevShadows = renderer.shadowMap.autoUpdate;
    const prevClip = renderer.clippingPlanes;

    try {
      renderer.xr.enabled = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.clippingPlanes = [this.clipPlane];
      renderer.setRenderTarget(this.renderTarget);
      renderer.clear();
      renderer.render(scene, this.reflectionCamera);
    } catch {
      this.enabled = false;
      this.uniforms.uPlanarStrength.value = 0;
    } finally {
      // Always restore state cleanly even on restricted WebGL drivers (e.g., Brave strict mode)
      renderer.setRenderTarget(prevTarget);
      renderer.clippingPlanes = prevClip;
      renderer.shadowMap.autoUpdate = prevShadows;
      renderer.xr.enabled = prevXr;
      this.roadMesh.visible = prevRoadVisible;
      for (let i = 0; i < hiddenObjects.length; i++) {
        hiddenObjects[i].visible = prevHidden[i];
      }
    }
  }

  dispose(): void {
    this.renderTarget.dispose();
    this.material.dispose();
  }
}
