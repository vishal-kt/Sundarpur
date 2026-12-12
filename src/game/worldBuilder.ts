import * as THREE from 'three';
import type { CollisionWorld } from './collision';
import type { ProceduralTextures } from './textures';
import { createRng, clamp, smoothRange } from './rng';
import {
  BUILDINGS,
  BULLOCK_CART_POS,
  CANAL,
  HAND_PUMP_POS,
  MOTORBIKE_POS,
  POND,
  ROADS,
  TEMPLE_HILL,
  TRACTOR_POS,
  TRANSMISSION_TOWER,
  WINDMILLS,
  canalCenterZ,
  distanceToRoad,
  getRideHeight,
  getTerrainHeight,
  isInsideAnyField,
  pondNormalizedDist,
  type BuildingDef,
  type RoadDef,
} from './worldData';

export interface WorldHandles {
  root: THREE.Group;
  pondWater: THREE.Mesh;
  canalWater: THREE.Mesh;
  windmillRotors: THREE.Group[];
  templeFlag: THREE.Mesh;
  skyMesh: THREE.Mesh;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export interface WorldInteractable {
  id: string;
  label: string;
  message: string;
  x: number;
  z: number;
  radius: number;
  landmarkId?: string;
}

function buildSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(560, 28, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x2e78c8) },
      midColor: { value: new THREE.Color(0x78b9eb) },
      horizonColor: { value: new THREE.Color(0xdfeecf) },
      sunDir: { value: new THREE.Vector3(0.45, 0.56, -0.68).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.26, h));
        col = mix(col, topColor, smoothstep(0.22, 0.85, h));
        float sunAmt = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.94, 0.78) * pow(sunAmt, 14.0) * 0.28;
        col += vec3(1.0, 0.97, 0.88) * pow(sunAmt, 180.0) * 0.75;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  return mesh;
}

function buildTerrainMesh(shadowEnabled: boolean): THREE.Mesh {
  const size = 780;
  const segs = 160;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const pd = pondNormalizedDist(x, z);
    const cz = canalCenterZ(x);
    const cDist = Math.abs(z - cz);
    const roadInfo = distanceToRoad(x, z);
    const field = isInsideAnyField(x, z, 1.5);
    const distOrigin = Math.hypot(x, z);

    if (pd < 1.16) {
      // Pond mud / sandy shore transition
      const t = smoothRange(0.75, 1.16, pd);
      col.setHex(0x3a4d3c).lerp(new THREE.Color(0x8a7750), t);
    } else if (cDist < CANAL.width * 0.9) {
      col.setHex(0x5b583e);
    } else if (roadInfo.dist < roadInfo.halfWidth + 2.2) {
      // Dusty earthen shoulder next to roads
      const t = smoothRange(roadInfo.halfWidth, roadInfo.halfWidth + 2.2, roadInfo.dist);
      col.setHex(0x9a794c).lerp(new THREE.Color(0x4f7f34), t);
    } else if (field) {
      if (field.crop === 'mustard') col.setHex(0x637d2d);
      else if (field.crop === 'wheat') col.setHex(0x768937);
      else col.setHex(0x3f752c);
    } else if (y > 8.5) {
      // Rocky sunlit hilltop / distant ridge
      const t = smoothRange(8.5, 22, y);
      col.setHex(0x547838).lerp(new THREE.Color(0x887c5b), t * 0.72);
    } else {
      // Lush North Indian countryside pasture with subtle variation
      const patch = Math.sin(x * 0.035) * Math.cos(z * 0.032) * 0.5 + 0.5;
      col.setHex(0x46792e).lerp(new THREE.Color(0x638f39), patch * 0.65);
      if (distOrigin > 240) {
        const farT = smoothRange(240, 360, distOrigin);
        col.lerp(new THREE.Color(0x56774c), farT * 0.55);
      }
    }

    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = shadowEnabled;
  return mesh;
}

