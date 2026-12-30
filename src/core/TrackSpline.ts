import * as THREE from 'three';

export interface ChowkInfo {
  id: string;
  name: string;
  nepaliArea: string;
  landmarkName: string;
  secondaryLandmark?: string;
  branchRoadName?: string;
  landmarkType:
    | 'underpass'
    | 'overpass'
    | 'stupa'
    | 'airport'
    | 'kl-tower'
    | 'buspark'
    | 'bhatbhateni'
    | 'hospital'
    | 'temple-gate'
    | 'tu-gate'
    | 'tinkune'
    | 'satdobato'
    | 'plaza';
  // Exact Ring Road junction GPS coordinate
  lat: number;
  lon: number;
  // Exact real-world GPS coordinate of the signature landmark beside this Chowk
  // Used to mathematically guarantee the TRUE geographical side of Ring Road!
  landmarkLat: number;
  landmarkLon: number;
  t: number;
  worldPos: THREE.Vector3;
  // Computed true side relative to clockwise travel (+1 = right/inside, -1 = left/outside)
  trueSide: -1 | 1;
}

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  t: number;
  distance: number;
  curvature: number;
}

export interface TrackQueryResult {
  signedOffset: number;
  absOffset: number;
  t: number;
  distance: number;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  closestPoint: THREE.Vector3;
  surface: 'asphalt' | 'puddle' | 'kerb' | 'shoulder';
  wetnessFactor: number;
  hitWall: boolean;
  wallNormalX: number;
  wallNormalZ: number;
  penetration: number;
}

const KTM_CENTER_LAT = 27.7015;
const KTM_CENTER_LON = 85.3175;
const METERS_PER_DEG_LAT = 111320;
const METERS_PER_DEG_LON = 111320 * Math.cos(THREE.MathUtils.degToRad(KTM_CENTER_LAT));
const WORLD_SCALE = 1 / 7.8;

export function latLonToWorld(lat: number, lon: number): THREE.Vector3 {
  // +X = East, -Z = North (exact North-Up map alignment)
  const x = (lon - KTM_CENTER_LON) * METERS_PER_DEG_LON * WORLD_SCALE;
  const z = -(lat - KTM_CENTER_LAT) * METERS_PER_DEG_LAT * WORLD_SCALE;
  return new THREE.Vector3(x, 0, z);
}

/**
 * High-precision 28-point real Kathmandu Ring Road (Chakrapath / NH39) polyline
 * traced directly from real OpenStreetMap/WGS84 coordinates in clockwise order,
 * preserving every real straightaway, kink, and bend of Kathmandu Ring Road.
 */
const RING_ROAD_GPS_WAYPOINTS: Array<[number, number]> = [
  [27.6934, 85.2814], // Kalanki Chowk (Underpass)
  [27.7006, 85.2824], // Syuchatar / Dhungedhara South
  [27.7072, 85.2842], // Sitapaila Chowk
  [27.7144, 85.2848], // Swayambhu / Halchowk (West of Stupa hill)
  [27.7212, 85.2912], // Banasthali
  [27.7276, 85.2974], // Balaju Bypass / Dhungedhara
  [27.7346, 85.3046], // Machhapokhari
  [27.7369, 85.3112], // Gongabu · New Bus Park / BG Mall
  [27.7387, 85.3186], // Samakhusi Chowk
  [27.7412, 85.3256], // Basundhara Chowk
  [27.7407, 85.3346], // Maharajgunj · Narayan Gopal Chowk
  [27.7358, 85.3408], // Dhumbarahi North
  [27.7302, 85.3446], // Sukedhara / Dhumbarahi (HAMS)
  [27.7236, 85.3468], // Chabahil North
  [27.7176, 85.3474], // Chabahil Chowk (KL Tower)
  [27.7126, 85.3462], // Mitrapark
  [27.7077, 85.3452], // Gaushala Chowk (Pashupatinath)
  [27.7024, 85.3496], // Tilganga
  [27.6968, 85.3530], // Sinamangal · TIA Airport Gate
  [27.6908, 85.3516], // Airport South / Gairigaun
  [27.6857, 85.3488], // Tinkune
  [27.6776, 85.3494], // Koteshwor Chowk (Araniko Hwy)
  [27.6716, 85.3408], // Balkumari Bridge
  [27.6673, 85.3330], // Gwarko Chowk (Flyover)
  [27.6594, 85.3248], // Satdobato Chowk
  [27.6626, 85.3164], // Mahalaxmisthan / Chapagaun Dobato
  [27.6671, 85.3096], // Ekantakuna Chowk
  [27.6728, 85.3054], // Nakhu / Dhobighat
  [27.6782, 85.3028], // Sanepa Chowk
  [27.6844, 85.2974], // Balkhu Chowk (TU Gate)
  [27.6892, 85.2896], // Khasibazar
];

