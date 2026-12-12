import {
  CANAL,
  PLAYABLE_RADIUS,
  POND,
  canalCenterZ,
  isOnBridge,
} from './worldData';

export interface CircleCollider {
  kind: 'circle';
  x: number;
  z: number;
  r: number;
  height: number;
  tag: string;
}

export interface ObbCollider {
  kind: 'obb';
  x: number;
  z: number;
  hx: number;
  hz: number;
  cos: number;
  sin: number;
  height: number;
  tag: string;
}

export type Collider = CircleCollider | ObbCollider;

export interface CollisionResolution {
  x: number;
  z: number;
  hit: boolean;
  hitTag: string | null;
  normalX: number;
  normalZ: number;
}

export class CollisionWorld {
  private readonly cellSize = 20;
  private readonly grid = new Map<string, Collider[]>();
  private readonly all: Collider[] = [];

  private cellKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  private insert(c: Collider, minX: number, maxX: number, minZ: number, maxZ: number): void {
    this.all.push(c);
    const x0 = Math.floor(minX / this.cellSize);
    const x1 = Math.floor(maxX / this.cellSize);
    const z0 = Math.floor(minZ / this.cellSize);
    const z1 = Math.floor(maxZ / this.cellSize);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const key = this.cellKey(cx, cz);
        let bucket = this.grid.get(key);
        if (!bucket) {
          bucket = [];
          this.grid.set(key, bucket);
        }
        bucket.push(c);
      }
    }
  }

  addCircle(x: number, z: number, r: number, height = 4, tag = 'prop'): void {
    const c: CircleCollider = { kind: 'circle', x, z, r, height, tag };
    this.insert(c, x - r, x + r, z - r, z + r);
  }

  addBox(x: number, z: number, w: number, d: number, rotY = 0, height = 5, tag = 'building'): void {
    const hx = w * 0.5;
    const hz = d * 0.5;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const extX = Math.abs(hx * cos) + Math.abs(hz * sin);
    const extZ = Math.abs(hx * sin) + Math.abs(hz * cos);
    const c: ObbCollider = { kind: 'obb', x, z, hx, hz, cos, sin, height, tag };
    this.insert(c, x - extX, x + extX, z - extZ, z + extZ);
  }

  getCount(): number {
    return this.all.length;
  }

  resolvePlayer(px: number, pz: number, radius = 0.72): CollisionResolution {
    let x = px;
    let z = pz;
    let hit = false;
    let hitTag: string | null = null;
    let normalX = 0;
    let normalZ = 0;

    // 1. Pond water boundary pushback (keep rider on shore)
    const pdx = (x - POND.x) / (POND.rx + radius + 0.5);
    const pdz = (z - POND.z) / (POND.rz + radius + 0.5);
    const pDist = Math.hypot(pdx, pdz);
    if (pDist < 1) {
      const safeDist = pDist < 1e-4 ? 1 : pDist;
      const pushX = pdx / safeDist;
      const pushZ = pdz / safeDist;
      x = POND.x + pushX * (POND.rx + radius + 0.55);
      z = POND.z + pushZ * (POND.rz + radius + 0.55);
      hit = true;
      hitTag = 'pond';
      normalX = pushX;
      normalZ = pushZ;
    }

    // 2. Irrigation canal boundary pushback (except on the bridge)
    if (!isOnBridge(x, z)) {
      const cz = canalCenterZ(x);
      const dz = z - cz;
      const minHalf = CANAL.width * 0.5 + radius + 0.4;
      if (Math.abs(dz) < minHalf) {
        const sign = dz >= 0 ? 1 : -1;
        z = cz + sign * (minHalf + 0.05);
        hit = true;
        hitTag = 'canal';
        normalX = 0;
        normalZ = sign;
      }
    }

    // 3. Spatial grid colliders (buildings, trees, rocks, props)
    const cx0 = Math.floor((x - radius - 2) / this.cellSize);
    const cx1 = Math.floor((x + radius + 2) / this.cellSize);
    const cz0 = Math.floor((z - radius - 2) / this.cellSize);
    const cz1 = Math.floor((z + radius + 2) / this.cellSize);
    const seen = new Set<Collider>();

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const bucket = this.grid.get(this.cellKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const c = bucket[i];
          if (seen.has(c)) continue;
          seen.add(c);

          if (c.kind === 'circle') {
            const dx = x - c.x;
            const dz = z - c.z;
            const minD = c.r + radius;
            const dSq = dx * dx + dz * dz;
            if (dSq < minD * minD) {
              const d = Math.sqrt(dSq);
              const nx = d > 1e-4 ? dx / d : 1;
              const nz = d > 1e-4 ? dz / d : 0;
              const pen = minD - d;
              x += nx * pen;
              z += nz * pen;
              hit = true;
              hitTag = c.tag;
              normalX = nx;
              normalZ = nz;
            }
          } else {
            // Transform point into OBB local space
            const relX = x - c.x;
            const relZ = z - c.z;
            // Inverse rotate by -rotY
            const lx = relX * c.cos + relZ * c.sin;
            const lz = -relX * c.sin + relZ * c.cos;

            const clampedX = Math.max(-c.hx, Math.min(c.hx, lx));
            const clampedZ = Math.max(-c.hz, Math.min(c.hz, lz));
            let dx = lx - clampedX;
            let dz = lz - clampedZ;
            const dSq = dx * dx + dz * dz;

            if (dSq < radius * radius) {
              let pen: number;
              let lnx: number;
              let lnz: number;
              if (dSq > 1e-6) {
                const d = Math.sqrt(dSq);
                lnx = dx / d;
                lnz = dz / d;
                pen = radius - d;
              } else {
                // Inside box — push out nearest face
                const penX = c.hx - Math.abs(lx);
                const penZ = c.hz - Math.abs(lz);
                if (penX < penZ) {
                  lnx = lx >= 0 ? 1 : -1;
                  lnz = 0;
                  pen = penX + radius;
                } else {
                  lnx = 0;
                  lnz = lz >= 0 ? 1 : -1;
                  pen = penZ + radius;
                }
              }
              // Rotate normal back to world space
              const wnx = lnx * c.cos - lnz * c.sin;
              const wnz = lnx * c.sin + lnz * c.cos;
              x += wnx * pen;
              z += wnz * pen;
              hit = true;
              hitTag = c.tag;
              normalX = wnx;
              normalZ = wnz;
            }
          }
        }
      }
    }

    // 4. World perimeter containment
    const rFromOrigin = Math.hypot(x, z);
    if (rFromOrigin > PLAYABLE_RADIUS) {
      const nx = x / rFromOrigin;
      const nz = z / rFromOrigin;
      x = nx * PLAYABLE_RADIUS;
      z = nz * PLAYABLE_RADIUS;
      hit = true;
      hitTag = 'boundary';
      normalX = -nx;
      normalZ = -nz;
    }

    return { x, z, hit, hitTag, normalX, normalZ };
  }

  // Pull camera closer if a building or thick tree lies between anchor and camera
  clipCameraSegment(
    ax: number,
    az: number,
    cx: number,
    cz: number,
    camY: number
  ): { t: number } {
    let bestT = 1.0;
    const dx = cx - ax;
    const dz = cz - az;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 0.01) return { t: 1.0 };

    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const px = ax + dx * t;
      const pz = az + dz * t;
      const cellX = Math.floor(px / this.cellSize);
      const cellZ = Math.floor(pz / this.cellSize);
      const bucket = this.grid.get(this.cellKey(cellX, cellZ));
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const c = bucket[i];
        if (camY > c.height + 1.5) continue;
        if (c.kind === 'obb') {
          const relX = px - c.x;
          const relZ = pz - c.z;
          const lx = relX * c.cos + relZ * c.sin;
          const lz = -relX * c.sin + relZ * c.cos;
          if (Math.abs(lx) < c.hx + 0.5 && Math.abs(lz) < c.hz + 0.5) {
            bestT = Math.min(bestT, Math.max(0.28, (s - 1) / steps));
            break;
          }
        }
      }
    }
    return { t: bestT };
  }
}
