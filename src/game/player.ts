import * as THREE from 'three';
import type { BikeState } from './physics';
import type { ProceduralTextures } from './textures';

export interface PlayerRig {
  root: THREE.Group;
  sync: (state: BikeState, elapsed: number) => void;
  dispose: () => void;
}

function makeTube(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radius: number,
  mat: THREE.Material
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(p1).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

function buildWheel(
  radius: number,
  tyreMat: THREE.Material,
  rimMat: THREE.Material,
  spokeMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.042, 10, 24), tyreMat);
  tyre.rotation.y = Math.PI / 2;
  tyre.castShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.04, 0.016, 8, 22), rimMat);
  rim.rotation.y = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.1, 10), rimMat);
  hub.rotation.z = Math.PI / 2;
  g.add(tyre, rim, hub);

  // 8 spokes spanning diameter
  const spokeGeo = new THREE.CylinderGeometry(0.006, 0.006, (radius - 0.04) * 2, 4);
  for (let i = 0; i < 8; i++) {
    const spoke = new THREE.Mesh(spokeGeo, spokeMat);
    spoke.rotation.x = (i * Math.PI) / 8;
    g.add(spoke);
  }
  return g;
}

export function createPlayerRig(textures: ProceduralTextures): PlayerRig {
  const root = new THREE.Group();

  // Contact shadow disc grounded under bicycle
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 2.55), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  // Tilt pivot for leaning into turns & pitching on slopes
  const leanPivot = new THREE.Group();
  root.add(leanPivot);

  // Materials (distinct roughness/metalness contrast)
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x164a3b, roughness: 0.32, metalness: 0.55 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dfe6, roughness: 0.18, metalness: 0.9 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1c1e20, roughness: 0.92 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.78 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xdcb03a, roughness: 0.25, metalness: 0.85 });

  // Rider materials (Indian everyday attire: indigo-blue cotton kurta, dark charcoal trousers, saffron gamcha)
  const kurtaMat = new THREE.MeshStandardMaterial({ color: 0x3b6e9c, roughness: 0.86 });
  const trouserMat = new THREE.MeshStandardMaterial({ color: 0x242c36, roughness: 0.88 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb0724c, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1a1614, roughness: 0.85 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xe66a2c, roughness: 0.82 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.84 });

  // --- BICYCLE ---
  const wheelR = 0.36;
  const rearAxle = new THREE.Vector3(0, wheelR, 0.58);
  const frontAxle = new THREE.Vector3(0, wheelR, -0.58);
  const bbPos = new THREE.Vector3(0, 0.34, 0.08);
  const seatTop = new THREE.Vector3(0, 0.86, 0.24);
  const headTop = new THREE.Vector3(0, 0.88, -0.36);
  const headBot = new THREE.Vector3(0, 0.68, -0.44);

  // Rear wheel
  const rearWheel = buildWheel(wheelR, tyreMat, chromeMat, chromeMat);
  rearWheel.position.copy(rearAxle);
  leanPivot.add(rearWheel);

  // Frame tubes (classic Hero/Atlas Indian roadster silhouette)
  leanPivot.add(
    makeTube(bbPos, seatTop, 0.02, frameMat),
    makeTube(seatTop, headTop, 0.019, frameMat),
    makeTube(bbPos, headBot, 0.021, frameMat),
    makeTube(headBot, headTop, 0.022, frameMat),
    // Rear stays
    makeTube(new THREE.Vector3(-0.04, bbPos.y, bbPos.z), new THREE.Vector3(-0.055, rearAxle.y, rearAxle.z), 0.013, frameMat),
    makeTube(new THREE.Vector3(0.04, bbPos.y, bbPos.z), new THREE.Vector3(0.055, rearAxle.y, rearAxle.z), 0.013, frameMat),
    makeTube(new THREE.Vector3(-0.03, seatTop.y - 0.05, seatTop.z), new THREE.Vector3(-0.055, rearAxle.y, rearAxle.z), 0.012, frameMat),
    makeTube(new THREE.Vector3(0.03, seatTop.y - 0.05, seatTop.z), new THREE.Vector3(0.055, rearAxle.y, rearAxle.z), 0.012, frameMat)
  );

  // Rear luggage carrier rack (signature Indian village cycle feature!)
  const carrierRack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.024, 0.44), frameMat);
  carrierRack.position.set(0, 0.78, 0.62);
  carrierRack.castShadow = true;
  leanPivot.add(
    carrierRack,
    makeTube(new THREE.Vector3(-0.09, 0.77, 0.78), new THREE.Vector3(-0.06, rearAxle.y, rearAxle.z), 0.01, frameMat),
    makeTube(new THREE.Vector3(0.09, 0.77, 0.78), new THREE.Vector3(0.06, rearAxle.y, rearAxle.z), 0.01, frameMat)
  );

  // Rear & Front fenders (curved mudguard arcs)
  const fenderGeo = new THREE.TorusGeometry(wheelR + 0.055, 0.024, 6, 16, Math.PI * 0.65);
  const rearFender = new THREE.Mesh(fenderGeo, frameMat);
  rearFender.rotation.y = Math.PI / 2;
  rearFender.rotation.z = Math.PI * 0.18;
  rearFender.position.copy(rearAxle);
  leanPivot.add(rearFender);

  // Chain cover & sprocket
  const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 14), chromeMat);
  sprocket.rotation.z = Math.PI / 2;
  sprocket.position.set(0.06, bbPos.y, bbPos.z);
  const chainCover = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.52), frameMat);
  chainCover.position.set(0.065, bbPos.y + 0.01, 0.34);
  leanPivot.add(sprocket, chainCover);

  // Leather saddle + seat post
  const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.18, 8), chromeMat);
  seatPost.position.set(0, 0.94, 0.25);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.065, 0.28), leatherMat);
  saddle.position.set(0, 1.03, 0.26);
  saddle.castShadow = true;
  leanPivot.add(seatPost, saddle);

  // Crank & Pedals pivot
  const crankPivot = new THREE.Group();
  crankPivot.position.copy(bbPos);
  leanPivot.add(crankPivot);

  const leftCrank = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.17, 0.028), chromeMat);
  leftCrank.position.set(-0.085, -0.075, 0);
  const leftPedal = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.028, 0.075), tyreMat);
  leftPedal.position.set(-0.145, -0.155, 0);

  const rightCrank = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.17, 0.028), chromeMat);
  rightCrank.position.set(0.085, 0.075, 0);
  const rightPedal = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.028, 0.075), tyreMat);
  rightPedal.position.set(0.145, 0.155, 0);

  crankPivot.add(leftCrank, leftPedal, rightCrank, rightPedal);

  // Steering Fork + Front Wheel + Handlebar + Bell assembly
  const steerPivot = new THREE.Group();
  steerPivot.position.set(0, 0.84, -0.39);
  leanPivot.add(steerPivot);

  const frontWheel = buildWheel(wheelR, tyreMat, chromeMat, chromeMat);
  frontWheel.position.set(0, wheelR - 0.84, frontAxle.z - -0.39);
  steerPivot.add(frontWheel);

  const frontFender = new THREE.Mesh(fenderGeo, frameMat);
  frontFender.rotation.y = Math.PI / 2;
  frontFender.rotation.z = Math.PI * 0.2;
  frontFender.position.copy(frontWheel.position);
  steerPivot.add(frontFender);

  // Dual fork blades
  steerPivot.add(
    makeTube(new THREE.Vector3(-0.04, -0.1, -0.02), new THREE.Vector3(-0.055, frontWheel.position.y, frontWheel.position.z), 0.015, frameMat),
    makeTube(new THREE.Vector3(0.04, -0.1, -0.02), new THREE.Vector3(0.055, frontWheel.position.y, frontWheel.position.z), 0.015, frameMat)
  );

  // Stem & swept handlebar
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 8), chromeMat);
  stem.position.set(0, 0.12, 0.02);
  const barCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 8), chromeMat);
  barCenter.rotation.z = Math.PI / 2;
  barCenter.position.set(0, 0.23, 0.04);

  const leftGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), tyreMat);
  leftGrip.rotation.x = Math.PI / 2;
  leftGrip.rotation.y = 0.22;
  leftGrip.position.set(-0.29, 0.23, 0.1);

  const rightGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), tyreMat);
  rightGrip.rotation.x = Math.PI / 2;
  rightGrip.rotation.y = -0.22;
  rightGrip.position.set(0.29, 0.23, 0.1);

  // Brass bicycle bell & vintage front lamp
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), brassMat);
  bell.position.set(0.17, 0.26, 0.05);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.035, 0.09, 10), chromeMat);
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(0, -0.02, -0.14);

  steerPivot.add(stem, barCenter, leftGrip, rightGrip, bell, lamp);

  // --- RIDER CHARACTER ---
  const rider = new THREE.Group();
  rider.position.set(0, 1.04, 0.25);
  leanPivot.add(rider);

  // Pelvis / seated hips
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.24), trouserMat);
  pelvis.position.set(0, 0.06, 0.02);
  pelvis.castShadow = true;
  rider.add(pelvis);

  // Upper Torso Pivot (leans forward gracefully while riding/sprinting)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.12, 0.0);
  rider.add(torsoPivot);

  // Kurta upper body + tailored lower flap
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.23), kurtaMat);
  chest.position.set(0, 0.26, -0.02);
  chest.castShadow = true;
  const kurtaFlap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.22, 10), kurtaMat);
  kurtaFlap.scale.set(1.05, 1, 0.72);
  kurtaFlap.position.set(0, 0.02, 0.0);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.08, 10), kurtaMat);
  collar.position.set(0, 0.51, -0.02);
  torsoPivot.add(chest, kurtaFlap, collar);

  // Draped saffron gamcha/scarf across shoulders + animated trailing tail
  const scarfWrap = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.036, 7, 14), scarfMat);
  scarfWrap.rotation.x = Math.PI / 2 + 0.18;
  scarfWrap.position.set(0, 0.49, -0.02);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.024), scarfMat);
  scarfTail.geometry.translate(0, -0.17, 0);
  scarfTail.position.set(0.08, 0.47, 0.09);
  scarfTail.castShadow = true;
  torsoPivot.add(scarfWrap, scarfTail);

  // Neck & Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.54, -0.02);
  torsoPivot.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.11, 10), skinMat);
  neck.position.y = 0.04;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), skinMat);
  skull.scale.set(0.92, 1.06, 0.98);
  skull.position.y = 0.19;
  skull.castShadow = true;
  // Hair cap
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.132, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hair.position.set(0, 0.21, 0.015);
  hair.rotation.x = -0.25;
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.08), hairMat);
  hairBack.position.set(0, 0.17, 0.09);
  // Ears
  for (const ex of [-0.115, 0.115]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), skinMat);
    ear.position.set(ex, 0.18, 0);
    headGroup.add(ear);
  }
  headGroup.add(neck, skull, hair, hairBack);

  // Arms reaching forward to the handlebar grips
  const makeArm = (side: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.22, 0.44, -0.02);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.3, 8), kurtaMat);
    upper.position.set(0, -0.15, 0);
    upper.castShadow = true;
    const forePivot = new THREE.Group();
    forePivot.position.set(0, -0.29, 0);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.29, 8), skinMat);
    forearm.position.set(0, -0.14, 0);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    hand.position.set(0, -0.29, 0);
    forePivot.add(forearm, hand);
    armPivot.add(upper, forePivot);
    torsoPivot.add(armPivot);
    return { armPivot, forePivot };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs with hip & knee pivots
  const makeLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.12, 0.02, 0.02);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.39, 8), trouserMat);
    thigh.position.set(0, -0.19, 0);
    thigh.castShadow = true;

    const knee = new THREE.Group();
    knee.position.set(0, -0.38, 0);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.042, 0.38, 8), trouserMat);
    shin.position.set(0, -0.19, 0);
    shin.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.065, 0.19), shoeMat);
    shoe.position.set(0, -0.39, -0.04);
    knee.add(shin, shoe);
    hip.add(thigh, knee);
    rider.add(hip);
    return { hip, knee };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const sync = (state: BikeState, elapsed: number) => {
    root.position.set(state.x, state.y, state.z);
    root.rotation.y = state.heading;

    // Subtle terrain bounce + turn lean + slope pitch
    const speedMag = Math.abs(state.speed);
    const terrainBob = speedMag > 0.4 ? Math.sin(state.wheelSpin * 2.1) * 0.014 * Math.min(1, speedMag / 5) : 0;
    leanPivot.position.y = terrainBob;
    leanPivot.rotation.z = state.leanAngle;
    leanPivot.rotation.x = state.pitch;

    // Spin wheels & steer fork
    rearWheel.rotation.x = -state.wheelSpin;
    frontWheel.rotation.x = -state.wheelSpin;
    steerPivot.rotation.y = state.steerAngle;
    crankPivot.rotation.x = -state.pedalPhase;

    // Rider torso posture: slightly upright at idle, sporty lean when sprinting, upright when braking
    const speedNorm = Math.min(1, speedMag / 10);
    const targetTorsoPitch = state.isBraking
      ? -0.22
      : -0.34 - speedNorm * 0.2 + Math.sin(state.pedalPhase * 2) * 0.025 * (state.isPedaling ? 1 : 0);
    torsoPivot.rotation.x = targetTorsoPitch;
    torsoPivot.rotation.z = -state.steerAngle * 0.15;

    // Subtle head look into turn
    headGroup.rotation.y = state.steerAngle * 0.45;
    headGroup.rotation.x = -targetTorsoPitch * 0.72;

    // Scarf trails backward in wind proportional to riding speed
    const windLift = 0.25 + speedNorm * 0.95;
    scarfTail.rotation.x = windLift + Math.sin(elapsed * (5 + speedNorm * 9)) * (0.08 + speedNorm * 0.18);
    scarfTail.rotation.z = Math.cos(elapsed * 4.2) * (0.06 + speedNorm * 0.1) - state.steerAngle * 0.3;

    // Arms follow steered handlebar grips naturally
    const steerPush = state.steerAngle * 0.24;
    leftArm.armPivot.rotation.x = 0.92 - steerPush;
    leftArm.armPivot.rotation.z = 0.16;
    leftArm.forePivot.rotation.x = 0.42 + steerPush * 0.4;

    rightArm.armPivot.rotation.x = 0.92 + steerPush;
    rightArm.armPivot.rotation.z = -0.16;
    rightArm.forePivot.rotation.x = 0.42 - steerPush * 0.4;

    // Legs follow crank phase (2-bone analytic bend)
    const solveLeg = (leg: { hip: THREE.Group; knee: THREE.Group }, phase: number) => {
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      // Higher crank position -> higher knee lift
      leg.hip.rotation.x = 0.58 + c * 0.44 - s * 0.14;
      leg.knee.rotation.x = -0.82 - c * 0.48 + s * 0.18;
    };
    solveLeg(leftLeg, state.pedalPhase);
    solveLeg(rightLeg, state.pedalPhase + Math.PI);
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

  return { root, sync, dispose };
}