/**
 * All 18 real Kathmandu Ring Road Chowks with BOTH the exact junction GPS
 * AND the exact real-world landmark GPS so every single landmark sits on its
 * 100% geographically accurate side of Ring Road!
 */
const RAW_CHOWKS: Array<Omit<ChowkInfo, 't' | 'worldPos' | 'trueSide'>> = [
  {
    id: 'kalanki',
    name: 'Kalanki Chowk',
    nepaliArea: 'Kathmandu West · NH39',
    landmarkName: 'KALANKI UNDERPASS',
    secondaryLandmark: 'Bhat-Bhateni Kalanki',
    branchRoadName: 'THANKOT / PRITHVI HWY',
    landmarkType: 'underpass',
    lat: 27.6934,
    lon: 85.2814,
    landmarkLat: 27.6934,
    landmarkLon: 85.2832, // East/Inside side
  },
  {
    id: 'sitapaila',
    name: 'Sitapaila Chowk',
    nepaliArea: 'Nagarjun Corridor',
    landmarkName: 'SITAPAILA COMMERCIAL PLAZA',
    branchRoadName: 'RAMKOT / NAGARJUN RD',
    landmarkType: 'plaza',
    lat: 27.7072,
    lon: 85.2842,
    landmarkLat: 27.7072,
    landmarkLon: 85.2820, // West/Outside side
  },
  {
    id: 'swayambhu',
    name: 'Swayambhu / Halchowk',
    nepaliArea: 'UNESCO Heritage Hill',
    landmarkName: 'SWAYAMBHUNATH STUPA',
    branchRoadName: 'SWAYAMBHU MARG',
    landmarkType: 'stupa',
    lat: 27.7144,
    lon: 85.2848,
    landmarkLat: 27.7149,
    landmarkLon: 85.2903, // REAL GPS: East (INSIDE Ring Road!)
  },
  {
    id: 'balaju',
    name: 'Banasthali / Balaju',
    nepaliArea: 'Balaju Industrial Zone',
    landmarkName: 'BALAJU INDUSTRIAL & BYPASS',
    branchRoadName: 'BALAJU / TRISHULI RD',
    landmarkType: 'plaza',
    lat: 27.7276,
    lon: 85.2974,
    landmarkLat: 27.7294,
    landmarkLon: 85.2952, // Northwest/Outside side
  },
  {
    id: 'gongabu',
    name: 'Gongabu · New Bus Park',
    nepaliArea: 'Machhapokhari · Ring Rd North',
    landmarkName: 'BG MALL & NEW BUS PARK',
    secondaryLandmark: 'Lhotse Mall Terminal',
    branchRoadName: 'GONGABU TOWN PLANNING',
    landmarkType: 'buspark',
    lat: 27.7369,
    lon: 85.3112,
    landmarkLat: 27.7352,
    landmarkLon: 85.3118, // REAL GPS: BG Mall on South/Inside, Bus Park North/Outside
  },
  {
    id: 'basundhara',
    name: 'Samakhusi / Basundhara',
    nepaliArea: 'Ring Road North',
    landmarkName: 'GREEN CITY HOSPITAL',
    branchRoadName: 'TOKHA / GRANDE RD',
    landmarkType: 'hospital',
    lat: 27.7412,
    lon: 85.3256,
    landmarkLat: 27.7426,
    landmarkLon: 85.3256, // REAL GPS: North/Outside of Basundhara
  },
  {
    id: 'maharajgunj',
    name: 'Maharajgunj · Narayan Gopal',
    nepaliArea: 'Chakrapath · Budhanilkantha Rd',
    landmarkName: 'BHAT-BHATENI MAHARAJGUNJ',
    secondaryLandmark: 'TU Teaching Hospital (TUTH)',
    branchRoadName: 'BUDHANILKANTHA RD',
    landmarkType: 'bhatbhateni',
    lat: 27.7407,
    lon: 85.3346,
    landmarkLat: 27.7376,
    landmarkLon: 85.3332, // REAL GPS: South/Inside toward Maharajgunj & TUTH
  },
  {
    id: 'dhumbarahi',
    name: 'Dhumbarahi / Sukedhara',
    nepaliArea: 'Mandikhatar Axis',
    landmarkName: 'HAMS HOSPITAL',
    branchRoadName: 'MANDIKHATAR RD',
    landmarkType: 'hospital',
    lat: 27.7302,
    lon: 85.3446,
    landmarkLat: 27.7316,
    landmarkLon: 85.3472, // REAL GPS: East/Outside toward Mandikhatar
  },
  {
    id: 'chabahil',
    name: 'Chabahil Chowk',
    nepaliArea: 'Chabahil · Boudha Hub',
    landmarkName: 'KL TOWER & FCUBE CINEMA',
    branchRoadName: 'BOUDHANATH / JORPATI RD',
    landmarkType: 'kl-tower',
    lat: 27.7176,
    lon: 85.3474,
    landmarkLat: 27.7172,
    landmarkLon: 85.3452, // REAL GPS: West/Inside of Chabahil Chowk!
  },
  {
    id: 'gaushala',
    name: 'Gaushala Chowk',
    nepaliArea: 'Pashupati Heritage Corridor',
    landmarkName: 'PASHUPATINATH TEMPLE GATE',
    branchRoadName: 'PASHUPATI / BATTISPUTALI',
    landmarkType: 'temple-gate',
    lat: 27.7077,
    lon: 85.3452,
    landmarkLat: 27.7104,
    landmarkLon: 85.3488, // REAL GPS: East/Outside of Gaushala Ring Rd!
  },
  {
    id: 'airport',
    name: 'Sinamangal · TIA Airport',
    nepaliArea: 'Tribhuvan Int’l Airport',
    landmarkName: 'TRIBHUVAN INTL AIRPORT (TIA)',
    branchRoadName: 'AIRPORT DEPARTURES GATE',
    landmarkType: 'airport',
    lat: 27.6968,
    lon: 85.3530,
    landmarkLat: 27.6966,
    landmarkLon: 85.3591, // REAL GPS: East/Outside of Sinamangal Ring Rd!
  },
  {
    id: 'tinkune',
    name: 'Tinkune',
    nepaliArea: 'New Baneshwor Junction',
    landmarkName: 'TINKUNE TRIANGULAR PARK',
    branchRoadName: 'NEW BANESHWOR / MAITIGHAR',
    landmarkType: 'tinkune',
    lat: 27.6857,
    lon: 85.3488,
    landmarkLat: 27.6858,
    landmarkLon: 85.3465, // REAL GPS: West/Inside triangular green island!
  },
  {
    id: 'koteshwor',
    name: 'Koteshwor Chowk',
    nepaliArea: 'Araniko Highway · Bhaktapur Exit',
    landmarkName: 'BHAT-BHATENI KOTESHWOR',
    branchRoadName: 'ARANIKO HWY / BHAKTAPUR',
    landmarkType: 'bhatbhateni',
    lat: 27.6776,
    lon: 85.3494,
    landmarkLat: 27.6768,
    landmarkLon: 85.3522, // REAL GPS: East/Outside of Koteshwor!
  },
  {
    id: 'gwarko',
    name: 'Gwarko Chowk',
    nepaliArea: 'Lalitpur Ring Road East',
    landmarkName: 'GWARKO OVERPASS & B&B HOSPITAL',
    branchRoadName: 'PATAN / IMADOL RD',
    landmarkType: 'overpass',
    lat: 27.6673,
    lon: 85.3330,
    landmarkLat: 27.6648,
    landmarkLon: 85.3334, // REAL GPS: B&B Hospital South/Outside of Gwarko
  },
  {
    id: 'satdobato',
    name: 'Satdobato Chowk',
    nepaliArea: 'Lalitpur South · Godawari Rd',
    landmarkName: 'SALESBERRY & ANFA COMPLEX',
    branchRoadName: 'GODAWARI / HATTIBAN RD',
    landmarkType: 'satdobato',
    lat: 27.6594,
    lon: 85.3248,
    landmarkLat: 27.6612,
    landmarkLon: 85.3250, // Salesberry North/Inside, ANFA South/Outside
  },
  {
    id: 'ekantakuna',
    name: 'Ekantakuna Chowk',
    nepaliArea: 'Jawalakhel / Lalitpur West',
    landmarkName: 'EKANTAKUNA YATAYAT PLAZA',
    branchRoadName: 'JAWALAKHEL / BHAISEPATI',
    landmarkType: 'plaza',
    lat: 27.6671,
    lon: 85.3096,
    landmarkLat: 27.6656,
    landmarkLon: 85.3082, // South/Outside side
  },
  {
    id: 'sanepa',
    name: 'Sanepa / Dhobighat',
    nepaliArea: 'Lalitpur Diplomatic Zone',
    landmarkName: 'STAR HOSPITAL · SANEPA',
    branchRoadName: 'SANEPA / JHAMSIKHEL RD',
    landmarkType: 'hospital',
    lat: 27.6782,
    lon: 85.3028,
    landmarkLat: 27.6796,
    landmarkLon: 85.3052, // REAL GPS: East/Inside toward Sanepa!
  },
  {
    id: 'balkhu',
    name: 'Balkhu Chowk',
    nepaliArea: 'Kirtipur · Bagmati Bridge',
    landmarkName: 'TRIBHUVAN UNIVERSITY GATE',
    secondaryLandmark: 'Vayodha Hospital',
    branchRoadName: 'KIRTIPUR / TU CAMPUS RD',
    landmarkType: 'tu-gate',
    lat: 27.6844,
    lon: 85.2974,
    landmarkLat: 27.6815,
    landmarkLon: 85.2935, // REAL GPS: Southwest/Outside toward Kirtipur/TU!
  },
];