function buildRoadMesh(road: RoadDef, mat: THREE.MeshStandardMaterial): THREE.Mesh {
  const pts = road.points;
  const n = pts.length;
  const halfW = road.width * 0.5;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices: number[] = [];

  let distAccum = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    if (i > 0) {
      distAccum += Math.hypot(p.x - prev.x, p.z - prev.z);
    }
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    // Perpendicular right vector
    const rx = -tz;
    const rz = tx;

    const lx = p.x - rx * halfW;
    const lz = p.z - rz * halfW;
    const rrx = p.x + rx * halfW;
    const rrz = p.z + rz * halfW;

    const ly = getRideHeight(lx, lz) + 0.08;
    const ry = getRideHeight(rrx, rrz) + 0.08;
    const cy = getRideHeight(p.x, p.z) + 0.09;
    const finalLY = Math.max(ly, cy - 0.14);
    const finalRY = Math.max(ry, cy - 0.14);

    const vIdx = i * 6;
    positions[vIdx] = lx;
    positions[vIdx + 1] = finalLY;
    positions[vIdx + 2] = lz;

    positions[vIdx + 3] = rrx;
    positions[vIdx + 4] = finalRY;
    positions[vIdx + 5] = rrz;

    const uvIdx = i * 4;
    const vCoord = distAccum * 0.14;
    uvs[uvIdx] = 0;
    uvs[uvIdx + 1] = vCoord;
    uvs[uvIdx + 2] = 1;
    uvs[uvIdx + 3] = vCoord;

    if (i < n - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      // Upward-facing (+Y) winding for terrain road ribbon
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function buildPondAndCanal(
  textures: ProceduralTextures,
  root: THREE.Group,
  collision: CollisionWorld
): { pondWater: THREE.Mesh; canalWater: THREE.Mesh } {
  // Reflective village pond water surface
  const pondGeo = new THREE.CircleGeometry(1, 48);
  pondGeo.rotateX(-Math.PI / 2);
  pondGeo.scale(POND.rx + 1.8, 1, POND.rz + 1.8);

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1e7d96,
    roughness: 0.14,
    metalness: 0.25,
    bumpMap: textures.waterNormal,
    bumpScale: 0.12,
    transparent: true,
    opacity: 0.92,
  });

  const pondWater = new THREE.Mesh(pondGeo, waterMat);
  pondWater.position.set(POND.x, POND.waterY, POND.z);
  pondWater.receiveShadow = true;
  root.add(pondWater);

  // Stone ghat steps on west shore facing the road
  const ghatGroup = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc2b095, roughness: 0.88 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xd8c3a2, roughness: 0.82 });
  for (let s = 0; s < 5; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.34, 7.6), stoneMat);
    step.position.set(s * 0.92, 0.52 - s * 0.26, 0);
    step.receiveShadow = true;
    step.castShadow = true;
    ghatGroup.add(step);
  }
  // Small ghat side bollards
  for (const side of [-3.6, 3.6]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.35, 0.65), pillarMat);
    post.position.set(-0.3, 1.0, side);
    post.castShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.45, 4), stoneMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(-0.3, 1.88, side);
    ghatGroup.add(post, cap);
  }
  ghatGroup.position.set(POND.ghatX - 1.2, 0, POND.ghatZ);
  root.add(ghatGroup);

  // Lily pads & pink lotus blossoms on the pond
  const rng = createRng(551);
  const padGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.04, 12, 1, false, 0.25, Math.PI * 1.86);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x3f843a, roughness: 0.62 });
  const padCount = 46;
  const pads = new THREE.InstancedMesh(padGeo, padMat, padCount);
  const lotusGeo = new THREE.ConeGeometry(0.18, 0.22, 6);
  const lotusMat = new THREE.MeshStandardMaterial({ color: 0xf48fb1, roughness: 0.45 });
  const lotuses = new THREE.InstancedMesh(lotusGeo, lotusMat, 14);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  let lotusIdx = 0;

  for (let i = 0; i < padCount; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 0.35 + rng() * 0.56;
    const lx = POND.x + Math.cos(ang) * POND.rx * rad;
    const lz = POND.z + Math.sin(ang) * POND.rz * rad;
    dummy.position.set(lx, POND.waterY + 0.03, lz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const sc = 0.65 + rng() * 0.7;
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    pads.setMatrixAt(i, dummy.matrix);
    c.setHex(0x3f843a).offsetHSL((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.08);
    pads.setColorAt(i, c);

    if (lotusIdx < 14 && i % 3 === 0) {
      dummy.position.set(lx, POND.waterY + 0.14, lz);
      dummy.rotation.set(Math.PI, rng() * Math.PI, 0);
      dummy.scale.setScalar(0.85 + rng() * 0.45);
      dummy.updateMatrix();
      lotuses.setMatrixAt(lotusIdx++, dummy.matrix);
    }
  }
  pads.instanceMatrix.needsUpdate = true;
  if (pads.instanceColor) pads.instanceColor.needsUpdate = true;
  pads.computeBoundingSphere();
  lotuses.instanceMatrix.needsUpdate = true;
  lotuses.computeBoundingSphere();
  root.add(pads, lotuses);

  // Pond reeds clustered along the perimeter (leave ghat opening clear)
  const reedGeo = new THREE.CylinderGeometry(0.025, 0.05, 1.65, 5);
  reedGeo.translate(0, 0.82, 0);
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x5c7c32, roughness: 0.78 });
  const reedCount = 130;
  const reeds = new THREE.InstancedMesh(reedGeo, reedMat, reedCount);
  let rIdx = 0;
  for (let i = 0; i < reedCount; i++) {
    const ang = rng() * Math.PI * 2;
    const lx = POND.x + Math.cos(ang) * (POND.rx * (0.9 + rng() * 0.12));
    const lz = POND.z + Math.sin(ang) * (POND.rz * (0.9 + rng() * 0.12));
    // Skip ghat entrance area
    if (Math.hypot(lx - POND.ghatX, lz - POND.ghatZ) < 6.5) continue;
    const y = getTerrainHeight(lx, lz);
    dummy.position.set(lx, y - 0.1, lz);
    dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
    dummy.scale.set(1, 0.7 + rng() * 0.65, 1);
    dummy.updateMatrix();
    reeds.setMatrixAt(rIdx++, dummy.matrix);
  }
  reeds.count = rIdx;
  reeds.instanceMatrix.needsUpdate = true;
  reeds.computeBoundingSphere();
  root.add(reeds);

  // Irrigation Canal water ribbon
  const canalSegs = 64;
  const cPos = new Float32Array((canalSegs + 1) * 2 * 3);
  const cUvs = new Float32Array((canalSegs + 1) * 2 * 2);
  const cIdx: number[] = [];
  for (let i = 0; i <= canalSegs; i++) {
    const t = i / canalSegs;
    const x = -340 + t * 680;
    const cz = canalCenterZ(x);
    const hw = CANAL.width * 0.55;
    cPos[i * 6] = x;
    cPos[i * 6 + 1] = CANAL.waterY;
    cPos[i * 6 + 2] = cz - hw;
    cPos[i * 6 + 3] = x;
    cPos[i * 6 + 4] = CANAL.waterY;
    cPos[i * 6 + 5] = cz + hw;
    cUvs[i * 4] = t * 18;
    cUvs[i * 4 + 1] = 0;
    cUvs[i * 4 + 2] = t * 18;
    cUvs[i * 4 + 3] = 1;
    if (i < canalSegs) {
      const a = i * 2;
      cIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const canalGeo = new THREE.BufferGeometry();
  canalGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  canalGeo.setAttribute('uv', new THREE.BufferAttribute(cUvs, 2));
  canalGeo.setIndex(cIdx);
  canalGeo.computeVertexNormals();
  const canalWater = new THREE.Mesh(canalGeo, waterMat);
  root.add(canalWater);

  // Brick & concrete bridge over the canal on the main road
  const bridgeGroup = new THREE.Group();
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x9c4e38, roughness: 0.88 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xb6a389, roughness: 0.9 });
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(CANAL.bridgeHalfW * 2, 0.45, CANAL.bridgeHalfL * 2),
    deckMat
  );
  deck.position.set(0, 1.05, 0);
  deck.receiveShadow = true;
  deck.castShadow = true;
  bridgeGroup.add(deck);

  for (const side of [-CANAL.bridgeHalfW + 0.25, CANAL.bridgeHalfW - 0.25]) {
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 1.05, CANAL.bridgeHalfL * 2),
      brickMat
    );
    parapet.position.set(side, 1.65, 0);
    parapet.castShadow = true;
    bridgeGroup.add(parapet);
    // Register parapet colliders so bike stays on bridge deck
    collision.addBox(
      CANAL.bridgeX + side,
      CANAL.bridgeZ,
      0.65,
      CANAL.bridgeHalfL * 2,
      0,
      2.5,
      'bridge_wall'
    );
  }
  // Support piers dipping into canal bed
  for (const pz of [-4.2, 4.2]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(CANAL.bridgeHalfW * 2 - 0.4, 2.8, 1.4), brickMat);
    pier.position.set(0, -0.35, pz);
    bridgeGroup.add(pier);
  }
  bridgeGroup.position.set(CANAL.bridgeX, 0, CANAL.bridgeZ);
  root.add(bridgeGroup);

  return { pondWater, canalWater };
}

