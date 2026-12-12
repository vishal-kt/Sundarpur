import * as THREE from 'three';
import type { CollisionWorld } from './collision';
import { createRng } from './rng';
import {
  BUILDINGS,
  FIELDS,
  PLAYABLE_RADIUS,
  POND,
  TEMPLE_HILL,
  distanceToRoad,
  getTerrainHeight,
  isInsideAnyField,
  isInsideCanalWater,
  isInsidePondWater,
} from './worldData';

export type QualityLevel = 'low' | 'medium' | 'high';

export interface EnvironmentSystem {
  root: THREE.Group;
  setQuality: (q: QualityLevel) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

interface BirdActor {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  centerX: number;
  centerZ: number;
  radius: number;
  alt: number;
  speed: number;
  phase: number;
}

export function createEnvironment(
  collision: CollisionWorld,
  initialQuality: QualityLevel
): EnvironmentSystem {
  const root = new THREE.Group();
  const rng = createRng(2026);
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // --- 1. COMPOSITE INDIAN TREES (Instanced Trunks, Limbs & Multi-Cluster Canopies) ---
  // Generate deterministic tree placements avoiding roads, buildings, pond, canal, fields, and temple
  interface TreeSpot {
    x: number;
    z: number;
    scale: number;
    kind: 'neem' | 'mango' | 'banyan' | 'peepal';
    rot: number;
  }
  const treeSpots: TreeSpot[] = [
    // Curated scenic framing trees near village entrance, pond, and courtyard
    { x: -12, z: 105, scale: 1.15, kind: 'neem', rot: 0.4 },
    { x: 14, z: 96, scale: 1.25, kind: 'mango', rot: 1.2 },
    { x: 18, z: 68, scale: 1.3, kind: 'banyan', rot: 2.1 },
    { x: 56, z: 54, scale: 1.18, kind: 'peepal', rot: 0.8 },
    { x: 46, z: 16, scale: 1.28, kind: 'mango', rot: 1.9 },
    { x: -16, z: 36, scale: 1.38, kind: 'banyan', rot: 0.2 },
    { x: -32, z: 46, scale: 1.1, kind: 'neem', rot: 2.7 },
    { x: -6, z: -4, scale: 1.22, kind: 'peepal', rot: 1.5 },
    { x: -46, z: -26, scale: 1.25, kind: 'banyan', rot: 0.9 },
    { x: 24, z: -32, scale: 1.15, kind: 'neem', rot: 2.3 },
    { x: -24, z: -68, scale: 1.12, kind: 'mango', rot: 0.5 },
    { x: 34, z: -66, scale: 1.2, kind: 'peepal', rot: 1.7 },
    { x: -14, z: -102, scale: 1.18, kind: 'neem', rot: 2.8 },
    { x: 38, z: -108, scale: 1.24, kind: 'mango', rot: 1.1 },
  ];

  const treeKinds: Array<TreeSpot['kind']> = ['neem', 'mango', 'banyan', 'peepal'];
  for (let i = 0; i < 260; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 28 + Math.sqrt(rng()) * (PLAYABLE_RADIUS + 18);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;

    if (isInsidePondWater(x, z, 5.5)) continue;
    if (isInsideCanalWater(x, z, 5.5)) continue;
    if (distanceToRoad(x, z).dist < 6.5) continue;
    if (isInsideAnyField(x, z, 3.5)) continue;
    if (Math.hypot(x - TEMPLE_HILL.x, z - TEMPLE_HILL.z) < 28) continue;

    let tooClose = false;
    for (const b of BUILDINGS) {
      if (Math.hypot(x - b.x, z - b.z) < 9.5) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    for (const ts of treeSpots) {
      if (Math.hypot(x - ts.x, z - ts.z) < 8.5) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    treeSpots.push({
      x,
      z,
      scale: 0.78 + rng() * 0.65,
      kind: treeKinds[Math.floor(rng() * treeKinds.length)],
      rot: rng() * Math.PI * 2,
    });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 4.2, 7);
  trunkGeo.translate(0, 2.0, 0);
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.94 });
  const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, treeSpots.length);
  trunks.castShadow = true;
  trunks.receiveShadow = true;

  // Branch limbs (2 angled limbs per tree)
  const limbGeo = new THREE.CylinderGeometry(0.09, 0.17, 2.3, 6);
  limbGeo.translate(0, 1.15, 0);
  const limbs = new THREE.InstancedMesh(limbGeo, barkMat, treeSpots.length * 2);

