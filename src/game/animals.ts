import * as THREE from 'three';
import { createRng } from './rng';
import type { ProceduralTextures } from './textures';
import {
  POND,
  getTerrainHeight,
  isInsideCanalWater,
  isInsidePondWater,
} from './worldData';

export type AnimalSpecies = 'cow' | 'calf' | 'buffalo' | 'dog' | 'goat' | 'chicken' | 'duck';
type AIState = 'idle' | 'graze' | 'walk' | 'sit';

interface AnimalActor {
  id: string;
  species: AnimalSpecies;
  label: string;
  messages: string[];
  group: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group | null;
  legs: THREE.Object3D[];
  wakeRing?: THREE.Mesh;
  homeX: number;
  homeZ: number;
  homeRadius: number;
  x: number;
  z: number;
  heading: number;
  targetX: number;
  targetZ: number;
  walkSpeed: number;
  state: AIState;
  stateTimer: number;
  gaitPhase: number;
  isAquatic: boolean;
}

export interface NearbyAnimal {
  id: string;
  species: AnimalSpecies;
  label: string;
  message: string;
  dist: number;
}

export interface AnimalManager {
  root: THREE.Group;
  update: (dt: number, elapsed: number, playerX: number, playerZ: number) => void;
  findNearest: (playerX: number, playerZ: number, maxDist?: number) => NearbyAnimal | null;
  dispose: () => void;
}

function addContactShadow(parent: THREE.Group, tex: THREE.CanvasTexture, sx: number, sz: number): void {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.03;
  parent.add(disc);
}

function buildBovineMesh(
  isBuffalo: boolean,
  scale: number,
  bodyHex: number,
  patchHex: number | null,
  shadowTex: THREE.CanvasTexture
): { group: THREE.Group; headPivot: THREE.Group; tailPivot: THREE.Group; legs: THREE.Object3D[] } {
  const group = new THREE.Group();
  addContactShadow(group, shadowTex, 1.55 * scale, 2.35 * scale);

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.84 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b2522, roughness: 0.88 });
  const hornMat = new THREE.MeshStandardMaterial({ color: isBuffalo ? 0x2a292b : 0xdcccb0, roughness: 0.5 });
  const muzzleMat = new THREE.MeshStandardMaterial({ color: isBuffalo ? 0x232428 : 0xd8a898, roughness: 0.72 });

  // Torso & chest hump (characteristic Indian Zebu cow hump or heavy buffalo shoulders)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 1.52), bodyMat);
  torso.position.set(0, 1.08, 0);
  torso.castShadow = true;
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), bodyMat);
  chest.scale.set(0.95, 1.02, 1.1);
  chest.position.set(0, 1.06, -0.58);
  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), bodyMat);
  hump.scale.set(0.8, 0.95, 1.15);
  hump.position.set(0, 1.48, -0.35);
  group.add(torso, chest, hump);

  if (patchHex !== null) {
    const patchMat = new THREE.MeshStandardMaterial({ color: patchHex, roughness: 0.85 });
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.42, 0.62), patchMat);
    patch.position.set(0, 1.16, 0.14);
    group.add(patch);
  }

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.24, -0.78);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.44, 8), bodyMat);
  neck.rotation.x = Math.PI * 0.32;
  neck.position.set(0, 0.05, -0.14);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.48), bodyMat);
  head.position.set(0, 0.16, -0.44);
  head.castShadow = true;
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.22), muzzleMat);
  muzzle.position.set(0, 0.08, -0.72);
  headPivot.add(neck, head, muzzle);

  // Ears & curved horns
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.07), bodyMat);
    ear.position.set(sx * 0.24, 0.22, -0.36);
    ear.rotation.z = -sx * 0.35;

    const horn = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, isBuffalo ? 0.56 : 0.32, 7),
      hornMat
    );
    horn.position.set(sx * 0.18, 0.38, -0.38);
    horn.rotation.z = -sx * (isBuffalo ? 1.15 : 0.45);
    horn.rotation.x = isBuffalo ? -0.45 : 0.2;
    headPivot.add(ear, horn);
  }
  group.add(headPivot);

  // Tail pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.22, 0.74);
  const tailShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.68, 6), bodyMat);
  tailShaft.position.set(0, -0.32, 0.06);
  tailShaft.rotation.x = 0.16;
  const tailTuft = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), darkMat);
  tailTuft.position.set(0, -0.66, 0.12);
  tailPivot.add(tailShaft, tailTuft);
  group.add(tailPivot);

  // Four articulated legs with hooves
  const legs: THREE.Object3D[] = [];
  const legCoords = [
    [-0.26, -0.52],
    [0.26, -0.52],
    [-0.26, 0.54],
    [0.26, 0.54],
  ];
  for (const [lx, lz] of legCoords) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.78, lz);
    const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.065, 0.72, 7), bodyMat);
    legMesh.position.y = -0.36;
    legMesh.castShadow = true;
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 7), darkMat);
    hoof.position.y = -0.73;
    legPivot.add(legMesh, hoof);
    group.add(legPivot);
    legs.push(legPivot);
  }

  group.scale.setScalar(scale);
  return { group, headPivot, tailPivot, legs };
}