function buildWelcomeArch(textures: ProceduralTextures, collision: CollisionWorld): THREE.Group {
  const g = new THREE.Group();
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf0dfc1, roughness: 0.82 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xb84c27, roughness: 0.72 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xd99b38, roughness: 0.55 });

  const span = 9.4;
  for (const side of [-span * 0.5, span * 0.5]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 1.3), accentMat);
    base.position.set(side, 0.45, 0);
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.6, 0.95), pillarMat);
    col.position.set(side, 2.8, 0);
    col.castShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.65, 4), capMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(side, 5.42, 0);
    g.add(base, col, cap);
    collision.addCircle(side, 98, 0.75, 5.5, 'welcome_arch');
  }

  // Overhead beam & painted board
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.2, 0.38, 0.5), accentMat);
  beam.position.set(0, 4.95, 0);
  beam.castShadow = true;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 1.65, 0.2),
    [
      accentMat,
      accentMat,
      accentMat,
      accentMat,
      new THREE.MeshStandardMaterial({ map: textures.signWelcome, roughness: 0.55 }),
      new THREE.MeshStandardMaterial({ map: textures.signWelcome, roughness: 0.55 }),
    ]
  );
  board.position.set(0, 4.15, 0);
  board.castShadow = true;
  g.add(beam, board);

  const y = getRideHeight(0, 98);
  g.position.set(0, y, 98);
  return g;
}

function buildVillageBuilding(
  def: BuildingDef,
  textures: ProceduralTextures,
  collision: CollisionWorld
): THREE.Group {
  const g = new THREE.Group();
  const baseY = getTerrainHeight(def.x, def.z);
  const wallMat = new THREE.MeshStandardMaterial({
    color: def.wallColor,
    map: textures.plasterWall,
    roughness: 0.88,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: def.trimColor, roughness: 0.78 });
  const doorMat = new THREE.MeshStandardMaterial({ color: def.doorColor, roughness: 0.62 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.roofTiles,
    roughness: 0.85,
  });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x99866e, roughness: 0.92 });

  const h = def.kind === 'tea_stall' ? 3.2 : def.kind === 'kirana' ? 3.8 : 3.9;
  const w = def.w;
  const d = def.d;

  // Raised plinth foundation (extends slightly below terrain so slopes never create gaps)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 1.4, d + 1.4), plinthMat);
  plinth.position.set(0, -0.35, 0.35);
  plinth.receiveShadow = true;
  g.add(plinth);

  // Main house body
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.set(0, h * 0.5 + 0.32, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Decorative coloured horizontal trim band
  const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.32, d + 0.08), trimMat);
  band.position.set(0, h + 0.14, 0);
  g.add(band);

  // Roof style
  if (def.kind === 'house_tiled' || def.kind === 'tea_stall') {
    const roofH = def.kind === 'tea_stall' ? 1.25 : 1.75;
    const roofGeo = new THREE.ConeGeometry(Math.hypot(w, d) * 0.56, roofH, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, h + 0.32 + roofH * 0.5, 0);
    roof.scale.set(w / Math.max(w, d) + 0.15, 1, d / Math.max(w, d) + 0.15);
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);
  } else {
    // Traditional North Indian flat terrace with parapet wall
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.25, d + 0.5), plinthMat);
    slab.position.set(0, h + 0.42, 0);
    slab.castShadow = true;
    g.add(slab);
    const pThick = 0.22;
    const pH = 0.72;
    const pFront = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, pH, pThick), wallMat);
    pFront.position.set(0, h + 0.85, d * 0.5 + 0.1);
    const pBack = pFront.clone();
    pBack.position.z = -d * 0.5 - 0.1;
    const pLeft = new THREE.Mesh(new THREE.BoxGeometry(pThick, pH, d + 0.4), wallMat);
    pLeft.position.set(-w * 0.5 - 0.1, h + 0.85, 0);
    const pRight = pLeft.clone();
    pRight.position.x = w * 0.5 + 0.1;
    g.add(pFront, pBack, pLeft, pRight);
  }

  // Shaded Front Veranda / Chhajja awning + wooden/brick pillars
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.4, 0.16, 2.2),
    def.kind === 'tea_stall' ? new THREE.MeshStandardMaterial({ color: 0xb58d4d, roughness: 0.9 }) : trimMat
  );
  awning.position.set(0, h * 0.74, d * 0.5 + 0.95);
  awning.rotation.x = 0.2;
  awning.castShadow = true;
  g.add(awning);

  for (const px of [-w * 0.42, 0, w * 0.42]) {
    if (px === 0 && def.kind !== 'tea_stall' && def.kind !== 'kirana') continue;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, h * 0.68, 8), woodMat);
    pillar.position.set(px, h * 0.34 + 0.32, d * 0.5 + 1.85);
    pillar.castShadow = true;
    g.add(pillar);
  }

  // Painted Wooden Door with Jamb Frame
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.38, 0.18), woodMat);
  doorFrame.position.set(0, 1.5, d * 0.5 + 0.04);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.22, 0.22), doorMat);
  doorLeaf.position.set(0, 1.46, d * 0.5 + 0.06);
  g.add(doorFrame, doorLeaf);

  // Shuttered windows on either side of door
  for (const wx of [-w * 0.29, w * 0.29]) {
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.16), woodMat);
    winFrame.position.set(wx, 2.15, d * 0.5 + 0.04);
    const winShutter = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.2), doorMat);
    winShutter.position.set(wx, 2.15, d * 0.5 + 0.07);
    g.add(winFrame, winShutter);
  }

  // Front entry step
  const step = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.3, 0.8), plinthMat);
  step.position.set(0, 0.18, d * 0.5 + 1.3);
  g.add(step);

  // Special shop signboards & details
  if (def.kind === 'tea_stall' || def.kind === 'kirana') {
    const signTex = def.kind === 'tea_stall' ? textures.signTea : textures.signKirana;
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.82, 1.05, 0.14),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 })
    );
    signBoard.position.set(0, h + 0.05, d * 0.5 + 0.45);
    g.add(signBoard);

    if (def.kind === 'tea_stall') {
      // Wooden counter, kettle, and two rustic benches
      const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 0.72), woodMat);
      counter.position.set(-1.1, 0.82, d * 0.5 + 1.1);
      const kettle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.22, 0.35, 10),
        new THREE.MeshStandardMaterial({ color: 0xbcc4ca, metalness: 0.82, roughness: 0.28 })
      );
      kettle.position.set(-1.5, 1.48, d * 0.5 + 1.1);
      g.add(counter, kettle);

      for (const bz of [d * 0.5 + 2.7, d * 0.5 + 3.8]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.52), woodMat);
        bench.position.set(1.2, 0.55, bz);
        const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.42), woodMat);
        leg1.position.set(0.2, 0.27, bz);
        const leg2 = leg1.clone();
        leg2.position.x = 2.2;
        g.add(bench, leg1, leg2);
      }
    } else {
      // Grain sacks stacked neatly outside Kirana shop
      const sackMat = new THREE.MeshStandardMaterial({ color: 0xc9ab76, roughness: 0.94 });
      for (let s = 0; s < 4; s++) {
        const sack = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), sackMat);
        sack.scale.set(0.9, 1.25, 0.8);
        sack.position.set(-w * 0.34 + (s % 2) * 0.72, 0.72 + Math.floor(s / 2) * 0.65, d * 0.5 + 1.15);
        g.add(sack);
      }
    }
  }

  g.position.set(def.x, baseY, def.z);
  g.rotation.y = def.rotY;

  // Register OBB collider slightly padded for clean riding
  collision.addBox(def.x, def.z, w + 0.9, d + 1.8, def.rotY, h + 1.5, `building:${def.id}`);
  return g;
}

