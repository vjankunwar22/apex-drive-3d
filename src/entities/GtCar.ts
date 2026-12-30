import * as THREE from 'three';
import type { ProceduralTexturePack } from '../graphics/ProceduralTextures';
import type { GraphicsSettings, PaintPreset } from '../types/config';
import type { VehicleTelemetry } from '../physics/VehiclePhysics';

interface WheelRig {
  pivot: THREE.Group;
  spinGroup: THREE.Group;
  baseY: number;
  isFront: boolean;
  localOffset: THREE.Vector3;
}

/**
 * Smooth lofted parametric GT supercar body shell (Ferrari 488 / McLaren 720S / GT3 silhouette):
 * - Tapered nose with sunken hood channel & muscular raised front fender crests
 * - Wasp-waist side door coves & flared widebody rear quarter haunches
 * - Integrated curved wheel-arch clearances (no boxy extrusions or floating capsules)
 */
function buildSculptedBodyGeometry(): THREE.BufferGeometry {
  const zStations = 36;
  const ringSegs = 28; // Around cross-section (0 = bottom-center, PI/2 = right side, PI = top-center, 3PI/2 = left side)

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const zMin = -2.32;
  const zMax = 2.38;

  for (let iz = 0; iz <= zStations; iz++) {
    const u = iz / zStations; // 0 = rear, 1 = front nose
    const z = THREE.MathUtils.lerp(zMin, zMax, u);

    // Longitudinal half-width profile (wasp waist in middle, wide flared haunches over wheels, sleek nose taper)
    let halfW = 0.94;
    if (u > 0.72) {
      // Front taper toward aerodynamic nose
      const t = (u - 0.72) / 0.28;
      halfW = 0.95 - Math.pow(t, 1.85) * 0.28;
    } else if (u < 0.14) {
      // Slight rear Kammback taper
      const t = (0.14 - u) / 0.14;
      halfW = 0.98 - Math.pow(t, 1.6) * 0.11;
    } else {
      // Muscular front & rear fender flares + wasp-waist door pinch
      const frontFlare = Math.exp(-Math.pow((z - 1.36) / 0.52, 2)) * 0.08;
      const rearFlare = Math.exp(-Math.pow((z + 1.34) / 0.58, 2)) * 0.11;
      const waistPinch = Math.exp(-Math.pow((z - 0.05) / 0.65, 2)) * 0.055;
      halfW = 0.92 + frontFlare + rearFlare - waistPinch;
    }

    // Bottom sill height (curved upward at nose splitter & rear diffuser)
    let yBottom = 0.22;
    if (u > 0.88) {
      yBottom = 0.22 + Math.pow((u - 0.88) / 0.12, 1.6) * 0.11;
    } else if (u < 0.10) {
      yBottom = 0.22 + Math.pow((0.10 - u) / 0.10, 1.5) * 0.14;
    }

    // Top deck / beltline height (low sharp nose -> sculpted hood -> beltline -> rising rear haunches -> ducktail)
    let yTop = 0.84;
    if (u > 0.58) {
      const t = (u - 0.58) / 0.42;
      yTop = 0.84 - Math.pow(t, 1.55) * 0.44; // sleek drooping supercar nose down to 0.40
    } else if (u < 0.18) {
      const t = (0.18 - u) / 0.18;
      yTop = 0.93 - t * 0.06; // subtle rear ducktail lip
    } else {
      const t = (0.58 - u) / 0.40;
      yTop = 0.84 + Math.sin(t * Math.PI * 0.72) * 0.10;
    }

    // Wheel arch cutout lift along the lower side flanks
    const frontArch = Math.max(0, 1 - Math.pow((z - 1.36) / 0.44, 2));
    const rearArch = Math.max(0, 1 - Math.pow((z + 1.34) / 0.46, 2));
    const archLift = Math.max(frontArch, rearArch);

    // Side air-intake cove indent ahead of rear wheel
    const sideScoop = Math.exp(-Math.pow((z + 0.58) / 0.32, 2)) * 0.065;

    for (let ir = 0; ir <= ringSegs; ir++) {
      const v = ir / ringSegs;
      const theta = v * Math.PI * 2; // 0 = bottom center, PI/2 = +X side, PI = top center, 3PI/2 = -X side
      const sx = Math.sin(theta);
      const cy = -Math.cos(theta); // -1 at bottom, +1 at top

      // Superellipse cross-section for crisp yet organically curved automotive shoulders
      const absSx = Math.abs(sx);
      const absCy = Math.abs(cy);
      const exp = cy > 0 ? 0.68 : 0.55; // taut curved upper shoulders, crisper rocker line below
      const shapedX = Math.sign(sx) * Math.pow(absSx, exp);
      const shapedY = Math.sign(cy) * Math.pow(absCy, 0.76);

      // Slight inward tumblehome (body tapers slightly narrower toward the top beltline)
      const upperTaper = cy > 0 ? 1.0 - cy * 0.11 : 1.0 - Math.max(0, -cy) * 0.06;
      let px = shapedX * halfW * upperTaper;

      // Carve subtle mid-door air-intake cove
      if (absSx > 0.72 && cy > -0.45 && cy < 0.55) {
        px -= Math.sign(sx) * sideScoop * (1 - Math.abs(cy) * 1.1);
      }

      // Compute Y with smooth fender crest & sunken center hood channel
      const yMid = (yBottom + yTop) * 0.5;
      const yHalf = (yTop - yBottom) * 0.5;
      let py = yMid + shapedY * yHalf;

      // Sculpted hood valley & raised front/rear fender crowns on the top surface
      if (cy > 0.25) {
        const crownMask = Math.pow((cy - 0.25) / 0.75, 1.3);
        const sideFactor = Math.sin(absSx * Math.PI); // peaks over fenders, dips at centerline
        const fenderCrest =
          (Math.exp(-Math.pow((z - 1.36) / 0.62, 2)) * 0.075 +
            Math.exp(-Math.pow((z + 1.25) / 0.68, 2)) * 0.085) *
          sideFactor *
          crownMask;
        // Sunken center hood/engine-bay channel
        const centerValley = (1 - absSx) * 0.032 * crownMask * (u > 0.55 || u < 0.35 ? 1 : 0.2);
        py += fenderCrest - centerValley;
      }

      // Tuck lower wheel arch cleanly up & inward around tires
      if (archLift > 0.01 && absSx > 0.55 && cy < 0.35) {
        const archMask = Math.pow(archLift, 0.75) * Math.max(0, (0.35 - cy) / 1.35);
        py += archMask * 0.34;
        px *= 1.0 - archMask * 0.14;
      }

      // Close nose and tail tips cleanly
      if (iz === 0 || iz === zStations) {
        px *= 0.82;
        py = THREE.MathUtils.lerp(py, yMid + 0.04, 0.55);
      }

      positions.push(px, py, z);
      uvs.push(v * 2.0, u * 2.4);
    }
  }

  const row = ringSegs + 1;
  for (let iz = 0; iz < zStations; iz++) {
    for (let ir = 0; ir < ringSegs; ir++) {
      const a = iz * row + ir;
      const b = (iz + 1) * row + ir;
      const c = (iz + 1) * row + (ir + 1);
      const d = iz * row + (ir + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth teardrop fastback glass canopy lofted over the cabin so windshield,
 * side windows, and sweeping fastback rear deck curve organically.
 */
function buildSculptedCanopyGeometry(): THREE.BufferGeometry {
  const zStations = 20;
  const arcSegs = 16; // -PI/2 (left base) -> 0 (roof center) -> +PI/2 (right base)
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const zStart = -1.62;
  const zEnd = 0.94;

  for (let iz = 0; iz <= zStations; iz++) {
    const u = iz / zStations; // 0 = rear fastback tail, 1 = windshield base
    const z = THREE.MathUtils.lerp(zStart, zEnd, u);

    // Teardrop canopy width (widest over cockpit, tapering smoothly to rear deck & windshield corners)
    const wCurve = Math.sin(Math.pow(u, 0.78) * Math.PI);
    const halfW = 0.42 + wCurve * 0.34;

    // Sweeping aerodynamic roofline height (raked windshield in front, smooth fastback slope in rear)
    const baseH = 0.80 + (1 - u) * 0.08;
    const domeH = Math.sin(Math.pow(u, 0.85) * Math.PI) * 0.42;

    for (let ia = 0; ia <= arcSegs; ia++) {
      const v = ia / arcSegs;
      const ang = (v - 0.5) * Math.PI; // -PI/2 .. +PI/2
      const sx = Math.sin(ang);
      const cy = Math.cos(ang);

      // Sleek curved tumblehome cross-section
      const px = Math.sign(sx) * Math.pow(Math.abs(sx), 0.82) * halfW;
      const py = baseH + Math.pow(cy, 0.72) * domeH;

      positions.push(px, py, z);
      uvs.push(v, u);
    }
  }

  const row = arcSegs + 1;
  for (let iz = 0; iz < zStations; iz++) {
    for (let ia = 0; ia < arcSegs; ia++) {
      const a = iz * row + ia;
      const b = (iz + 1) * row + ia;
      const c = (iz + 1) * row + (ia + 1);
      const d = iz * row + (ia + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Realistic curved-sidewall performance GT tire using LatheGeometry
 * so tires have rounded shoulders + wide tread crown for Pillar 1 displacement!
 */
function buildRealisticTireGeometry(radius: number, width: number): THREE.BufferGeometry {
  const halfW = width * 0.5;
  const innerR = radius * 0.65;
  const shoulderR = radius * 0.955;

  const profile = [
    new THREE.Vector2(innerR, -halfW * 0.88),
    new THREE.Vector2(radius * 0.78, -halfW * 0.98),
    new THREE.Vector2(shoulderR, -halfW),
    new THREE.Vector2(radius, -halfW * 0.78),
    new THREE.Vector2(radius * 1.005, -halfW * 0.35),
    new THREE.Vector2(radius * 1.005, 0),
    new THREE.Vector2(radius * 1.005, halfW * 0.35),
    new THREE.Vector2(radius, halfW * 0.78),
    new THREE.Vector2(shoulderR, halfW),
    new THREE.Vector2(radius * 0.78, halfW * 0.98),
    new THREE.Vector2(innerR, halfW * 0.88),
  ];

  const geo = new THREE.LatheGeometry(profile, 36);
  geo.rotateZ(Math.PI / 2); // Align axle along X
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted Photorealistic GT Supercar showcasing:
 *  - Pillar 1: Displaced V-groove performance tire treads
 *  - Pillar 2: Multi-layer automotive MeshPhysicalMaterial Clear Coat + clearcoatNormalMap
 *  - Pillar 3: Recessed wheel-well AO & grounded soft contact shadow plane
 *  - Pillar 5: Distinct roughness maps (carbon twill, brushed forged alloy, satin rubber)
 *  - Pillar 8: Calibrated volumetric headlight light shafts (balanced HDR, zero whiteout)
 */
export class GtCar {
  readonly root = new THREE.Group();
  readonly chassis = new THREE.Group();
  readonly volumetricBeamsGroup = new THREE.Group();

  readonly paintMaterial: THREE.MeshPhysicalMaterial;
  readonly carbonMaterial: THREE.MeshPhysicalMaterial;
  readonly caliperMaterial: THREE.MeshPhysicalMaterial;
  readonly tireMaterial: THREE.MeshStandardMaterial;

  private readonly wheels: WheelRig[] = [];
  private readonly headlightEmissiveMat: THREE.MeshStandardMaterial;
  private readonly taillightEmissiveMat: THREE.MeshStandardMaterial;
  private readonly brakeLightMat: THREE.MeshStandardMaterial;
  private readonly nitroGlowMat: THREE.MeshBasicMaterial;
  private readonly contactShadowMat: THREE.MeshBasicMaterial;
  private readonly leftSpot: THREE.SpotLight;
  private readonly rightSpot: THREE.SpotLight;
  private readonly exhaustLight: THREE.PointLight;
  private readonly exhaustTipsLocal = [
    new THREE.Vector3(-0.36, 0.30, -2.35),
    new THREE.Vector3(0.36, 0.30, -2.35),
  ];

  private headlightsOn = true;
  private readonly scratchVec = new THREE.Vector3();

  constructor(
    private readonly textures: ProceduralTexturePack,
    headlightBeamMaterial: THREE.ShaderMaterial,
    initialPaint: PaintPreset,
  ) {
    this.root.add(this.chassis);

    // PILLAR 2 — Multi-Layer Automotive Clear Coat Paint (calibrated envMapIntensity for rich depth)
    this.paintMaterial = new THREE.MeshPhysicalMaterial({
      color: initialPaint.color,
      metalness: initialPaint.metalness,
      roughness: initialPaint.roughness,
      clearcoat: initialPaint.clearcoat,
      clearcoatRoughness: initialPaint.clearcoatRoughness,
      clearcoatNormalMap: textures.clearcoatNormalMap,
      clearcoatNormalScale: new THREE.Vector2(0.14, 0.14),
      ior: 1.5,
      reflectivity: 0.9,
      envMapIntensity: 1.15,
    });

    // Exposed 2x2 Twill Carbon Fiber with Gloss Clear Coat
    this.carbonMaterial = new THREE.MeshPhysicalMaterial({
      color: '#cfd6df',
      map: textures.carbonMap,
      normalMap: textures.carbonNormalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 1.0,
      roughnessMap: textures.carbonRoughnessMap,
      metalness: 0.32,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.1,
    });

    // Clearcoat Painted Brake Calipers
    this.caliperMaterial = new THREE.MeshPhysicalMaterial({
      color: initialPaint.caliperColor,
      metalness: 0.3,
      roughness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });

    // PILLAR 1 + 5 — Displaced Performance Tire Rubber
    this.tireMaterial = new THREE.MeshStandardMaterial({
      color: '#191b1f',
      roughness: 1.0,
      roughnessMap: textures.tireRoughnessMap,
      metalness: 0.04,
      normalMap: textures.tireNormalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      displacementMap: textures.tireDisplacementMap,
      displacementScale: 0.012,
      displacementBias: -0.005,
    });

    // Smoked Automotive Glass Canopy
    const glassMaterial = new THREE.MeshPhysicalMaterial({
      color: '#0a1019',
      metalness: 0.08,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      ior: 1.5,
      transparent: true,
      opacity: 0.86,
      envMapIntensity: 1.35,
    });

    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: '#111419',
      roughness: 0.52,
      metalness: 0.35,
    });

    const meshGrilleMat = new THREE.MeshStandardMaterial({
      color: '#0b0d11',
      roughness: 0.68,
      metalness: 0.45,
    });

    const alloyRimMat = new THREE.MeshStandardMaterial({
      color: '#d4dce6',
      metalness: 0.94,
      roughness: 0.16,
      envMapIntensity: 1.25,
    });

    const rotorMat = new THREE.MeshStandardMaterial({
      color: '#8e97a3',
      metalness: 0.86,
      roughness: 0.36,
    });

    const exhaustMetalMat = new THREE.MeshStandardMaterial({
      color: '#9aa8ba',
      metalness: 0.95,
      roughness: 0.2,
    });

    // Calibrated HDR Emissives (glow tastefully without whiteout blowout!)
    this.headlightEmissiveMat = new THREE.MeshStandardMaterial({
      color: '#f5fbff',
      emissive: '#d8eeff',
      emissiveIntensity: 1.95,
      roughness: 0.08,
    });

    this.taillightEmissiveMat = new THREE.MeshStandardMaterial({
      color: '#d81018',
      emissive: '#ff121a',
      emissiveIntensity: 1.55,
      roughness: 0.12,
    });

    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: '#ff1820',
      emissive: '#ff1018',
      emissiveIntensity: 1.7,
      roughness: 0.12,
    });

    this.nitroGlowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.22, 0.95, 2.2),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // =========================================================================
    // 1. LOFTED SCULPTED SUPERCAR BODY & TEARDROP CANOPY
    // =========================================================================
    const mainBody = new THREE.Mesh(buildSculptedBodyGeometry(), this.paintMaterial);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    this.chassis.add(mainBody);

    const canopyGlass = new THREE.Mesh(buildSculptedCanopyGeometry(), glassMaterial);
    canopyGlass.castShadow = true;
    this.chassis.add(canopyGlass);

    // Sleek low-profile carbon shark-fin roof scoop + rear engine-bay louvers (flush with canopy)
    const roofFin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.42), this.carbonMaterial);
    roofFin.position.set(0, 1.21, -0.52);
    roofFin.rotation.x = 0.24;
    this.chassis.add(roofFin);

    // Slatted mid-engine bay louvers descending flush inside the fastback rear deck
    for (let l = 0; l < 4; l++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.56 - l * 0.04, 0.02, 0.11), this.carbonMaterial);
      louver.position.set(0, 1.03 - l * 0.05, -0.84 - l * 0.18);
      louver.rotation.x = 0.28;
      this.chassis.add(louver);
    }

    // Cockpit interior (bolstered seats, dash, steering wheel visible through smoked canopy)
    const seatGeo = new THREE.BoxGeometry(0.36, 0.48, 0.30);
    const headrestGeo = new THREE.BoxGeometry(0.22, 0.16, 0.12);
    for (const sx of [-0.29, 0.29]) {
      const seat = new THREE.Mesh(seatGeo, darkTrimMat);
      seat.position.set(sx, 0.80, -0.28);
      seat.rotation.x = -0.2;
      this.chassis.add(seat);

      const headrest = new THREE.Mesh(headrestGeo, darkTrimMat);
      headrest.position.set(sx, 1.06, -0.35);
      this.chassis.add(headrest);
    }
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.34), darkTrimMat);
    dash.position.set(0, 0.86, 0.36);
    this.chassis.add(dash);

    const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 18), darkTrimMat);
    steeringWheel.position.set(-0.29, 0.92, 0.22);
    steeringWheel.rotation.x = -0.35;
    this.chassis.add(steeringWheel);

    // =========================================================================
    // 2. FRONT AERO SPLITTER, CANARDS, GRILLE & PROJECTOR LED HEADLIGHTS
    // =========================================================================
    const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.04, 0.46), this.carbonMaterial);
    frontSplitter.position.set(0, 0.20, 2.22);
    frontSplitter.castShadow = true;
    this.chassis.add(frontSplitter);

    // Vertical front splitter aero endplates / canards
    for (const sx of [-0.96, 0.96]) {
      const canard = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.13, 0.34), this.carbonMaterial);
      canard.position.set(sx, 0.26, 2.16);
      this.chassis.add(canard);
    }

    // Recessed dark front air dam & flush center hood aero extractor
    const frontIntake = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.15, 0.14), meshGrilleMat);
    frontIntake.position.set(0, 0.30, 2.20);
    this.chassis.add(frontIntake);

    const hoodExtractor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.024, 0.38), this.carbonMaterial);
    hoodExtractor.position.set(0, 0.60, 1.44);
    hoodExtractor.rotation.x = 0.25;
    this.chassis.add(hoodExtractor);

    // Flush sculpted elliptical headlight housings + projector lenses + angular LED DRL blades
    const hlHousingGeo = new THREE.SphereGeometry(0.18, 16, 12);
    const projGeo = new THREE.SphereGeometry(0.042, 12, 12);
    for (const hx of [-0.56, 0.56]) {
      const housing = new THREE.Mesh(hlHousingGeo, darkTrimMat);
      housing.scale.set(0.95, 0.28, 1.65);
      housing.position.set(hx, 0.51, 1.98);
      housing.rotation.y = hx > 0 ? -0.34 : 0.34;
      housing.rotation.x = 0.28;
      this.chassis.add(housing);

      // Sharp flush LED DRL strip hugging the nose curve
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.024, 0.036), this.headlightEmissiveMat);
      drl.position.set(hx * 1.01, 0.525, 2.09);
      drl.rotation.y = hx > 0 ? -0.36 : 0.36;
      drl.rotation.x = 0.26;
      this.chassis.add(drl);

      const projector = new THREE.Mesh(projGeo, this.headlightEmissiveMat);
      projector.position.set(hx * 0.96, 0.54, 2.02);
      this.chassis.add(projector);
    }

    // =========================================================================
    // 3. SIDE SKIRTS, INTAKE BLADES & SCULPTED WING MIRRORS
    // =========================================================================
    for (const sx of [-0.90, 0.90]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 2.02), this.carbonMaterial);
      skirt.position.set(sx, 0.21, 0.0);
      this.chassis.add(skirt);

      // Flush recessed side intake scoop ahead of rear wheel
      const intakeVane = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.38), darkTrimMat);
      intakeVane.position.set(sx * 0.92, 0.53, -0.60);
      intakeVane.rotation.y = sx > 0 ? 0.14 : -0.14;
      this.chassis.add(intakeVane);

      // Stalk-mounted aerodynamic wing mirrors
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.055), darkTrimMat);
      stalk.position.set(sx * 0.92, 0.88, 0.38);
      stalk.rotation.z = sx > 0 ? 0.28 : -0.28;
      this.chassis.add(stalk);

      const mirrorHousing = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), this.paintMaterial);
      mirrorHousing.scale.set(1.18, 0.6, 0.92);
      mirrorHousing.position.set(sx * 1.03, 0.93, 0.34);
      mirrorHousing.castShadow = true;
      this.chassis.add(mirrorHousing);
    }

    // =========================================================================
    // 4. REAR FASCIA, QUAD RING LED TAILLIGHTS, 5-FIN DIFFUSER & SWAN-NECK WING
    // =========================================================================
    const rearGrille = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.24, 0.14), meshGrilleMat);
    rearGrille.position.set(0, 0.68, -2.28);
    this.chassis.add(rearGrille);

    // Quad signature supercar circular LED ring taillights + slim connecting accent
    const ringTailGeo = new THREE.TorusGeometry(0.072, 0.018, 10, 22);
    const tailPositions = [-0.68, -0.48, 0.48, 0.68];
    for (let ti = 0; ti < tailPositions.length; ti++) {
      const tx = tailPositions[ti];
      const ring = new THREE.Mesh(
        ringTailGeo,
        ti === 0 || ti === 3 ? this.brakeLightMat : this.taillightEmissiveMat,
      );
      ring.position.set(tx, 0.72, -2.35);
      this.chassis.add(ring);
    }

    // Slim LED light blade connecting the lamps + F1 central rain/brake light
    const slimTailBar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.024, 0.04), this.taillightEmissiveMat);
    slimTailBar.position.set(0, 0.72, -2.35);
    this.chassis.add(slimTailBar);

    const f1BrakeLight = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.05), this.brakeLightMat);
    f1BrakeLight.position.set(0, 0.31, -2.34);
    this.chassis.add(f1BrakeLight);

    // Aggressive 5-Strake Carbon Rear Diffuser
    const diffuserDeck = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.16, 0.34), this.carbonMaterial);
    diffuserDeck.position.set(0, 0.26, -2.22);
    this.chassis.add(diffuserDeck);
    for (const fx of [-0.66, -0.34, 0.0, 0.34, 0.66]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.17, 0.40), this.carbonMaterial);
      fin.position.set(fx, 0.24, -2.26);
      this.chassis.add(fin);
    }

    // Quad Brushed-Titanium Exhaust Tips (2 pairs) + Nitro Cones
    const exhaustOuterGeo = new THREE.CylinderGeometry(0.052, 0.056, 0.22, 16, 1, true);
    exhaustOuterGeo.rotateX(Math.PI / 2);
    const exhaustInnerGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.20, 12);
    exhaustInnerGeo.rotateX(Math.PI / 2);
    const nitroConeGeo = new THREE.ConeGeometry(0.085, 0.65, 12, 1, true);
    nitroConeGeo.rotateX(-Math.PI / 2);

    for (const tip of this.exhaustTipsLocal) {
      for (const pairOff of [-0.075, 0.075]) {
        const pipe = new THREE.Mesh(exhaustOuterGeo, exhaustMetalMat);
        pipe.position.set(tip.x + pairOff, tip.y, tip.z);
        this.chassis.add(pipe);

        const bore = new THREE.Mesh(exhaustInnerGeo, meshGrilleMat);
        bore.position.set(tip.x + pairOff, tip.y, tip.z + 0.01);
        this.chassis.add(bore);
      }

      const flameCone = new THREE.Mesh(nitroConeGeo, this.nitroGlowMat);
      flameCone.position.set(tip.x, tip.y, tip.z - 0.34);
      this.chassis.add(flameCone);
    }

    // Swan-Neck Carbon GT Rear Wing + Sculpted Endplates
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.045, 0.32), this.carbonMaterial);
    wingBlade.position.set(0, 1.15, -2.14);
    wingBlade.rotation.x = 0.07;
    wingBlade.castShadow = true;
    this.chassis.add(wingBlade);

    for (const px of [-0.46, 0.46]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.30, 0.22), darkTrimMat);
      pylon.position.set(px, 1.00, -2.06);
      pylon.rotation.x = -0.25;
      pylon.castShadow = true;
      this.chassis.add(pylon);
    }
    for (const ex of [-0.96, 0.96]) {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.20, 0.42), this.paintMaterial);
      endplate.position.set(ex, 1.14, -2.13);
      endplate.castShadow = true;
      this.chassis.add(endplate);
    }

    // Recessed Dark Wheel-Well Tubs (creates crisp authentic geometric AO!)
    const wheelLayout: Array<{ x: number; z: number; isFront: boolean; width: number }> = [
      { x: -0.90, z: 1.36, isFront: true, width: 0.28 },
      { x: 0.90, z: 1.36, isFront: true, width: 0.28 },
      { x: -0.94, z: -1.34, isFront: false, width: 0.34 },
      { x: 0.94, z: -1.34, isFront: false, width: 0.34 },
    ];

    const wellGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.26, 16);
    wellGeo.rotateZ(Math.PI / 2);
    for (const wl of wheelLayout) {
      const well = new THREE.Mesh(wellGeo, darkTrimMat);
      well.position.set(wl.x * 0.72, 0.33, wl.z);
      this.chassis.add(well);
    }

    // =========================================================================
    // 5. PHOTOREALISTIC FORGED Y-SPOKE WHEELS & ROUNDED-SIDEWALL TIRES
    // =========================================================================
    const frontTireGeo = buildRealisticTireGeometry(0.355, 0.28);
    const rearTireGeo = buildRealisticTireGeometry(0.365, 0.34);

    const rimBarrelGeo = new THREE.CylinderGeometry(0.235, 0.235, 0.20, 24);
    rimBarrelGeo.rotateZ(Math.PI / 2);
    const rimLipGeo = new THREE.TorusGeometry(0.232, 0.02, 10, 28);
    rimLipGeo.rotateY(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.30, 14);
    hubGeo.rotateZ(Math.PI / 2);
    const centerLockGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.32, 6);
    centerLockGeo.rotateZ(Math.PI / 2);
    const rotorGeo = new THREE.CylinderGeometry(0.195, 0.195, 0.036, 22);
    rotorGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.024, 0.42, 0.026);
    const caliperGeo = new THREE.BoxGeometry(0.085, 0.17, 0.105);

    for (const wl of wheelLayout) {
      const r = wl.isFront ? 0.355 : 0.365;
      const pivot = new THREE.Group();
      pivot.position.set(wl.x, r, wl.z);
      this.root.add(pivot);

      const spinGroup = new THREE.Group();
      pivot.add(spinGroup);

      const tire = new THREE.Mesh(wl.isFront ? frontTireGeo : rearTireGeo, this.tireMaterial);
      tire.castShadow = true;
      tire.receiveShadow = true;
      spinGroup.add(tire);

      const rimBarrel = new THREE.Mesh(rimBarrelGeo, darkTrimMat);
      spinGroup.add(rimBarrel);

      const faceX = wl.x > 0 ? wl.width * 0.45 : -wl.width * 0.45;
      const rimLip = new THREE.Mesh(rimLipGeo, alloyRimMat);
      rimLip.position.x = faceX;
      spinGroup.add(rimLip);

      const hub = new THREE.Mesh(hubGeo, alloyRimMat);
      spinGroup.add(hub);

      const lockNut = new THREE.Mesh(centerLockGeo, this.caliperMaterial);
      spinGroup.add(lockNut);

      const rotor = new THREE.Mesh(rotorGeo, rotorMat);
      rotor.position.x = wl.x > 0 ? -0.02 : 0.02;
      spinGroup.add(rotor);

      // 5 twin-split Y-spokes (10 total forged alloy blades sitting cleanly on wheel face)
      for (let s = 0; s < 5; s++) {
        const baseAng = (s / 5) * Math.PI;
        for (const spread of [-0.12, 0.12]) {
          const spoke = new THREE.Mesh(spokeGeo, alloyRimMat);
          spoke.rotation.x = baseAng + spread;
          spoke.position.x = faceX * 0.96;
          spinGroup.add(spoke);
        }
      }

      // Stationary clearcoat brake caliper
      const caliper = new THREE.Mesh(caliperGeo, this.caliperMaterial);
      caliper.position.set(wl.x > 0 ? -0.025 : 0.025, 0.03, wl.isFront ? -0.155 : 0.155);
      pivot.add(caliper);

      this.wheels.push({
        pivot,
        spinGroup,
        baseY: r,
        isFront: wl.isFront,
        localOffset: new THREE.Vector3(wl.x, 0.02, wl.z),
      });
    }

    // =========================================================================
    // 6. PILLAR 3 — GROUNDED SOFT CONTACT SHADOW (Underbody AO)
    // =========================================================================
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.85, 5.45),
      this.contactShadowMat,
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.015, 0);
    this.root.add(contactShadow);

    // =========================================================================
    // 7. PILLAR 8 — CALIBRATED HEADLIGHT SPOTLIGHTS + VOLUMETRIC LIGHT SHAFTS
    // =========================================================================
    this.leftSpot = new THREE.SpotLight('#eef6ff', 18, 68, Math.PI / 5.4, 0.72, 1.8);
    this.rightSpot = new THREE.SpotLight('#eef6ff', 18, 68, Math.PI / 5.4, 0.72, 1.8);
    this.leftSpot.position.set(-0.64, 0.54, 2.24);
    this.rightSpot.position.set(0.64, 0.54, 2.24);
    this.leftSpot.target.position.set(-1.1, 0.0, 24);
    this.rightSpot.target.position.set(1.1, 0.0, 24);
    this.chassis.add(this.leftSpot, this.leftSpot.target, this.rightSpot, this.rightSpot.target);

    const beamLength = 20;
    const beamGeo = new THREE.ConeGeometry(2.8, beamLength, 20, 1, true);
    beamGeo.translate(0, -beamLength / 2, 0);
    beamGeo.rotateX(-Math.PI / 2);

    for (const bx of [-0.64, 0.64]) {
      const beam = new THREE.Mesh(beamGeo, headlightBeamMaterial);
      beam.position.set(bx, 0.53, 2.24);
      beam.rotation.x = 0.04;
      this.volumetricBeamsGroup.add(beam);
    }
    this.chassis.add(this.volumetricBeamsGroup);

    // Subtle Exhaust / Nitro Bounce Light on wet asphalt
    this.exhaustLight = new THREE.PointLight('#ff8822', 0, 10, 2);
    this.exhaustLight.position.set(0, 0.36, -2.55);
    this.chassis.add(this.exhaustLight);

    this.applyPaint(initialPaint);
  }

  applyPaint(paint: PaintPreset): void {
    this.paintMaterial.color.set(paint.color);
    this.paintMaterial.metalness = paint.metalness;
    this.paintMaterial.roughness = paint.roughness;
    this.paintMaterial.map = paint.isCarbon ? this.textures.carbonMap : null;
    this.paintMaterial.normalMap = paint.isCarbon ? this.textures.carbonNormalMap : null;
    this.paintMaterial.needsUpdate = true;
    this.caliperMaterial.color.set(paint.caliperColor);
  }

  applyGraphicsSettings(settings: GraphicsSettings): void {
    const cc = settings.clearCoatEnabled ? settings.clearCoatIntensity : 0.0;
    const ccRough = settings.clearCoatRoughness;
    this.paintMaterial.clearcoat = cc;
    this.paintMaterial.clearcoatRoughness = ccRough;
    this.paintMaterial.clearcoatNormalScale.set(cc * 0.14, cc * 0.14);
    this.carbonMaterial.clearcoat = cc;
    this.carbonMaterial.clearcoatRoughness = Math.min(1, ccRough + 0.03);
    this.caliperMaterial.clearcoat = cc;

    this.tireMaterial.displacementScale = settings.displacementEnabled
      ? settings.displacementScale * 0.028
      : 0.0;

    this.contactShadowMat.opacity = settings.aoEnabled ? 0.88 * settings.aoIntensity : 0.25;

    this.tireMaterial.roughnessMap = settings.roughnessMapEnabled
      ? this.textures.tireRoughnessMap
      : null;
    this.tireMaterial.roughness = settings.roughnessMapEnabled ? 1.0 : 0.72;
    this.tireMaterial.needsUpdate = true;
    this.carbonMaterial.roughnessMap = settings.roughnessMapEnabled
      ? this.textures.carbonRoughnessMap
      : null;
    this.carbonMaterial.roughness = settings.roughnessMapEnabled ? 1.0 : 0.35;
    this.carbonMaterial.needsUpdate = true;

    this.updateHeadlightVisuals(settings.volumetricFogEnabled);
  }

  setHeadlights(on: boolean, volumetricEnabled: boolean): void {
    this.headlightsOn = on;
    this.updateHeadlightVisuals(volumetricEnabled);
  }

  isHeadlightsOn(): boolean {
    return this.headlightsOn;
  }

  private updateHeadlightVisuals(volumetricEnabled: boolean): void {
    const intensity = this.headlightsOn ? 18 : 0;
    this.leftSpot.intensity = intensity;
    this.rightSpot.intensity = intensity;
    this.headlightEmissiveMat.emissiveIntensity = this.headlightsOn ? 1.95 : 0.12;
    this.volumetricBeamsGroup.visible = this.headlightsOn && volumetricEnabled;
  }

  syncFromTelemetry(tel: VehicleTelemetry, backfireIntensity: number): void {
    // Use smoothly interpolated renderPosition & renderHeading (zero 60/120Hz micro-stutter!)
    this.root.position.copy(tel.renderPosition);
    this.root.rotation.y = tel.renderHeading;

    this.chassis.position.y = tel.bodyHeave;
    this.chassis.rotation.x = tel.bodyPitch;
    this.chassis.rotation.z = tel.bodyRoll;

    for (const w of this.wheels) {
      if (w.isFront) {
        w.pivot.rotation.y = tel.steerAngle;
      }
      w.spinGroup.rotation.x = tel.wheelSpinAngle;
    }

    // Crisp crimson brake lights without blowing out to pink/white
    this.brakeLightMat.emissiveIntensity = tel.braking ? 2.75 : 1.55;

    const flameLevel = tel.nitroActive ? 1.0 : backfireIntensity;
    this.nitroGlowMat.opacity = flameLevel * 0.78;
    if (tel.nitroActive) {
      this.nitroGlowMat.color.setRGB(0.2, 0.95, 2.2);
      this.exhaustLight.color.set('#38a8ff');
      this.exhaustLight.intensity = 16;
    } else if (backfireIntensity > 0.1) {
      this.nitroGlowMat.color.setRGB(2.0, 0.85, 0.2);
      this.exhaustLight.color.set('#ff8822');
      this.exhaustLight.intensity = 12 * backfireIntensity;
    } else {
      this.exhaustLight.intensity = 0;
    }
  }

  getWheelWorldPosition(index: number, target: THREE.Vector3): THREE.Vector3 {
    const w = this.wheels[index];
    target.copy(w.localOffset);
    this.root.localToWorld(target);
    return target;
  }

  getExhaustWorldPosition(index: number, target: THREE.Vector3): THREE.Vector3 {
    target.copy(this.exhaustTipsLocal[index]);
    this.chassis.localToWorld(target);
    return target;
  }

  getBackwardDirection(target: THREE.Vector3): THREE.Vector3 {
    this.scratchVec.set(0, 0, -1).applyQuaternion(this.root.quaternion);
    return target.copy(this.scratchVec);
  }

  dispose(): void {
    const firstBeam = this.volumetricBeamsGroup.children[0];
    const sharedBeamMat = firstBeam instanceof THREE.Mesh ? firstBeam.material : null;
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          for (const m of obj.material) m.dispose();
        } else if (obj.material !== sharedBeamMat) {
          obj.material.dispose();
        }
      }
    });
  }
}