function buildDogMesh(
  bodyHex: number,
  shadowTex: THREE.CanvasTexture
): { group: THREE.Group; headPivot: THREE.Group; tailPivot: THREE.Group; legs: THREE.Object3D[] } {
  const group = new THREE.Group();
  addContactShadow(group, shadowTex, 0.85, 1.3);

  const fur = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.88 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x261e1a, roughness: 0.8 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.72), fur);
  body.position.set(0, 0.5, 0);
  body.castShadow = true;
  group.add(body);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.62, -0.34);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.28), fur);
  head.position.set(0, 0.08, -0.14);
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.18), fur);
  muzzle.position.set(0, 0.03, -0.32);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), dark);
  nose.position.set(0, 0.06, -0.41);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 4), fur);
    ear.position.set(sx * 0.1, 0.22, -0.1);
    ear.rotation.z = -sx * 0.28;
    headPivot.add(ear);
  }
  headPivot.add(head, muzzle, nose);
  group.add(headPivot);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.58, 0.36);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.038, 0.36, 6), fur);
  tail.position.set(0, 0.12, 0.12);
  tail.rotation.x = 0.7;
  tailPivot.add(tail);
  group.add(tailPivot);

  const legs: THREE.Object3D[] = [];
  for (const [lx, lz] of [
    [-0.12, -0.25],
    [0.12, -0.25],
    [-0.12, 0.25],
    [0.12, 0.25],
  ]) {
    const lp = new THREE.Group();
    lp.position.set(lx, 0.38, lz);
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.38, 6), fur);
    l.position.y = -0.19;
    l.castShadow = true;
    lp.add(l);
    group.add(lp);
    legs.push(lp);
  }

  return { group, headPivot, tailPivot, legs };
}

function buildGoatMesh(
  bodyHex: number,
  shadowTex: THREE.CanvasTexture
): { group: THREE.Group; headPivot: THREE.Group; tailPivot: THREE.Group; legs: THREE.Object3D[] } {
  const group = new THREE.Group();
  addContactShadow(group, shadowTex, 0.85, 1.25);

  const fur = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.9 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x5c5247, roughness: 0.65 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.78), fur);
  body.position.set(0, 0.64, 0);
  body.castShadow = true;
  group.add(body);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.78, -0.38);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.32, 7), fur);
  neck.rotation.x = 0.42;
  neck.position.set(0, 0.08, -0.08);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.32), fur);
  head.position.set(0, 0.22, -0.24);
  for (const sx of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.18, 5), hornMat);
    horn.position.set(sx * 0.06, 0.36, -0.18);
    horn.rotation.x = -0.4;
    headPivot.add(horn);
  }
  headPivot.add(neck, head);
  group.add(headPivot);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.74, 0.4);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 5), fur);
  tail.rotation.x = 0.7;
  tailPivot.add(tail);
  group.add(tailPivot);

  const legs: THREE.Object3D[] = [];
  for (const [lx, lz] of [
    [-0.13, -0.28],
    [0.13, -0.28],
    [-0.13, 0.28],
    [0.13, 0.28],
  ]) {
    const lp = new THREE.Group();
    lp.position.set(lx, 0.48, lz);
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.48, 6), fur);
    l.position.y = -0.24;
    l.castShadow = true;
    lp.add(l);
    group.add(lp);
    legs.push(lp);
  }

  return { group, headPivot, tailPivot, legs };
}

