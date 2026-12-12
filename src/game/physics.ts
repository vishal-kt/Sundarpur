import { clamp } from './rng';
import { PLAYER_SPAWN, getRideHeight } from './worldData';
import type { CollisionWorld } from './collision';

export interface BikeInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  handbrake: boolean;
}

export interface BikeState {
  x: number;
  y: number;
  z: number;
  heading: number; // radians; 0 faces -Z, positive turns left (+CCW)
  speed: number; // m/s (max ~7.8 normal, ~10.8 sprint => ~28-39 km/h)
  steerAngle: number; // current handlebar angle (radians)
  leanAngle: number; // body roll into turn (radians)
  wheelSpin: number; // cumulative wheel rotation (radians)
  pedalPhase: number; // crank rotation phase (radians)
  pitch: number; // terrain pitch (radians)
  isBraking: boolean;
  isPedaling: boolean;
  isReversing: boolean;
  lastCollisionTag: string | null;
}

export const BIKE_CONFIG = {
  maxSpeedNormal: 7.5, // ~27 km/h
  maxSpeedSprint: 10.6, // ~38 km/h
  maxReverseSpeed: 2.1, // ~7.5 km/h
  accelNormal: 4.8,
  accelSprint: 7.2,
  brakeDecel: 11.5,
  handbrakeDecel: 17.0,
  rollingFriction: 1.55,
  airDrag: 0.045,
  maxSteerAngle: 0.56,
  steerSpeed: 4.2,
  steerReturnSpeed: 5.5,
  wheelRadius: 0.36,
};

