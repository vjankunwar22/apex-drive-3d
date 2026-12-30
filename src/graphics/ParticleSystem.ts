import * as THREE from 'three';

type ParticleKind = 'smoke' | 'spray' | 'flame' | 'spark';

interface PooledParticle {
  active: boolean;
  kind: ParticleKind;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  sizeStart: number;
  sizeEnd: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
  gravity: number;
  drag: number;
}

/**
 * PILLAR 7 — Zero-Allocation Multi-Layer Particle System
 * Pre-allocated GPU buffers driven by deterministic seeded RNG:
 *  - Billowing Tire Drift Smoke (rear tire slip)
 *  - Wet Asphalt Tire Spray rooster-tails (speed x puddle wetness)
 *  - Twin Exhaust Backfire & Nitro HDR Flames
 *  - Guardrail / Kerb Scrape Sparks (with gravity + floor bounce)
 *  - Camera-anchored Atmospheric Rain / Twilight Dust Motes
 */
export class ParticleSystem {
  readonly group = new THREE.Group();

  private readonly maxSoft = 520;
  private readonly maxSparks = 280;
  private readonly rainCount = 480;

  private readonly softPool: PooledParticle[] = [];
  private readonly sparkPool: PooledParticle[] = [];
  private softCursor = 0;
  private sparkCursor = 0;

  private readonly softPositions: Float32Array;
  private readonly softColors: Float32Array;
  private readonly softSizes: Float32Array;
  private readonly softAlphas: Float32Array;
  private readonly softGeo: THREE.BufferGeometry;
  private readonly softMat: THREE.ShaderMaterial;
  private readonly softPoints: THREE.Points;

  private readonly sparkPositions: Float32Array;
  private readonly sparkColors: Float32Array;
  private readonly sparkSizes: Float32Array;
  private readonly sparkAlphas: Float32Array;
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkMat: THREE.ShaderMaterial;
  private readonly sparkPoints: THREE.Points;

  private readonly rainPositions: Float32Array;
  private readonly rainGeo: THREE.BufferGeometry;
  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly rainLines: THREE.LineSegments;

  private enabled = true;
  private density = 1.0;
  private rainIntensity = 0.25;
  private emitAccumSmoke = 0;
  private emitAccumSpray = 0;