function buildChickenMesh(
  bodyHex: number
): { group: THREE.Group; headPivot: THREE.Group; legs: THREE.Object3D[] } {
  const group = new THREE.Group();
  const feather = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.86 });
  const combMat = new THREE.MeshStandardMaterial({ color: 0xc92a22, roughness: 0.65 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xe6a528, roughness: 0.6 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 9, 8), feather);
  body.scale.set(0.85, 0.9, 1.25);
  body.position.set(0, 0.28, 0);
  body.castShadow = true;

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 5), feather);
  tail.position.set(0, 0.36, 0.2);
  tail.rotation.x = -0.55;

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.36, -0.16);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), feather);
  head.position.set(0, 0.09, -0.05);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.09, 5), beakMat);
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, 0.08, -0.15);
  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.09), combMat);
  comb.position.set(0, 0.18, -0.04);
  headPivot.add(head, beak, comb);

  const legs: THREE.Object3D[] = [];
  for (const lx of [-0.06, 0.06]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 5), beakMat);
    leg.position.set(lx, 0.09, 0);
    group.add(leg);
    legs.push(leg);
  }

  group.add(body, tail, headPivot);
  return { group, headPivot, legs };
}

function buildDuckMesh(
  isMallard: boolean
): { group: THREE.Group; headPivot: THREE.Group; wakeRing: THREE.Mesh } {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: isMallard ? 0x9b8e7e : 0xf4f1e8, roughness: 0.78 });
  const headMat = new THREE.MeshStandardMaterial({ color: isMallard ? 0x1d6847 : 0xf4f1e8, roughness: 0.65 });
  const billMat = new THREE.MeshStandardMaterial({ color: 0xe89a25, roughness: 0.55 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bodyMat);
  body.scale.set(0.85, 0.65, 1.35);
  body.position.set(0, 0.06, 0);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 5), bodyMat);
  tail.rotation.x = -0.8;
  tail.position.set(0, 0.14, 0.28);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.18, -0.2);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.22, 8), headMat);
  neck.position.set(0, 0.08, -0.02);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 9, 8), headMat);
  head.position.set(0, 0.22, -0.05);
  const bill = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.045, 0.15), billMat);
  bill.position.set(0, 0.19, -0.18);
  headPivot.add(neck, head, bill);

  // Subtle translucent water wake ring
  const wakeGeo = new THREE.RingGeometry(0.32, 0.42, 18);
  wakeGeo.rotateX(-Math.PI / 2);
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0xdff5fa,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const wakeRing = new THREE.Mesh(wakeGeo, wakeMat);
  wakeRing.position.set(0, 0.02, 0.15);

  group.add(body, tail, headPivot, wakeRing);
  return { group, headPivot, wakeRing };
}