function buildTempleFort(collision: CollisionWorld): { group: THREE.Group; flag: THREE.Mesh } {
  const g = new THREE.Group();
  const baseY = getTerrainHeight(TEMPLE_HILL.x, TEMPLE_HILL.z);

  const sandstone = new THREE.MeshStandardMaterial({ color: 0xd9a76e, roughness: 0.82 });
  const darkStone = new THREE.MeshStandardMaterial({ color: 0xb67d4c, roughness: 0.86 });
  const redSandstone = new THREE.MeshStandardMaterial({ color: 0xb05737, roughness: 0.8 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6b53c,
    metalness: 0.82,
    roughness: 0.24,
  });

  // Grand terraced fort plinth
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(28, 3.6, 26), darkStone);
  base1.position.set(0, 1.2, 0);
  base1.castShadow = true;
  base1.receiveShadow = true;
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(22, 2.2, 20), sandstone);
  base2.position.set(0, 3.9, 0);
  base2.castShadow = true;
  g.add(base1, base2);

  // Corner fort bastions with domed chhatris
  for (const bx of [-13.2, 13.2]) {
    for (const bz of [-12.2, 12.2]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.6, 7.2, 10), redSandstone);
      tower.position.set(bx, 3.6, bz);
      tower.castShadow = true;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.9, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), sandstone);
      dome.position.set(bx, 7.1, bz);
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 8), goldMat);
      finial.position.set(bx, 9.2, bz);
      g.add(tower, dome, finial);
    }
  }

  // Main Sanctum + Layered Nagara Shikhara Spire (dramatic horizon silhouette!)
  const sanctum = new THREE.Mesh(new THREE.BoxGeometry(10.5, 6.4, 10.5), sandstone);
  sanctum.position.set(0, 8.1, -1.5);
  sanctum.castShadow = true;
  g.add(sanctum);

  const tierCount = 6;
  for (let t = 0; t < tierCount; t++) {
    const frac = t / tierCount;
    const w = 9.4 * (1 - frac * 0.68);
    const tierH = 2.05;
    const tier = new THREE.Mesh(
      new THREE.BoxGeometry(w, tierH, w),
      t % 2 === 0 ? redSandstone : sandstone
    );
    tier.position.set(0, 12.0 + t * (tierH - 0.15), -1.5);
    tier.castShadow = true;
    g.add(tier);
  }
  // Ribbed Amalaka disc & Golden Kalasha finial
  const amalaka = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.65, 8, 16), darkStone);
  amalaka.rotation.x = Math.PI / 2;
  amalaka.position.set(0, 23.6, -1.5);
  const kalasha = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.8, 10), goldMat);
  kalasha.position.set(0, 25.4, -1.5);
  g.add(amalaka, kalasha);

  // Front Mandapa (pillared entrance pavilion) with pyramidal roof
  const mandapaRoof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 4.8, 4), redSandstone);
  mandapaRoof.rotation.y = Math.PI / 4;
  mandapaRoof.position.set(0, 12.2, 6.2);
  mandapaRoof.castShadow = true;
  g.add(mandapaRoof);

  for (const px of [-3.2, 0, 3.2]) {
    if (px === 0) continue;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 5.2, 8), sandstone);
    p.position.set(px, 7.6, 8.6);
    p.castShadow = true;
    g.add(p);
  }

  // Sweeping Southern Entry Steps
  for (let s = 0; s < 8; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.65, 1.35), darkStone);
    step.position.set(0, 4.4 - s * 0.58, 12.8 + s * 1.15);
    g.add(step);
  }

  // Fluttering saffron flag atop the shikhara
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.6, 6), goldMat);
  pole.position.set(0.3, 27.2, -1.5);
  const flagGeo = new THREE.PlaneGeometry(3.8, 1.6, 6, 1);
  flagGeo.translate(1.9, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0xff6b1a,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const flag = new THREE.Mesh(flagGeo, flagMat);
  flag.position.set(0.3, 28.6, -1.5);
  g.add(pole, flag);

  g.position.set(TEMPLE_HILL.x, baseY - 0.6, TEMPLE_HILL.z);
  collision.addBox(TEMPLE_HILL.x, TEMPLE_HILL.z, 29, 27, 0, 14, 'temple_fort');

  return { group: g, flag };
}