  constructor(
    smokeMap: THREE.CanvasTexture,
    sparkMap: THREE.CanvasTexture,
    private rng: () => number,
  ) {
    // Initialize Soft Pool (Smoke + Wet Spray)
    this.softPositions = new Float32Array(this.maxSoft * 3);
    this.softColors = new Float32Array(this.maxSoft * 3);
    this.softSizes = new Float32Array(this.maxSoft);
    this.softAlphas = new Float32Array(this.maxSoft);
    for (let i = 0; i < this.maxSoft; i++) {
      this.softPool.push(this.createEmptyParticle('smoke'));
    }

    this.softGeo = new THREE.BufferGeometry();
    this.softGeo.setAttribute('position', new THREE.BufferAttribute(this.softPositions, 3));
    this.softGeo.setAttribute('aColor', new THREE.BufferAttribute(this.softColors, 3));
    this.softGeo.setAttribute('aSize', new THREE.BufferAttribute(this.softSizes, 1));
    this.softGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.softAlphas, 1));

    this.softMat = this.createParticleShader(smokeMap, THREE.NormalBlending, 1.0);
    this.softPoints = new THREE.Points(this.softGeo, this.softMat);
    this.softPoints.frustumCulled = false;
    this.group.add(this.softPoints);

    // Initialize Additive HDR Pool (Exhaust Flames + Nitro + Sparks)
    this.sparkPositions = new Float32Array(this.maxSparks * 3);
    this.sparkColors = new Float32Array(this.maxSparks * 3);
    this.sparkSizes = new Float32Array(this.maxSparks);
    this.sparkAlphas = new Float32Array(this.maxSparks);
    for (let i = 0; i < this.maxSparks; i++) {
      this.sparkPool.push(this.createEmptyParticle('spark'));
    }

    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    this.sparkGeo.setAttribute('aColor', new THREE.BufferAttribute(this.sparkColors, 3));
    this.sparkGeo.setAttribute('aSize', new THREE.BufferAttribute(this.sparkSizes, 1));
    this.sparkGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.sparkAlphas, 1));

    this.sparkMat = this.createParticleShader(sparkMap, THREE.AdditiveBlending, 2.4);
    this.sparkPoints = new THREE.Points(this.sparkGeo, this.sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.group.add(this.sparkPoints);

    // Atmospheric Rain Streaks (LineSegments around camera)
    this.rainPositions = new Float32Array(this.rainCount * 2 * 3);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (this.rng() - 0.5) * 44;
      const ry = this.rng() * 18;
      const rz = (this.rng() - 0.5) * 44;
      const base = i * 6;
      this.rainPositions[base] = rx;
      this.rainPositions[base + 1] = ry;
      this.rainPositions[base + 2] = rz;
      this.rainPositions[base + 3] = rx - 0.14;
      this.rainPositions[base + 4] = ry - 0.85;
      this.rainPositions[base + 5] = rz - 0.1;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: '#b7d4f5',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);
  }

  private createEmptyParticle(kind: ParticleKind): PooledParticle {
    return {
      active: false,
      kind,
      age: 0,
      life: 1,
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      sizeStart: 1,
      sizeEnd: 2,
      r: 1,
      g: 1,
      b: 1,
      alpha: 0,
      gravity: 0,
      drag: 1,
    };
  }

  private createParticleShader(
    map: THREE.CanvasTexture,
    blending: THREE.Blending,
    hdrGain: number,
  ): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending,
      uniforms: {
        uMap: { value: map },
        uHdrGain: { value: hdrGain },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float depth = max(0.5, -mvPos.z);
          gl_PointSize = clamp(aSize * (340.0 / depth), 1.0, 220.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uHdrGain;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.004) discard;
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float a = tex.a * vAlpha;
          if (a <= 0.004) discard;
          gl_FragColor = vec4(tex.rgb * vColor * uHdrGain, a);
        }
      `,
    });
  }

  setRng(rng: () => number): void {
    this.rng = rng;
  }

  setConfig(enabled: boolean, density: number, rainIntensity: number): void {
    this.enabled = enabled;
    this.density = density;
    this.rainIntensity = rainIntensity;
    this.group.visible = enabled;
    this.rainLines.visible = enabled && rainIntensity > 0.05 && density > 0.1;
    this.rainMat.opacity = THREE.MathUtils.clamp(rainIntensity * 0.36 * density, 0.0, 0.42);
  }

  clear(): void {
    for (const p of this.softPool) p.active = false;
    for (const p of this.sparkPool) p.active = false;
    this.syncBuffers();
  }

  emitTireSmoke(
    x: number,
    y: number,
    z: number,
    carVx: number,
    carVz: number,
    intensity: number,
    dt: number,
  ): void {
    if (!this.enabled || intensity <= 0.05) return;
    this.emitAccumSmoke += dt * 75 * intensity * this.density;
    while (this.emitAccumSmoke >= 1) {
      this.emitAccumSmoke -= 1;
      const p = this.softPool[this.softCursor];
      this.softCursor = (this.softCursor + 1) % this.maxSoft;
      p.active = true;
      p.kind = 'smoke';
      p.age = 0;
      p.life = 0.75 + this.rng() * 0.65;
      p.x = x + (this.rng() - 0.5) * 0.32;
      p.y = y + 0.16;
      p.z = z + (this.rng() - 0.5) * 0.32;
      p.vx = carVx * 0.22 + (this.rng() - 0.5) * 1.9;
      p.vy = 0.9 + this.rng() * 1.4;
      p.vz = carVz * 0.22 + (this.rng() - 0.5) * 1.9;
      p.sizeStart = 0.65 + this.rng() * 0.3;
      p.sizeEnd = 3.1 + this.rng() * 1.4;
      const shade = 0.78 + this.rng() * 0.16;
      p.r = shade;
      p.g = shade * 0.98;
      p.b = shade * 1.02;
      p.alpha = Math.min(0.52, 0.22 + intensity * 0.32);
      p.gravity = -0.35;
      p.drag = 2.2;
    }
  }

  emitWetSpray(
    x: number,
    y: number,
    z: number,
    carVx: number,
    carVz: number,
    wetness: number,
    speedMs: number,
    dt: number,
  ): void {
    if (!this.enabled || wetness < 0.25 || speedMs < 9) return;
    const rate = Math.min(1.0, (speedMs - 8) / 38) * wetness;
    this.emitAccumSpray += dt * 60 * rate * this.density;
    while (this.emitAccumSpray >= 1) {
      this.emitAccumSpray -= 1;
      const p = this.softPool[this.softCursor];
      this.softCursor = (this.softCursor + 1) % this.maxSoft;
      p.active = true;
      p.kind = 'spray';
      p.age = 0;
      p.life = 0.36 + this.rng() * 0.26;
      p.x = x + (this.rng() - 0.5) * 0.24;
      p.y = y + 0.1;
      p.z = z + (this.rng() - 0.5) * 0.24;
      p.vx = carVx * 0.32 + (this.rng() - 0.5) * 2.2;
      p.vy = 1.4 + this.rng() * 2.1 * rate;
      p.vz = carVz * 0.32 + (this.rng() - 0.5) * 2.2;
      p.sizeStart = 0.38;
      p.sizeEnd = 1.75;
      p.r = 0.72;
      p.g = 0.8;
      p.b = 0.92;
      p.alpha = 0.24 * rate;
      p.gravity = 5.4;
      p.drag = 1.6;
    }
  }

  emitExhaustFlame(
    x: number,
    y: number,
    z: number,
    backX: number,
    backZ: number,
    isNitro: boolean,
    intensity: number,
  ): void {
    if (!this.enabled || intensity <= 0.05) return;
    const count = Math.max(1, Math.round((isNitro ? 4 : 3) * this.density));
    for (let i = 0; i < count; i++) {
      const p = this.sparkPool[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.maxSparks;
      p.active = true;
      p.kind = 'flame';
      p.age = 0;
      p.life = isNitro ? 0.14 + this.rng() * 0.08 : 0.11 + this.rng() * 0.07;
      p.x = x + (this.rng() - 0.5) * 0.08;
      p.y = y + (this.rng() - 0.5) * 0.06;
      p.z = z + (this.rng() - 0.5) * 0.08;
      const jet = (isNitro ? 14 : 9) + this.rng() * 5;
      p.vx = backX * jet + (this.rng() - 0.5) * 1.1;
      p.vy = (this.rng() - 0.5) * 0.8;
      p.vz = backZ * jet + (this.rng() - 0.5) * 1.1;
      p.sizeStart = isNitro ? 0.65 : 0.52;
      p.sizeEnd = 0.12;
      if (isNitro) {
        p.r = 0.25;
        p.g = 0.72;
        p.b = 1.6;
      } else {
        p.r = 1.5;
        p.g = 0.68;
        p.b = 0.16;
      }
      p.alpha = 0.92 * intensity;
      p.gravity = -0.8;
      p.drag = 4.0;
    }
  }

  emitCollisionSparks(x: number, y: number, z: number, intensity: number): void {
    if (!this.enabled || intensity <= 0.05) return;
    const count = Math.round((14 + intensity * 26) * this.density);
    for (let i = 0; i < count; i++) {
      const p = this.sparkPool[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.maxSparks;
      p.active = true;
      p.kind = 'spark';
      p.age = 0;
      p.life = 0.35 + this.rng() * 0.45;
      p.x = x;
      p.y = y;
      p.z = z;
      const angle = this.rng() * Math.PI * 2;
      const spd = 4 + this.rng() * 13 * intensity;
      p.vx = Math.cos(angle) * spd;
      p.vy = 2.5 + this.rng() * 6.5;
      p.vz = Math.sin(angle) * spd;
      p.sizeStart = 0.28 + this.rng() * 0.2;
      p.sizeEnd = 0.06;
      p.r = 1.8;
      p.g = 1.1 + this.rng() * 0.4;
      p.b = 0.35;
      p.alpha = 1.0;
      p.gravity = 16.0;
      p.drag = 0.7;
    }
  }

  update(dt: number, focusPos: THREE.Vector3, carVel: THREE.Vector3): void {
    if (!this.enabled) return;

    this.stepPool(this.softPool, dt, false);
    this.stepPool(this.sparkPool, dt, true);
    this.syncBuffers();

    // Update rain streaks around focus position
    if (this.rainLines.visible) {
      const fallSpeed = 24 + this.rainIntensity * 16;
      const windX = -carVel.x * 0.16 - 1.4;
      const windZ = -carVel.z * 0.16;
      const halfSpan = 22;

      for (let i = 0; i < this.rainCount; i++) {
        const base = i * 6;
        let rx = this.rainPositions[base] + windX * dt;
        let ry = this.rainPositions[base + 1] - fallSpeed * dt;
        let rz = this.rainPositions[base + 2] + windZ * dt;

        // Wrap cleanly around car volume
        if (ry < 0) ry += 18;
        if (rx < focusPos.x - halfSpan) rx += halfSpan * 2;
        else if (rx > focusPos.x + halfSpan) rx -= halfSpan * 2;
        if (rz < focusPos.z - halfSpan) rz += halfSpan * 2;
        else if (rz > focusPos.z + halfSpan) rz -= halfSpan * 2;

        this.rainPositions[base] = rx;
        this.rainPositions[base + 1] = ry;
        this.rainPositions[base + 2] = rz;
        this.rainPositions[base + 3] = rx + windX * 0.032;
        this.rainPositions[base + 4] = ry - 0.78;
        this.rainPositions[base + 5] = rz + windZ * 0.032;
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    }
  }

  private stepPool(pool: PooledParticle[], dt: number, bounceFloor: boolean): void {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      const dragFactor = Math.exp(-p.drag * dt);
      p.vx *= dragFactor;
      p.vz *= dragFactor;
      p.vy -= p.gravity * dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      if (bounceFloor && p.y < 0.05) {
        p.y = 0.05;
        p.vy = Math.abs(p.vy) * 0.45;
        p.vx *= 0.76;
        p.vz *= 0.76;
      } else if (!bounceFloor && p.y < 0.08) {
        p.y = 0.08;
      }
    }
  }

  private syncBuffers(): void {
    for (let i = 0; i < this.maxSoft; i++) {
      const p = this.softPool[i];
      const i3 = i * 3;
      if (!p.active) {
        this.softAlphas[i] = 0;
        this.softSizes[i] = 0;
        continue;
      }
      const u = p.age / p.life;
      const env = Math.sin(Math.min(1, u) * Math.PI);
      this.softPositions[i3] = p.x;
      this.softPositions[i3 + 1] = p.y;
      this.softPositions[i3 + 2] = p.z;
      this.softColors[i3] = p.r;
      this.softColors[i3 + 1] = p.g;
      this.softColors[i3 + 2] = p.b;
      this.softSizes[i] = THREE.MathUtils.lerp(p.sizeStart, p.sizeEnd, u);
      this.softAlphas[i] = p.alpha * env;
    }
    this.softGeo.attributes.position.needsUpdate = true;
    this.softGeo.attributes.aColor.needsUpdate = true;
    this.softGeo.attributes.aSize.needsUpdate = true;
    this.softGeo.attributes.aAlpha.needsUpdate = true;

    for (let i = 0; i < this.maxSparks; i++) {
      const p = this.sparkPool[i];
      const i3 = i * 3;
      if (!p.active) {
        this.sparkAlphas[i] = 0;
        this.sparkSizes[i] = 0;
        continue;
      }
      const u = p.age / p.life;
      this.sparkPositions[i3] = p.x;
      this.sparkPositions[i3 + 1] = p.y;
      this.sparkPositions[i3 + 2] = p.z;
      this.sparkColors[i3] = p.r;
      this.sparkColors[i3 + 1] = p.g;
      this.sparkColors[i3 + 2] = p.b;
      this.sparkSizes[i] = THREE.MathUtils.lerp(p.sizeStart, p.sizeEnd, u);
      this.sparkAlphas[i] = p.alpha * (1 - u);
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.aColor.needsUpdate = true;
    this.sparkGeo.attributes.aSize.needsUpdate = true;
    this.sparkGeo.attributes.aAlpha.needsUpdate = true;
  }

  dispose(): void {
    this.softGeo.dispose();
    this.softMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
  }
}