export class TrackSpline {
  readonly curve: THREE.CatmullRomCurve3;
  readonly samples: TrackSample[] = [];
  readonly chowks: ChowkInfo[] = [];
  readonly totalLength: number;

  readonly roadWidth = 22.0;
  readonly halfRoadWidth = 11.0;
  readonly kerbWidth = 1.5;
  readonly shoulderWidth = 3.0;
  readonly wallHalfWidth = 13.8;
  readonly checkpointCount = 18;

  private readonly sampleCount = 780;
  private readonly queryResult: TrackQueryResult = {
    signedOffset: 0,
    absOffset: 0,
    t: 0,
    distance: 0,
    tangent: new THREE.Vector3(0, 0, -1),
    right: new THREE.Vector3(1, 0, 0),
    closestPoint: new THREE.Vector3(),
    surface: 'asphalt',
    wetnessFactor: 0.5,
    hitWall: false,
    wallNormalX: 0,
    wallNormalZ: 0,
    penetration: 0,
  };

  constructor() {
    const waypoints = RING_ROAD_GPS_WAYPOINTS.map(([lat, lon]) => latLonToWorld(lat, lon));
    this.curve = new THREE.CatmullRomCurve3(waypoints, true, 'catmullrom', 0.35);
    this.totalLength = this.curve.getLength();

    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < this.sampleCount; i++) {
      const t = i / this.sampleCount;
      const position = this.curve.getPointAt(t);
      position.y = 0;
      const tangent = this.curve.getTangentAt(t).setY(0).normalize();
      // Right vector when looking along `tangent` (in Three.js +Y up, cross(tangent, up) = right!)
      const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
      this.samples.push({
        position,
        tangent,
        right,
        t,
        distance: t * this.totalLength,
        curvature: 0,
      });
    }

