import * as THREE from 'three';
import type { TrackSpline } from '../core/TrackSpline';
import type { ProceduralTexturePack } from '../graphics/ProceduralTextures';
import type { PlanarReflectionRoad } from '../graphics/PlanarReflectionRoad';
import {
  createKathmanduArchitectureLibrary,
  type KathmanduArchitectureLibrary,
} from '../graphics/BuildingTextures';
import { buildKathmanduCityAndLandmarks } from './KathmanduLandmarks';
import type { BiomePreset, GraphicsSettings } from '../types/config';

/**
 * Authentic Kathmandu Ring Road (Chakrapath / NH39) World Environment:
 *  - Exact real 18-Chowk GPS Ring Road 8-lane wet highway with Planar Reflections
 *  - All 18 real named Kathmandu landmarks (Kalanki Underpass, Swayambhu, BG Mall,
 *    Bhat-Bhateni, TUTH, HAMS, KL Tower, Pashupatinath Gate, TIA Airport, Tinkune,
 *    Koteshwor, Gwarko Overpass, Satdobato, Ekantakuna, Star Hospital, TU Gate)
 *  - Dense multi-story Kathmandu urban corridor + Aakashe Pul skybridges + median lamps
 *  - Displaced Kathmandu Valley terrain + Snow-dusted Himalayan Mountain Ring!
 */
export class CircuitWorld {
  readonly group = new THREE.Group();
  readonly roadMesh: THREE.Mesh;
  readonly volumetricConesGroup = new THREE.Group();

  private readonly archLibrary: KathmanduArchitectureLibrary;
  private readonly kerbMaterial: THREE.MeshStandardMaterial;
  private readonly terrainMaterial: THREE.MeshStandardMaterial;
  private readonly valleyFloorMat: THREE.MeshStandardMaterial;
  private readonly lampGlowMat: THREE.MeshStandardMaterial;
  private readonly neonPrimaryMat: THREE.MeshStandardMaterial;
  private readonly neonSecondaryMat: THREE.MeshStandardMaterial;
  private readonly mountainMat: THREE.MeshStandardMaterial;
  private readonly snowCapMat: THREE.MeshStandardMaterial;