function buildTractor(collision: CollisionWorld): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc82820, roughness: 0.36, metalness: 0.28 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.5, metalness: 0.55 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe8b838, roughness: 0.42, metalness: 0.3 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd0d6dc, roughness: 0.22, metalness: 0.88 });

  // Engine hood & chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 3.2), darkMetal);
  chassis.position.set(0, 0.95, 0);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.95, 1.95), redMat);
  hood.position.set(0, 1.52, -0.65);
  hood.castShadow = true;
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.8, 0.14), chromeMat);
  grille.position.set(0, 1.5, -1.62);

  // Tall exhaust stack
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.35, 8), darkMetal);
  exhaust.position.set(0.45, 2.35, -1.05);

  // Driver seat, steering column, mudguards & sun canopy
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.55), darkMetal);
  seat.position.set(0, 1.62, 0.72);
  const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.9, 6), darkMetal);
  steerCol.position.set(0, 1.95, 0.15);
  steerCol.rotation.x = 0.42;
  const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 14), darkMetal);
  steerWheel.position.set(0, 2.32, 0.34);
  steerWheel.rotation.x = Math.PI * 0.35;

  // Rear fenders
  for (const sx of [-0.95, 0.95]) {
    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 1.35), redMat);
    fender.position.set(sx, 1.95, 0.82);
    g.add(fender);
  }

  // Large ribbed rear tyres + yellow hubs
  const rearTyreGeo = new THREE.CylinderGeometry(0.84, 0.84, 0.46, 16);
  rearTyreGeo.rotateZ(Math.PI / 2);
  const rearRimGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.5, 12);
  rearRimGeo.rotateZ(Math.PI / 2);
  for (const sx of [-0.96, 0.96]) {
    const tyre = new THREE.Mesh(rearTyreGeo, tyreMat);
    tyre.position.set(sx, 0.84, 0.84);
    tyre.castShadow = true;
    const rim = new THREE.Mesh(rearRimGeo, rimMat);
    rim.position.set(sx, 0.84, 0.84);
    g.add(tyre, rim);
  }

  // Smaller front tyres
  const frontTyreGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.28, 14);
  frontTyreGeo.rotateZ(Math.PI / 2);
  const frontRimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.32, 10);
  frontRimGeo.rotateZ(Math.PI / 2);
  for (const sx of [-0.78, 0.78]) {
    const tyre = new THREE.Mesh(frontTyreGeo, tyreMat);
    tyre.position.set(sx, 0.46, -1.25);
    tyre.castShadow = true;
    const rim = new THREE.Mesh(frontRimGeo, rimMat);
    rim.position.set(sx, 0.46, -1.25);
    g.add(tyre, rim);
  }

  // Headlights
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffe49c,
    emissiveIntensity: 0.3,
    roughness: 0.2,
  });
  for (const sx of [-0.62, 0.62]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 10), lampMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(sx, 1.52, -1.55);
    g.add(lamp);
  }

  g.add(chassis, hood, grille, exhaust, seat, steerCol, steerWheel);
  const y = getTerrainHeight(TRACTOR_POS.x, TRACTOR_POS.z);
  g.position.set(TRACTOR_POS.x, y, TRACTOR_POS.z);
  g.rotation.y = TRACTOR_POS.rotY;
  collision.addBox(TRACTOR_POS.x, TRACTOR_POS.z, 2.6, 3.8, TRACTOR_POS.rotY, 2.8, 'tractor');
  return g;
}

function buildBullockCart(collision: CollisionWorld): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x7c512d, roughness: 0.86 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x52331b, roughness: 0.9 });
  const sackMat = new THREE.MeshStandardMaterial({ color: 0xd0b47c, roughness: 0.95 });

  // Plank bed
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 2.7), wood);
  bed.position.set(0, 0.92, 0);
  bed.castShadow = true;
  g.add(bed);

  // Side rails
  for (const sx of [-0.84, 0.84]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 2.65), darkWood);
    rail.position.set(sx, 1.25, 0);
    g.add(rail);
  }
  // Yoke shafts
  for (const sx of [-0.48, 0.48]) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.2, 6), wood);
    shaft.rotation.x = Math.PI / 2 + 0.14;
    shaft.position.set(sx, 0.72, -2.2);
    g.add(shaft);
  }
  const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.5, 6), darkWood);
  yoke.rotation.z = Math.PI / 2;
  yoke.position.set(0, 0.58, -3.2);
  g.add(yoke);

  // Two large spoked wooden wheels
  for (const sx of [-1.02, 1.02]) {
    const wheelGroup = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.06, 8, 18), darkWood);
    rim.rotation.y = Math.PI / 2;
    wheelGroup.add(rim);
    for (let s = 0; s < 6; s++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.52, 5), wood);
      spoke.rotation.x = (s * Math.PI) / 6;
      wheelGroup.add(spoke);
    }
    wheelGroup.position.set(sx, 0.78, 0.1);
    wheelGroup.castShadow = true;
    g.add(wheelGroup);
  }

  // Loaded grain sacks
  for (let i = 0; i < 3; i++) {
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), sackMat);
    sack.scale.set(1.1, 0.72, 1.25);
    sack.position.set((i - 1) * 0.45, 1.28, (i % 2) * 0.45 - 0.15);
    g.add(sack);
  }

  const y = getTerrainHeight(BULLOCK_CART_POS.x, BULLOCK_CART_POS.z);
  g.position.set(BULLOCK_CART_POS.x, y, BULLOCK_CART_POS.z);
  g.rotation.y = BULLOCK_CART_POS.rotY;
  collision.addBox(BULLOCK_CART_POS.x, BULLOCK_CART_POS.z, 2.4, 3.6, BULLOCK_CART_POS.rotY, 2.0, 'bullock_cart');
  return g;
}