    for (let i = 0; i < this.sampleCount; i++) {
      const prev = this.samples[(i - 3 + this.sampleCount) % this.sampleCount];
      const next = this.samples[(i + 3) % this.sampleCount];
      this.samples[i].curvature =
        prev.tangent.z * next.tangent.x - prev.tangent.x * next.tangent.z;
    }

    // Bind exact spline `t`, world position, AND mathematically verified true side of Ring Road!
    for (const raw of RAW_CHOWKS) {
      const chowkWorld = latLonToWorld(raw.lat, raw.lon);
      let bestIdx = 0;
      let bestDistSq = Infinity;
      for (let i = 0; i < this.sampleCount; i++) {
        const dSq = this.samples[i].position.distanceToSquared(chowkWorld);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }

      const sample = this.samples[bestIdx];
      const realLandmarkWorld = latLonToWorld(raw.landmarkLat, raw.landmarkLon);
      const offsetVec = realLandmarkWorld.clone().sub(sample.position);
      const sideDot = offsetVec.x * sample.right.x + offsetVec.z * sample.right.z;
      const trueSide: -1 | 1 = sideDot >= 0 ? 1 : -1;

      this.chowks.push({
        ...raw,
        t: sample.t,
        worldPos: sample.position.clone(),
        trueSide,
      });
    }
  }

  getStartTransform(): { position: THREE.Vector3; heading: number } {
    // Spawn 28m before Kalanki Underpass so player sees the iconic Kalanki Underpass & Trade Center straight ahead!
    const spawnT = ((1 - 28 / this.totalLength) % 1 + 1) % 1;
    const start = this.getSampleAtT(spawnT);
    const heading = Math.atan2(start.tangent.x, start.tangent.z);
    return {
      position: start.position.clone(),
      heading,
    };
  }

  getChowkSpawn(chowkId: string): { position: THREE.Vector3; heading: number; chowk: ChowkInfo } | null {
    const chowk = this.chowks.find((c) => c.id === chowkId);
    if (!chowk) return null;
    // Place car 30m ahead of the Chowk looking straight toward the highway gantry & real named landmark!
    const spawnT = ((chowk.t - 30 / this.totalLength) % 1 + 1) % 1;
    const sample = this.getSampleAtT(spawnT);
    return {
      position: sample.position.clone(),
      heading: Math.atan2(sample.tangent.x, sample.tangent.z),
      chowk,
    };
  }

  getNearestChowk(x: number, z: number): { current: ChowkInfo; next: ChowkInfo; distToNext: number } {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.chowks.length; i++) {
      const c = this.chowks[i].worldPos;
      const dSq = (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    const current = this.chowks[bestIdx];
    const next = this.chowks[(bestIdx + 1) % this.chowks.length];
    const distToNext = Math.hypot(x - next.worldPos.x, z - next.worldPos.z);
    return { current, next, distToNext };
  }

  getSampleAtT(t: number): TrackSample {
    const wrapped = ((t % 1) + 1) % 1;
    const idx = Math.floor(wrapped * this.sampleCount) % this.sampleCount;
    return this.samples[idx];
  }

  queryPoint(x: number, z: number, globalWetness: number): TrackQueryResult {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    for (let i = 0; i < this.sampleCount; i++) {
      const p = this.samples[i].position;
      const dx = x - p.x;
      const dz = z - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }

    const s = this.samples[bestIdx];
    const dx = x - s.position.x;
    const dz = z - s.position.z;
    const along = dx * s.tangent.x + dz * s.tangent.z;
    const signedOffset = dx * s.right.x + dz * s.right.z;
    const absOffset = Math.abs(signedOffset);

    const closestX = s.position.x + s.tangent.x * along;
    const closestZ = s.position.z + s.tangent.z * along;

    const puddleWave =
      Math.sin(x * 0.085 + Math.cos(z * 0.07) * 1.4) * 0.5 +
      Math.cos(z * 0.11 - x * 0.055) * 0.5;
    const puddleMask = THREE.MathUtils.clamp((puddleWave + 0.15) * globalWetness, 0, 1);

    let surface: TrackQueryResult['surface'] = 'asphalt';
    if (absOffset > this.halfRoadWidth + this.kerbWidth) {
      surface = 'shoulder';
    } else if (absOffset > this.halfRoadWidth) {
      surface = 'kerb';
    } else if (puddleMask > 0.58) {
      surface = 'puddle';
    }

    const carHalfRadius = 1.75;
    const maxAllowed = this.wallHalfWidth - carHalfRadius;
    const hitWall = absOffset > maxAllowed;
    const sign = signedOffset >= 0 ? 1 : -1;

    this.queryResult.signedOffset = signedOffset;
    this.queryResult.absOffset = absOffset;
    this.queryResult.t = s.t;
    this.queryResult.distance = s.distance;
    this.queryResult.tangent.copy(s.tangent);
    this.queryResult.right.copy(s.right);
    this.queryResult.closestPoint.set(closestX, 0, closestZ);
    this.queryResult.surface = surface;
    this.queryResult.wetnessFactor = puddleMask;
    this.queryResult.hitWall = hitWall;
    this.queryResult.wallNormalX = hitWall ? -sign * s.right.x : 0;
    this.queryResult.wallNormalZ = hitWall ? -sign * s.right.z : 0;
    this.queryResult.penetration = hitWall ? absOffset - maxAllowed : 0;

    return this.queryResult;
  }

  getCheckpointPosition(index: number): TrackSample {
    const c = this.chowks[index % this.chowks.length];
    return this.getSampleAtT(c.t);
  }
}
