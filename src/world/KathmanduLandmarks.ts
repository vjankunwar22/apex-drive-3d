import * as THREE from 'three';
import type { ChowkInfo, TrackSpline } from '../core/TrackSpline';
import type { KathmanduArchitectureLibrary } from '../graphics/BuildingTextures';

/**
 * Builds:
 * 1) All 18 REAL Kathmandu Ring Road landmarks positioned on their TRUE geographical GPS side
 *    and oriented via lookAt() so every front facade & unmirrored signboard faces Ring Road!
 * 2) 8 genuinely distinct sculpted 3D landmark architectures (curved KL Tower, ribbed barrel-vault
 *    Gongabu Bus Park + Sajha buses, Bhat-Bhateni blue-louver superstore, H-wing hospitals w/ helipads,
 *    TIA Airport stepped brick terminal + octagonal ATC tower + commercial jetliner, Swayambhunath Stupa
 *    with painted Buddha Eyes, Newari tiered pagoda gates at Pashupatinath & TU, Kalanki Underpass &
 *    Gwarko Flyover).
 * 3) Real branching cross-road asphalt junctions at every Chowk (Thankot Hwy, Boudha Rd, Araniko Hwy, etc.).
 * 4) 6 distinct multi-part Kathmandu urban building archetypes aligned neatly in city blocks along Ring Road
 *    (balconies, colored storefront awnings, pitched Nepali roofs, stepped towers, petrol pumps, Sintex tanks).
 */
