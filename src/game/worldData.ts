import { clamp, fbm2D, lerp, smoothRange } from './rng';

export interface Vec2 {
  x: number;
  z: number;
}

export interface RoadDef {
  id: string;
  width: number;
  isMain: boolean;
  controlPoints: Vec2[];
  points: Vec2[];
}

export interface BuildingDef {
  id: string;
  name: string;
  kind: 'house_tiled' | 'house_flat' | 'tea_stall' | 'kirana' | 'arch';
  x: number;
  z: number;
  rotY: number;
  w: number;
  d: number;
  wallColor: number;
  trimColor: number;
  doorColor: number;
}

export interface FieldDef {
  id: string;
  crop: 'mustard' | 'wheat' | 'greens';
  x: number;
  z: number;
  w: number;
  d: number;
  rotY: number;
}

export interface LandmarkDef {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  discoverRadius: number;
  interactText: string;
}

export const WORLD_SIZE = 700;
export const WORLD_HALF = WORLD_SIZE / 2;
export const PLAYABLE_RADIUS = 295;

export const PLAYER_SPAWN = {
  x: 0,
  z: 118,
  heading: 0, // 0 faces -Z (North, straight up the main road toward pond, village, and hilltop temple)
};

export const POND = {
  x: 29,
  z: 46,
  rx: 25,
  rz: 21,
  waterY: -0.35,
  ghatX: 5.5,
  ghatZ: 46,
};

export const CANAL = {
  baseZ: -84,
  width: 7.4,
  waterY: -0.5,
  bridgeX: 12,
  bridgeZ: -82.2,
  bridgeHalfW: 4.5,
  bridgeHalfL: 7.5,
};

export const TEMPLE_HILL = {
  x: 26,
  z: -182,
  radius: 60,
  height: 22.0,
  plateauRadius: 19,
};

export const TRANSMISSION_TOWER = { x: 106, z: -68 };

export const WINDMILLS: Vec2[] = [
  { x: -96, z: -136 },
  { x: 146, z: -118 },
  { x: 186, z: 18 },
];

export const HAND_PUMP_POS = { x: -21, z: 25 };
export const TRACTOR_POS = { x: 74, z: 54, rotY: -0.45 };
export const BULLOCK_CART_POS = { x: -46, z: 34, rotY: 0.72 };
export const MOTORBIKE_POS = { x: -9.5, z: 73.5, rotY: 1.15 };