function buildParkedMotorbike(collision: CollisionWorld): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1f3d7a, roughness: 0.3, metalness: 0.45 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.2, metalness: 0.88 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.92 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x262220, roughness: 0.75 });

  for (const wz of [-0.62, 0.62]) {
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.07, 8, 16), rubber);
    tyre.rotation.y = Math.PI / 2;
    tyre.position.set(0, 0.34, wz);
    g.add(tyre);
  }
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.62), bodyMat);
  tank.position.set(0, 0.84, -0.15);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.72), seatMat);
  seat.position.set(0, 0.78, 0.38);
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.42), chrome);
  engine.position.set(0, 0.48, 0.02);
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 6), chrome);
  fork.position.set(0, 0.68, -0.5);
  fork.rotation.x = -0.32;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 6), chrome);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.02, -0.42);

  g.add(tank, seat, engine, fork, bar);
  g.rotation.z = 0.14; // resting on kickstand
  const y = getTerrainHeight(MOTORBIKE_POS.x, MOTORBIKE_POS.z);
  g.position.set(MOTORBIKE_POS.x, y, MOTORBIKE_POS.z);
  g.rotation.y = MOTORBIKE_POS.rotY;
  collision.addCircle(MOTORBIKE_POS.x, MOTORBIKE_POS.z, 0.9, 1.4, 'motorbike');
  return g;
}

function buildHandPump(collision: CollisionWorld): THREE.Group {
  const g = new THREE.Group();
  const concrete = new THREE.MeshStandardMaterial({ color: 0xb7b0a4, roughness: 0.92 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2f5e4e, roughness: 0.48, metalness: 0.55 });
  const water = new THREE.MeshStandardMaterial({ color: 0x3b96ac, roughness: 0.15, metalness: 0.2 });

  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.55, 0.24, 16), concrete);
  pad.position.y = 0.12;
  pad.receiveShadow = true;
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12), water);
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(0.45, 0.25, 0.2);

  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.15, 10), iron);
  stand.position.y = 0.8;
  stand.castShadow = true;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.36, 10), iron);
  head.position.y = 1.48;
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.42, 8), iron);
  spout.rotation.z = -1.1;
  spout.position.set(0.24, 1.28, 0);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.85, 8), iron);
  handle.rotation.z = 0.65;
  handle.position.set(-0.32, 1.42, 0);

  g.add(pad, puddle, stand, head, spout, handle);
  const y = getTerrainHeight(HAND_PUMP_POS.x, HAND_PUMP_POS.z);
  g.position.set(HAND_PUMP_POS.x, y, HAND_PUMP_POS.z);
  collision.addCircle(HAND_PUMP_POS.x, HAND_PUMP_POS.z, 1.25, 2.0, 'hand_pump');
  return g;
}

function buildVillageProps(root: THREE.Group, collision: CollisionWorld): void {
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4f2c, roughness: 0.84 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd4ba84, roughness: 0.94 });
  const strawMat = new THREE.MeshStandardMaterial({ color: 0xd8b55c, roughness: 0.95 });
  const clayMat = new THREE.MeshStandardMaterial({ color: 0xb95b36, roughness: 0.78 });

  // Charpais (traditional woven village cots)
  const charpaiSpots = [
    { x: -16.8, z: 72.5, r: 0.4 },
    { x: -29.5, z: 10.5, r: -0.2 },
    { x: -33.5, z: 23.0, r: 0.8 },
    { x: 47.0, z: 91.5, r: -0.5 },
  ];
  for (const sp of charpaiSpots) {
    const cg = new THREE.Group();
    const matMesh = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 1.9), ropeMat);
    matMesh.position.y = 0.48;
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.1, 0.1), woodMat);
    f1.position.set(0, 0.48, 0.95);
    const f2 = f1.clone();
    f2.position.z = -0.95;
    cg.add(matMesh, f1, f2);
    for (const lx of [-0.52, 0.52]) {
      for (const lz of [-0.9, 0.9]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.48, 6), woodMat);
        leg.position.set(lx, 0.24, lz);
        cg.add(leg);
      }
    }
    cg.position.set(sp.x, getTerrainHeight(sp.x, sp.z), sp.z);
    cg.rotation.y = sp.r;
    root.add(cg);
    collision.addCircle(sp.x, sp.z, 0.95, 1.0, 'charpai');
  }

  // Conical village haystacks (bhusa / bitora)
  const haySpots = [
    { x: 58, z: 86, s: 1.1 },
    { x: 64, z: 91, s: 0.9 },
    { x: 96, z: 48, s: 1.2 },
    { x: -58, z: 22, s: 1.05 },
    { x: -64, z: -32, s: 1.15 },
    { x: 42, z: -26, s: 0.95 },
  ];
  for (const hs of haySpots) {
    const hg = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.7 * hs.s, 1.9 * hs.s, 1.1 * hs.s, 12), strawMat);
    base.position.y = 0.55 * hs.s;
    base.castShadow = true;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.8 * hs.s, 2.2 * hs.s, 12), strawMat);
    cone.position.y = 2.1 * hs.s;
    cone.castShadow = true;
    hg.add(base, cone);
    hg.position.set(hs.x, getTerrainHeight(hs.x, hs.z), hs.z);
    root.add(hg);
    collision.addCircle(hs.x, hs.z, 1.95 * hs.s, 3.0, 'haystack');
  }

  // Clay water pots (Matkas via LatheGeometry) clustered near houses & hand pump
  const potProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.14, 0.02),
    new THREE.Vector2(0.24, 0.16),
    new THREE.Vector2(0.22, 0.34),
    new THREE.Vector2(0.11, 0.44),
    new THREE.Vector2(0.15, 0.5),
  ];
  const potGeo = new THREE.LatheGeometry(potProfile, 12);
  const potSpots = [
    { x: -19.2, z: 25.5 },
    { x: -19.7, z: 24.9 },
    { x: -17.5, z: 79.5 },
    { x: -20.5, z: 6.5 },
    { x: -34.0, z: 29.0 },
  ];
  for (const ps of potSpots) {
    const pot = new THREE.Mesh(potGeo, clayMat);
    pot.position.set(ps.x, getTerrainHeight(ps.x, ps.z), ps.z);
    pot.castShadow = true;
    root.add(pot);
  }
}

