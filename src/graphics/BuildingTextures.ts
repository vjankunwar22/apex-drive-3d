import * as THREE from 'three';

export interface KathmanduArchitectureLibrary {
  glassTower: THREE.MeshPhysicalMaterial;
  goldGlassTower: THREE.MeshPhysicalMaterial;
  bhatbhateniBlue: THREE.MeshPhysicalMaterial;
  hospitalModern: THREE.MeshPhysicalMaterial;
  newariBrick: THREE.MeshPhysicalMaterial;
  ktmCommercialWarm: THREE.MeshPhysicalMaterial;
  ktmCommercialCream: THREE.MeshPhysicalMaterial;
  ktmCommercialMint: THREE.MeshPhysicalMaterial;
  ktmCommercialGrey: THREE.MeshPhysicalMaterial;
  sidewalkMat: THREE.MeshStandardMaterial;
  plinthStoneMat: THREE.MeshStandardMaterial;
  concreteBridge: THREE.MeshStandardMaterial;
  goldRoof: THREE.MeshStandardMaterial;
  buddhaEyesMat: THREE.MeshStandardMaterial;
  helipadMat: THREE.MeshStandardMaterial;
  applyPillarSettings: (
    displacementEnabled: boolean,
    displacementScale: number,
    clearCoatEnabled: boolean,
    clearCoatIntensity: number,
    aoEnabled: boolean,
    aoIntensity: number,
    roughnessMapEnabled: boolean,
  ) => void;
  createSignboard: (
    title: string,
    subtitle: string,
    bgColor: string,
    accentColor: string,
    width: number,
    height: number,
    doubleSided?: boolean,
  ) => THREE.Group;
  createHighwayGantrySign: (
    chowkTitle: string,
    nextChowk: string,
    branchRoad: string,
  ) => THREE.Group;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Could not create building texture context.');
  return [c, ctx];
}

