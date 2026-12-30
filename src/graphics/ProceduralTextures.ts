import * as THREE from 'three';

export interface ProceduralTexturePack {
  // Asphalt (Pillar 1 Displacement, Pillar 3 AO, Pillar 5 Roughness)
  asphaltMap: THREE.CanvasTexture;
  asphaltNormalMap: THREE.CanvasTexture;
  asphaltRoughnessMap: THREE.CanvasTexture;
  asphaltAoMap: THREE.CanvasTexture;
  asphaltDisplacementMap: THREE.CanvasTexture;

  // Terrain / Cliffs (Pillar 1 Displacement, Pillar 3 AO, Pillar 5 Roughness)
  terrainMap: THREE.CanvasTexture;
  terrainNormalMap: THREE.CanvasTexture;
  terrainRoughnessMap: THREE.CanvasTexture;
  terrainAoMap: THREE.CanvasTexture;
  terrainDisplacementMap: THREE.CanvasTexture;

  // Racing Kerbs (Pillar 1 Displacement, Pillar 3 AO)
  kerbMap: THREE.CanvasTexture;
  kerbNormalMap: THREE.CanvasTexture;
  kerbDisplacementMap: THREE.CanvasTexture;
  kerbAoMap: THREE.CanvasTexture;

  // Automotive Clearcoat & Carbon (Pillar 2 Clear Coat, Pillar 5 Roughness)
  clearcoatNormalMap: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  carbonNormalMap: THREE.CanvasTexture;
  carbonRoughnessMap: THREE.CanvasTexture;

  // Tire Tread (Pillar 1 Displacement, Pillar 5 Roughness)
  tireDisplacementMap: THREE.CanvasTexture;
  tireNormalMap: THREE.CanvasTexture;
  tireRoughnessMap: THREE.CanvasTexture;

  // Car Grounded Contact Shadow (Pillar 3 Material AO)
  contactShadowMap: THREE.CanvasTexture;

  // Particles (Pillar 7)
  smokeParticleMap: THREE.CanvasTexture;
  sparkParticleMap: THREE.CanvasTexture;

  dispose: () => void;
}

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number, period: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;

  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);

  return (a + (b - a) * u) + (c - a + (a - b - c + d) * u) * v;
}

function fbmTileable(u: number, v: number, baseFreq: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(u * freq, v * freq, freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Failed to create 2D texture context.');
  return [canvas, ctx];
}

function heightToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heights[y * size + xm];
      const hR = heights[y * size + xp];
      const hD = heights[ym * size + x];
      const hU = heights[yp * size + x];

      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

function scalarFieldToTexture(
  field: Float32Array,
  size: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < field.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(field[i] * 255)));
    const idx = i * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