  // Foliage clusters (4 sculpted faceted clusters per tree for natural stylized canopies)
  const foliageGeo = new THREE.IcosahedronGeometry(1.68, 1);
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.0,
    flatShading: true,
  });
  const canopies = new THREE.InstancedMesh(foliageGeo, foliageMat, treeSpots.length * 4);
  canopies.castShadow = true;
  canopies.receiveShadow = true;

  const paletteByKind: Record<TreeSpot['kind'], number> = {
    neem: 0x316c2b,
    mango: 0x265923,
    banyan: 0x3b712b,
    peepal: 0x4a7f31,
  };

  let limbIdx = 0;
  let canopyIdx = 0;

  for (let i = 0; i < treeSpots.length; i++) {
    const t = treeSpots[i];
    const y = getTerrainHeight(t.x, t.z);
    const s = t.scale;

    dummy.position.set(t.x, y - 0.15, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.set(s * (t.kind === 'banyan' ? 1.35 : 1), s, s * (t.kind === 'banyan' ? 1.35 : 1));
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    // Register trunk collision for trees inside playable zone
    if (Math.hypot(t.x, t.z) < PLAYABLE_RADIUS) {
      collision.addCircle(t.x, t.z, 0.52 * s, 5 * s, 'tree');
    }

    // Two diverging limbs
    for (let l = 0; l < 2; l++) {
      const la = t.rot + l * Math.PI + 0.5;
      dummy.position.set(t.x, y + 2.8 * s, t.z);
      dummy.rotation.set(0.55, la, 0.38);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      limbs.setMatrixAt(limbIdx++, dummy.matrix);
    }

    // 4 overlapping canopy crowns tailored to species
    const spread = t.kind === 'banyan' ? 1.9 : t.kind === 'mango' ? 1.35 : 1.5;
    const crownH = t.kind === 'banyan' ? 4.2 : 4.7;
    const offsets = [
      [0, crownH + 0.85, 0, 1.18, 0.88, 1.18],
      [spread, crownH - 0.15, 0.4, 0.95, 0.78, 0.95],
      [-spread * 0.85, crownH - 0.1, -0.7, 0.92, 0.82, 0.92],
      [0.2, crownH - 0.2, -spread * 0.95, 0.88, 0.76, 0.9],
    ];
    const baseHex = paletteByKind[t.kind];
    const cosR = Math.cos(t.rot);
    const sinR = Math.sin(t.rot);

    for (let c = 0; c < 4; c++) {
      const [ox, oy, oz, sx, sy, sz] = offsets[c];
      const wx = t.x + (ox * cosR - oz * sinR) * s;
      const wz = t.z + (ox * sinR + oz * cosR) * s;
      dummy.position.set(wx, y + oy * s, wz);
      dummy.rotation.set(rng() * 0.6, rng() * Math.PI, rng() * 0.6);
      dummy.scale.set(sx * s, sy * s, sz * s);
      dummy.updateMatrix();
      canopies.setMatrixAt(canopyIdx, dummy.matrix);

      tmpColor
        .setHex(baseHex)
        .offsetHSL((rng() - 0.5) * 0.035, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.09);
      canopies.setColorAt(canopyIdx, tmpColor);
      canopyIdx++;
    }
  }

  trunks.instanceMatrix.needsUpdate = true;
  limbs.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  limbs.computeBoundingSphere();
  canopies.computeBoundingSphere();
  root.add(trunks, limbs, canopies);

  // --- 2. MUSTARD, WHEAT & GREEN CROP FIELDS (Instanced Rows + Wind Sway) ---
  const mustardPoints: Array<{ x: number; y: number; z: number; s: number }> = [];
  const wheatPoints: Array<{ x: number; y: number; z: number; s: number }> = [];
  const greenPoints: Array<{ x: number; y: number; z: number; s: number }> = [];

  for (const f of FIELDS) {
    const cos = Math.cos(f.rotY);
    const sin = Math.sin(f.rotY);
    const stepX = f.crop === 'mustard' ? 1.85 : 2.05;
    const stepZ = f.crop === 'mustard' ? 1.85 : 2.05;

    for (let lx = -f.w * 0.46; lx <= f.w * 0.46; lx += stepX) {
      for (let lz = -f.d * 0.46; lz <= f.d * 0.46; lz += stepZ) {
        const jx = lx + (rng() - 0.5) * 0.7;
        const jz = lz + (rng() - 0.5) * 0.7;
        const wx = f.x + jx * cos - jz * sin;
        const wz = f.z + jx * sin + jz * cos;
        if (distanceToRoad(wx, wz).dist < 4.5) continue;
        if (isInsidePondWater(wx, wz, 2)) continue;
        if (isInsideCanalWater(wx, wz, 2)) continue;
        const y = getTerrainHeight(wx, wz);
        const item = { x: wx, y, z: wz, s: 0.78 + rng() * 0.44 };
        if (f.crop === 'mustard') mustardPoints.push(item);
        else if (f.crop === 'wheat') wheatPoints.push(item);
        else greenPoints.push(item);
      }
    }
  }

  // Wind sway uniform injected cleanly into crop materials via onBeforeCompile
  const windUniforms = { uTime: { value: 0 } };
  const applyWindSway = (mat: THREE.MeshStandardMaterial, amp: number) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windUniforms.uTime;
      shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float swayH = max(0.0, position.y);
         #ifdef USE_INSTANCING
           vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
           float phase = instPos.x * 0.14 + instPos.z * 0.12;
         #else
           float phase = position.x * 0.14;
         #endif
         transformed.x += sin(uTime * 1.9 + phase) * ${amp.toFixed(3)} * swayH;
         transformed.z += cos(uTime * 1.5 + phase * 1.1) * ${(amp * 0.6).toFixed(3)} * swayH;`
      );
    };
  };

  // Mustard stalks + bright yellow blossom tops
  const stalkGeo = new THREE.CylinderGeometry(0.18, 0.34, 1.05, 5);
  stalkGeo.translate(0, 0.52, 0);
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0x5c8b2c, roughness: 0.86 });
  applyWindSway(stalkMat, 0.11);

  const blossomGeo = new THREE.DodecahedronGeometry(0.46, 0);
  blossomGeo.scale(1.2, 0.62, 1.2);
  blossomGeo.translate(0, 1.06, 0);
  const blossomMat = new THREE.MeshStandardMaterial({ color: 0xf5cd28, roughness: 0.72 });
  applyWindSway(blossomMat, 0.12);

  const mustardStalks = new THREE.InstancedMesh(stalkGeo, stalkMat, mustardPoints.length);
  const mustardFlowers = new THREE.InstancedMesh(blossomGeo, blossomMat, mustardPoints.length);

  for (let i = 0; i < mustardPoints.length; i++) {
    const p = mustardPoints[i];
    dummy.position.set(p.x, p.y - 0.05, p.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(p.s * 1.1, p.s, p.s * 1.1);
    dummy.updateMatrix();
    mustardStalks.setMatrixAt(i, dummy.matrix);
    mustardFlowers.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(0xf5cd28).offsetHSL((rng() - 0.5) * 0.025, 0, (rng() - 0.5) * 0.08);
    mustardFlowers.setColorAt(i, tmpColor);
  }
  mustardStalks.instanceMatrix.needsUpdate = true;
  mustardFlowers.instanceMatrix.needsUpdate = true;
  if (mustardFlowers.instanceColor) mustardFlowers.instanceColor.needsUpdate = true;
  mustardStalks.computeBoundingSphere();
  mustardFlowers.computeBoundingSphere();
  root.add(mustardStalks, mustardFlowers);

  // Wheat golden-green clusters
  const wheatGeo = new THREE.ConeGeometry(0.54, 1.15, 5);
  wheatGeo.translate(0, 0.58, 0);
  const wheatMat = new THREE.MeshStandardMaterial({ color: 0xd9b84a, roughness: 0.86 });
  applyWindSway(wheatMat, 0.12);
  const wheatMesh = new THREE.InstancedMesh(wheatGeo, wheatMat, wheatPoints.length);
  for (let i = 0; i < wheatPoints.length; i++) {
    const p = wheatPoints[i];
    dummy.position.set(p.x, p.y - 0.05, p.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(p.s * 1.15, p.s * 0.95, p.s * 1.15);
    dummy.updateMatrix();
    wheatMesh.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(0xdcb94d).offsetHSL((rng() - 0.5) * 0.03, 0, (rng() - 0.5) * 0.08);
    wheatMesh.setColorAt(i, tmpColor);
  }
  wheatMesh.instanceMatrix.needsUpdate = true;
  if (wheatMesh.instanceColor) wheatMesh.instanceColor.needsUpdate = true;
  wheatMesh.computeBoundingSphere();
  root.add(wheatMesh);

  // Green vegetable / sugarcane-like crop rows
  const greenGeo = new THREE.ConeGeometry(0.58, 0.95, 5);
  greenGeo.translate(0, 0.48, 0);
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x458e34, roughness: 0.82 });
  applyWindSway(greenMat, 0.09);
  const greenMesh = new THREE.InstancedMesh(greenGeo, greenMat, greenPoints.length);
  for (let i = 0; i < greenPoints.length; i++) {
    const p = greenPoints[i];
    dummy.position.set(p.x, p.y - 0.04, p.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(p.s * 1.2, p.s * 0.9, p.s * 1.2);
    dummy.updateMatrix();
    greenMesh.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(0x458e34).offsetHSL((rng() - 0.5) * 0.03, 0, (rng() - 0.5) * 0.08);
    greenMesh.setColorAt(i, tmpColor);
  }
  greenMesh.instanceMatrix.needsUpdate = true;
  if (greenMesh.instanceColor) greenMesh.instanceColor.needsUpdate = true;
  greenMesh.computeBoundingSphere();
  root.add(greenMesh);

  // --- 3. ORGANIC MULTI-BLADE GRASS TUFTS & ROADSIDE STONES ---
  const maxGrass = 1600;
  // Build a crisp 3-blade crossed grass tuft BufferGeometry (no geometric pyramid cones!)
  const grassGeo = new THREE.BufferGeometry();
  const gVerts: number[] = [];
  const gNorms: number[] = [];
  for (let b = 0; b < 3; b++) {
    const ang = (b * Math.PI) / 3 + 0.2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const w = 0.065;
    const h = 0.44 + (b % 2) * 0.14;
    const lean = 0.07;
    // Left base, right base, slender tip
    gVerts.push(
      -ca * w, 0, -sa * w,
      ca * w, 0, sa * w,
      sa * lean, h, -ca * lean
    );
    gNorms.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  grassGeo.setAttribute('position', new THREE.Float32BufferAttribute(gVerts, 3));
  grassGeo.setAttribute('normal', new THREE.Float32BufferAttribute(gNorms, 3));
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x528833,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  applyWindSway(grassMat, 0.09);
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, maxGrass);

  let gCount = 0;
  for (let i = 0; i < maxGrass; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 10 + Math.sqrt(rng()) * 210;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad + 25;
    if (distanceToRoad(x, z).dist < 4.2) continue;
    if (isInsidePondWater(x, z, 1.5)) continue;
    if (isInsideCanalWater(x, z, 1.5)) continue;
    const y = getTerrainHeight(x, z);
    dummy.position.set(x, y - 0.02, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const sc = 0.8 + rng() * 0.9;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(gCount, dummy.matrix);
    tmpColor.setHex(0x528833).offsetHSL((rng() - 0.5) * 0.05, 0, (rng() - 0.5) * 0.1);
    grassMesh.setColorAt(gCount, tmpColor);
    gCount++;
  }
  grassMesh.count = gCount;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  grassMesh.computeBoundingSphere();
  root.add(grassMesh);

  // Roadside pebbles & field rocks
  const stoneGeo = new THREE.DodecahedronGeometry(0.24, 0);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x968c7d, roughness: 0.94 });
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, 220);
  let sCount = 0;
  for (let i = 0; i < 420 && sCount < 220; i++) {
    const x = (rng() - 0.5) * 320;
    const z = (rng() - 0.5) * 340;
    const rd = distanceToRoad(x, z);
    if (rd.dist < rd.halfWidth - 0.3 || rd.dist > rd.halfWidth + 2.2) continue;
    if (isInsidePondWater(x, z, 1) || isInsideCanalWater(x, z, 1)) continue;
    const y = getTerrainHeight(x, z);
    dummy.position.set(x, y + 0.05, z);
    dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    const sc = 0.5 + rng() * 1.1;
    dummy.scale.set(sc * 1.2, sc * 0.6, sc);
    dummy.updateMatrix();
    stones.setMatrixAt(sCount++, dummy.matrix);
  }
  stones.count = sCount;
  stones.instanceMatrix.needsUpdate = true;
  stones.computeBoundingSphere();
  root.add(stones);

  // --- 4. DRIFTING PROCEDURAL CLOUDS ---
  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.98,
    metalness: 0.0,
    emissive: 0xdbe9f6,
    emissiveIntensity: 0.25,
  });
  const cloudPuffGeo = new THREE.SphereGeometry(1, 10, 8);
  const cloudClusters: THREE.Group[] = [];

  for (let i = 0; i < 20; i++) {
    const cg = new THREE.Group();
    const puffs = 4 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      const r = 7 + rng() * 8;
      puff.scale.set(r * 1.4, r * 0.62, r * 1.05);
      puff.position.set((p - puffs * 0.5) * 7.5 + (rng() - 0.5) * 4, (rng() - 0.3) * 3.2, (rng() - 0.5) * 6);
      cg.add(puff);
    }
    cg.position.set((rng() - 0.5) * 620, 74 + rng() * 36, (rng() - 0.5) * 620);
    cloudsGroup.add(cg);
    cloudClusters.push(cg);
  }
  root.add(cloudsGroup);

  // --- 5. SOARING SKY BIRDS ---
  const birds: BirdActor[] = [];
  const birdMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.7 });
  const wingGeo = new THREE.BoxGeometry(0.62, 0.04, 0.22);
  wingGeo.translate(0.31, 0, 0);
  const bodyGeo = new THREE.ConeGeometry(0.08, 0.42, 5);
  bodyGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < 14; i++) {
    const bg = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, birdMat);
    const leftWing = new THREE.Mesh(wingGeo, birdMat);
    leftWing.scale.x = -1;
    const rightWing = new THREE.Mesh(wingGeo, birdMat);
    bg.add(body, leftWing, rightWing);
    root.add(bg);

    const flock = Math.floor(i / 5);
    birds.push({
      group: bg,
      leftWing,
      rightWing,
      centerX: flock === 0 ? 20 : flock === 1 ? -45 : 65,
      centerZ: flock === 0 ? 15 : flock === 1 ? -40 : -95,
      radius: 26 + (i % 5) * 5 + rng() * 8,
      alt: 24 + flock * 7 + (i % 5) * 1.6,
      speed: 0.22 + rng() * 0.08,
      phase: (i / 14) * Math.PI * 2,
    });
  }

  // --- 6. FLOATING SUNLIT DUST MOTES (Circular soft particles, never squares) ---
  const dustCount = 90;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (rng() - 0.5) * 140;
    dustPos[i * 3 + 1] = 0.9 + rng() * 5.2;
    dustPos[i * 3 + 2] = -20 + rng() * 145;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const moteCanvas = document.createElement('canvas');
  moteCanvas.width = 32;
  moteCanvas.height = 32;
  const mctx = moteCanvas.getContext('2d')!;
  const mg = mctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  mg.addColorStop(0, 'rgba(255, 245, 200, 0.95)');
  mg.addColorStop(0.5, 'rgba(255, 238, 175, 0.4)');
  mg.addColorStop(1, 'rgba(255, 238, 175, 0.0)');
  mctx.fillStyle = mg;
  mctx.fillRect(0, 0, 32, 32);
  const moteTex = new THREE.CanvasTexture(moteCanvas);
  const dustMat = new THREE.PointsMaterial({
    map: moteTex,
    size: 0.22,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  root.add(dustPoints);

  const setQuality = (q: QualityLevel) => {
    const factor = q === 'low' ? 0.35 : q === 'medium' ? 0.68 : 1.0;
    grassMesh.count = Math.floor(gCount * factor);
    mustardStalks.count = Math.floor(mustardPoints.length * (q === 'low' ? 0.55 : 1.0));
    mustardFlowers.count = mustardStalks.count;
    wheatMesh.count = Math.floor(wheatPoints.length * (q === 'low' ? 0.55 : 1.0));
    greenMesh.count = Math.floor(greenPoints.length * (q === 'low' ? 0.55 : 1.0));
    dustPoints.visible = q !== 'low';
  };
  setQuality(initialQuality);

  const update = (dt: number, elapsed: number) => {
    windUniforms.uTime.value = elapsed;

    // Slowly drift clouds across the sky
    for (let i = 0; i < cloudClusters.length; i++) {
      const c = cloudClusters[i];
      c.position.x += dt * (1.2 + (i % 3) * 0.45);
      if (c.position.x > 330) c.position.x = -330;
    }

    // Birds circling and flapping gently
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const ang = elapsed * b.speed + b.phase;
      const nx = b.centerX + Math.cos(ang) * b.radius;
      const nz = b.centerZ + Math.sin(ang) * b.radius;
      const ny = b.alt + Math.sin(elapsed * 0.8 + b.phase) * 1.4;
      b.group.position.set(nx, ny, nz);
      b.group.rotation.y = -ang;
      const flap = Math.sin(elapsed * 7.5 + b.phase * 3) * 0.45;
      b.leftWing.rotation.z = -flap;
      b.rightWing.rotation.z = flap;
    }

    // Gentle sunlit dust drift
    if (dustPoints.visible) {
      dustPoints.position.x = Math.sin(elapsed * 0.25) * 2.2;
      dustPoints.position.y = Math.sin(elapsed * 0.4) * 0.35;
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return { root, setQuality, update, dispose };
}