export function createInitialBikeState(): BikeState {
  const y = getRideHeight(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
  return {
    x: PLAYER_SPAWN.x,
    y,
    z: PLAYER_SPAWN.z,
    heading: PLAYER_SPAWN.heading,
    speed: 0,
    steerAngle: 0,
    leanAngle: 0,
    wheelSpin: 0,
    pedalPhase: 0,
    pitch: 0,
    isBraking: false,
    isPedaling: false,
    isReversing: false,
    lastCollisionTag: null,
  };
}

export function stepBicyclePhysics(
  state: BikeState,
  input: BikeInput,
  dt: number,
  collision?: CollisionWorld
): BikeState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  if (clampedDt <= 0) return state;

  const maxSpeed = input.sprint ? BIKE_CONFIG.maxSpeedSprint : BIKE_CONFIG.maxSpeedNormal;
  const accel = input.sprint ? BIKE_CONFIG.accelSprint : BIKE_CONFIG.accelNormal;

  let speed = state.speed;
  let isBraking = false;
  let isPedaling = false;
  let isReversing = false;

  // Forward / Brake / Reverse logic
  if (input.handbrake) {
    isBraking = Math.abs(speed) > 0.15;
    if (speed > 0) {
      speed = Math.max(0, speed - BIKE_CONFIG.handbrakeDecel * clampedDt);
    } else if (speed < 0) {
      speed = Math.min(0, speed + BIKE_CONFIG.handbrakeDecel * clampedDt);
    }
  } else if (input.forward && !input.backward) {
    if (speed < -0.1) {
      isBraking = true;
      speed = Math.min(0, speed + BIKE_CONFIG.brakeDecel * clampedDt);
    } else {
      isPedaling = true;
      speed += accel * clampedDt;
      if (speed > maxSpeed) {
        // Gentle cap when transitioning off sprint
        speed = Math.max(maxSpeed, speed - 5.5 * clampedDt);
      }
    }
  } else if (input.backward && !input.forward) {
    if (speed > 0.25) {
      isBraking = true;
      speed = Math.max(0, speed - BIKE_CONFIG.brakeDecel * clampedDt);
    } else {
      isReversing = true;
      speed = Math.max(-BIKE_CONFIG.maxReverseSpeed, speed - 3.2 * clampedDt);
    }
  } else {
    // Coasting rolling resistance + air drag
    const drag = BIKE_CONFIG.rollingFriction + BIKE_CONFIG.airDrag * speed * speed;
    if (speed > 0) {
      speed = Math.max(0, speed - drag * clampedDt);
    } else if (speed < 0) {
      speed = Math.min(0, speed + drag * clampedDt);
    }
  }

  // Terrain slope effect
  const fwdX = -Math.sin(state.heading);
  const fwdZ = -Math.cos(state.heading);
  const hAhead = getRideHeight(state.x + fwdX * 1.1, state.z + fwdZ * 1.1);
  const hBehind = getRideHeight(state.x - fwdX * 1.1, state.z - fwdZ * 1.1);
  const slope = (hAhead - hBehind) / 2.2;
  const targetPitch = clamp(Math.atan(slope), -0.35, 0.35);

  // Subtle hill resistance when climbing steep hills
  if (Math.abs(speed) > 0.05) {
    speed -= slope * 2.2 * clampedDt;
    speed = clamp(speed, -BIKE_CONFIG.maxReverseSpeed, BIKE_CONFIG.maxSpeedSprint);
  }

  // Steering input with speed-adaptive sensitivity
  const steerDir = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const speedRatio = clamp(Math.abs(speed) / BIKE_CONFIG.maxSpeedSprint, 0, 1);
  const speedMaxSteer = BIKE_CONFIG.maxSteerAngle * (1 - speedRatio * 0.42);
  let steerAngle = state.steerAngle;

  if (steerDir !== 0) {
    const targetSteer = steerDir * speedMaxSteer;
    const step = BIKE_CONFIG.steerSpeed * clampedDt;
    if (steerAngle < targetSteer) steerAngle = Math.min(targetSteer, steerAngle + step);
    else steerAngle = Math.max(targetSteer, steerAngle - step);
  } else {
    const ret = BIKE_CONFIG.steerReturnSpeed * clampedDt;
    if (Math.abs(steerAngle) <= ret) steerAngle = 0;
    else steerAngle -= Math.sign(steerAngle) * ret;
  }

  // Turn rate scales with forward velocity so bicycle only pivots while rolling
  let heading = state.heading;
  const effectiveMove = clamp(Math.abs(speed) / 2.2, 0, 1);
  const reverseSign = speed >= 0 ? 1 : -1;
  const turnRate = steerAngle * 2.45 * effectiveMove * reverseSign * (1 - speedRatio * 0.22);
  heading += turnRate * clampedDt;

  // Controlled lean into turns at speed
  const targetLean = clamp(steerAngle * 0.58 * speedRatio * reverseSign, -0.34, 0.34);
  const leanAlpha = 1 - Math.exp(-8.5 * clampedDt);
  const leanAngle = state.leanAngle + (targetLean - state.leanAngle) * leanAlpha;

  // Integrate world position
  const moveFwdX = -Math.sin(heading);
  const moveFwdZ = -Math.cos(heading);
  let nextX = state.x + moveFwdX * speed * clampedDt;
  let nextZ = state.z + moveFwdZ * speed * clampedDt;
  let lastCollisionTag: string | null = null;

  if (collision) {
    const res = collision.resolvePlayer(nextX, nextZ, 0.72);
    nextX = res.x;
    nextZ = res.z;
    if (res.hit) {
      lastCollisionTag = res.hitTag;
      // Dampen speed smoothly along impact normal without trapping the player
      const intoWall = moveFwdX * res.normalX + moveFwdZ * res.normalZ;
      if (intoWall < -0.15 && speed > 0) {
        speed *= 0.35;
      } else {
        speed *= 0.75;
      }
    }
  }

  const nextY = getRideHeight(nextX, nextZ);
  const pitchAlpha = 1 - Math.exp(-9 * clampedDt);
  const pitch = state.pitch + (targetPitch - state.pitch) * pitchAlpha;

  // Wheel & pedal kinematics synced to real distance traveled
  const distMoved = speed * clampedDt;
  const wheelSpin = state.wheelSpin + distMoved / BIKE_CONFIG.wheelRadius;
  const pedalPhase =
    isPedaling || isReversing
      ? state.pedalPhase + (distMoved / BIKE_CONFIG.wheelRadius) * 0.72
      : state.pedalPhase;

  return {
    x: nextX,
    y: nextY,
    z: nextZ,
    heading,
    speed,
    steerAngle,
    leanAngle,
    wheelSpin,
    pedalPhase,
    pitch,
    isBraking,
    isPedaling,
    isReversing,
    lastCollisionTag,
  };
}

export function speedToKmh(speedMetersPerSec: number): number {
  return Math.abs(speedMetersPerSec) * 3.6;
}
