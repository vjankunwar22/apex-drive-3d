import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { ColorGradingLook, GraphicsSettings } from '../types/config';

const ColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uEnabled: { value: 1.0 },
    uLift: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uGamma: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uGain: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.12 },
    uVignette: { value: 0.34 },
    uChromatic: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uEnabled;
    uniform vec3 uLift;
    uniform vec3 uGamma;
    uniform vec3 uGain;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uChromatic;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float distSq = dot(centered, centered);

      // Speed/nitro reactive subtle optical chromatic aberration
      vec2 caOffset = centered * (uChromatic * distSq * 0.045);
      vec3 col;
      if (uChromatic > 0.001) {
        col.r = texture2D(tDiffuse, clamp(vUv + caOffset, 0.001, 0.999)).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, clamp(vUv - caOffset, 0.001, 0.999)).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      if (uEnabled > 0.5) {
        // Clamp against NaNs/negatives in linear HDR
        col = max(col, vec3(0.0));

        // Lift / Gamma / Gain split-tone cinema color grading
        col = col * uGain + uLift * (1.0 - min(col, vec3(1.0)));
        col = max(col, vec3(0.0001));
        col = pow(col, vec3(1.0) / max(uGamma, vec3(0.1)));

        // Filmic contrast around middle grey (0.18 linear)
        col = max(vec3(0.0), (col - 0.18) * uContrast + 0.18);

        // Vibrance / Saturation
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(luma), col, uSaturation);

        // Natural optical lens vignette
        float vig = 1.0 - distSq * uVignette * 1.65;
        col *= clamp(vig, 0.35, 1.0);
      }

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};

/**
 * PILLARS 3, 9, 10 — Linear-HDR HalfFloatType Post-Processing Pipeline
 * Strict studio pass order:
 *   1. RenderPass (main scene)
 *   2. GTAOPass (Pillar 3 — real-time Ground-Truth Ambient Occlusion)
 *   3. UnrealBloomPass (selective HDR bloom: threshold >= 1.08)
 *   4. BokehPass (Pillar 9 — Dynamic Auto-Focus Depth of Field)
 *   5. ColorGradingPass (Pillar 10 — Cinema LUT / Lift-Gamma-Gain / Vignette / CA)
 *   6. SMAAPass (anti-aliasing in linear space)
 *   7. OutputPass (ACESFilmicToneMapping + sRGB conversion once)
 */