function buildPowerLinesAndTower(root: THREE.Group, collision: CollisionWorld): void {
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x9fa3a6, roughness: 0.9 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x6f777f, roughness: 0.45, metalness: 0.65 });
  const insulatorMat = new THREE.MeshStandardMaterial({ color: 0xd9e8ee, roughness: 0.25 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x262a2e });

  // Roadside concrete electricity poles along the east shoulder of the main road
  const poleCoords: Array<{ x: number; z: number }> = [
    { x: 10.2, z: 148 },
    { x: 9.8, z: 112 },
    { x: 6.5, z: 80 },
    { x: -1.8, z: 46 },
    { x: -2.2, z: 14 },
    { x: 8.5, z: -18 },
    { x: 18.0, z: -50 },
    { x: 19.5, z: -98 },
    { x: 18.0, z: -134 },
  ];

  const wireAnchorsLeft: THREE.Vector3[] = [];
  const wireAnchorsRight: THREE.Vector3[] = [];

  for (let i = 0; i < poleCoords.length; i++) {
    const pc = poleCoords[i];
    const y = getTerrainHeight(pc.x, pc.z);
    const pg = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 9.5, 0.24), concreteMat);
    pole.position.y = 4.75;
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.14), steelMat);
    arm.position.y = 8.9;
    pg.add(pole, arm);

    for (const ox of [-0.9, 0.9]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.24, 6), insulatorMat);
      ins.position.set(ox, 9.08, 0);
      pg.add(ins);
    }

    pg.position.set(pc.x, y, pc.z);
    root.add(pg);
    collision.addCircle(pc.x, pc.z, 0.35, 9.5, 'power_pole');

    wireAnchorsLeft.push(new THREE.Vector3(pc.x - 0.9, y + 9.15, pc.z));
    wireAnchorsRight.push(new THREE.Vector3(pc.x + 0.9, y + 9.15, pc.z));
  }

  // Sagging overhead catenary wires between consecutive poles
  const addWireSpan = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
    const pts: THREE.Vector3[] = [];
    const segs = 10;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      pts.push(p);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    root.add(new THREE.Line(geo, wireMat));
  };

  for (let i = 0; i < wireAnchorsLeft.length - 1; i++) {
    addWireSpan(wireAnchorsLeft[i], wireAnchorsLeft[i + 1], 0.95);
    addWireSpan(wireAnchorsRight[i], wireAnchorsRight[i + 1], 0.95);
  }

  // Tall Tapered Lattice Steel Transmission Tower (iconic horizon silhouette)
  const towerG = new THREE.Group();
  const tx = TRANSMISSION_TOWER.x;
  const tz = TRANSMISSION_TOWER.z;
  const ty = getTerrainHeight(tx, tz);
  const towerH = 30;
  const baseHalf = 3.2;
  const topHalf = 0.85;

  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  // Four tapered corner legs
  for (const [cx, cz] of corners) {
    const p0 = new THREE.Vector3(cx * baseHalf, 0, cz * baseHalf);
    const p1 = new THREE.Vector3(cx * topHalf, towerH, cz * topHalf);
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, dir.length(), 6), steelMat);
    leg.position.copy(p0).addScaledVector(dir, 0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    towerG.add(leg);
  }

  // Horizontal & X-bracing tiers up the lattice
  const levels = 6;
  for (let l = 0; l < levels; l++) {
    const y0 = (l / levels) * towerH;
    const y1 = ((l + 1) / levels) * towerH;
    const r0 = baseHalf + (topHalf - baseHalf) * (l / levels);
    const r1 = baseHalf + (topHalf - baseHalf) * ((l + 1) / levels);
    const ring = new THREE.Mesh(new THREE.BoxGeometry(r1 * 2, 0.14, r1 * 2), steelMat);
    ring.position.y = y1;
    // Hollow ring illusion via 4 edge beams instead of solid box
    towerG.remove(ring);
    for (let e = 0; e < 4; e++) {
      const [ax, az] = corners[e];
      const [bx, bz] = corners[(e + 1) % 4];
      const a0 = new THREE.Vector3(ax * r0, y0, az * r0);
      const b1 = new THREE.Vector3(bx * r1, y1, bz * r1);
      const d1 = new THREE.Vector3().subVectors(b1, a0);
      const brace1 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, d1.length(), 5), steelMat);
      brace1.position.copy(a0).addScaledVector(d1, 0.5);
      brace1.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d1.clone().normalize());
      towerG.add(brace1);

      const b0 = new THREE.Vector3(bx * r0, y0, bz * r0);
      const a1 = new THREE.Vector3(ax * r1, y1, az * r1);
      const d2 = new THREE.Vector3().subVectors(a1, b0);
      const brace2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, d2.length(), 5), steelMat);
      brace2.position.copy(b0).addScaledVector(d2, 0.5);
      brace2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d2.clone().normalize());
      towerG.add(brace2);
    }
  }

  // Three horizontal steel cross-arms with insulators
  for (const [armY, armSpan] of [
    [19.5, 9.5],
    [24.5, 11.2],
    [29.0, 7.6],
  ]) {
    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(armSpan, 0.28, 0.36), steelMat);
    crossArm.position.y = armY;
    towerG.add(crossArm);
    for (const side of [-armSpan * 0.48, armSpan * 0.48]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.0, 6), insulatorMat);
      ins.position.set(side, armY - 0.55, 0);
      towerG.add(ins);
    }
  }

  towerG.position.set(tx, ty, tz);
  root.add(towerG);
  collision.addCircle(tx, tz, 3.6, towerH, 'transmission_tower');
}

function buildWindmills(root: THREE.Group, collision: CollisionWorld): THREE.Group[] {
  const rotors: THREE.Group[] = [];
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xeef1f3, roughness: 0.42, metalness: 0.18 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fa, roughness: 0.35 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xc94228, roughness: 0.45 });

  for (const wm of WINDMILLS) {
    const wg = new THREE.Group();
    const y = getTerrainHeight(wm.x, wm.z);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.98, 28, 12), towerMat);
    mast.position.y = 14;
    mast.castShadow = true;
    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.3, 2.8), towerMat);
    nacelle.position.set(0, 28.2, 0);
    const hub = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.4, 10), accentMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0, 28.2, 1.85);

    const rotor = new THREE.Group();
    rotor.position.set(0, 28.2, 1.55);
    for (let b = 0; b < 3; b++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (b * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.58, 10.5, 0.14), bladeMat);
      blade.position.y = 5.4;
      blade.rotation.y = 0.18;
      bladeWrap.add(blade);
      rotor.add(bladeWrap);
    }

    wg.add(mast, nacelle, hub, rotor);
    wg.position.set(wm.x, y, wm.z);
    wg.rotation.y = Math.atan2(-wm.x, -wm.z); // face toward village valley
    root.add(wg);
    rotors.push(rotor);
    collision.addCircle(wm.x, wm.z, 1.4, 28, 'windmill');
  }

  return rotors;
}