export function buildKathmanduCityAndLandmarks(
  track: TrackSpline,
  arch: KathmanduArchitectureLibrary,
  contactShadowMap: THREE.CanvasTexture,
  rng: () => number,
): THREE.Group {
  const cityGroup = new THREE.Group();

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#202630',
    metalness: 0.72,
    roughness: 0.42,
  });
  const whiteStuccoMat = new THREE.MeshStandardMaterial({
    color: '#ece8df',
    roughness: 0.76,
    metalness: 0.04,
  });
  const terracottaRoofMat = new THREE.MeshStandardMaterial({
    color: '#913422',
    roughness: 0.72,
    metalness: 0.08,
  });
  const blueTinRoofMat = new THREE.MeshStandardMaterial({
    color: '#28568a',
    roughness: 0.52,
    metalness: 0.42,
  });
  const sintexTankMat = new THREE.MeshStandardMaterial({
    color: '#15181d',
    roughness: 0.55,
    metalness: 0.2,
  });
  const greenParkMat = new THREE.MeshStandardMaterial({
    color: '#285936',
    roughness: 0.88,
  });
  const medicalRedMat = new THREE.MeshStandardMaterial({
    color: '#e62229',
    emissive: '#ff1f28',
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });
  const awningColors = ['#b8322a', '#1d5b9e', '#1a7a4c', '#c97a1c', '#6e2e7a'];
  const awningMats = awningColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, metalness: 0.1 }),
  );
  const branchAsphaltMat = new THREE.MeshStandardMaterial({
    color: '#23272f',
    roughness: 0.62,
    metalness: 0.05,
  });
  const busGreenMat = new THREE.MeshStandardMaterial({ color: '#1f8a4c', roughness: 0.35, metalness: 0.2 });
  const busBlueMat = new THREE.MeshStandardMaterial({ color: '#1e5aa8', roughness: 0.35, metalness: 0.2 });

  /**
   * Places a landmark on its TRUE geographical side of Ring Road and uses lookAt()
   * so its front entrance and signboard (+Z) ALWAYS face directly toward the highway!
   */
  const placeFacingRoad = (
    obj: THREE.Object3D,
    t: number,
    side: -1 | 1,
    lateralDistance: number,
  ) => {
    const s = track.getSampleAtT(t);
    obj.position.set(
      s.position.x + s.right.x * side * lateralDistance,
      0,
      s.position.z + s.right.z * side * lateralDistance,
    );
    // +Z of obj points straight at the Ring Road centerline!
    obj.lookAt(s.position.x, 0, s.position.z);
    cityGroup.add(obj);
  };

  // =========================================================================
  // 1. ALL 18 UNIQUE REAL KATHMANDU LANDMARKS ON THEIR TRUE GPS SIDES
  // =========================================================================
  for (const chowk of track.chowks) {
    const landmark = createUniqueKathmanduLandmark(
      chowk,
      track,
      arch,
      darkSteelMat,
      whiteStuccoMat,
      terracottaRoofMat,
      greenParkMat,
      medicalRedMat,
      busGreenMat,
      busBlueMat,
    );

    if (chowk.landmarkType === 'underpass' || chowk.landmarkType === 'overpass') {
      const s = track.getSampleAtT(chowk.t);
      landmark.position.copy(s.position);
      landmark.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
      cityGroup.add(landmark);
    } else if (chowk.landmarkType === 'stupa') {
      // Positioned cleanly behind guardrail with terraced plateau hill facing Ring Road
      placeFacingRoad(landmark, chowk.t, chowk.trueSide, 62);
    } else if (chowk.landmarkType === 'airport') {
      placeFacingRoad(landmark, chowk.t, chowk.trueSide, 42);
    } else if (chowk.landmarkType === 'buspark') {
      // BG Mall on inside (+1), Gongabu New Bus Park directly opposite on outside (-1)!
      placeFacingRoad(landmark, chowk.t, chowk.trueSide, 30);
      const busPark = createGongabuBusParkTerminal(arch, darkSteelMat, busGreenMat, busBlueMat);
      placeFacingRoad(busPark, chowk.t, (-chowk.trueSide) as -1 | 1, 32);
    } else if (chowk.landmarkType === 'satdobato') {
      // Salesberry on inside (+1), ANFA Sports Complex opposite on outside (-1)!
      placeFacingRoad(landmark, chowk.t, chowk.trueSide, 29);
      const anfa = createAnfaComplex(arch, greenParkMat, darkSteelMat);
      placeFacingRoad(anfa, chowk.t, (-chowk.trueSide) as -1 | 1, 34);
    } else {
      placeFacingRoad(landmark, chowk.t, chowk.trueSide, 30);
    }

    // Real branching cross-road asphalt apron at every major Chowk junction!
    if (chowk.branchRoadName) {
      const s = track.getSampleAtT(chowk.t);
      const branchSide = chowk.landmarkType === 'underpass' || chowk.landmarkType === 'overpass'
        ? -1
        : (-chowk.trueSide as -1 | 1);
      const branch = new THREE.Mesh(new THREE.PlaneGeometry(13, 62), branchAsphaltMat);
      branch.rotation.x = -Math.PI / 2;
      const roadYaw = Math.atan2(s.tangent.x, s.tangent.z);
      branch.rotation.z = -(roadYaw + Math.PI / 2);
      branch.position.set(
        s.position.x + s.right.x * branchSide * (track.halfRoadWidth + 30),
        -0.06,
        s.position.z + s.right.z * branchSide * (track.halfRoadWidth + 30),
      );
      cityGroup.add(branch);
    }
  }

  // =========================================================================
  // 2. UNMIRRORED NEPALI GREEN HIGHWAY OVERHEAD GANTRIES (BEAM ABOVE BOARD — ZERO CLIPPING!)
  // =========================================================================
  const span = track.wallHalfWidth * 2 + 1.8;
  const pillarGeo = new THREE.BoxGeometry(0.58, 10.8, 0.58);
  const crossGeo = new THREE.BoxGeometry(span, 0.55, 0.52);
  const hangerGeo = new THREE.BoxGeometry(0.18, 0.85, 0.22);

  for (let i = 0; i < track.chowks.length; i++) {
    const chowk = track.chowks[i];
    const next = track.chowks[(i + 1) % track.chowks.length];
    const offsetT =
      chowk.landmarkType === 'underpass' || chowk.landmarkType === 'overpass'
        ? ((chowk.t - 34 / track.totalLength) % 1 + 1) % 1
        : ((chowk.t - 12 / track.totalLength) % 1 + 1) % 1;
    const s = track.getSampleAtT(offsetT);

    const gantry = new THREE.Group();
    gantry.position.copy(s.position);
    gantry.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);

    const lp = new THREE.Mesh(pillarGeo, darkSteelMat);
    lp.position.set(-span / 2, 5.4, 0);
    const rp = new THREE.Mesh(pillarGeo, darkSteelMat);
    rp.position.set(span / 2, 5.4, 0);

    // Crossbeam sits cleanly ABOVE the signboard (y = 10.55) so NO pole ever cuts through the board!
    const beam = new THREE.Mesh(crossGeo, darkSteelMat);
    beam.position.set(0, 10.55, 0);

    // Two clean steel hanger brackets suspending the highway board below the crossbeam
    const hangerL = new THREE.Mesh(hangerGeo, darkSteelMat);
    hangerL.position.set(-4.8, 9.95, 0);
    const hangerR = new THREE.Mesh(hangerGeo, darkSteelMat);
    hangerR.position.set(4.8, 9.95, 0);

    const signBoard = arch.createHighwayGantrySign(
      chowk.name,
      next.name,
      chowk.branchRoadName ?? chowk.nepaliArea,
    );
    signBoard.position.set(0, 8.15, 0);

    gantry.add(lp, rp, beam, hangerL, hangerR, signBoard);
    cityGroup.add(gantry);
  }

  // =========================================================================
  // 3. AAKASHE PUL (PEDESTRIAN OVERHEAD SKYBRIDGES WITH STAIRCASES)
  // =========================================================================
  const skybridgeTs = [0.09, 0.28, 0.48, 0.69, 0.87];
  const deckGeo = new THREE.BoxGeometry(span + 2, 0.55, 3.2);
  const railGeo = new THREE.BoxGeometry(span + 2, 1.25, 0.14);
  const roofCoverGeo = new THREE.BoxGeometry(span + 2, 0.16, 3.6);

  for (const t of skybridgeTs) {
    const s = track.getSampleAtT(t);
    const bridge = new THREE.Group();
    bridge.position.copy(s.position);
    bridge.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);

    const lp = new THREE.Mesh(pillarGeo, arch.concreteBridge);
    lp.position.set(-span / 2, 4.2, 0);
    const rp = new THREE.Mesh(pillarGeo, arch.concreteBridge);
    rp.position.set(span / 2, 4.2, 0);
    const deck = new THREE.Mesh(deckGeo, arch.concreteBridge);
    deck.position.set(0, 6.9, 0);
    const rFront = new THREE.Mesh(railGeo, darkSteelMat);
    rFront.position.set(0, 7.6, 1.55);
    const rBack = new THREE.Mesh(railGeo, darkSteelMat);
    rBack.position.set(0, 7.6, -1.55);
    const canopy = new THREE.Mesh(roofCoverGeo, blueTinRoofMat);
    canopy.position.set(0, 9.6, 0);

    bridge.add(lp, rp, deck, rFront, rBack, canopy);
    cityGroup.add(bridge);
  }

  // =========================================================================
  // 4. 6 DISTINCT ARCHITECTURAL KATHMANDU ROADSIDE BUILDING TYPES (CITY BLOCKS!)
  // =========================================================================
  // Aligned neatly in structured urban blocks parallel to Ring Road — NEVER plain identical cubes!
  const facadePool = [
    arch.ktmCommercialWarm,
    arch.ktmCommercialCream,
    arch.ktmCommercialMint,
    arch.ktmCommercialGrey,
    arch.newariBrick,
    arch.glassTower,
  ];

  // Shared reusable geometries: subdivided facadeBoxGeo lets Pillar 1 Displacement Map
  // physically sculpt recessed windows, protruding cornices, and masonry relief!
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const facadeBoxGeo = new THREE.BoxGeometry(1, 1, 1, 8, 8, 8);
  const pitchedRoofGeo = new THREE.ConeGeometry(0.76, 1, 4);
  pitchedRoofGeo.rotateY(Math.PI / 4);
  const tankGeo = new THREE.CylinderGeometry(0.68, 0.68, 1.45, 10);
  const groundAoMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const groundAoGeo = new THREE.PlaneGeometry(1, 1);
  groundAoGeo.rotateX(-Math.PI / 2);

  // Helper: anchors EVERY building solidly into the sidewalk with a dark stone foundation plinth
  // + soft grounded AO shadow + rooftop parapet coping so ZERO building ever looks like a floating cube!
  const addGroundedFoundationAndParapet = (
    parent: THREE.Group,
    w: number,
    d: number,
    roofY: number,
    addParapet = true,
  ) => {
    // Stone foundation plinth sunk down to y = -0.35 into the sidewalk!
    const plinth = new THREE.Mesh(boxGeo, arch.plinthStoneMat);
    plinth.scale.set(w + 0.75, 1.15, d + 0.75);
    plinth.position.y = 0.22;
    plinth.receiveShadow = true;
    parent.add(plinth);

    // Soft ambient occlusion ground contact skirt right on top of the sidewalk
    const aoSkirt = new THREE.Mesh(groundAoGeo, groundAoMat);
    aoSkirt.scale.set(w + 4.8, 1, d + 4.8);
    aoSkirt.position.y = 0.14;
    parent.add(aoSkirt);

    if (addParapet) {
      // Crisp 3D rooftop parapet wall rim (gives realistic architectural roof silhouette!)
      const rimH = 0.85;
      const thick = 0.42;
      const pFront = new THREE.Mesh(boxGeo, arch.concreteBridge);
      pFront.scale.set(w + 0.3, rimH, thick);
      pFront.position.set(0, roofY + rimH * 0.5, d * 0.5 - thick * 0.5);
      const pBack = pFront.clone();
      pBack.position.z = -d * 0.5 + thick * 0.5;
      const pLeft = new THREE.Mesh(boxGeo, arch.concreteBridge);
      pLeft.scale.set(thick, rimH, d);
      pLeft.position.set(-w * 0.5 + thick * 0.5, roofY + rimH * 0.5, 0);
      const pRight = pLeft.clone();
      pRight.position.x = w * 0.5 - thick * 0.5;
      parent.add(pFront, pBack, pLeft, pRight);
    }
  };

  const cityBlocks = 108;
  for (let i = 0; i < cityBlocks; i++) {
    const t = i / cityBlocks;
    const s = track.getSampleAtT(t);

    for (const side of [-1, 1] as const) {
      // Keep generous clear plazas around every real named landmark & cross-road junction
      let nearChowk = false;
      for (const c of track.chowks) {
        let dt = Math.abs(t - c.t);
        if (dt > 0.5) dt = 1 - dt;
        const clearance =
          c.landmarkType === 'airport' || c.landmarkType === 'stupa' || c.landmarkType === 'underpass'
            ? 0.024
            : 0.015;
        if (dt < clearance) {
          nearChowk = true;
          break;
        }
      }
      if (nearChowk) continue;

      const buildingType = Math.floor(rng() * 6);
      const bWidth = 11 + rng() * 8;
      const bDepth = 10 + rng() * 6;
      const lateral = track.wallHalfWidth + 10.5 + bDepth * 0.5;
      const px = s.position.x + s.right.x * side * lateral;
      const pz = s.position.z + s.right.z * side * lateral;

      const bGroup = new THREE.Group();
      bGroup.position.set(px, 0, pz);
      bGroup.lookAt(s.position.x, 0, s.position.z);

      const mat = facadePool[Math.floor(rng() * facadePool.length)];
      const awningMat = awningMats[Math.floor(rng() * awningMats.length)];

      if (buildingType === 0) {
        // TYPE 1: Classic 4-story Kathmandu Shophouse w/ displaced facade, 3D balconies, railings & awning
        const h = 13 + rng() * 3.5;
        const body = new THREE.Mesh(facadeBoxGeo, mat);
        body.scale.set(bWidth, h, bDepth);
        body.position.y = h * 0.5;
        body.castShadow = true;
        body.receiveShadow = true;
        bGroup.add(body);
        addGroundedFoundationAndParapet(bGroup, bWidth, bDepth, h, true);

        // Protruding 3D concrete balcony ledges + dark steel railing bars on front (+Z faces Ring Road!)
        for (let f = 1; f <= 3; f++) {
          const by = f * 3.4;
          const balc = new THREE.Mesh(boxGeo, arch.concreteBridge);
          balc.scale.set(bWidth + 0.4, 0.34, 1.45);
          balc.position.set(0, by, bDepth * 0.5 + 0.62);
          bGroup.add(balc);

          const railTop = new THREE.Mesh(boxGeo, darkSteelMat);
          railTop.scale.set(bWidth + 0.35, 0.08, 0.08);
          railTop.position.set(0, by + 0.95, bDepth * 0.5 + 1.28);
          bGroup.add(railTop);
        }
        // Colored ground-floor shopfront awning
        const awning = new THREE.Mesh(boxGeo, awningMat);
        awning.scale.set(bWidth - 0.4, 0.24, 1.9);
        awning.position.set(0, 3.35, bDepth * 0.5 + 0.95);
        awning.rotation.x = 0.26;
        bGroup.add(awning);

        // Rooftop AC unit + iconic black Sintex water tank
        const tank = new THREE.Mesh(tankGeo, sintexTankMat);
        tank.position.set(bWidth * 0.22, h + 0.72, -bDepth * 0.15);
        bGroup.add(tank);
      } else if (buildingType === 1) {
        // TYPE 2: Stepped Modern Commercial Complex (wide 2-story retail podium + recessed clearcoat glass tower)
        const podH = 7.2;
        const towH = 14 + rng() * 8;
        const podium = new THREE.Mesh(facadeBoxGeo, arch.ktmCommercialGrey);
        podium.scale.set(bWidth + 1.4, podH, bDepth + 1.2);
        podium.position.y = podH * 0.5;
        podium.castShadow = true;
        podium.receiveShadow = true;

        const tower = new THREE.Mesh(facadeBoxGeo, arch.glassTower);
        tower.scale.set(bWidth * 0.78, towH, bDepth * 0.76);
        tower.position.set(0, podH + towH * 0.5, -0.8);
        tower.castShadow = true;
        tower.receiveShadow = true;

        const canopy = new THREE.Mesh(boxGeo, darkSteelMat);
        canopy.scale.set(bWidth * 0.55, 0.35, 2.5);
        canopy.position.set(0, 4.1, bDepth * 0.5 + 1.7);

        bGroup.add(podium, tower, canopy);
        addGroundedFoundationAndParapet(bGroup, bWidth + 1.4, bDepth + 1.2, podH + towH, false);
      } else if (buildingType === 2) {
        // TYPE 3: Traditional Sloped-Roof Nepali Brick / Stucco House (displaced brick + pitched roof!)
        const h = 9.5 + rng() * 3.0;
        const body = new THREE.Mesh(facadeBoxGeo, rng() > 0.45 ? arch.newariBrick : arch.ktmCommercialCream);
        body.scale.set(bWidth * 0.9, h, bDepth * 0.9);
        body.position.y = h * 0.5;
        body.castShadow = true;
        body.receiveShadow = true;

        const roof = new THREE.Mesh(
          pitchedRoofGeo,
          rng() > 0.4 ? terracottaRoofMat : blueTinRoofMat,
        );
        roof.scale.set(bWidth * 1.06, 3.8, bDepth * 1.06);
        roof.position.y = h + 1.85;
        roof.castShadow = true;

        bGroup.add(body, roof);
        addGroundedFoundationAndParapet(bGroup, bWidth * 0.9, bDepth * 0.9, h, false);
      } else if (buildingType === 3) {
        // TYPE 4: Modern Glass Corner Bank / Showroom (clearcoat glass + 3D architectural fins)
        const h = 17 + rng() * 7;
        const body = new THREE.Mesh(facadeBoxGeo, rng() > 0.5 ? arch.glassTower : arch.bhatbhateniBlue);
        body.scale.set(bWidth, h, bDepth);
        body.position.y = h * 0.5;
        body.castShadow = true;
        body.receiveShadow = true;
        bGroup.add(body);
        addGroundedFoundationAndParapet(bGroup, bWidth, bDepth, h, true);

        for (let fi = -2; fi <= 2; fi++) {
          const fin = new THREE.Mesh(boxGeo, whiteStuccoMat);
          fin.scale.set(0.35, h, 0.72);
          fin.position.set((fi / 2.4) * (bWidth * 0.46), h * 0.5, bDepth * 0.5 + 0.25);
          bGroup.add(fin);
        }
        const crown = new THREE.Mesh(boxGeo, awningMat);
        crown.scale.set(bWidth + 0.5, 1.1, bDepth + 0.5);
        crown.position.y = h + 0.55;
        bGroup.add(crown);
      } else if (buildingType === 4) {
        // TYPE 5: L-Shaped Kathmandu Apartment Block with Rooftop Stair Turret & Water Tanks
        const h = 14 + rng() * 5;
        const mainWing = new THREE.Mesh(facadeBoxGeo, mat);
        mainWing.scale.set(bWidth, h, bDepth * 0.65);
        mainWing.position.set(0, h * 0.5, -bDepth * 0.16);
        mainWing.castShadow = true;
        mainWing.receiveShadow = true;

        const sideWing = new THREE.Mesh(facadeBoxGeo, mat);
        sideWing.scale.set(bWidth * 0.42, h * 0.78, bDepth * 0.48);
        sideWing.position.set(-bWidth * 0.28, h * 0.39, bDepth * 0.26);
        sideWing.castShadow = true;

        const stairTurret = new THREE.Mesh(boxGeo, whiteStuccoMat);
        stairTurret.scale.set(3.4, 2.8, 3.4);
        stairTurret.position.set(bWidth * 0.24, h + 1.4, -bDepth * 0.16);

        const tank = new THREE.Mesh(tankGeo, sintexTankMat);
        tank.position.set(bWidth * 0.24, h + 3.5, -bDepth * 0.16);

        bGroup.add(mainWing, sideWing, stairTurret, tank);
        addGroundedFoundationAndParapet(bGroup, bWidth, bDepth * 0.9, h, false);
      } else {
        // TYPE 6: Illuminated Kathmandu Fuel Station / Roadside Auto Showroom Canopy
        const canopyH = 5.4;
        const roof = new THREE.Mesh(boxGeo, awningMat);
        roof.scale.set(bWidth + 2, 0.9, bDepth * 0.95);
        roof.position.y = canopyH;
        roof.castShadow = true;

        const trim = new THREE.Mesh(boxGeo, whiteStuccoMat);
        trim.scale.set(bWidth + 2.2, 0.28, bDepth * 0.98);
        trim.position.y = canopyH - 0.52;

        for (const cx of [-bWidth * 0.36, bWidth * 0.36]) {
          for (const cz of [-bDepth * 0.26, bDepth * 0.26]) {
            const col = new THREE.Mesh(boxGeo, whiteStuccoMat);
            col.scale.set(0.55, canopyH, 0.55);
            col.position.set(cx, canopyH * 0.5, cz);
            bGroup.add(col);
          }
        }
        const office = new THREE.Mesh(facadeBoxGeo, arch.ktmCommercialCream);
        office.scale.set(bWidth * 0.8, 4.4, 4.5);
        office.position.set(0, 2.2, -bDepth * 0.45);
        bGroup.add(roof, trim, office);
        addGroundedFoundationAndParapet(bGroup, bWidth + 1.5, bDepth, 0, false);
      }

      cityGroup.add(bGroup);
    }
  }

  return cityGroup;
}