export class PostProcessingPipeline {
  readonly composer: EffectComposer;
  private readonly gtaoPass: GTAOPass | null = null;
  private readonly bloomPass: UnrealBloomPass;
  private readonly bokehPass: BokehPass;
  private readonly colorGradingPass: ShaderPass;
  private readonly smaaPass: SMAAPass;
  private readonly outputPass: OutputPass;

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private fallbackDirectRender = false;
  private smoothedFocus = 10.5;
  private chromaticPulse = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
  ) {
    this.scene = scene;
    this.camera = camera;
    const width = Math.max(1, renderer.domElement.clientWidth || window.innerWidth);
    const height = Math.max(1, renderer.domElement.clientHeight || window.innerHeight);

    const isWebGL2 = renderer.capabilities.isWebGL2;
    const supportsHalfFloat =
      isWebGL2 &&
      (renderer.extensions.has('EXT_color_buffer_half_float') ||
        renderer.extensions.has('EXT_color_buffer_float'));

    const renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: isWebGL2 ? 4 : 0,
    });

    this.composer = new EffectComposer(renderer, renderTarget);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.composer.setSize(width, height);

    // 1. Main Scene Render
    this.composer.addPass(new RenderPass(scene, camera));

    // 2. Pillar 3 — Real-time Ground-Truth Ambient Occlusion (safe fallback if WebGL2 depth texture unavailable)
    if (isWebGL2) {
      try {
        const gtao = new GTAOPass(scene, camera, width, height);
        gtao.output = GTAOPass.OUTPUT.Default;
        gtao.updateGtaoMaterial({
          radius: 0.52,
          scale: 1.0,
          samples: 8,
          thickness: 0.85,
        });
        this.gtaoPass = gtao;
        this.composer.addPass(gtao);
      } catch {
        this.gtaoPass = null;
      }
    }

    // 3. Selective HDR Bloom (threshold 2.2 + subtle 0.14 strength = tasteful glow, zero whiteout)
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.14,
      0.2,
      2.2,
    );
    this.composer.addPass(this.bloomPass);

    // 4. Pillar 9 — Dynamic Depth of Field (BokehPass)
    this.bokehPass = new BokehPass(scene, camera, {
      focus: 10.5,
      aperture: 0.00014,
      maxblur: 0.0085,
    });
    this.composer.addPass(this.bokehPass);

    // 5. Pillar 10 — Cinema Color Grading Pass
    this.colorGradingPass = new ShaderPass(ColorGradingShader);
    this.composer.addPass(this.colorGradingPass);

    // 6. Linear-space SMAA
    this.smaaPass = new SMAAPass();
    this.composer.addPass(this.smaaPass);

    // 7. Single Tone-Mapping + sRGB OutputPass
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  applySettings(settings: GraphicsSettings): void {
    // Pillar 3: GTAO
    if (this.gtaoPass) {
      this.gtaoPass.enabled = settings.aoEnabled;
      if (settings.aoEnabled) {
        this.gtaoPass.blendIntensity = settings.aoIntensity;
        this.gtaoPass.updateGtaoMaterial({
          radius: settings.aoRadius,
          scale: 1.0,
          samples: 8,
          thickness: 0.85,
        });
      }
    }

    // Selective HDR Bloom
    this.bloomPass.strength = settings.bloomStrength;
    this.bloomPass.enabled = settings.bloomStrength > 0.005;

    // Pillar 9: Depth of Field
    this.bokehPass.enabled = settings.dofEnabled;
    const bokehUniforms = this.bokehPass.uniforms as Record<string, THREE.IUniform>;
    bokehUniforms['aperture'].value = settings.dofAperture;
    if (!settings.dofAutoFocus) {
      bokehUniforms['focus'].value = settings.dofFocusDistance;
    }

    // Pillar 10: Color Grading
    this.renderer.toneMappingExposure = settings.exposure;
    const cg = this.colorGradingPass.uniforms;
    cg['uEnabled'].value = settings.colorGradingEnabled ? 1.0 : 0.0;
    cg['uVignette'].value = settings.vignette;
    this.applyColorGradingLook(settings.colorGradingLook);
  }

  private applyColorGradingLook(look: ColorGradingLook): void {
    const cg = this.colorGradingPass.uniforms;
    const lift = cg['uLift'].value as THREE.Vector3;
    const gamma = cg['uGamma'].value as THREE.Vector3;
    const gain = cg['uGain'].value as THREE.Vector3;

    switch (look) {
      case 'filmic-golden':
        lift.set(-0.003, -0.001, 0.009);
        gamma.set(1.02, 1.0, 0.97);
        gain.set(1.03, 1.0, 0.94);
        cg['uContrast'].value = 1.06;
        cg['uSaturation'].value = 1.12;
        break;
      case 'tokyo-neon':
        lift.set(-0.004, 0.002, 0.014);
        gamma.set(0.99, 1.01, 1.04);
        gain.set(1.02, 1.0, 1.05);
        cg['uContrast'].value = 1.08;
        cg['uSaturation'].value = 1.18;
        break;
      case 'alpine-neutral':
        lift.set(-0.002, 0.0, 0.004);
        gamma.set(0.99, 1.0, 1.01);
        gain.set(0.96, 0.98, 1.01);
        cg['uContrast'].value = 1.04;
        cg['uSaturation'].value = 1.04;
        break;
      case 'raw-sim':
        lift.set(0, 0, 0);
        gamma.set(1, 1, 1);
        gain.set(1, 1, 1);
        cg['uContrast'].value = 1.0;
        cg['uSaturation'].value = 1.0;
        break;
    }
  }

  updateDynamicEffects(
    dt: number,
    camera: THREE.PerspectiveCamera,
    carPosition: THREE.Vector3,
    settings: GraphicsSettings,
    isCinematicCam: boolean,
    nitroActive: boolean,
    impactPulse: number,
  ): void {
    // Dynamic auto-focus Depth of Field locked onto the car
    if (settings.dofEnabled && settings.dofAutoFocus) {
      const targetFocus = Math.max(2.0, camera.position.distanceTo(carPosition));
      this.smoothedFocus += (targetFocus - this.smoothedFocus) * Math.min(1, dt * 8);
      const bokehUniforms = this.bokehPass.uniforms as Record<string, THREE.IUniform>;
      bokehUniforms['focus'].value = this.smoothedFocus;
      // Deeper, more cinematic shallow bokeh in Photo/Orbit cam; sharp track clarity in driving cam
      bokehUniforms['aperture'].value = isCinematicCam
        ? settings.dofAperture * 2.4
        : settings.dofAperture;
      bokehUniforms['maxblur'].value = isCinematicCam ? 0.014 : 0.0075;
    }

    // Subtle speed/nitro/impact chromatic aberration pulse
    const targetCa = (nitroActive ? 0.55 : 0) + impactPulse * 0.85;
    this.chromaticPulse += (targetCa - this.chromaticPulse) * Math.min(1, dt * 10);
    this.colorGradingPass.uniforms['uChromatic'].value = this.chromaticPulse;
  }

  setSize(width: number, height: number, dpr: number): void {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
  }

  render(): void {
    if (this.fallbackDirectRender) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    try {
      this.composer.render();
    } catch {
      this.fallbackDirectRender = true;
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    this.gtaoPass?.dispose();
    this.bloomPass.dispose();
    this.bokehPass.dispose();
    this.smaaPass.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
  }
}