function heightFieldToNormalTexture(heights: Float32Array, w: number, h: number, strength: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const hL = heights[y * w + xm];
      const hR = heights[y * w + xp];
      const hD = heights[ym * w + x];
      const hU = heights[yp * w + x];
      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const i = (y * w + x) * 4;
      d[i] = Math.round((nx * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Photorealistic Kathmandu Architectural PBR Material Library applying ALL core surface pillars:
 *  - Pillar 1 (Displacement Map + Tangent Normal Map): recessed windows, protruding floor cornices,
 *    brick mortar courses, and concrete pilasters physically displace subdivided facade meshes!
 *  - Pillar 2 (Clear Coat + ClearcoatMap): glass window panes get full 1.0 automotive-grade clearcoat
 *    catching the Pillar 4 HDRI Sky while brick/stucco stays matte (0.0 clearcoat)!
 *  - Pillar 3 (Ambient Occlusion Map): deep baked crevice AO inside window reveals, under floor ledges,
 *    and a grounded contact-AO shadow gradient along the base of every building!
 *  - Pillar 5 (Roughness Map): high-contrast linear roughness separating smooth reflective glass (0.06)
 *    from rough weathered Kathmandu plaster/brick (0.86) and damp sidewalks!
 */
export function createKathmanduArchitectureLibrary(): KathmanduArchitectureLibrary {
  const disposableTextures: THREE.Texture[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const facadeMaterials: Array<{
    mat: THREE.MeshPhysicalMaterial;
    roughMap: THREE.Texture;
    baseDisp: number;
  }> = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTextures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.push(g);
    return g;
  };

  function buildPhotorealFacade(opts: {
    baseColor: string;
    slabColor: string;
    windowBg: string;
    litChance: number;
    litWarmColor: string;
    litCoolColor: string;
    cols: number;
    rows: number;
    isGlassCurtain?: boolean;
    isBrick?: boolean;
    hasGroundShutters?: boolean;
    metalness: number;
    baseRoughness: number;
    glassRoughness: number;
    emissiveIntensity: number;
    dispScale: number;
  }): THREE.MeshPhysicalMaterial {
    const w = 512;
    const h = 512;
    const [albC, alb] = makeCanvas(w, h);
    const [rghC, rgh] = makeCanvas(w, h);
    const [aoC, ao] = makeCanvas(w, h);
    const [ccC, cc] = makeCanvas(w, h);
    const [emiC, emi] = makeCanvas(w, h);
    const [dispC, disp] = makeCanvas(w, h);

    // Base fills: masonry sits at mid-high height (0.72), rough, 0 clearcoat, clean white AO
    alb.fillStyle = opts.baseColor;
    alb.fillRect(0, 0, w, h);
    const rByte = Math.round(opts.baseRoughness * 255);
    rgh.fillStyle = `rgb(${rByte},${rByte},${rByte})`;
    rgh.fillRect(0, 0, w, h);
    ao.fillStyle = '#e8e8e8';
    ao.fillRect(0, 0, w, h);
    cc.fillStyle = opts.isGlassCurtain ? '#b8b8b8' : '#000000';
    cc.fillRect(0, 0, w, h);
    emi.fillStyle = '#000000';
    emi.fillRect(0, 0, w, h);
    disp.fillStyle = '#b8b8b8'; // ~0.72 masonry plane
    disp.fillRect(0, 0, w, h);

    // Realistic weathered masonry grain or Newari brick courses + mortar crevices
    if (opts.isBrick) {
      for (let y = 0; y < h; y += 8) {
        // Horizontal mortar groove (recessed in displacement + darker AO)
        alb.fillStyle = 'rgba(218, 206, 190, 0.36)';
        alb.fillRect(0, y, w, 2);
        disp.fillStyle = '#787878';
        disp.fillRect(0, y, w, 2);
        ao.fillStyle = '#b5b5b5';
        ao.fillRect(0, y, w, 2);
        // Subtle per-brick tonal variation
        const shift = (Math.floor(y / 8) % 2) * 12;
        for (let x = shift; x < w; x += 24) {
          const shade = ((x * 13 + y * 7) % 19) - 9;
          alb.fillStyle = shade > 0 ? 'rgba(255,210,180,0.06)' : 'rgba(25,8,4,0.12)';
          alb.fillRect(x, y + 2, 22, 6);
          disp.fillStyle = '#787878';
          disp.fillRect(x, y + 2, 2, 6);
        }
      }
    } else {
      // Concrete plaster weathering streaks + rainwater stains under ledges
      for (let i = 0; i < 900; i++) {
        const rx = (i * 73) % w;
        const ry = (i * 197) % h;
        const rw = 6 + (i % 22);
        const rh = 4 + (i % 18);
        alb.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.035)';
        alb.fillRect(rx, ry, rw, rh);
        disp.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
        disp.fillRect(rx, ry, rw, rh);
      }
    }

    const cellW = w / opts.cols;
    const cellH = h / opts.rows;
    const glassR = Math.round(opts.glassRoughness * 255);

    // Protruding vertical corner structural concrete pilasters
    alb.fillStyle = opts.slabColor;
    alb.fillRect(0, 0, 12, h);
    alb.fillRect(w - 12, 0, 12, h);
    disp.fillStyle = '#f2f2f2'; // raised pilaster
    disp.fillRect(0, 0, 12, h);
    disp.fillRect(w - 12, 0, 12, h);

    for (let r = 0; r < opts.rows; r++) {
      const y0 = r * cellH;
      const slabH = opts.isGlassCurtain ? 8 : 14;

      // Protruding 3D concrete floor slab / cornice band (highest displacement = 1.0!)
      alb.fillStyle = opts.slabColor;
      alb.fillRect(0, y0, w, slabH);
      disp.fillStyle = '#ffffff';
      disp.fillRect(0, y0, w, slabH);

      // Deep realistic Ambient Occlusion shadow directly beneath each floor cornice overhang!
      const overhangGrad = ao.createLinearGradient(0, y0 + slabH, 0, y0 + slabH + 16);
      overhangGrad.addColorStop(0, 'rgba(30, 30, 30, 0.85)');
      overhangGrad.addColorStop(1, 'rgba(232, 232, 232, 0.0)');
      ao.fillStyle = overhangGrad;
      ao.fillRect(0, y0 + slabH, w, 16);

      alb.fillStyle = 'rgba(0, 0, 0, 0.32)';
      alb.fillRect(0, y0 + slabH, w, 5);

      const isGroundFloor = r === opts.rows - 1 && opts.hasGroundShutters;

      for (let c = 0; c < opts.cols; c++) {
        const x0 = c * cellW;
        const padX = opts.isGlassCurtain ? 4 : 9;
        const padTop = opts.isGlassCurtain ? 10 : 18;
        const padBot = opts.isGlassCurtain ? 4 : 11;
        const winW = cellW - padX * 2;
        const winH = cellH - padTop - padBot;

        if (isGroundFloor) {
          // Ground-floor recessed commercial shopfronts & corrugated metal shutters
          const isOpenShop = (c + r * 3) % 3 !== 0;
          disp.fillStyle = '#242424'; // deeply recessed shop bay
          disp.fillRect(x0 + 5, y0 + 16, cellW - 10, cellH - 18);
          ao.fillStyle = '#555555';
          ao.fillRect(x0 + 4, y0 + 15, cellW - 8, 12);

          if (isOpenShop) {
            // Warm lit Kathmandu retail interior + glossy clearcoat display glass
            const shopGrad = alb.createLinearGradient(x0, y0 + 16, x0, y0 + cellH);
            shopGrad.addColorStop(0, '#ffe3ad');
            shopGrad.addColorStop(0.6, '#d99e58');
            shopGrad.addColorStop(1, '#3a2b1e');
            alb.fillStyle = shopGrad;
            alb.fillRect(x0 + 5, y0 + 16, cellW - 10, cellH - 18);
            emi.fillStyle = '#ffc978';
            emi.fillRect(x0 + 7, y0 + 18, cellW - 14, cellH - 22);
            rgh.fillStyle = 'rgb(16,16,16)';
            rgh.fillRect(x0 + 5, y0 + 16, cellW - 10, cellH - 18);
            cc.fillStyle = '#ffffff'; // full clearcoat on shop glass!
            cc.fillRect(x0 + 5, y0 + 16, cellW - 10, cellH - 18);
          } else {
            alb.fillStyle = '#4c5866';
            alb.fillRect(x0 + 5, y0 + 16, cellW - 10, cellH - 18);
            alb.strokeStyle = 'rgba(0,0,0,0.42)';
            disp.strokeStyle = '#606060';
            for (let sy = y0 + 20; sy < y0 + cellH - 4; sy += 5) {
              alb.beginPath();
              alb.moveTo(x0 + 5, sy);
              alb.lineTo(x0 + cellW - 5, sy);
              alb.stroke();
              disp.beginPath();
              disp.moveTo(x0 + 5, sy);
              disp.lineTo(x0 + cellW - 5, sy);
              disp.stroke();
            }
          }
          continue;
        }

        const hash = Math.sin((c + 1) * 19.3 + (r + 1) * 47.7) * 43758.5453;
        const frac = hash - Math.floor(hash);
        const isLit = frac < opts.litChance;

        // Deeply recessed window cavity in Displacement & AO maps!
        disp.fillStyle = '#141414'; // deeply inset glass pane (h = 0.08)
        disp.fillRect(x0 + padX, y0 + padTop, winW, winH);
        // Protruding window sill directly below window
        disp.fillStyle = '#f5f5f5';
        disp.fillRect(x0 + padX - 3, y0 + padTop + winH, winW + 6, 5);
        alb.fillStyle = opts.slabColor;
        alb.fillRect(x0 + padX - 3, y0 + padTop + winH, winW + 6, 4);

        // Crevice AO around window frame perimeter
        ao.fillStyle = '#444444';
        ao.fillRect(x0 + padX - 3, y0 + padTop - 3, winW + 6, 8);
        ao.fillRect(x0 + padX - 3, y0 + padTop, 5, winH);
        ao.fillRect(x0 + padX + winW - 2, y0 + padTop, 5, winH);

        // Dark architectural frame
        alb.fillStyle = opts.isBrick ? '#2b180e' : '#18202a';
        alb.fillRect(x0 + padX - 2, y0 + padTop - 2, winW + 4, winH + 4);

        // Glass interior + sky gradient reflection
        const grad = alb.createLinearGradient(x0, y0 + padTop, x0, y0 + padTop + winH);
        if (isLit) {
          const col = frac < opts.litChance * 0.65 ? opts.litWarmColor : opts.litCoolColor;
          grad.addColorStop(0, col);
          grad.addColorStop(0.75, '#3b3730');
          grad.addColorStop(1, '#1c1f26');
          emi.fillStyle = col;
          emi.fillRect(x0 + padX + 2, y0 + padTop + 2, winW - 4, winH - 4);
        } else {
          grad.addColorStop(0, opts.windowBg);
          grad.addColorStop(0.5, '#0e1622');
          grad.addColorStop(1, '#1b293d');
        }
        alb.fillStyle = grad;
        alb.fillRect(x0 + padX, y0 + padTop, winW, winH);

        // Center window mullion & horizontal transom bar
        alb.fillStyle = opts.isBrick ? '#2b180e' : '#25303f';
        alb.fillRect(x0 + padX + winW * 0.5 - 1.5, y0 + padTop, 3, winH);
        alb.fillRect(x0 + padX, y0 + padTop + winH * 0.62, winW, 2);

        // Pillar 5 Roughness Map: mirror-smooth architectural glass
        rgh.fillStyle = `rgb(${glassR},${glassR},${glassR})`;
        rgh.fillRect(x0 + padX, y0 + padTop, winW, winH);

        // Pillar 2 Clear Coat Map: 1.0 glossy clearcoat strictly on glass panes (catches HDRI Sky!)
        cc.fillStyle = '#ffffff';
        cc.fillRect(x0 + padX, y0 + padTop, winW, winH);
      }
    }

    // Grounded Contact-AO darkening along bottom 14% of building facade so it sits HEAVILY on sidewalk!
    const baseAoGrad = ao.createLinearGradient(0, h * 0.84, 0, h);
    baseAoGrad.addColorStop(0, 'rgba(232,232,232,0)');
    baseAoGrad.addColorStop(1, 'rgba(18,18,18,0.88)');
    ao.fillStyle = baseAoGrad;
    ao.fillRect(0, h * 0.84, w, h * 0.16);

    // Build crisp tangent-space Normal Map directly from the Displacement height canvas
    // (wrapped in try/catch for Brave Shields strict canvas fingerprinting protection)
    const heightField = new Float32Array(w * h);
    try {
      const dispPixels = disp.getImageData(0, 0, w, h).data;
      for (let i = 0; i < w * h; i++) {
        heightField[i] = dispPixels[i * 4] / 255;
      }
    } catch {
      heightField.fill(0.5);
    }

    const map = trackTex(new THREE.CanvasTexture(albC));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;

    const roughnessMap = trackTex(new THREE.CanvasTexture(rghC));
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;

    const aoMap = trackTex(new THREE.CanvasTexture(aoC));
    aoMap.wrapS = THREE.RepeatWrapping;
    aoMap.wrapT = THREE.RepeatWrapping;

    const clearcoatMap = trackTex(new THREE.CanvasTexture(ccC));
    clearcoatMap.wrapS = THREE.RepeatWrapping;
    clearcoatMap.wrapT = THREE.RepeatWrapping;

    const emissiveMap = trackTex(new THREE.CanvasTexture(emiC));
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.RepeatWrapping;

    const displacementMap = trackTex(new THREE.CanvasTexture(dispC));
    displacementMap.wrapS = THREE.RepeatWrapping;
    displacementMap.wrapT = THREE.RepeatWrapping;

    const normalMap = trackTex(heightFieldToNormalTexture(heightField, w, h, 4.8));

    const mat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map,
        normalMap,
        normalScale: new THREE.Vector2(1.85, 1.85),
        displacementMap,
        displacementScale: opts.dispScale,
        displacementBias: -opts.dispScale * 0.65,
        roughness: 1.0,
        roughnessMap,
        aoMap,
        aoMapIntensity: 1.0,
        clearcoat: 1.0,
        clearcoatMap,
        clearcoatRoughness: 0.06,
        ior: 1.52,
        metalness: opts.metalness,
        emissive: '#ffffff',
        emissiveMap,
        emissiveIntensity: opts.emissiveIntensity,
        envMapIntensity: opts.isGlassCurtain ? 1.35 : 0.95,
      }),
    );

    facadeMaterials.push({ mat, roughMap: roughnessMap, baseDisp: opts.dispScale });
    return mat;
  }

  // All 9 Architectural Materials upgraded with Displacement + Normal + Clear Coat Glass + AO + Roughness!
  const glassTower = buildPhotorealFacade({
    baseColor: '#233349',
    slabColor: '#485d75',
    windowBg: '#1c3456',
    litChance: 0.54,
    litWarmColor: '#ffd49c',
    litCoolColor: '#9be0ff',
    cols: 8,
    rows: 8,
    isGlassCurtain: true,
    metalness: 0.42,
    baseRoughness: 0.3,
    glassRoughness: 0.05,
    emissiveIntensity: 0.85,
    dispScale: 0.014,
  });

  const goldGlassTower = buildPhotorealFacade({
    baseColor: '#3b3326',
    slabColor: '#9c7b46',
    windowBg: '#2b2a36',
    litChance: 0.58,
    litWarmColor: '#ffd994',
    litCoolColor: '#fff0d1',
    cols: 8,
    rows: 8,
    isGlassCurtain: true,
    metalness: 0.52,
    baseRoughness: 0.28,
    glassRoughness: 0.05,
    emissiveIntensity: 0.9,
    dispScale: 0.014,
  });

  const bhatbhateniBlue = buildPhotorealFacade({
    baseColor: '#17408a',
    slabColor: '#e2e9f2',
    windowBg: '#0f2347',
    litChance: 0.64,
    litWarmColor: '#ffe7bd',
    litCoolColor: '#c4ecff',
    cols: 6,
    rows: 6,
    isGlassCurtain: true,
    hasGroundShutters: true,
    metalness: 0.32,
    baseRoughness: 0.38,
    glassRoughness: 0.06,
    emissiveIntensity: 0.88,
    dispScale: 0.015,
  });

  const hospitalModern = buildPhotorealFacade({
    baseColor: '#d3dbe4',
    slabColor: '#eef3f8',
    windowBg: '#1b3550',
    litChance: 0.56,
    litWarmColor: '#fff0d4',
    litCoolColor: '#c4f0ff',
    cols: 6,
    rows: 7,
    metalness: 0.14,
    baseRoughness: 0.68,
    glassRoughness: 0.07,
    emissiveIntensity: 0.72,
    dispScale: 0.016,
  });

  const newariBrick = buildPhotorealFacade({
    baseColor: '#8e3c2c',
    slabColor: '#dbd0c0',
    windowBg: '#1b130f',
    litChance: 0.44,
    litWarmColor: '#ffcb7e',
    litCoolColor: '#ffdca8',
    cols: 6,
    rows: 5,
    isBrick: true,
    metalness: 0.05,
    baseRoughness: 0.88,
    glassRoughness: 0.09,
    emissiveIntensity: 0.7,
    dispScale: 0.018,
  });

  const ktmCommercialWarm = buildPhotorealFacade({
    baseColor: '#c48358',
    slabColor: '#e3d9c8',
    windowBg: '#18202c',
    litChance: 0.46,
    litWarmColor: '#ffd08e',
    litCoolColor: '#c4e4ff',
    cols: 5,
    rows: 5,
    hasGroundShutters: true,
    metalness: 0.08,
    baseRoughness: 0.84,
    glassRoughness: 0.07,
    emissiveIntensity: 0.68,
    dispScale: 0.018,
  });

  const ktmCommercialCream = buildPhotorealFacade({
    baseColor: '#cec3b0',
    slabColor: '#999084',
    windowBg: '#1b2430',
    litChance: 0.44,
    litWarmColor: '#ffd89e',
    litCoolColor: '#b8e2ff',
    cols: 5,
    rows: 5,
    hasGroundShutters: true,
    metalness: 0.08,
    baseRoughness: 0.85,
    glassRoughness: 0.07,
    emissiveIntensity: 0.64,
    dispScale: 0.018,
  });

  const ktmCommercialMint = buildPhotorealFacade({
    baseColor: '#7b9d95',
    slabColor: '#dbe4e0',
    windowBg: '#18242e',
    litChance: 0.46,
    litWarmColor: '#ffd89c',
    litCoolColor: '#c8f0ff',
    cols: 5,
    rows: 5,
    hasGroundShutters: true,
    metalness: 0.08,
    baseRoughness: 0.84,
    glassRoughness: 0.07,
    emissiveIntensity: 0.65,
    dispScale: 0.018,
  });

  const ktmCommercialGrey = buildPhotorealFacade({
    baseColor: '#677280',
    slabColor: '#b4beca',
    windowBg: '#152030',
    litChance: 0.5,
    litWarmColor: '#ffd18c',
    litCoolColor: '#9edfff',
    cols: 6,
    rows: 6,
    hasGroundShutters: true,
    metalness: 0.16,
    baseRoughness: 0.74,
    glassRoughness: 0.06,
    emissiveIntensity: 0.72,
    dispScale: 0.016,
  });

  // =========================================================================
  // GROUNDED DISPLACED CONCRETE SIDEWALK PAVING (Pillar 1 + 3 + 5)
  // =========================================================================
  const swSize = 256;
  const [swAlbC, swAlb] = makeCanvas(swSize, swSize);
  const [swRghC, swRgh] = makeCanvas(swSize, swSize);
  const [swAoC, swAo] = makeCanvas(swSize, swSize);
  const swHeights = new Float32Array(swSize * swSize);

  swAlb.fillStyle = '#5e636b';
  swAlb.fillRect(0, 0, swSize, swSize);
  swRgh.fillStyle = '#b4b4b4';
  swRgh.fillRect(0, 0, swSize, swSize);
  swAo.fillStyle = '#e0e0e0';
  swAo.fillRect(0, 0, swSize, swSize);

  // Interlocking Kathmandu concrete sidewalk paving tiles
  const tile = 32;
  for (let y = 0; y < swSize; y += tile) {
    for (let x = 0; x < swSize; x += tile) {
      const shade = ((x * 7 + y * 13) % 16) - 8;
      swAlb.fillStyle = `rgb(${94 + shade},${98 + shade},${104 + shade})`;
      swAlb.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      // Damp puddles on paving
      const isWet = (x + y) % 96 === 0;
      swRgh.fillStyle = isWet ? '#2a2a2a' : '#b8b8b8';
      swRgh.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      swAo.fillStyle = '#606060';
      swAo.fillRect(x, y, tile, 2);
      swAo.fillRect(x, y, 2, tile);
    }
  }
  try {
    const swAoData = swAo.getImageData(0, 0, swSize, swSize).data;
    for (let i = 0; i < swSize * swSize; i++) {
      swHeights[i] = swAoData[i * 4] / 255;
    }
  } catch {
    swHeights.fill(0.5);
  }

  const swMap = trackTex(new THREE.CanvasTexture(swAlbC));
  swMap.colorSpace = THREE.SRGBColorSpace;
  swMap.wrapS = THREE.RepeatWrapping;
  swMap.wrapT = THREE.RepeatWrapping;
  swMap.anisotropy = 8;
  const swRoughMap = trackTex(new THREE.CanvasTexture(swRghC));
  swRoughMap.wrapS = THREE.RepeatWrapping;
  swRoughMap.wrapT = THREE.RepeatWrapping;
  const swAoMap = trackTex(new THREE.CanvasTexture(swAoC));
  swAoMap.wrapS = THREE.RepeatWrapping;
  swAoMap.wrapT = THREE.RepeatWrapping;
  const swNormalMap = trackTex(heightFieldToNormalTexture(swHeights, swSize, swSize, 3.8));

  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: swMap,
      normalMap: swNormalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 1.0,
      roughnessMap: swRoughMap,
      aoMap: swAoMap,
      aoMapIntensity: 0.95,
      displacementMap: swAoMap,
      displacementScale: 0.08,
      displacementBias: -0.04,
      metalness: 0.04,
    }),
  );

  // Heavy dark stone foundation plinth so NO building can ever appear to float!
  const plinthStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#343942',
      roughness: 0.9,
      metalness: 0.06,
      normalMap: swNormalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
    }),
  );

  const concreteBridge = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9aa2ab',
      roughness: 0.82,
      metalness: 0.08,
      normalMap: swNormalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
    }),
  );

  const goldRoof = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e5b33d',
      metalness: 0.86,
      roughness: 0.24,
      envMapIntensity: 1.2,
    }),
  );

  // Authentic Painted Swayambhunath Buddha Eyes Harmika Texture
  const [eyeC, eyeCtx] = makeCanvas(256, 192);
  eyeCtx.fillStyle = '#e8b63a';
  eyeCtx.fillRect(0, 0, 256, 192);
  eyeCtx.fillStyle = '#9e261b';
  eyeCtx.fillRect(0, 0, 256, 22);
  for (const cx of [74, 182]) {
    eyeCtx.fillStyle = '#ffffff';
    eyeCtx.beginPath();
    eyeCtx.ellipse(cx, 88, 36, 15, 0, 0, Math.PI * 2);
    eyeCtx.fill();
    eyeCtx.strokeStyle = '#121824';
    eyeCtx.lineWidth = 4;
    eyeCtx.stroke();
    eyeCtx.fillStyle = '#14264a';
    eyeCtx.beginPath();
    eyeCtx.arc(cx, 88, 12, 0, Math.PI * 2);
    eyeCtx.fill();
    eyeCtx.strokeStyle = '#1b3f85';
    eyeCtx.lineWidth = 5;
    eyeCtx.beginPath();
    eyeCtx.arc(cx, 102, 42, Math.PI * 1.18, Math.PI * 1.82);
    eyeCtx.stroke();
  }
  eyeCtx.fillStyle = '#c4221d';
  eyeCtx.beginPath();
  eyeCtx.arc(128, 52, 8, 0, Math.PI * 2);
  eyeCtx.fill();
  eyeCtx.strokeStyle = '#121824';
  eyeCtx.lineWidth = 6;
  eyeCtx.beginPath();
  eyeCtx.arc(128, 118, 10, 0, Math.PI * 1.5);
  eyeCtx.lineTo(128, 160);
  eyeCtx.stroke();
  const eyeTex = trackTex(new THREE.CanvasTexture(eyeC));
  eyeTex.colorSpace = THREE.SRGBColorSpace;
  const buddhaEyesMat = trackMat(
    new THREE.MeshStandardMaterial({ map: eyeTex, roughness: 0.42, metalness: 0.35 }),
  );

  const [heliC, heliCtx] = makeCanvas(256, 256);
  heliCtx.fillStyle = '#3c434d';
  heliCtx.fillRect(0, 0, 256, 256);
  heliCtx.strokeStyle = '#f5c542';
  heliCtx.lineWidth = 14;
  heliCtx.beginPath();
  heliCtx.arc(128, 128, 96, 0, Math.PI * 2);
  heliCtx.stroke();
  heliCtx.fillStyle = '#ffffff';
  heliCtx.font = '900 120px Inter, sans-serif';
  heliCtx.textAlign = 'center';
  heliCtx.textBaseline = 'middle';
  heliCtx.fillText('H', 128, 134);
  const heliTex = trackTex(new THREE.CanvasTexture(heliC));
  heliTex.colorSpace = THREE.SRGBColorSpace;
  const helipadMat = trackMat(new THREE.MeshStandardMaterial({ map: heliTex, roughness: 0.85 }));

  const frameMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1b2029', roughness: 0.6, metalness: 0.45 }),
  );

  const createSignboard = (
    title: string,
    subtitle: string,
    bgColor: string,
    accentColor: string,
    width: number,
    height: number,
    doubleSided = true,
  ): THREE.Group => {
    const [c, ctx] = makeCanvas(1024, 256);
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, 1024, 16);
    ctx.fillRect(0, 240, 1024, 16);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 22, 1004, 212);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = title.length > 26 ? 52 : title.length > 18 ? 62 : 72;
    ctx.font = `900 ${fontSize}px Inter, -apple-system, sans-serif`;
    ctx.fillText(title, 512, 108);

    ctx.fillStyle = accentColor;
    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.fillText(subtitle.toUpperCase(), 512, 184);

    const tex = trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    const faceMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: '#ffffff',
        emissiveIntensity: 0.9,
        roughness: 0.34,
        metalness: 0.12,
      }),
    );

    const grp = new THREE.Group();
    const backing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, height, 0.32)), frameMat);
    const planeGeo = trackGeo(new THREE.PlaneGeometry(width - 0.1, height - 0.1));
    const front = new THREE.Mesh(planeGeo, faceMat);
    front.position.z = 0.17;
    grp.add(backing, front);

    if (doubleSided) {
      const back = new THREE.Mesh(planeGeo, faceMat);
      back.position.z = -0.17;
      back.rotation.y = Math.PI;
      grp.add(back);
    }
    return grp;
  };

  const createHighwayGantrySign = (
    chowkTitle: string,
    nextChowk: string,
    branchRoad: string,
  ): THREE.Group => {
    const [c, ctx] = makeCanvas(1024, 256);
    ctx.fillStyle = '#0c5435';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 996, 228);

    ctx.fillStyle = '#f5c23b';
    ctx.fillRect(38, 32, 215, 44);
    ctx.fillStyle = '#0c1b12';
    ctx.font = '900 24px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RING RD · NH39', 145, 54);

    ctx.fillStyle = '#b9f0d4';
    ctx.font = '700 24px Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`EXIT ↗ ${branchRoad.toUpperCase()}`, 982, 54);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(chowkTitle.toUpperCase(), 42, 136);

    ctx.fillStyle = '#ffe07d';
    ctx.font = '700 30px Inter, sans-serif';
    ctx.fillText(`STRAIGHT ▸ ${nextChowk.toUpperCase()}`, 42, 204);

    const tex = trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    const faceMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: '#ffffff',
        emissiveIntensity: 0.72,
        roughness: 0.36,
        metalness: 0.12,
      }),
    );

    const w = 15.0;
    const h = 3.3;
    const grp = new THREE.Group();
    const backing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 0.34)), frameMat);
    const planeGeo = trackGeo(new THREE.PlaneGeometry(w - 0.1, h - 0.1));

    const oncomingFace = new THREE.Mesh(planeGeo, faceMat);
    oncomingFace.position.z = -0.18;
    oncomingFace.rotation.y = Math.PI;

    const reverseFace = new THREE.Mesh(planeGeo, faceMat);
    reverseFace.position.z = 0.18;

    grp.add(backing, oncomingFace, reverseFace);
    return grp;
  };

  const applyPillarSettings = (
    displacementEnabled: boolean,
    displacementScale: number,
    clearCoatEnabled: boolean,
    clearCoatIntensity: number,
    aoEnabled: boolean,
    aoIntensity: number,
    roughnessMapEnabled: boolean,
  ) => {
    for (const f of facadeMaterials) {
      f.mat.displacementScale = displacementEnabled ? f.baseDisp * (displacementScale / 0.45) : 0.0;
      f.mat.clearcoat = clearCoatEnabled ? clearCoatIntensity : 0.0;
      f.mat.aoMapIntensity = aoEnabled ? aoIntensity : 0.0;
      f.mat.roughnessMap = roughnessMapEnabled ? f.roughMap : null;
      f.mat.roughness = roughnessMapEnabled ? 1.0 : 0.65;
      f.mat.needsUpdate = true;
    }
    sidewalkMat.displacementScale = displacementEnabled ? 0.08 * (displacementScale / 0.45) : 0.0;
    sidewalkMat.aoMapIntensity = aoEnabled ? aoIntensity : 0.0;
  };

  return {
    glassTower,
    goldGlassTower,
    bhatbhateniBlue,
    hospitalModern,
    newariBrick,
    ktmCommercialWarm,
    ktmCommercialCream,
    ktmCommercialMint,
    ktmCommercialGrey,
    sidewalkMat,
    plinthStoneMat,
    concreteBridge,
    goldRoof,
    buddhaEyesMat,
    helipadMat,
    applyPillarSettings,
    createSignboard,
    createHighwayGantrySign,
    dispose: () => {
      for (const t of disposableTextures) t.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const g of disposableGeometries) g.dispose();
    },
  };
}