/**
 * Separate Gongabu New Bus Park Terminal (curved steel barrel-vault roof + parked Sajha buses)
 * placed directly across Ring Road from BG Mall!
 */
function createGongabuBusParkTerminal(
  arch: KathmanduArchitectureLibrary,
  steelMat: THREE.MeshStandardMaterial,
  busGreenMat: THREE.MeshStandardMaterial,
  busBlueMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();

  // Iconic curved ribbed barrel-vault bus terminal roof
  const vault = new THREE.Mesh(
    new THREE.CylinderGeometry(8.5, 8.5, 34, 16, 1, true, 0, Math.PI),
    steelMat,
  );
  vault.rotation.z = Math.PI / 2;
  vault.position.set(0, 6.2, -2);
  g.add(vault);

  const terminalBuilding = new THREE.Mesh(new THREE.BoxGeometry(36, 9, 10), arch.ktmCommercialGrey);
  terminalBuilding.position.set(0, 4.5, -12);
  g.add(terminalBuilding);

  // Parked Sajha Green & Micro Blue buses in bays
  const busGeo = new THREE.BoxGeometry(2.6, 3.1, 8.6);
  for (let i = -2; i <= 2; i++) {
    const bus = new THREE.Mesh(busGeo, i % 2 === 0 ? busGreenMat : busBlueMat);
    bus.position.set(i * 5.8, 1.65, 1.5);
    bus.castShadow = true;
    g.add(bus);
  }

  const sign = arch.createSignboard(
    'GONGABU NEW BUS PARK',
    'LHOTSE MALL & CENTRAL BUS TERMINAL',
    '#0e3d28',
    '#ffe05c',
    22,
    3.6,
  );
  sign.position.set(0, 12.2, 6.5);
  g.add(sign);
  return g;
}