function sampleCatmullRom(pts: Vec2[], samplesPerSeg: number): Vec2[] {
  const out: Vec2[] = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const z =
        0.5 *
        (2 * p1.z +
          (-p0.z + p2.z) * t +
          (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
          (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
      out.push({ x, z });
    }
  }
  out.push({ ...pts[n - 1] });
  return out;
}

const RAW_ROADS: Array<Omit<RoadDef, 'points'>> = [
  {
    id: 'main_road',
    width: 7.4,
    isMain: true,
    controlPoints: [
      { x: 2, z: 185 },
      { x: 0, z: 138 },
      { x: 0, z: 105 },
      { x: -3, z: 74 },
      { x: -8, z: 44 },
      { x: -9, z: 14 },
      { x: 2, z: -20 },
      { x: 11, z: -52 },
      { x: 12, z: -82 },
      { x: 13, z: -116 },
      { x: 11, z: -148 },
      { x: 10, z: -168 },
    ],
  },
  {
    id: 'village_loop',
    width: 5.0,
    isMain: false,
    controlPoints: [
      { x: -9, z: 14 },
      { x: -34, z: 14 },
      { x: -58, z: 2 },
      { x: -64, z: -18 },
      { x: -42, z: -34 },
      { x: -12, z: -28 },
      { x: 2, z: -20 },
    ],
  },
  {
    id: 'east_farm_road',
    width: 5.2,
    isMain: false,
    controlPoints: [
      { x: -3, z: 74 },
      { x: 28, z: 80 },
      { x: 64, z: 76 },
      { x: 96, z: 62 },
      { x: 122, z: 32 },
      { x: 114, z: -10 },
      { x: 74, z: -38 },
      { x: 38, z: -48 },
      { x: 11, z: -52 },
    ],
  },
  {
    id: 'west_farm_path',
    width: 4.8,
    isMain: false,
    controlPoints: [
      { x: -34, z: 14 },
      { x: -72, z: 36 },
      { x: -104, z: 68 },
      { x: -94, z: 108 },
      { x: -48, z: 124 },
      { x: 0, z: 118 },
    ],
  },
  {
    id: 'pond_ghat_spur',
    width: 4.2,
    isMain: false,
    controlPoints: [
      { x: -8, z: 46 },
      { x: -1, z: 46 },
      { x: 4.5, z: 46 },
    ],
  },
];

export const ROADS: RoadDef[] = RAW_ROADS.map((r) => ({
  ...r,
  points: sampleCatmullRom(r.controlPoints, 10),
}));

export const BUILDINGS: BuildingDef[] = [
  {
    id: 'tea_stall',
    name: 'Ramu Chai Tapri',
    kind: 'tea_stall',
    x: -14.5,
    z: 78,
    rotY: Math.PI * 0.48,
    w: 7.2,
    d: 5.2,
    wallColor: 0xeed9b0,
    trimColor: 0xb64b2c,
    doorColor: 0x2b6d8a,
  },
  {
    id: 'kirana_shop',
    name: 'Sundarpur Kirana Store',
    kind: 'kirana',
    x: -24,
    z: 3.5,
    rotY: 0.1,
    w: 8.8,
    d: 6.4,
    wallColor: 0xf0deb8,
    trimColor: 0x3b7a57,
    doorColor: 0x275d7a,
  },
  {
    id: 'house_1',
    name: 'Village Home',
    kind: 'house_tiled',
    x: -28,
    z: 92,
    rotY: 1.38,
    w: 9.2,
    d: 7.0,
    wallColor: 0xe8cfb0,
    trimColor: 0xb35638,
    doorColor: 0x286785,
  },
  {
    id: 'house_2',
    name: 'Village Home',
    kind: 'house_flat',
    x: -38,
    z: 28,
    rotY: -0.18,
    w: 9.6,
    d: 7.4,
    wallColor: 0xebd7b8,
    trimColor: 0xc26c3b,
    doorColor: 0x2f7d5b,
  },
  {
    id: 'house_3',
    name: 'Village Home',
    kind: 'house_tiled',
    x: -50,
    z: -4,
    rotY: 0.65,
    w: 8.6,
    d: 6.8,
    wallColor: 0xe4c2a2,
    trimColor: 0xa2462d,
    doorColor: 0x27557a,
  },
  {
    id: 'house_4',
    name: 'Village Home',
    kind: 'house_flat',
    x: -36,
    z: -16,
    rotY: 2.95,
    w: 10.2,
    d: 7.8,
    wallColor: 0xd9e4e8,
    trimColor: 0x4c7c96,
    doorColor: 0x8f4324,
  },
  {
    id: 'house_5',
    name: 'Village Home',
    kind: 'house_tiled',
    x: -20,
    z: -14,
    rotY: 2.8,
    w: 8.2,
    d: 6.4,
    wallColor: 0xf2dfc0,
    trimColor: 0xba5d36,
    doorColor: 0x2d7668,
  },
  {
    id: 'house_6',
    name: 'Village Home',
    kind: 'house_flat',
    x: -56,
    z: -46,
    rotY: 0.4,
    w: 9.0,
    d: 7.2,
    wallColor: 0xead4b4,
    trimColor: 0xaf4b2e,
    doorColor: 0x295f85,
  },
  {
    id: 'house_7',
    name: 'Village Home',
    kind: 'house_tiled',
    x: -24,
    z: -44,
    rotY: -0.35,
    w: 8.8,
    d: 6.8,
    wallColor: 0xf0d2b6,
    trimColor: 0x9c462e,
    doorColor: 0x246b5c,
  },
  {
    id: 'house_8',
    name: 'Farmhouse',
    kind: 'house_tiled',
    x: 52,
    z: 96,
    rotY: -2.85,
    w: 8.4,
    d: 6.6,
    wallColor: 0xe7d2b4,
    trimColor: 0xb05334,
    doorColor: 0x2c6582,
  },
  {
    id: 'house_9',
    name: 'Farmhouse',
    kind: 'house_flat',
    x: 102,
    z: 78,
    rotY: -2.4,
    w: 8.8,
    d: 6.8,
    wallColor: 0xefe0c4,
    trimColor: 0x4b7d59,
    doorColor: 0x874527,
  },
  {
    id: 'house_10',
    name: 'Pondside Cottage',
    kind: 'house_tiled',
    x: 24,
    z: -6,
    rotY: -0.8,
    w: 7.8,
    d: 6.2,
    wallColor: 0xebd7b7,
    trimColor: 0xb85936,
    doorColor: 0x2d6988,
  },
];

export const FIELDS: FieldDef[] = [
  { id: 'mustard_east_1', crop: 'mustard', x: 84, z: 32, w: 46, d: 34, rotY: 0.08 },
  { id: 'mustard_east_2', crop: 'mustard', x: 66, z: 122, w: 54, d: 34, rotY: -0.05 },
  { id: 'wheat_east_1', crop: 'wheat', x: 84, z: -12, w: 48, d: 34, rotY: 0.12 },
  { id: 'greens_east_1', crop: 'greens', x: 146, z: 54, w: 40, d: 36, rotY: -0.1 },
  { id: 'mustard_west_1', crop: 'mustard', x: -72, z: 76, w: 42, d: 36, rotY: 0.14 },
  { id: 'wheat_west_1', crop: 'wheat', x: -124, z: 32, w: 44, d: 38, rotY: -0.08 },
  { id: 'greens_west_1', crop: 'greens', x: -64, z: 146, w: 46, d: 30, rotY: 0.04 },
  { id: 'mustard_north_1', crop: 'mustard', x: -58, z: -118, w: 48, d: 32, rotY: 0.06 },
  { id: 'wheat_north_1', crop: 'wheat', x: 66, z: -116, w: 48, d: 34, rotY: -0.06 },
];

export const LANDMARKS: LandmarkDef[] = [
  {
    id: 'tea_stall',
    name: 'Ramu Chai Tapri',
    subtitle: 'Village Entrance Tea Stall',
    x: -11,
    z: 78,
    discoverRadius: 15,
    interactText: 'Fresh ginger masala chai simmering in clay kulhads.',
  },
  {
    id: 'pond',
    name: 'Kamal Talab',
    subtitle: 'Sundarpur Village Pond',
    x: 6,
    z: 46,
    discoverRadius: 18,
    interactText: 'Cool ripples across Kamal Talab — ducks glide peacefully past the stone ghat.',
  },
  {
    id: 'village',
    name: 'Sundarpur Chowk',
    subtitle: 'Central Village & Hand Pump',
    x: -21,
    z: 18,
    discoverRadius: 18,
    interactText: 'The heart of Sundarpur — shade trees, lime-washed homes, and the village hand pump.',
  },
  {
    id: 'farms',
    name: 'Sarson & Wheat Belt',
    subtitle: 'Golden Countryside Fields',
    x: 78,
    z: 56,
    discoverRadius: 24,
    interactText: 'Bright yellow mustard blossoms and ripening wheat sway in the warm breeze.',
  },
  {
    id: 'temple',
    name: 'Suryagarh Mandir',
    subtitle: 'Hilltop Temple & Old Fort',
    x: 24,
    z: -160,
    discoverRadius: 28,
    interactText: 'Ancient sandstone shikharas overlook all of Sundarpur from the northern ridge.',
  },
];

export function canalCenterZ(x: number): number {
  return CANAL.baseZ + Math.sin(x * 0.022) * 5.5;
}

export function isOnBridge(x: number, z: number): boolean {
  return (
    Math.abs(x - CANAL.bridgeX) <= CANAL.bridgeHalfW &&
    Math.abs(z - CANAL.bridgeZ) <= CANAL.bridgeHalfL
  );
}

export function distSqToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return wx * wx + wz * wz;
  const t = clamp((wx * vx + wz * vz) / lenSq, 0, 1);
  const dx = wx - vx * t;
  const dz = wz - vz * t;
  return dx * dx + dz * dz;
}