  constructor(
    private readonly track: TrackSpline,
    private readonly textures: ProceduralTexturePack,
    planarRoad: PlanarReflectionRoad,
    streetLampBeamMaterial: THREE.ShaderMaterial,
    rng: () => number,
  ) {
    // 1. Coplanar 8-Lane Wet Kathmandu Ring Road Ribbon (Pillar 5 + Pillar 6 + Pillar 1)
    const roadGeo = this.buildRoadRibbonGeometry(
      track.halfRoadWidth,
      420,
      6,
      track.totalLength / 18,
    );
    this.roadMesh = new THREE.Mesh(roadGeo, planarRoad.material);
    this.roadMesh.receiveShadow = true;
    this.roadMesh.position.y = 0;
    this.group.add(this.roadMesh);
    planarRoad.attachRoadMesh(this.roadMesh);

    this.buildStartFinishLine();

    // 2. PILLAR 1 — Subdivided Displaced Roadside Kerbs & Sidewalks
    this.kerbMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.kerbMap,
      normalMap: textures.kerbNormalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      displacementMap: textures.kerbDisplacementMap,
      displacementScale: 0.12,
      displacementBias: -0.02,
      aoMap: textures.kerbAoMap,
      aoMapIntensity: 0.95,
      roughness: 0.65,
      metalness: 0.05,
    });
    this.buildKerbs();

    // 3. PILLAR 1 — Displaced Kathmandu Valley Rim Hills (Chandragiri / Nagarjun / Shivapuri / Phulchowki)
    this.terrainMaterial = new THREE.MeshStandardMaterial({
      color: '#7a8a78',
      map: textures.terrainMap,
      normalMap: textures.terrainNormalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 1.0,
      roughnessMap: textures.terrainRoughnessMap,
      aoMap: textures.terrainAoMap,
      aoMapIntensity: 1.0,
      displacementMap: textures.terrainDisplacementMap,
      displacementScale: 4.5,
      displacementBias: -1.0,
      metalness: 0.04,
    });
    this.buildValleyRimHills();

    // Kathmandu Valley Urban Ground Apron (slightly below Y = 0 so road & reflections never z-fight)
    this.valleyFloorMat = new THREE.MeshStandardMaterial({
      color: '#23272e',
      roughness: 0.9,
      metalness: 0.04,
    });
    const valleyGround = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600), this.valleyFloorMat);
    valleyGround.rotation.x = -Math.PI / 2;
    valleyGround.position.set(0, -0.18, 0);
    valleyGround.receiveShadow = true;
    this.group.add(valleyGround);

    // 4. Majestic Snow-Dusted Himalayan Mountain Ring encircling Kathmandu Valley!
    this.mountainMat = new THREE.MeshStandardMaterial({
      color: '#2d3748',
      roughness: 0.88,
      metalness: 0.04,
    });
    this.snowCapMat = new THREE.MeshStandardMaterial({
      color: '#dde6f0',
      roughness: 0.72,
      metalness: 0.06,
    });
    this.buildHimalayanHorizon(rng);

    // Biome-reactive Calibrated Emissives (zero whiteout!)
    this.lampGlowMat = new THREE.MeshStandardMaterial({
      color: '#fff4de',
      emissive: '#ffbe6b',
      emissiveIntensity: 1.75,
      roughness: 0.15,
    });
    this.neonPrimaryMat = new THREE.MeshStandardMaterial({
      color: '#ff9044',
      emissive: '#ff8a3d',
      emissiveIntensity: 1.85,
      roughness: 0.18,
    });
    this.neonSecondaryMat = new THREE.MeshStandardMaterial({
      color: '#66eaff',
      emissive: '#4be1ff',
      emissiveIntensity: 1.75,
      roughness: 0.18,
    });

    // 5. Realistic Kathmandu Architecture & All 18 Real Named Ring Road Landmarks!
    this.archLibrary = createKathmanduArchitectureLibrary();
    this.buildDisplacedSidewalks();
    const ktmCity = buildKathmanduCityAndLandmarks(track, this.archLibrary, textures.contactShadowMap, rng);
    this.group.add(ktmCity);

    // 6. Highway Guardrails, Streetlamps + Volumetric Cones, Apex Chevrons & Jacaranda/Pine Trees
    this.buildGuardrails();
    this.buildStreetLamps(streetLampBeamMaterial);
    this.buildApexChevrons();
    this.buildValleyTrees(rng);

    this.group.add(this.volumetricConesGroup);
  }

  private buildRoadRibbonGeometry(
    halfWidth: number,
    lengthSegs: number,
    widthSegs: number,
    vRepeats: number,
  ): THREE.BufferGeometry {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const rowVerts = widthSegs + 1;

    for (let i = 0; i <= lengthSegs; i++) {
      const t = i / lengthSegs;
      const sample = this.track.getSampleAtT(t);
      const v = t * vRepeats;

      for (let j = 0; j <= widthSegs; j++) {
        const u = j / widthSegs;
        const offset = (u * 2 - 1) * halfWidth;
        positions.push(
          sample.position.x + sample.right.x * offset,
          0.0,
          sample.position.z + sample.right.z * offset,
        );
        normals.push(0, 1, 0);
        uvs.push(u, v);
      }
    }

    for (let i = 0; i < lengthSegs; i++) {
      for (let j = 0; j < widthSegs; j++) {
        const a = i * rowVerts + j;
        const b = (i + 1) * rowVerts + j;
        const c = (i + 1) * rowVerts + (j + 1);
        const d = i * rowVerts + (j + 1);
        indices.push(a, d, b, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  private buildStartFinishLine(): void {
    const start = this.track.getSampleAtT(0);
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const cell = 16;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 16; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#f4f6f8' : '#14171c';
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.35,
      metalness: 0.05,
    });
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(this.track.roadWidth - 1.4, 2.8),
      mat,
    );
    strip.rotation.x = -Math.PI / 2;
    strip.rotation.z = -Math.atan2(start.tangent.x, start.tangent.z);
    strip.position.set(start.position.x, 0.012, start.position.z);
    strip.receiveShadow = true;
    this.group.add(strip);
  }

  private buildKerbs(): void {
    const lengthSegs = 480;
    const widthSegs = 4;
    const innerEdge = this.track.halfRoadWidth - 0.1;
    const outerEdge = this.track.halfRoadWidth + this.track.kerbWidth;
    const vRepeats = this.track.totalLength / 7.5;

    for (const side of [-1, 1]) {
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const rowVerts = widthSegs + 1;

      for (let i = 0; i <= lengthSegs; i++) {
        const t = i / lengthSegs;
        const s = this.track.getSampleAtT(t);
        const v = t * vRepeats;

        for (let j = 0; j <= widthSegs; j++) {
          const u = j / widthSegs;
          const dist = THREE.MathUtils.lerp(innerEdge, outerEdge, u) * side;
          const y = Math.sin(u * Math.PI) * 0.08 + 0.008;
          positions.push(s.position.x + s.right.x * dist, y, s.position.z + s.right.z * dist);
          normals.push(0, 1, 0);
          uvs.push(u, v);
        }
      }

      for (let i = 0; i < lengthSegs; i++) {
        for (let j = 0; j < widthSegs; j++) {
          const a = i * rowVerts + j;
          const b = (i + 1) * rowVerts + j;
          const c = (i + 1) * rowVerts + (j + 1);
          const d = i * rowVerts + (j + 1);
          if (side === 1) indices.push(a, d, b, b, d, c);
          else indices.push(a, b, d, b, c, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, this.kerbMaterial);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  /**
   * Continuous subdivided concrete pedestrian sidewalks & urban foundation aprons
   * running along BOTH sides of the entire Kathmandu Ring Road (Pillar 1 + 3 + 5).
   * Eliminates any floating-building gap completely!
   */
  private buildDisplacedSidewalks(): void {
    const lengthSegs = 360;
    const widthSegs = 5;
    const innerEdge = this.track.halfRoadWidth + this.track.kerbWidth - 0.1;
    const outerEdge = this.track.wallHalfWidth + 38.0;
    const vRepeats = this.track.totalLength / 10.0;

    for (const side of [-1, 1]) {
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const rowVerts = widthSegs + 1;

      for (let i = 0; i <= lengthSegs; i++) {
        const t = i / lengthSegs;
        const s = this.track.getSampleAtT(t);
        const v = t * vRepeats;

        for (let j = 0; j <= widthSegs; j++) {
          const u = j / widthSegs;
          const dist = THREE.MathUtils.lerp(innerEdge, outerEdge, u) * side;
          // Slight curb rise near road (+0.12m) tapering smoothly into city ground
          const y = j === 0 ? 0.04 : 0.12 - u * 0.05;
          positions.push(s.position.x + s.right.x * dist, y, s.position.z + s.right.z * dist);
          normals.push(0, 1, 0);
          uvs.push(u * 6.0, v);
        }
      }

      for (let i = 0; i < lengthSegs; i++) {
        for (let j = 0; j < widthSegs; j++) {
          const a = i * rowVerts + j;
          const b = (i + 1) * rowVerts + j;
          const c = (i + 1) * rowVerts + (j + 1);
          const d = i * rowVerts + (j + 1);
          if (side === 1) indices.push(a, d, b, b, d, c);
          else indices.push(a, b, d, b, c, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);

      const mesh = new THREE.Mesh(geo, this.archLibrary.sidewalkMat);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  private buildValleyRimHills(): void {
    // Subdivided displaced green-rock rim hills encircling Kathmandu Valley outside the urban corridor
    const ringGeo = new THREE.RingGeometry(640, 1280, 96, 14);
    ringGeo.rotateX(-Math.PI / 2);
    const pos = ringGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      const radialT = THREE.MathUtils.clamp((r - 640) / 640, 0, 1);
      // Higher ridges in North (Shivapuri/Langtang direction, -Z) and South (Phulchowki, +Z)
      const hillHeight =
        Math.pow(radialT, 1.35) *
        (82 + Math.sin(ang * 5) * 24 + Math.cos(ang * 3 + 0.8) * 18);
      pos.setY(i, hillHeight - 1.5);
    }
    ringGeo.computeVertexNormals();
    const rimMesh = new THREE.Mesh(ringGeo, this.terrainMaterial);
    rimMesh.receiveShadow = true;
    this.group.add(rimMesh);
  }

  private buildHimalayanHorizon(rng: () => number): void {
    // Iconic snow-capped Himalayan mountain skyline (tallest to the North: Langtang & Ganesh Himal!)
    const peakCount = 34;
    const baseGeo = new THREE.ConeGeometry(160, 210, 6);
    const capGeo = new THREE.ConeGeometry(62, 82, 6);

    const bases = new THREE.InstancedMesh(baseGeo, this.mountainMat, peakCount);
    const caps = new THREE.InstancedMesh(capGeo, this.snowCapMat, peakCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < peakCount; i++) {
      const ang = (i / peakCount) * Math.PI * 2;
      const dist = 1150 + rng() * 280;
      const isNorthHimalaya = Math.sin(ang) < -0.15; // -Z is North
      const hScale = (isNorthHimalaya ? 1.15 : 0.65) + rng() * 0.75;
      const wScale = 0.95 + rng() * 1.1;

      const px = Math.cos(ang) * dist;
      const pz = Math.sin(ang) * dist;
      const py = 82 * hScale - 20;

      dummy.position.set(px, py, pz);
      dummy.rotation.y = rng() * Math.PI;
      dummy.scale.set(wScale, hScale, wScale * (0.75 + rng() * 0.4));
      dummy.updateMatrix();
      bases.setMatrixAt(i, dummy.matrix);

      // Snow peak caps on Northern Himalayan range
      if (isNorthHimalaya) {
        dummy.position.set(px, py + 66 * hScale, pz);
        dummy.scale.set(wScale, hScale, wScale * 0.85);
      } else {
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
    }

    bases.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    this.group.add(bases, caps);
  }

  private buildGuardrails(): void {
    const railMat = new THREE.MeshStandardMaterial({
      color: '#a3adb8',
      metalness: 0.75,
      roughness: 0.36,
      envMapIntensity: 1.1,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: '#4c5460',
      metalness: 0.65,
      roughness: 0.55,
    });

    const segCount = 460;
    const totalRails = segCount * 2;
    const railGeo = new THREE.BoxGeometry(0.16, 0.44, 8.2);
    const postGeo = new THREE.BoxGeometry(0.12, 0.92, 0.14);

    const railInst = new THREE.InstancedMesh(railGeo, railMat, totalRails);
    const postInst = new THREE.InstancedMesh(postGeo, postMat, totalRails);
    railInst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let i = 0; i < segCount; i++) {
      const s = this.track.getSampleAtT(i / segCount);
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);

      for (const side of [-1, 1]) {
        const offset = this.track.wallHalfWidth * side;
        const rx = s.position.x + s.right.x * offset;
        const rz = s.position.z + s.right.z * offset;

        dummy.position.set(rx, 0.66, rz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        railInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(rx + s.right.x * 0.1 * side, 0.44, rz);
        dummy.updateMatrix();
        postInst.setMatrixAt(idx, dummy.matrix);
        idx++;
      }
    }

    railInst.instanceMatrix.needsUpdate = true;
    postInst.instanceMatrix.needsUpdate = true;
    this.group.add(railInst, postInst);
  }

  private buildStreetLamps(streetLampBeamMaterial: THREE.ShaderMaterial): void {
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#343b47',
      metalness: 0.78,
      roughness: 0.38,
    });

    const lampCount = 72;
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.17, 9.6, 8);
    const armGeo = new THREE.BoxGeometry(3.4, 0.14, 0.16);
    const headGeo = new THREE.BoxGeometry(0.95, 0.16, 0.42);
    const coneGeo = new THREE.ConeGeometry(4.4, 9.4, 12, 1, true);

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
    const armInst = new THREE.InstancedMesh(armGeo, poleMat, lampCount);
    const headInst = new THREE.InstancedMesh(headGeo, this.lampGlowMat, lampCount);

    const dummy = new THREE.Object3D();
    let placed = 0;

    for (let i = 0; i < lampCount; i++) {
      const t = (i + 0.3) / lampCount;
      // Skip placing streetlamps right next to Chowk overhead gantries / underpass / overpass
      let nearGantry = false;
      for (const c of this.track.chowks) {
        let dt = Math.abs(t - c.t);
        if (dt > 0.5) dt = 1 - dt;
        if (dt < 0.008) {
          nearGantry = true;
          break;
        }
      }
      if (nearGantry) {
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
        dummy.updateMatrix();
        poleInst.setMatrixAt(placed, dummy.matrix);
        armInst.setMatrixAt(placed, dummy.matrix);
        headInst.setMatrixAt(placed, dummy.matrix);
        placed++;
        continue;
      }

      const s = this.track.getSampleAtT(t);
      const side = i % 2 === 0 ? 1 : -1;
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      const baseOff = (this.track.wallHalfWidth + 0.75) * side;

      const px = s.position.x + s.right.x * baseOff;
      const pz = s.position.z + s.right.z * baseOff;

      dummy.position.set(px, 4.8, pz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(placed, dummy.matrix);

      const armOffset = baseOff - 1.6 * side;
      dummy.position.set(s.position.x + s.right.x * armOffset, 9.5, s.position.z + s.right.z * armOffset);
      dummy.updateMatrix();
      armInst.setMatrixAt(placed, dummy.matrix);

      const headOffset = baseOff - 3.1 * side;
      const hx = s.position.x + s.right.x * headOffset;
      const hz = s.position.z + s.right.z * headOffset;
      dummy.position.set(hx, 9.35, hz);
      dummy.updateMatrix();
      headInst.setMatrixAt(placed, dummy.matrix);

      if (i % 3 === 0) {
        const cone = new THREE.Mesh(coneGeo, streetLampBeamMaterial);
        cone.position.set(hx, 4.65, hz);
        this.volumetricConesGroup.add(cone);
      }
      placed++;
    }

    poleInst.instanceMatrix.needsUpdate = true;
    armInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    this.group.add(poleInst, armInst, headInst);
  }

  private buildApexChevrons(): void {
    const boardMat = new THREE.MeshStandardMaterial({
      color: '#1b1f27',
      roughness: 0.5,
      metalness: 0.3,
    });
    const chevronBoards: Array<{ x: number; z: number; yaw: number }> = [];

    for (let i = 0; i < this.track.samples.length; i += 8) {
      const s = this.track.samples[i];
      if (Math.abs(s.curvature) > 0.028) {
        const outerSide = s.curvature > 0 ? -1 : 1;
        const off = (this.track.wallHalfWidth + 0.55) * outerSide;
        const yaw = Math.atan2(s.tangent.x, s.tangent.z);
        chevronBoards.push({
          x: s.position.x + s.right.x * off,
          z: s.position.z + s.right.z * off,
          yaw,
        });
      }
    }

    if (chevronBoards.length === 0) return;

    const frameGeo = new THREE.BoxGeometry(0.14, 1.05, 1.45);
    const glowGeo = new THREE.BoxGeometry(0.18, 0.56, 0.86);
    const frames = new THREE.InstancedMesh(frameGeo, boardMat, chevronBoards.length);
    const glows = new THREE.InstancedMesh(glowGeo, this.neonPrimaryMat, chevronBoards.length);
    const dummy = new THREE.Object3D();

    chevronBoards.forEach((b, idx) => {
      dummy.position.set(b.x, 1.55, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.updateMatrix();
      frames.setMatrixAt(idx, dummy.matrix);
      glows.setMatrixAt(idx, dummy.matrix);
    });

    frames.instanceMatrix.needsUpdate = true;
    glows.instanceMatrix.needsUpdate = true;
    this.group.add(frames, glows);
  }

  private buildValleyTrees(rng: () => number): void {
    // Roadside Kathmandu boulevard trees (green foliage + iconic purple Jacaranda accents!)
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#3b2d22', roughness: 0.92 });
    const greenFoliageMat = new THREE.MeshStandardMaterial({ color: '#24472c', roughness: 0.84 });
    const jacarandaMat = new THREE.MeshStandardMaterial({ color: '#6b4ba8', roughness: 0.82 });

    const greenCount = 160;
    const jacCount = 45;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.30, 3.0, 6);
    const crownGeo = new THREE.DodecahedronGeometry(2.3, 1);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, greenCount + jacCount);
    const greenCrowns = new THREE.InstancedMesh(crownGeo, greenFoliageMat, greenCount);
    const jacCrowns = new THREE.InstancedMesh(crownGeo, jacarandaMat, jacCount);

    const dummy = new THREE.Object3D();
    let trunkIdx = 0;

    const placeTree = (crownInst: THREE.InstancedMesh, ci: number) => {
      const s = this.track.getSampleAtT(rng());
      const side = rng() > 0.5 ? 1 : -1;
      const dist = this.track.wallHalfWidth + 3.2 + rng() * 3.5;
      const px = s.position.x + s.right.x * dist * side;
      const pz = s.position.z + s.right.z * dist * side;
      const scale = 0.72 + rng() * 0.65;

      dummy.position.set(px, 1.5 * scale, pz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(trunkIdx++, dummy.matrix);

      dummy.position.set(px, 4.1 * scale, pz);
      dummy.scale.set(scale * 1.05, scale * 0.88, scale * 1.05);
      dummy.updateMatrix();
      crownInst.setMatrixAt(ci, dummy.matrix);
    };

    for (let i = 0; i < greenCount; i++) placeTree(greenCrowns, i);
    for (let i = 0; i < jacCount; i++) placeTree(jacCrowns, i);

    trunks.instanceMatrix.needsUpdate = true;
    greenCrowns.instanceMatrix.needsUpdate = true;
    jacCrowns.instanceMatrix.needsUpdate = true;
    this.group.add(trunks, greenCrowns, jacCrowns);
  }

  applyBiomeAndSettings(biome: BiomePreset, settings: GraphicsSettings): void {
    this.terrainMaterial.displacementScale = settings.displacementEnabled
      ? settings.displacementScale * 10.0
      : 0.0;
    this.kerbMaterial.displacementScale = settings.displacementEnabled
      ? settings.displacementScale * 0.28
      : 0.0;

    this.terrainMaterial.aoMapIntensity = settings.aoEnabled ? settings.aoIntensity : 0.0;
    this.kerbMaterial.aoMapIntensity = settings.aoEnabled ? settings.aoIntensity * 0.95 : 0.0;

    this.terrainMaterial.roughnessMap = settings.roughnessMapEnabled
      ? this.textures.terrainRoughnessMap
      : null;
    this.terrainMaterial.roughness = settings.roughnessMapEnabled ? 1.0 : 0.82;
    this.terrainMaterial.needsUpdate = true;

    // Live-sync all 10 pillars onto Kathmandu buildings & sidewalks!
    this.archLibrary.applyPillarSettings(
      settings.displacementEnabled,
      settings.displacementScale,
      settings.clearCoatEnabled,
      settings.clearCoatIntensity,
      settings.aoEnabled,
      settings.aoIntensity,
      settings.roughnessMapEnabled,
    );

    this.volumetricConesGroup.visible = settings.volumetricFogEnabled;

    this.lampGlowMat.emissive.set(biome.streetLightColor);
    this.lampGlowMat.emissiveIntensity = 1.4 + biome.streetLightIntensity * 0.6;

    this.neonPrimaryMat.color.set(biome.neonPrimary);
    this.neonPrimaryMat.emissive.set(biome.neonPrimary);
    this.neonPrimaryMat.emissiveIntensity = biome.id === 'tokyo-night' ? 2.2 : 1.7;

    this.neonSecondaryMat.color.set(biome.neonSecondary);
    this.neonSecondaryMat.emissive.set(biome.neonSecondary);
    this.neonSecondaryMat.emissiveIntensity = biome.id === 'tokyo-night' ? 2.1 : 1.65;

    if (biome.id === 'tokyo-night') {
      this.terrainMaterial.color.set('#3d4959');
      this.valleyFloorMat.color.set('#141821');
      this.mountainMat.color.set('#111827');
      this.snowCapMat.color.set('#7a8ea8');
    } else if (biome.id === 'alpine-mist') {
      this.terrainMaterial.color.set('#809188');
      this.valleyFloorMat.color.set('#2c333b');
      this.mountainMat.color.set('#4c5c6e');
      this.snowCapMat.color.set('#ced8e3');
    } else {
      this.terrainMaterial.color.set('#7d8572');
      this.valleyFloorMat.color.set('#24272d');
      this.mountainMat.color.set('#2d3145');
      this.snowCapMat.color.set('#e0d8d4');
    }
  }

  dispose(): void {
    this.archLibrary.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          for (const m of obj.material) m.dispose();
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}