export function createAnimalManager(textures: ProceduralTextures): AnimalManager {
  const root = new THREE.Group();
  const rng = createRng(777);
  const actors: AnimalActor[] = [];

  const addLandAnimal = (
    id: string,
    species: AnimalSpecies,
    label: string,
    messages: string[],
    built: { group: THREE.Group; headPivot: THREE.Group; tailPivot?: THREE.Group | null; legs: THREE.Object3D[] },
    homeX: number,
    homeZ: number,
    homeRadius: number,
    walkSpeed: number
  ) => {
    const y = getTerrainHeight(homeX, homeZ);
    const heading = rng() * Math.PI * 2;
    built.group.position.set(homeX, y, homeZ);
    built.group.rotation.y = heading;
    root.add(built.group);

    actors.push({
      id,
      species,
      label,
      messages,
      group: built.group,
      headPivot: built.headPivot,
      tailPivot: built.tailPivot ?? null,
      legs: built.legs,
      homeX,
      homeZ,
      homeRadius,
      x: homeX,
      z: homeZ,
      heading,
      targetX: homeX,
      targetZ: homeZ,
      walkSpeed,
      state: rng() > 0.45 ? 'graze' : 'idle',
      stateTimer: 1.5 + rng() * 4.5,
      gaitPhase: rng() * Math.PI * 2,
      isAquatic: false,
    });
  };

  // 4 Indian Cows + 1 Calf (visible right near entrance, village courtyard, and farms)
  const cowConfigs = [
    { x: -16, z: 54, hex: 0xf4eee0, patch: 0x9b5a34, s: 1.02 },
    { x: 18, z: 76, hex: 0xd9a876, patch: null, s: 1.0 },
    { x: -34, z: 16, hex: 0xf0eadb, patch: 0x4b423c, s: 0.98 },
    { x: 54, z: 66, hex: 0xe6d6bc, patch: 0x8f4c2c, s: 1.04 },
  ];
  cowConfigs.forEach((cfg, idx) => {
    addLandAnimal(
      `cow_${idx}`,
      'cow',
      'Village Cow',
      ['Cow — grazing peacefully in the warm sun.', 'Cow — flicks its ears calmly as you pass.'],
      buildBovineMesh(false, cfg.s, cfg.hex, cfg.patch, textures.contactShadow),
      cfg.x,
      cfg.z,
      9,
      1.05
    );
  });

  // Calf beside courtyard cow
  addLandAnimal(
    'calf_0',
    'calf',
    'Young Calf',
    ['Calf — standing curiously near the courtyard shade.'],
    buildBovineMesh(false, 0.62, 0xf2e7d2, 0x9e6338, textures.contactShadow),
    -31,
    18.5,
    6,
    1.15
  );

  // 3 Water Buffaloes near pond bank & farm lane
  const buffaloSpots = [
    { x: 24, z: 65 },
    { x: 58, z: 34 },
    { x: -14, z: -32 },
  ];
  buffaloSpots.forEach((sp, idx) => {
    addLandAnimal(
      `buffalo_${idx}`,
      'buffalo',
      'Water Buffalo',
      ['Buffalo — chewing cud calmly near the cool water.', 'Buffalo — stands steady with curved horns gleaming in the sun.'],
      buildBovineMesh(true, 1.12, 0x2c2e33, null, textures.contactShadow),
      sp.x,
      sp.z,
      8,
      0.85
    );
  });

  // 3 Street Dogs (near tea stall, village square, pond road)
  const dogConfigs = [
    { x: -7.5, z: 82, hex: 0xc58c52 },
    { x: -24, z: 22, hex: 0x9d6b3e },
    { x: 4, z: 54, hex: 0xd8b17b },
  ];
  dogConfigs.forEach((cfg, idx) => {
    addLandAnimal(
      `dog_${idx}`,
      'dog',
      'Village Dog',
      ['Dog — wags its tail warmly by the roadside.', 'Dog — resting happily in the dappled shade.'],
      buildDogMesh(cfg.hex, textures.contactShadow),
      cfg.x,
      cfg.z,
      10,
      1.75
    );
  });

  // 4 Goats near homes and fields
  const goatSpots = [
    { x: -25, z: 86, hex: 0xece6db },
    { x: -28, z: 83, hex: 0x7a573b },
    { x: -42, z: 6, hex: 0xded6c8 },
    { x: 42, z: 88, hex: 0x8e6949 },
  ];
  goatSpots.forEach((sp, idx) => {
    addLandAnimal(
      `goat_${idx}`,
      'goat',
      'Village Goat',
      ['Goat — nibbling tender leaves along the lane.'],
      buildGoatMesh(sp.hex, textures.contactShadow),
      sp.x,
      sp.z,
      8,
      1.35
    );
  });

  // 6 Chickens near courtyards
  const chickenSpots = [
    { x: -19, z: 75, hex: 0xbd542c },
    { x: -17, z: 74, hex: 0xede6d8 },
    { x: -28, z: 12, hex: 0xa64628 },
    { x: -26, z: 14, hex: 0xd6a45a },
    { x: -33, z: 26, hex: 0xf0eadc },
    { x: -31, z: 24, hex: 0x8d3d22 },
  ];
  chickenSpots.forEach((sp, idx) => {
    addLandAnimal(
      `chicken_${idx}`,
      'chicken',
      'Village Hen',
      ['Chicken — pecking grain scattered in the courtyard.'],
      buildChickenMesh(sp.hex),
      sp.x,
      sp.z,
      5.5,
      1.2
    );
  });

  // 7 Swimming Ducks on Kamal Talab Pond
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + 0.3;
    const rad = 0.25 + (i % 3) * 0.18;
    const dx = POND.x + Math.cos(ang) * POND.rx * rad;
    const dz = POND.z + Math.sin(ang) * POND.rz * rad;
    const built = buildDuckMesh(i % 2 === 0);
    built.group.position.set(dx, POND.waterY, dz);
    root.add(built.group);

    actors.push({
      id: `duck_${i}`,
      species: 'duck',
      label: 'Pond Duck',
      messages: ['Duck — gliding gracefully across Kamal Talab leaving soft ripples.'],
      group: built.group,
      headPivot: built.headPivot,
      tailPivot: null,
      legs: [],
      wakeRing: built.wakeRing,
      homeX: POND.x,
      homeZ: POND.z,
      homeRadius: 14,
      x: dx,
      z: dz,
      heading: ang + Math.PI / 2,
      targetX: dx,
      targetZ: dz,
      walkSpeed: 0.95 + rng() * 0.45,
      state: 'walk',
      stateTimer: 3 + rng() * 5,
      gaitPhase: rng() * Math.PI * 2,
      isAquatic: true,
    });
  }

  const pickNextTarget = (a: AnimalActor) => {
    if (a.isAquatic) {
      const ang = rng() * Math.PI * 2;
      const rad = 0.15 + rng() * 0.58;
      a.targetX = POND.x + Math.cos(ang) * POND.rx * rad;
      a.targetZ = POND.z + Math.sin(ang) * POND.rz * rad;
      return;
    }
    for (let attempt = 0; attempt < 6; attempt++) {
      const ang = rng() * Math.PI * 2;
      const r = rng() * a.homeRadius;
      const tx = a.homeX + Math.cos(ang) * r;
      const tz = a.homeZ + Math.sin(ang) * r;
      if (!isInsidePondWater(tx, tz, 2.5) && !isInsideCanalWater(tx, tz, 2.5)) {
        a.targetX = tx;
        a.targetZ = tz;
        return;
      }
    }
    a.targetX = a.homeX;
    a.targetZ = a.homeZ;
  };

  const update = (dt: number, elapsed: number, playerX: number, playerZ: number) => {
    const clampedDt = Math.min(dt, 0.05);

    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      a.stateTimer -= clampedDt;

      const distToPlayer = Math.hypot(playerX - a.x, playerZ - a.z);

      if (a.stateTimer <= 0) {
        if (a.isAquatic) {
          a.state = rng() > 0.25 ? 'walk' : 'idle';
          a.stateTimer = 3.5 + rng() * 5;
          if (a.state === 'walk') pickNextTarget(a);
        } else {
          const r = rng();
          if (a.species === 'dog' && r < 0.3) {
            a.state = 'sit';
            a.stateTimer = 4 + rng() * 5;
          } else if (r < 0.5) {
            a.state = 'graze';
            a.stateTimer = 3.5 + rng() * 4.5;
          } else if (r < 0.85) {
            a.state = 'walk';
            a.stateTimer = 3.5 + rng() * 4.5;
            pickNextTarget(a);
          } else {
            a.state = 'idle';
            a.stateTimer = 2.5 + rng() * 3.5;
          }
        }
      }

      // Gently turn toward player when close (and non-aquatic)
      if (!a.isAquatic && distToPlayer < 7.0 && a.state !== 'walk') {
        const desiredHeading = Math.atan2(-(playerX - a.x), -(playerZ - a.z));
        let diff = desiredHeading - a.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        a.heading += diff * Math.min(1, clampedDt * 2.2);
      }

      if (a.state === 'walk') {
        const dx = a.targetX - a.x;
        const dz = a.targetZ - a.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.55) {
          a.state = a.isAquatic ? 'idle' : 'graze';
          a.stateTimer = 2.5 + rng() * 3;
        } else {
          const desiredHeading = Math.atan2(-dx, -dz);
          let diff = desiredHeading - a.heading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          a.heading += diff * Math.min(1, clampedDt * 3.5);

          const step = Math.min(d, a.walkSpeed * clampedDt);
          const nx = a.x - Math.sin(a.heading) * step;
          const nz = a.z - Math.cos(a.heading) * step;
          if (a.isAquatic || (!isInsidePondWater(nx, nz, 2.2) && !isInsideCanalWater(nx, nz, 2.2))) {
            a.x = nx;
            a.z = nz;
          } else {
            a.state = 'idle';
            a.stateTimer = 2;
          }
          a.gaitPhase += step * (a.species === 'chicken' ? 11 : 4.2);
        }
      }

      // Grounding & sitting vertical offset
      const baseY = a.isAquatic
        ? POND.waterY + Math.sin(elapsed * 2.2 + i) * 0.03
        : getTerrainHeight(a.x, a.z) - (a.state === 'sit' ? 0.14 : 0);
      a.group.position.set(a.x, baseY, a.z);
      a.group.rotation.y = a.heading;

      // Head grazing / pecking / idle motion
      if (a.state === 'graze') {
        const peck = a.species === 'chicken' ? Math.abs(Math.sin(elapsed * 6.5 + i)) * 0.65 : Math.sin(elapsed * 2.1 + i) * 0.14;
        a.headPivot.rotation.x = -(0.55 + peck);
      } else {
        a.headPivot.rotation.x = Math.sin(elapsed * 1.4 + i) * 0.06;
      }

      // Tail wagging / swishing
      if (a.tailPivot) {
        const wagFreq = a.species === 'dog' ? (distToPlayer < 8 ? 9.5 : 4.5) : 2.3;
        const wagAmp = a.species === 'dog' ? 0.48 : 0.22;
        a.tailPivot.rotation.z = Math.sin(elapsed * wagFreq + i) * wagAmp;
      }

      // Leg stride animation
      const strideAmp = a.state === 'walk' ? 0.36 : 0;
      for (let l = 0; l < a.legs.length; l++) {
        const phase = l % 2 === 0 ? a.gaitPhase : a.gaitPhase + Math.PI;
        a.legs[l].rotation.x = Math.sin(phase) * strideAmp;
      }

      // Duck wake ring gentle ripple expansion
      if (a.wakeRing) {
        const pulse = (elapsed * 0.55 + i * 0.31) % 1;
        const sc = 0.8 + pulse * 1.1;
        a.wakeRing.scale.set(sc, sc, 1);
        (a.wakeRing.material as THREE.MeshBasicMaterial).opacity = (1 - pulse) * 0.42;
      }
    }
  };

  const findNearest = (playerX: number, playerZ: number, maxDist = 7.2): NearbyAnimal | null => {
    let best: NearbyAnimal | null = null;
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      const d = Math.hypot(playerX - a.x, playerZ - a.z);
      if (d <= maxDist && (!best || d < best.dist)) {
        best = {
          id: a.id,
          species: a.species,
          label: a.label,
          message: a.messages[0],
          dist: d,
        };
      }
    }
    return best;
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return { root, update, findNearest, dispose };
}