export function distanceToRoad(x: number, z: number): { dist: number; halfWidth: number } {
  let bestDistSq = Infinity;
  let bestHalfW = 3.0;
  for (let r = 0; r < ROADS.length; r++) {
    const road = ROADS[r];
    const pts = road.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const dSq = distSqToSegment(x, z, pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestHalfW = road.width * 0.5;
      }
    }
  }
  return { dist: Math.sqrt(bestDistSq), halfWidth: bestHalfW };
}

export function pondNormalizedDist(x: number, z: number): number {
  const dx = (x - POND.x) / POND.rx;
  const dz = (z - POND.z) / POND.rz;
  return Math.sqrt(dx * dx + dz * dz);
}

export function isInsidePondWater(x: number, z: number, margin = 0): boolean {
  const dx = (x - POND.x) / Math.max(1, POND.rx + margin);
  const dz = (z - POND.z) / Math.max(1, POND.rz + margin);
  return dx * dx + dz * dz < 1;
}

export function isInsideCanalWater(x: number, z: number, margin = 0): boolean {
  if (isOnBridge(x, z)) return false;
  const cz = canalCenterZ(x);
  return Math.abs(z - cz) < CANAL.width * 0.5 + margin;
}

export function isInsideAnyField(x: number, z: number, pad = 0): FieldDef | null {
  for (let i = 0; i < FIELDS.length; i++) {
    const f = FIELDS[i];
    const dx = x - f.x;
    const dz = z - f.z;
    const c = Math.cos(-f.rotY);
    const s = Math.sin(-f.rotY);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (Math.abs(lx) <= f.w * 0.5 + pad && Math.abs(lz) <= f.d * 0.5 + pad) {
      return f;
    }
  }
  return null;
}