/**
 * ANFA Sports Complex & Football Stadium Lights beside Satdobato Chowk
 */
function createAnfaComplex(
  arch: KathmanduArchitectureLibrary,
  greenParkMat: THREE.MeshStandardMaterial,
  steelMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const pitch = new THREE.Mesh(new THREE.BoxGeometry(34, 0.4, 22), greenParkMat);
  pitch.position.set(0, 0.2, -4);
  const grandstand = new THREE.Mesh(new THREE.BoxGeometry(32, 8.5, 7), arch.concreteBridge);
  grandstand.position.set(0, 4.25, -16);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(34, 0.6, 10), steelMat);
  roof.position.set(0, 9.8, -14.5);
  roof.rotation.x = 0.14;

  const sign = arch.createSignboard(
    'ANFA SPORTS COMPLEX',
    'SATDOBATO · LALITPUR',
    '#0c3824',
    '#4be39a',
    18,
    3.2,
  );
  sign.position.set(0, 12.2, -9.2);
  g.add(pitch, grandstand, roof, sign);
  return g;
}

/**
 * Builds each of the 18 real Kathmandu Ring Road landmarks with bespoke,
 * instantly distinguishable 3D silhouettes (front entrance + signboard at +Z).
 */
function createUniqueKathmanduLandmark(
  chowk: ChowkInfo,
  track: TrackSpline,
  arch: KathmanduArchitectureLibrary,
  steelMat: THREE.MeshStandardMaterial,
  whiteStuccoMat: THREE.MeshStandardMaterial,
  terracottaRoofMat: THREE.MeshStandardMaterial,
  greenParkMat: THREE.MeshStandardMaterial,
  medicalRedMat: THREE.MeshStandardMaterial,
  _busGreenMat: THREE.MeshStandardMaterial,
  _busBlueMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();

  if (chowk.landmarkType === 'underpass') {
    // 1. KALANKI UNDERPASS — Nepal's first multi-lane underpass portal + Bhat-Bhateni Kalanki
    const span = track.wallHalfWidth * 2 + 4;
    const deckLen = 38;
    const wallH = 7.4;

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(2.4, wallH, deckLen), arch.concreteBridge);
    leftWall.position.set(-span / 2, wallH / 2, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(2.4, wallH, deckLen), arch.concreteBridge);
    rightWall.position.set(span / 2, wallH / 2, 0);
    const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(span + 5, 1.8, deckLen), arch.concreteBridge);
    roofDeck.position.set(0, wallH + 0.7, 0);
    roofDeck.castShadow = true;

    const railF = new THREE.Mesh(new THREE.BoxGeometry(span + 5, 1.15, 0.35), steelMat);
    railF.position.set(0, wallH + 2.0, deckLen / 2 - 0.3);
    const railB = railF.clone();
    railB.position.z = -deckLen / 2 + 0.3;

    const stripMat = new THREE.MeshStandardMaterial({
      color: '#fff4d6',
      emissive: '#ffd28a',
      emissiveIntensity: 1.55,
    });
    for (let z = -12; z <= 12; z += 8) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(span - 6, 0.16, 0.45), stripMat);
      strip.position.set(0, wallH - 0.2, z);
      g.add(strip);
    }

    // Properly unmirrored double-sided portal signs on BOTH ends of Kalanki Underpass
    const portalSignNear = arch.createSignboard(
      'KALANKI UNDERPASS',
      'NEPAL FIRST UNDERPASS · CHAKRAPATH',
      '#0d3b27',
      '#ffcb47',
      16.5,
      3.2,
      true,
    );
    portalSignNear.position.set(0, wallH + 3.6, -deckLen / 2);

    const portalSignFar = arch.createSignboard(
      'KALANKI UNDERPASS',
      'THANKOT · PRITHVI HIGHWAY EXIT',
      '#0d3b27',
      '#ffcb47',
      16.5,
      3.2,
      true,
    );
    portalSignFar.position.set(0, wallH + 3.6, deckLen / 2);

    // Adjacent Bhat-Bhateni Kalanki (East / inside side = +X in local gantry space)
    const bbKalanki = new THREE.Mesh(new THREE.BoxGeometry(18, 22, 26), arch.bhatbhateniBlue);
    bbKalanki.position.set(span / 2 + 15, 11, 0);
    bbKalanki.castShadow = true;
    const bbSign = arch.createSignboard('BHAT-BHATENI · KALANKI', 'KALANKI CHOWK', '#0e2d6e', '#ffd147', 16, 2.9, true);
    bbSign.position.set(span / 2 + 5.8, 20.5, 0);
    bbSign.rotation.y = -Math.PI / 2;

    g.add(leftWall, rightWall, roofDeck, railF, railB, portalSignNear, portalSignFar, bbKalanki, bbSign);
    return g;
  }

  if (chowk.landmarkType === 'overpass') {
    // 2. GWARKO OVERPASS / FLYOVER (tapered V-piers + elevated concrete flyover + B&B Hospital)
    const span = track.wallHalfWidth * 2 + 24;
    const flyDeck = new THREE.Mesh(new THREE.BoxGeometry(span + 18, 1.5, 14.0), arch.concreteBridge);
    flyDeck.position.set(0, 8.4, 0);
    flyDeck.castShadow = true;

    for (const px of [-track.wallHalfWidth - 3.2, track.wallHalfWidth + 3.2]) {
      for (const pz of [-4.4, 4.4]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.85, 8.4, 10), arch.concreteBridge);
        pier.position.set(px, 4.2, pz);
        pier.castShadow = true;
        g.add(pier);
      }
    }

    const railF = new THREE.Mesh(new THREE.BoxGeometry(span + 18, 1.05, 0.3), steelMat);
    railF.position.set(0, 9.6, 6.8);
    const railB = railF.clone();
    railB.position.z = -6.8;

    const signNear = arch.createSignboard(
      'GWARKO OVERPASS · FLYOVER',
      'LALITPUR RING ROAD · PATAN / IMADOL',
      '#133554',
      '#ff9e3b',
      17,
      3.2,
      true,
    );
    signNear.position.set(0, 11.6, -6.9);
    const signFar = signNear.clone();
    signFar.position.z = 6.9;

    // B&B Hospital (South/Outside of Gwarko = -X in clockwise gantry coords)
    const bbHosp = new THREE.Mesh(new THREE.BoxGeometry(20, 22, 28), arch.hospitalModern);
    bbHosp.position.set(-track.wallHalfWidth - 18, 11, 14);
    bbHosp.castShadow = true;
    const bbSign = arch.createSignboard('B&B HOSPITAL', 'GWARKO · LALITPUR', '#0f2847', '#ff4752', 15, 2.8, true);
    bbSign.position.set(-track.wallHalfWidth - 7.6, 20.5, 14);
    bbSign.rotation.y = Math.PI / 2;

    g.add(flyDeck, railF, railB, signNear, signFar, bbHosp, bbSign);
    return g;
  }

  if (chowk.landmarkType === 'stupa') {
    // 3. SWAYAMBHUNATH STUPA (Grounded flat-top green hilltop plateau + stone stairs + white dome
    //    + golden Buddha Eyes Harmika + 13-tier stepped spire + twin Pratappur/Anantapur Shikara towers
    //    + colorful Tibetan prayer flags!)
    const hillH = 18.0;
    // Flat-topped frustum hill so the entire Stupa courtyard sits 100% solidly grounded (NO floating cone!)
    const hillBase = new THREE.Mesh(new THREE.CylinderGeometry(24, 42, hillH, 24), greenParkMat);
    hillBase.position.set(0, hillH * 0.5, -2);
    hillBase.receiveShadow = true;
    g.add(hillBase);

    // Stone courtyard terrace rim on top of the plateau
    const terrace = new THREE.Mesh(new THREE.CylinderGeometry(23.2, 24.4, 1.4, 24), arch.concreteBridge);
    terrace.position.set(0, hillH + 0.5, -2);
    g.add(terrace);

    // Properly sloped stone stairway climbing UP from the road side (+Z) to the hilltop courtyard!
    const stairRun = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.1, 27), arch.concreteBridge);
    stairRun.position.set(0, hillH * 0.5, 29);
    stairRun.rotation.x = -Math.atan2(hillH, 19); // Slopes UP as Z goes from +38 toward +18!
    g.add(stairRun);

    // Stairway stone side balustrades
    for (const bx of [-3.0, 3.0]) {
      const bal = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.6, 27), whiteStuccoMat);
      bal.position.set(bx, hillH * 0.5 + 0.7, 29);
      bal.rotation.x = -Math.atan2(hillH, 19);
      g.add(bal);
    }

    const baseY = hillH + 1.2;
    // Stepped circular whitewashed plinth
    const plinthLow = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 13.4, 1.4, 32), whiteStuccoMat);
    plinthLow.position.set(0, baseY + 0.7, -2);
    const plinthTop = new THREE.Mesh(new THREE.CylinderGeometry(10.8, 11.6, 1.1, 32), whiteStuccoMat);
    plinthTop.position.set(0, baseY + 1.9, -2);

    // Iconic whitewashed hemispherical Garbha dome
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(9.8, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.54),
      whiteStuccoMat,
    );
    dome.position.set(0, baseY + 2.2, -2);
    dome.castShadow = true;

    // Golden Harmika cube with authentic painted Buddha Eyes on all 4 sides
    const harmika = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.6, 4.6), arch.buddhaEyesMat);
    harmika.position.set(0, baseY + 12.6, -2);

    // 13-stepped golden Chhatravali spire rings tapering upward (authentic silhouette!)
    for (let step = 0; step < 13; step++) {
      const r = 2.45 - step * 0.145;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, 0.62, 20), arch.goldRoof);
      ring.position.set(0, baseY + 14.8 + step * 0.66, -2);
      g.add(ring);
    }

    // Crowning golden canopy umbrella & Gajur pinnacle
    const umbrella = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.85, 0.36, 20), arch.goldRoof);
    umbrella.position.set(0, baseY + 23.8, -2);
    const gajur = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.2, 12), arch.goldRoof);
    gajur.position.set(0, baseY + 25.0, -2);

    // Twin iconic white Pratappur & Anantapur Shikara Towers flanking the Stupa!
    for (const tx of [-15.2, 15.2]) {
      const towerBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 6.2, 4.2), whiteStuccoMat);
      towerBase.position.set(tx, baseY + 3.1, 4.5);
      const towerSpire = new THREE.Mesh(new THREE.ConeGeometry(2.8, 9.2, 4), whiteStuccoMat);
      towerSpire.rotation.y = Math.PI / 4;
      towerSpire.position.set(tx, baseY + 10.6, 4.5);
      const towerTip = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), arch.goldRoof);
      towerTip.position.set(tx, baseY + 15.4, 4.5);
      g.add(towerBase, towerSpire, towerTip);
    }

    // Colorful Tibetan prayer flag strands draping from the golden spire to the courtyard rim!
    const flagColors = ['#2563eb', '#f8fafc', '#dc2626', '#16a34a', '#eab308'];
    const flagMats = flagColors.map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, side: THREE.DoubleSide }),
    );
    const flagGeo = new THREE.PlaneGeometry(0.85, 0.65);
    for (let ray = 0; ray < 8; ray++) {
      const ang = (ray / 8) * Math.PI * 2;
      for (let f = 1; f <= 6; f++) {
        const frac = f / 7;
        const fx = Math.cos(ang) * (2.2 + frac * 17.5);
        const fz = -2 + Math.sin(ang) * (2.2 + frac * 17.5);
        const fy = THREE.MathUtils.lerp(baseY + 21.5, baseY + 3.5, frac) - Math.sin(frac * Math.PI) * 2.2;
        const pennant = new THREE.Mesh(flagGeo, flagMats[(ray + f) % flagMats.length]);
        pennant.position.set(fx, fy, fz);
        pennant.rotation.y = -ang;
        g.add(pennant);
      }
    }

    // Heritage entrance gateway & signboard mounted cleanly ON TOP of the brick pillars (zero pole overlap!)
    const gateL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.6, 1.4), arch.newariBrick);
    gateL.position.set(-7.6, 2.8, 41);
    const gateR = gateL.clone();
    gateR.position.x = 7.6;
    const sign = arch.createSignboard(
      'SWAYAMBHUNATH STUPA',
      'UNESCO WORLD HERITAGE · MONKEY TEMPLE',
      '#4f1914',
      '#f5c747',
      17.5,
      3.2,
    );
    sign.position.set(0, 7.2, 41);

    g.add(plinthLow, plinthTop, dome, harmika, umbrella, gajur, gateL, gateR, sign);
    return g;
  }

  if (chowk.landmarkType === 'kl-tower') {
    // 4. KL TOWER & FCUBE CINEMA (CHABAHIL) — Iconic curved bronze-glass cylindrical corner tower!
    const podium = new THREE.Mesh(new THREE.BoxGeometry(30, 9.5, 20), arch.goldGlassTower);
    podium.position.set(0, 4.75, -2);
    podium.castShadow = true;

    // Iconic curved cylindrical glass drum facing Chabahil Chowk (+Z)!
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.2, 32, 24), arch.goldGlassTower);
    drum.position.set(-4, 16, 4.5);
    drum.castShadow = true;

    const wing = new THREE.Mesh(new THREE.BoxGeometry(18, 26, 14), arch.glassTower);
    wing.position.set(8, 13, -3);
    wing.castShadow = true;

    // Terraced roof crown & Fcube entrance canopy
    const crownRing = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 8.8, 1.3, 24), steelMat);
    crownRing.position.set(-4, 32.5, 4.5);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(18, 0.7, 5.5), steelMat);
    canopy.position.set(0, 4.8, 11.2);

    const sign = arch.createSignboard(
      'KL TOWER · FCUBE CINEMA',
      'CHABAHIL CHOWK · RING ROAD',
      '#1a140d',
      '#ffa43b',
      21,
      3.8,
    );
    sign.position.set(0, 35.6, 8.2);

    g.add(podium, drum, wing, crownRing, canopy, sign);
    return g;
  }

  if (chowk.landmarkType === 'airport') {
    // 5. TRIBHUVAN INTERNATIONAL AIRPORT (TIA) — Stepped brick terminal + octagonal ATC Tower + Jetliner!
    const termLow = new THREE.Mesh(new THREE.BoxGeometry(48, 11.5, 18), arch.newariBrick);
    termLow.position.set(0, 5.75, 0);
    termLow.castShadow = true;

    const termMid = new THREE.Mesh(new THREE.BoxGeometry(34, 5.2, 13), arch.newariBrick);
    termMid.position.set(0, 14.0, -1);

    // Traditional sloped Nepalese terracotta overhang roof
    const overhang = new THREE.Mesh(new THREE.BoxGeometry(50, 1.0, 21), terracottaRoofMat);
    overhang.position.set(0, 11.8, 0.5);

    // Departures curved drop-off portico (+Z faces Ring Road)
    const portico = new THREE.Mesh(new THREE.BoxGeometry(24, 0.7, 7), whiteStuccoMat);
    portico.position.set(0, 4.6, 12.2);

    // Iconic Octagonal Flared ATC Control Tower
    const atcBase = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 4.2, 28, 8), whiteStuccoMat);
    atcBase.position.set(29, 14, -4);
    atcBase.castShadow = true;
    const atcDeck = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 3.3, 4.8, 8), arch.glassTower);
    atcDeck.position.set(29, 30.2, -4);
    const atcRoof = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 5.8, 0.9, 8), whiteStuccoMat);
    atcRoof.position.set(29, 33.0, -4);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 10), medicalRedMat);
    beacon.position.set(29, 35.0, -4);

    // Sculpted Commercial Jetliner parked on apron (fuselage, swept wings, twin engines, Nepal crimson/blue tail)
    const jet = new THREE.Group();
    jet.position.set(-22, 3.2, -20);
    jet.rotation.y = 0.55;
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.45, 24, 16), whiteStuccoMat);
    fuse.rotation.x = Math.PI / 2;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1.58, 12, 12), whiteStuccoMat);
    nose.scale.set(1, 1, 2.2);
    nose.position.z = 12;
    const wings = new THREE.Mesh(new THREE.BoxGeometry(26, 0.35, 3.6), whiteStuccoMat);
    wings.position.set(0, -0.35, 1.5);
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.4, 3.8), arch.bhatbhateniBlue);
    tailFin.position.set(0, 2.8, -10.2);
    const engineGeo = new THREE.CylinderGeometry(0.72, 0.72, 2.6, 12);
    engineGeo.rotateX(Math.PI / 2);
    for (const ex of [-5.2, 5.2]) {
      const eng = new THREE.Mesh(engineGeo, steelMat);
      eng.position.set(ex, -1.0, 2.4);
      jet.add(eng);
    }
    jet.add(fuse, nose, wings, tailFin);

    const sign = arch.createSignboard(
      "TRIBHUVAN INT'L AIRPORT (TIA)",
      'SINAMANGAL · KATHMANDU NEPAL',
      '#5c1b18',
      '#ffd15c',
      24,
      3.8,
    );
    sign.position.set(0, 18.8, 9.6);

    g.add(termLow, termMid, overhang, portico, atcBase, atcDeck, atcRoof, beacon, jet, sign);
    return g;
  }

  if (chowk.landmarkType === 'temple-gate' || chowk.landmarkType === 'tu-gate') {
    // 6. PASHUPATINATH TEMPLE GATE (Gaushala) or TRIBHUVAN UNIVERSITY GATE (Balkhu)
    const isTemple = chowk.landmarkType === 'temple-gate';
    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 10.5, 3.8), arch.newariBrick);
    leftPillar.position.set(-8.8, 5.25, 6);
    const rightPillar = leftPillar.clone();
    rightPillar.position.x = 8.8;

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(23, 3.0, 4.4), arch.newariBrick);
    lintel.position.set(0, 11.4, 6);

    const roof1 = new THREE.Mesh(
      new THREE.ConeGeometry(16.0, 4.2, 4),
      isTemple ? arch.goldRoof : terracottaRoofMat,
    );
    roof1.rotation.y = Math.PI / 4;
    roof1.scale.set(1.18, 1, 0.56);
    roof1.position.set(0, 14.6, 6);

    const roof2 = new THREE.Mesh(
      new THREE.ConeGeometry(10.8, 3.6, 4),
      isTemple ? arch.goldRoof : terracottaRoofMat,
    );
    roof2.rotation.y = Math.PI / 4;
    roof2.scale.set(1.18, 1, 0.56);
    roof2.position.set(0, 18.2, 6);

    const hall = new THREE.Mesh(new THREE.BoxGeometry(28, 14, 16), arch.newariBrick);
    hall.position.set(0, 7.0, -10);
    hall.castShadow = true;

    const sign = arch.createSignboard(
      isTemple ? 'PASHUPATINATH TEMPLE GATE' : 'TRIBHUVAN UNIVERSITY GATE',
      isTemple ? 'GAUSHALA · UNESCO HERITAGE' : 'BALKHU · KIRTIPUR CENTRAL CAMPUS',
      isTemple ? '#571612' : '#1b2c52',
      '#f8c848',
      19,
      3.4,
    );
    sign.position.set(0, 11.4, 8.5);

    g.add(leftPillar, rightPillar, lintel, roof1, roof2, hall, sign);
    return g;
  }

  if (chowk.landmarkType === 'bhatbhateni') {
    // 7. BHAT-BHATENI SUPERSTORE FLAGSHIP (curved corner + blue vertical louvers + huge glass atrium)
    const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(30, 21, 20), arch.bhatbhateniBlue);
    mainBlock.position.set(0, 10.5, -2);
    mainBlock.castShadow = true;

    // Signature curved glass entrance cylinder on front-left corner
    const curvedCorner = new THREE.Mesh(
      new THREE.CylinderGeometry(6.5, 6.5, 22, 18),
      arch.glassTower,
    );
    curvedCorner.position.set(-12, 11, 6.5);

    // Bold white parapet band & front entrance canopy
    const crown = new THREE.Mesh(new THREE.BoxGeometry(31.5, 2.2, 21.5), whiteStuccoMat);
    crown.position.set(0, 22.0, -2);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(18, 0.75, 5.5), steelMat);
    canopy.position.set(2, 4.6, 10.2);

    const sign = arch.createSignboard(
      chowk.id === 'maharajgunj' ? 'BHAT-BHATENI · MAHARAJGUNJ' : 'BHAT-BHATENI · KOTESHWOR',
      chowk.id === 'maharajgunj' ? 'NARAYAN GOPAL CHOWK · NEAR TUTH' : 'KOTESHWOR · ARANIKO HWY',
      '#0e2d6e',
      '#ffd147',
      22,
      3.8,
    );
    sign.position.set(0, 25.0, 9.2);
    g.add(mainBlock, curvedCorner, crown, canopy, sign);

    if (chowk.id === 'maharajgunj') {
      // TU Teaching Hospital (TUTH) H-Wing Medical Complex right beside Maharajgunj
      const tuth = createHospitalComplex(
        'TU TEACHING HOSPITAL (TUTH)',
        'MAHARAJGUNJ MEDICAL CAMPUS',
        arch,
        medicalRedMat,
        steelMat,
      );
      tuth.position.set(-34, 0, -4);
      g.add(tuth);
    }
    return g;
  }

  if (chowk.landmarkType === 'buspark') {
    // BG MALL (Gongabu) — Stepped glass mall (Bus Park terminal is placed right across the road!)
    const base = new THREE.Mesh(new THREE.BoxGeometry(30, 10, 20), arch.glassTower);
    base.position.set(0, 5, -2);
    base.castShadow = true;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(22, 18, 15), arch.glassTower);
    upper.position.set(0, 19, -3);
    upper.castShadow = true;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(14, 0.7, 5), steelMat);
    canopy.position.set(0, 4.5, 10);

    const sign = arch.createSignboard(
      'BG MALL · GONGABU',
      'SHOPPING & ENTERTAINMENT · RING RD',
      '#10192b',
      '#3ce6ff',
      20,
      3.6,
    );
    sign.position.set(0, 30.2, 5.2);
    g.add(base, upper, canopy, sign);
    return g;
  }

  if (chowk.landmarkType === 'hospital') {
    return createHospitalComplex(
      chowk.landmarkName,
      `${chowk.name} · 24/7 MEDICAL CENTER`,
      arch,
      medicalRedMat,
      steelMat,
    );
  }

  if (chowk.landmarkType === 'tinkune') {
    // 8. TINKUNE TRIANGULAR GREEN PARK + CORPORATE GLASS TOWER
    const parkBase = new THREE.Mesh(new THREE.CylinderGeometry(18, 19, 0.8, 3), greenParkMat);
    parkBase.position.set(-10, 0.4, 6);
    const monument = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 9.5, 6), whiteStuccoMat);
    monument.position.set(-10, 5.0, 6);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(22, 30, 16), arch.glassTower);
    tower.position.set(14, 15, -6);
    tower.castShadow = true;

    const sign = arch.createSignboard(
      'TINKUNE PARK & CHOWK',
      'NEW BANESHWOR · AIRPORT JUNCTION',
      '#102438',
      '#4be39a',
      20,
      3.5,
    );
    sign.position.set(14, 32.0, 2.5);
    g.add(parkBase, monument, tower, sign);
    return g;
  }

  if (chowk.landmarkType === 'satdobato') {
    // SALESBERRY DEPARTMENT STORE (curved atrium + modern white/red retail facade)
    const store = new THREE.Mesh(new THREE.BoxGeometry(28, 18, 18), arch.ktmCommercialCream);
    store.position.set(0, 9, -2);
    store.castShadow = true;
    const glassBay = new THREE.Mesh(new THREE.BoxGeometry(12, 16, 4), arch.glassTower);
    glassBay.position.set(0, 8.5, 7.2);
    const sign = arch.createSignboard(
      'SALESBERRY · SATDOBATO',
      'SATDOBATO CHOWK · LALITPUR',
      '#541219',
      '#ffaa3b',
      20,
      3.6,
    );
    sign.position.set(0, 20.4, 8.0);
    g.add(store, glassBay, sign);
    return g;
  }

  // PLAZA COMPLEX (Sitapaila, Balaju, Ekantakuna — twin-wing terraced commercial plaza)
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(14, 21, 16), arch.ktmCommercialWarm);
  wingL.position.set(-7, 10.5, -2);
  wingL.castShadow = true;
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(12, 15, 14), arch.ktmCommercialCream);
  wingR.position.set(7, 7.5, -1);
  wingR.castShadow = true;
  const atrium = new THREE.Mesh(new THREE.BoxGeometry(7, 17, 4), arch.glassTower);
  atrium.position.set(0, 8.5, 6.2);

  const sign = arch.createSignboard(
    chowk.landmarkName,
    `${chowk.name} · ${chowk.nepaliArea}`,
    '#1b2333',
    '#ffaa45',
    20,
    3.4,
  );
  sign.position.set(0, 23.0, 6.8);
  g.add(wingL, wingR, atrium, sign);
  return g;
}