function buildDistantMountainRing(root: THREE.Group): void {
  const rng = createRng(909);
  const mountainMat = new THREE.MeshStandardMaterial({
    color: 0x7a9a92,
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true,
  });

  const peaks = 34;
  for (let i = 0; i < peaks; i++) {
    const ang = (i / peaks) * Math.PI * 2 + rng() * 0.09;
    const dist = 395 + rng() * 60;
    const h = 42 + rng() * 58;
    const rad = 52 + rng() * 44;
    const geo = new THREE.ConeGeometry(rad, h, 7);
    const mesh = new THREE.Mesh(geo, mountainMat);
    mesh.position.set(Math.cos(ang) * dist, h * 0.42 - 6, Math.sin(ang) * dist);
    mesh.rotation.y = rng() * Math.PI;
    root.add(mesh);
  }
}

export function buildWorld(
  textures: ProceduralTextures,
  collision: CollisionWorld,
  shadowEnabled: boolean
): { handles: WorldHandles; interactables: WorldInteractable[] } {
  const root = new THREE.Group();
  const interactables: WorldInteractable[] = [];

  // 1. Sky Dome
  const skyMesh = buildSkyDome();
  root.add(skyMesh);

  // 2. Terrain
  const terrain = buildTerrainMesh(shadowEnabled);
  root.add(terrain);

  // 3. Procedural Earthen Dirt Roads
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.dirtRoad,
    bumpMap: textures.dirtBump,
    bumpScale: 0.08,
    roughness: 0.94,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  for (const r of ROADS) {
    root.add(buildRoadMesh(r, roadMat));
  }

  // 4. Pond (Kamal Talab), Ghat, Reeds, Lily Pads, Irrigation Canal & Bridge
  const { pondWater, canalWater } = buildPondAndCanal(textures, root, collision);

  // 5. Village Welcome Arch
  root.add(buildWelcomeArch(textures, collision));

  // 6. Village Houses, Chai Stall, Kirana Shop
  for (const b of BUILDINGS) {
    root.add(buildVillageBuilding(b, textures, collision));
  }

  // 7. Hilltop Indian Temple / Fort Landmark
  const { group: templeGroup, flag: templeFlag } = buildTempleFort(collision);
  root.add(templeGroup);

  // 8. Environmental Vehicles & Village Props
  root.add(buildTractor(collision));
  root.add(buildBullockCart(collision));
  root.add(buildParkedMotorbike(collision));
  root.add(buildHandPump(collision));
  buildVillageProps(root, collision);

  // 9. Power Lines, Transmission Tower, Windmills & Distant Mountains
  buildPowerLinesAndTower(root, collision);
  const windmillRotors = buildWindmills(root, collision);
  buildDistantMountainRing(root);

  // Register interactive world landmarks & objects
  interactables.push(
    {
      id: 'interact_tea_stall',
      label: 'Ramu Chai Tapri',
      message: 'Ramu serves steaming ginger masala chai in an earthen kulhad. Warm and sweet!',
      x: -11.2,
      z: 78,
      radius: 7.5,
      landmarkId: 'tea_stall',
    },
    {
      id: 'interact_hand_pump',
      label: 'Village Hand Pump',
      message: 'Cold, clear groundwater splashes onto the stone slab of Sundarpur Chowk.',
      x: HAND_PUMP_POS.x,
      z: HAND_PUMP_POS.z,
      radius: 5.5,
      landmarkId: 'village',
    },
    {
      id: 'interact_pond_ghat',
      label: 'Kamal Talab Ghat',
      message: 'Gentle ripples cross Kamal Talab while ducks glide past blooming pink lotuses.',
      x: POND.ghatX - 1.0,
      z: POND.ghatZ,
      radius: 8.5,
      landmarkId: 'pond',
    },
    {
      id: 'interact_tractor',
      label: 'Village Farm Tractor',
      message: 'A sturdy red farm tractor parked beside the golden mustard fields.',
      x: TRACTOR_POS.x,
      z: TRACTOR_POS.z,
      radius: 6.5,
      landmarkId: 'farms',
    },
    {
      id: 'interact_kirana',
      label: 'Sundarpur Kirana Store',
      message: 'Jute sacks of wheat, jaggery, spices, and fresh village produce line the veranda.',
      x: -24,
      z: 7.8,
      radius: 6.5,
      landmarkId: 'village',
    },
    {
      id: 'interact_temple',
      label: 'Suryagarh Hilltop Mandir',
      message: 'From the sandstone steps of Suryagarh Mandir, the entire valley of Sundarpur shines below.',
      x: TEMPLE_HILL.x,
      z: TEMPLE_HILL.z + 18,
      radius: 14,
      landmarkId: 'temple',
    }
  );

  // Flag vertex base positions for wave flutter
  const flagPos = templeFlag.geometry.attributes.position as THREE.BufferAttribute;
  const flagBaseZ = new Float32Array(flagPos.count);
  for (let i = 0; i < flagPos.count; i++) flagBaseZ[i] = flagPos.getZ(i);

  const update = (dt: number, elapsed: number) => {
    // Animate water ripple UV scroll
    textures.waterNormal.offset.x = (elapsed * 0.025) % 1;
    textures.waterNormal.offset.y = (elapsed * 0.018) % 1;

    // Slowly rotate windmill blades
    for (let i = 0; i < windmillRotors.length; i++) {
      windmillRotors[i].rotation.z -= dt * (0.48 + i * 0.07);
    }

    // Gentle saffron flag flutter
    for (let i = 0; i < flagPos.count; i++) {
      const fx = flagPos.getX(i);
      const wave = Math.sin(elapsed * 4.5 - fx * 1.4) * 0.22 * clamp(fx / 3.8, 0, 1);
      flagPos.setZ(i, flagBaseZ[i] + wave);
    }
    flagPos.needsUpdate = true;
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  };

  return {
    handles: {
      root,
      pondWater,
      canalWater,
      windmillRotors,
      templeFlag,
      skyMesh,
      update,
      dispose,
    },
    interactables,
  };
}