// Deterministic terrain height at any (x, z)
export function getTerrainHeight(x: number, z: number): number {
  // Base gentle North Indian plains rolling undulations
  let h =
    fbm2D(x * 0.0085 + 11.3, z * 0.0085 - 7.1, 3) * 3.8 +
    Math.sin(x * 0.015) * Math.cos(z * 0.014) * 1.1;

  // Keep central village & pond corridor gently leveled near y ~ 0.6..1.5
  const villageCenterDist = Math.hypot(x + 12, z - 45);
  const villageFlat = 1 - smoothRange(35, 130, villageCenterDist);
  h = lerp(h, 0.85 + fbm2D(x * 0.018, z * 0.018, 2) * 0.35, villageFlat * 0.85);

  // Rolling countryside hills in the mid-distance
  const distFromCenter = Math.hypot(x, z);
  const outerRise = smoothRange(145, 310, distFromCenter);
  h += outerRise * (9.5 + fbm2D(x * 0.014 + 3.1, z * 0.014 + 9.2, 3) * 11.0);

  // Prominent northern hilltop for Temple / Fort landmark
  const templeDist = Math.hypot(x - TEMPLE_HILL.x, z - TEMPLE_HILL.z);
  if (templeDist < TEMPLE_HILL.radius) {
    const hillFactor = 1 - smoothRange(TEMPLE_HILL.plateauRadius, TEMPLE_HILL.radius, templeDist);
    h = Math.max(h, 1.0 + hillFactor * TEMPLE_HILL.height);
  }

  // Smooth road approach up to the Temple Hill
  if (z < -120 && z > -182 && Math.abs(x - 10.5) < 12) {
    const rampT = smoothRange(-122, -176, z);
    const sideT = 1 - smoothRange(4.5, 12, Math.abs(x - 10.5));
    const rampH = lerp(1.2, 11.5, rampT);
    h = lerp(h, rampH, sideT * 0.78);
  }

  // Smoothly carve the Village Pond basin
  const pd = pondNormalizedDist(x, z);
  if (pd < 1.38) {
    const basin = 1 - smoothRange(0.55, 1.35, pd);
    const edgeFlatten = 1 - smoothRange(0.92, 1.38, pd);
    const targetPondY = lerp(0.55, -2.25, basin);
    h = lerp(h, targetPondY, Math.max(basin, edgeFlatten * 0.7));
  }

  // Smoothly carve the Irrigation Canal channel
  const cz = canalCenterZ(x);
  const cDist = Math.abs(z - cz);
  if (cDist < CANAL.width * 1.45) {
    const cFactor = 1 - smoothRange(CANAL.width * 0.32, CANAL.width * 1.35, cDist);
    h = lerp(h, -1.95, cFactor);
  }

  return h;
}

// Height the bicycle/player/props stand on (accounts for bridge deck over the canal)
export function getRideHeight(x: number, z: number): number {
  const ground = getTerrainHeight(x, z);
  if (isOnBridge(x, z)) {
    const t = clamp(1 - Math.abs(z - CANAL.bridgeZ) / CANAL.bridgeHalfL, 0, 1);
    const arch = Math.sin(t * Math.PI) * 0.55;
    const bridgeDeckY = 1.05 + arch;
    return Math.max(ground, bridgeDeckY);
  }
  return ground;
}

export function getTerrainNormal(x: number, z: number): { nx: number; ny: number; nz: number } {
  const eps = 0.6;
  const hL = getRideHeight(x - eps, z);
  const hR = getRideHeight(x + eps, z);
  const hD = getRideHeight(x, z - eps);
  const hU = getRideHeight(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const invLen = 1 / Math.hypot(nx, ny, nz);
  return { nx: nx * invLen, ny: ny * invLen, nz: nz * invLen };
}