/**
 * Distinct H-wing Modern Hospital Complex with skybridge connector, ambulance
 * porte-cochère canopy, glowing red cross, and rooftop Helipad 'H'!
 */
function createHospitalComplex(
  name: string,
  subtitle: string,
  arch: KathmanduArchitectureLibrary,
  medicalRedMat: THREE.MeshStandardMaterial,
  steelMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(11, 24, 18), arch.hospitalModern);
  leftWing.position.set(-9, 12, -2);
  leftWing.castShadow = true;

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(11, 20, 18), arch.hospitalModern);
  rightWing.position.set(9, 10, -2);
  rightWing.castShadow = true;

  const skybridge = new THREE.Mesh(new THREE.BoxGeometry(8, 12, 10), arch.glassTower);
  skybridge.position.set(0, 12, -2);

  // Ambulance covered entrance porte-cochère (+Z faces Ring Road!)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(14, 0.7, 6.5), steelMat);
  canopy.position.set(0, 4.4, 9.2);

  // Rooftop Helipad 'H' on top of left wing
  const helipad = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 8.5), arch.helipadMat);
  helipad.rotation.x = -Math.PI / 2;
  helipad.position.set(-9, 24.08, -2);

  // Glowing Red Medical Cross on central glass bridge
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(1.0, 4.0, 0.35), medicalRedMat);
  crossV.position.set(0, 15.5, 3.2);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.0, 0.35), medicalRedMat);
  crossH.position.set(0, 15.5, 3.2);

  const sign = arch.createSignboard(name, subtitle, '#0e2742', '#ff4752', 21, 3.5);
  sign.position.set(0, 26.8, 7.2);

  g.add(leftWing, rightWing, skybridge, canopy, helipad, crossV, crossH, sign);
  return g;
}