export function createProceduralTexturePack(): ProceduralTexturePack {
  const textures: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // =========================================================================
  // 1. WET ASPHALT PBR SET (Albedo, Normal, Roughness w/ Puddles, AO, Disp)
  // =========================================================================
  const aSize = 512;
  const aHeights = new Float32Array(aSize * aSize);
  const aRough = new Float32Array(aSize * aSize);
  const aAo = new Float32Array(aSize * aSize);
  const [aCanvas, aCtx] = makeCanvas(aSize);
  const aImg = aCtx.createImageData(aSize, aSize);

  for (let y = 0; y < aSize; y++) {
    const v = y / aSize;
    for (let x = 0; x < aSize; x++) {
      const u = x / aSize;
      const i = y * aSize + x;

      // Aggregate micro-grain + macro tarmac patches
      const micro = fbmTileable(u, v, 32, 3);
      const medium = fbmTileable(u, v, 8, 3);
      const puddleNoise = fbmTileable(u + 0.23, v + 0.41, 4, 4);

      // Tire rubber tracks along lanes (u ~ 0.30 and 0.70)
      const laneLeft = Math.exp(-Math.pow((u - 0.31) / 0.11, 2));
      const laneRight = Math.exp(-Math.pow((u - 0.69) / 0.11, 2));
      const rubberWear = Math.max(laneLeft, laneRight);

      // Standing water puddles in depressions
      const puddleMask = THREE.MathUtils.smoothstep(puddleNoise, 0.48, 0.64);

      const h = (micro * 0.55 + medium * 0.45) * (1.0 - puddleMask * 0.72);
      aHeights[i] = h;

      // Roughness: puddles ~0.06 (mirror slick), rubber lane ~0.42, dry aggregate ~0.82
      const dryRough = 0.68 + micro * 0.22 - rubberWear * 0.22;
      aRough[i] = THREE.MathUtils.lerp(dryRough, 0.06, puddleMask);

      // Ambient occlusion in aggregate pits & road shoulders
      const edgeDark = Math.max(
        THREE.MathUtils.smoothstep(0.08, 0.0, u),
        THREE.MathUtils.smoothstep(0.92, 1.0, u),
      );
      aAo[i] = THREE.MathUtils.clamp(0.72 + h * 0.32 - edgeDark * 0.28, 0.35, 1.0);

      // Base tarmac color (darkens when wet!)
      let baseLum = 44 + micro * 24 + (medium - 0.5) * 14 - rubberWear * 10;
      baseLum *= 1.0 - puddleMask * 0.36;

      let r = baseLum * 0.98;
      let g = baseLum * 1.0;
      let b = baseLum * 1.06;

      // Crisp white outer highway shoulder lines (u ~ 0.055 and u ~ 0.945)
      const outerLine =
        Math.abs(u - 0.052) < 0.012 || Math.abs(u - 0.948) < 0.012;
      // Dashed center racing divider (u ~ 0.5)
      const centerDash = Math.abs(u - 0.5) < 0.008 && (v * 4) % 1 < 0.48;

      if (outerLine) {
        const paintWear = 0.8 + micro * 0.2;
        r = 225 * paintWear;
        g = 228 * paintWear;
        b = 232 * paintWear;
        aRough[i] = THREE.MathUtils.lerp(0.38, 0.08, puddleMask);
      } else if (centerDash) {
        const paintWear = 0.78 + micro * 0.22;
        r = 235 * paintWear;
        g = 192 * paintWear;
        b = 88 * paintWear;
        aRough[i] = THREE.MathUtils.lerp(0.34, 0.08, puddleMask);
      }

      const idx = i * 4;
      aImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      aImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      aImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      aImg.data[idx + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  const asphaltMap = track(new THREE.CanvasTexture(aCanvas));
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.anisotropy = 16;

  const asphaltNormalMap = track(heightToNormalTexture(aHeights, aSize, 3.2));
  const asphaltRoughnessMap = track(scalarFieldToTexture(aRough, aSize));
  const asphaltAoMap = track(scalarFieldToTexture(aAo, aSize));
  const asphaltDisplacementMap = track(scalarFieldToTexture(aHeights, aSize));

  // =========================================================================
  // 2. DISPLACED TERRAIN / CLIFF ROCK SET (Pillar 1 Displacement Showcase)
  // =========================================================================
  const tSize = 256;
  const tHeights = new Float32Array(tSize * tSize);
  const tRough = new Float32Array(tSize * tSize);
  const tAo = new Float32Array(tSize * tSize);
  const [tCanvas, tCtx] = makeCanvas(tSize);
  const tImg = tCtx.createImageData(tSize, tSize);

  for (let y = 0; y < tSize; y++) {
    const v = y / tSize;
    for (let x = 0; x < tSize; x++) {
      const u = x / tSize;
      const i = y * tSize + x;

      // Ridged multifractal rock displacement
      const n1 = fbmTileable(u, v, 4, 4);
      const ridge = 1.0 - Math.abs(n1 * 2.0 - 1.0);
      const strata = Math.sin(v * Math.PI * 10 + n1 * 3.5) * 0.5 + 0.5;
      const detail = fbmTileable(u, v, 16, 3);
      const h = THREE.MathUtils.clamp(ridge * 0.58 + strata * 0.22 + detail * 0.2, 0, 1);

      tHeights[i] = h;
      tAo[i] = THREE.MathUtils.clamp(0.32 + h * 0.72, 0.25, 1.0);
      tRough[i] = THREE.MathUtils.clamp(0.55 + (1 - h) * 0.35, 0.45, 0.94);

      // Coastal basalt rock + moss/grass highlights on upper ridges
      const moss = THREE.MathUtils.smoothstep(h, 0.62, 0.88) * detail;
      const r = THREE.MathUtils.lerp(42 + h * 54, 48, moss);
      const g = THREE.MathUtils.lerp(45 + h * 52, 74, moss);
      const b = THREE.MathUtils.lerp(48 + h * 50, 44, moss);

      const idx = i * 4;
      tImg.data[idx] = Math.round(r);
      tImg.data[idx + 1] = Math.round(g);
      tImg.data[idx + 2] = Math.round(b);
      tImg.data[idx + 3] = 255;
    }
  }
  tCtx.putImageData(tImg, 0, 0);
  const terrainMap = track(new THREE.CanvasTexture(tCanvas));
  terrainMap.colorSpace = THREE.SRGBColorSpace;
  terrainMap.wrapS = THREE.RepeatWrapping;
  terrainMap.wrapT = THREE.RepeatWrapping;
  terrainMap.repeat.set(8, 8);
  terrainMap.anisotropy = 8;

  const terrainNormalMap = track(heightToNormalTexture(tHeights, tSize, 6.5, 8, 8));
  const terrainRoughnessMap = track(scalarFieldToTexture(tRough, tSize, 8, 8));
  const terrainAoMap = track(scalarFieldToTexture(tAo, tSize, 8, 8));
  const terrainDisplacementMap = track(scalarFieldToTexture(tHeights, tSize, 8, 8));

  // =========================================================================
  // 3. DISPLACED RACING KERB SET (Grooved Rumble Strips + Red/White Paint)
  // =========================================================================
  const kSize = 256;
  const kHeights = new Float32Array(kSize * kSize);
  const kAo = new Float32Array(kSize * kSize);
  const [kCanvas, kCtx] = makeCanvas(kSize);
  const kImg = kCtx.createImageData(kSize, kSize);

  for (let y = 0; y < kSize; y++) {
    const v = y / kSize;
    for (let x = 0; x < kSize; x++) {
      const u = x / kSize;
      const i = y * kSize + x;

      // Raised bevelled rumble ridges along the kerb length (v)
      const groove = Math.pow(Math.max(0, Math.sin(v * Math.PI * 16)), 0.55);
      const profile = Math.sin(u * Math.PI); // rounded curb cross-section
      const grain = fbmTileable(u, v, 16, 2);
      const h = THREE.MathUtils.clamp(profile * (0.45 + 0.5 * groove) + grain * 0.08, 0, 1);

      kHeights[i] = h;
      kAo[i] = THREE.MathUtils.clamp(0.45 + h * 0.55, 0.35, 1.0);

      const isRed = Math.floor(v * 4) % 2 === 0;
      const scuff = fbmTileable(u, v, 8, 3) * 0.25;
      let r = isRed ? 212 : 232;
      let g = isRed ? 38 : 232;
      let b = isRed ? 36 : 228;

      // Tire rubber scuffing along the inner edge
      r = r * (1 - scuff) + 28 * scuff;
      g = g * (1 - scuff) + 28 * scuff;
      b = b * (1 - scuff) + 30 * scuff;

      const idx = i * 4;
      kImg.data[idx] = Math.round(r);
      kImg.data[idx + 1] = Math.round(g);
      kImg.data[idx + 2] = Math.round(b);
      kImg.data[idx + 3] = 255;
    }
  }
  kCtx.putImageData(kImg, 0, 0);
  const kerbMap = track(new THREE.CanvasTexture(kCanvas));
  kerbMap.colorSpace = THREE.SRGBColorSpace;
  kerbMap.wrapS = THREE.RepeatWrapping;
  kerbMap.wrapT = THREE.RepeatWrapping;
  kerbMap.anisotropy = 8;

  const kerbNormalMap = track(heightToNormalTexture(kHeights, kSize, 5.5));
  const kerbDisplacementMap = track(scalarFieldToTexture(kHeights, kSize));
  const kerbAoMap = track(scalarFieldToTexture(kAo, kSize));

  // =========================================================================
  // 4. AUTOMOTIVE CLEARCOAT MICRO-ORANGE-PEEL & CARBON TWILL (Pillar 2)
  // =========================================================================
  const ccSize = 256;
  const ccHeights = new Float32Array(ccSize * ccSize);
  for (let y = 0; y < ccSize; y++) {
    for (let x = 0; x < ccSize; x++) {
      const u = x / ccSize;
      const v = y / ccSize;
      // Ultra-subtle factory lacquer ripple + fine metallic micro-flake
      const ripple = fbmTileable(u, v, 12, 2) * 0.6 + fbmTileable(u, v, 48, 2) * 0.4;
      ccHeights[y * ccSize + x] = ripple;
    }
  }
  const clearcoatNormalMap = track(heightToNormalTexture(ccHeights, ccSize, 0.55, 6, 6));

  const cfSize = 128;
  const cfHeights = new Float32Array(cfSize * cfSize);
  const cfRough = new Float32Array(cfSize * cfSize);
  const [cfCanvas, cfCtx] = makeCanvas(cfSize);
  const cfImg = cfCtx.createImageData(cfSize, cfSize);
  for (let y = 0; y < cfSize; y++) {
    for (let x = 0; x < cfSize; x++) {
      const i = y * cfSize + x;
      const gx = Math.floor((x / cfSize) * 16);
      const gy = Math.floor((y / cfSize) * 16);
      const phase = (gx + gy) % 4;
      const weft = phase < 2;
      const localX = ((x / cfSize) * 16) % 1;
      const localY = ((y / cfSize) * 16) % 1;
      const crown = weft ? Math.sin(localX * Math.PI) : Math.sin(localY * Math.PI);
      cfHeights[i] = 0.25 + crown * 0.75;
      cfRough[i] = weft ? 0.24 + (1 - crown) * 0.14 : 0.36 + (1 - crown) * 0.12;
      const shade = weft ? 34 + crown * 32 : 20 + crown * 22;
      const idx = i * 4;
      cfImg.data[idx] = Math.round(shade);
      cfImg.data[idx + 1] = Math.round(shade * 1.02);
      cfImg.data[idx + 2] = Math.round(shade * 1.08);
      cfImg.data[idx + 3] = 255;
    }
  }
  cfCtx.putImageData(cfImg, 0, 0);
  const carbonMap = track(new THREE.CanvasTexture(cfCanvas));
  carbonMap.colorSpace = THREE.SRGBColorSpace;
  carbonMap.wrapS = THREE.RepeatWrapping;
  carbonMap.wrapT = THREE.RepeatWrapping;
  carbonMap.repeat.set(6, 6);
  const carbonNormalMap = track(heightToNormalTexture(cfHeights, cfSize, 2.2, 6, 6));
  const carbonRoughnessMap = track(scalarFieldToTexture(cfRough, cfSize, 6, 6));

  // =========================================================================
  // 5. TIRE TREAD DISPLACEMENT & ROUGHNESS (Pillar 1 + Pillar 5)
  // =========================================================================
  const tireSize = 256;
  const tireHeights = new Float32Array(tireSize * tireSize);
  const tireRough = new Float32Array(tireSize * tireSize);
  for (let y = 0; y < tireSize; y++) {
    const v = y / tireSize;
    for (let x = 0; x < tireSize; x++) {
      const u = x / tireSize;
      const i = y * tireSize + x;
      const centerDist = Math.abs(u - 0.5);
      // 3 longitudinal rain channels + V-shaped sipes
      const channel1 = Math.abs(centerDist - 0.12) < 0.025;
      const channel2 = Math.abs(centerDist - 0.30) < 0.022;
      const vPattern = ((v * 18 + centerDist * 3.2) % 1) < 0.18;
      const isGroove = channel1 || channel2 || (vPattern && centerDist > 0.06);
      const grain = fbmTileable(u, v, 24, 2) * 0.08;
      tireHeights[i] = isGroove ? 0.12 + grain : 0.92 + grain;
      tireRough[i] = isGroove ? 0.92 : 0.76 - centerDist * 0.15;
    }
  }
  const tireDisplacementMap = track(scalarFieldToTexture(tireHeights, tireSize, 1, 4));
  const tireNormalMap = track(heightToNormalTexture(tireHeights, tireSize, 5.0, 1, 4));
  const tireRoughnessMap = track(scalarFieldToTexture(tireRough, tireSize, 1, 4));

  // =========================================================================
  // 6. GROUNDED CAR CONTACT SHADOW (Pillar 3 Material AO)
  // =========================================================================
  const [csCanvas, csCtx] = makeCanvas(256);
  const grad = csCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.94)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.76)');
  grad.addColorStop(0.82, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = track(new THREE.CanvasTexture(csCanvas));
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  // =========================================================================
  // 7. PARTICLE SPRITES (Pillar 7 — Smoke Puff + Anisotropic Spark)
  // =========================================================================
  const [smCanvas, smCtx] = makeCanvas(128);
  const smImg = smCtx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const dx = (x - 64) / 64;
      const dy = (y - 64) / 64;
      const r = Math.hypot(dx, dy);
      const puffNoise = fbmTileable(x / 128, y / 128, 5, 3);
      const falloff = Math.max(0, 1 - r);
      const alpha = Math.pow(falloff, 1.85) * (0.62 + puffNoise * 0.55);
      const idx = (y * 128 + x) * 4;
      const shade = Math.round(215 + puffNoise * 40);
      smImg.data[idx] = shade;
      smImg.data[idx + 1] = shade;
      smImg.data[idx + 2] = shade;
      smImg.data[idx + 3] = Math.max(0, Math.min(255, Math.round(alpha * 255)));
    }
  }
  smCtx.putImageData(smImg, 0, 0);
  const smokeParticleMap = track(new THREE.CanvasTexture(smCanvas));
  smokeParticleMap.colorSpace = THREE.SRGBColorSpace;

  const [spCanvas, spCtx] = makeCanvas(64);
  const spGrad = spCtx.createRadialGradient(32, 32, 1, 32, 32, 30);
  spGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  spGrad.addColorStop(0.3, 'rgba(255, 232, 170, 0.85)');
  spGrad.addColorStop(0.7, 'rgba(255, 145, 45, 0.25)');
  spGrad.addColorStop(1.0, 'rgba(255, 90, 0, 0.0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const sparkParticleMap = track(new THREE.CanvasTexture(spCanvas));
  sparkParticleMap.colorSpace = THREE.SRGBColorSpace;

  return {
    asphaltMap,
    asphaltNormalMap,
    asphaltRoughnessMap,
    asphaltAoMap,
    asphaltDisplacementMap,
    terrainMap,
    terrainNormalMap,
    terrainRoughnessMap,
    terrainAoMap,
    terrainDisplacementMap,
    kerbMap,
    kerbNormalMap,
    kerbDisplacementMap,
    kerbAoMap,
    clearcoatNormalMap,
    carbonMap,
    carbonNormalMap,
    carbonRoughnessMap,
    tireDisplacementMap,
    tireNormalMap,
    tireRoughnessMap,
    contactShadowMap,
    smokeParticleMap,
    sparkParticleMap,
    dispose: () => {
      for (const t of textures) t.dispose();
    },
  };
}
