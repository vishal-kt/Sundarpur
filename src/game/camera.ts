import * as THREE from 'three';
import type { BikeState } from './physics';
import type { CollisionWorld } from './collision';
import { clamp } from './rng';
import { getRideHeight } from './worldData';

export interface CameraPreset {
  name: string;
  dist: number;
  height: number;
  lookHeight: number;
  fov: number;
}

const PRESETS: CameraPreset[] = [
  { name: 'Standard', dist: 5.8, height: 2.45, lookHeight: 1.55, fov: 56 },
  { name: 'Close', dist: 3.9, height: 1.95, lookHeight: 1.48, fov: 58 },
  { name: 'Wide', dist: 8.4, height: 3.55, lookHeight: 1.7, fov: 54 },
];

export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  private presetIdx = 0;
  private yawOffset = 0; // relative to player heading when auto-following, or free-orbit
  private pitch = 0.17;
  private manualLookTimer = 0;

  private readonly currentPos = new THREE.Vector3();
  private readonly currentLook = new THREE.Vector3();
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredLook = new THREE.Vector3();
  private initialized = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.25, 850);
  }

  getPresetName(): string {
    return PRESETS[this.presetIdx].name;
  }

  cyclePreset(): string {
    this.presetIdx = (this.presetIdx + 1) % PRESETS.length;
    return PRESETS[this.presetIdx].name;
  }

  addMouseDelta(dx: number, dy: number): void {
    const sens = 0.0024;
    this.yawOffset -= dx * sens;
    this.pitch = clamp(this.pitch + dy * sens, -0.1, 0.72);
    this.manualLookTimer = 2.6;
  }

  resetBehindPlayer(state: BikeState): void {
    this.yawOffset = 0;
    this.pitch = 0.17;
    this.manualLookTimer = 0;
    this.initialized = false;
    this.update(state, 0.016, 0, 'playing');
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  update(
    state: BikeState,
    dt: number,
    elapsed: number,
    mode: 'title' | 'playing' | 'paused',
    collision?: CollisionWorld
  ): void {
    const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
    const preset = PRESETS[this.presetIdx];

    if (mode === 'title') {
      // Live World Camera Tour / Hero Framing over Sundarpur Village Entrance & Pond Vista
      const sway = Math.sin(elapsed * 0.28) * 1.15;
      const elev = Math.sin(elapsed * 0.18) * 0.22;
      this.desiredPos.set(
        state.x - 1.1 + sway,
        state.y + 2.65 + elev,
        state.z + 6.4
      );
      this.desiredLook.set(
        state.x + 2.8,
        state.y + 1.8,
        state.z - 22
      );

      if (!this.initialized) {
        this.currentPos.copy(this.desiredPos);
        this.currentLook.copy(this.desiredLook);
        this.initialized = true;
      } else {
        const a = 1 - Math.exp(-3.5 * clampedDt);
        this.currentPos.lerp(this.desiredPos, a);
        this.currentLook.lerp(this.desiredLook, a);
      }

      this.camera.position.copy(this.currentPos);
      this.camera.lookAt(this.currentLook);
      return;
    }

    // Gradually recenter manual orbit yaw behind bicycle while riding forward
    if (this.manualLookTimer > 0) {
      this.manualLookTimer = Math.max(0, this.manualLookTimer - clampedDt);
    } else if (Math.abs(state.speed) > 0.8) {
      const recenterAlpha = 1 - Math.exp(-2.1 * clampedDt);
      this.yawOffset *= 1 - recenterAlpha;
    }

    const totalYaw = state.heading + this.yawOffset;
    const speedRatio = clamp(Math.abs(state.speed) / 10.6, 0, 1);

    // Subtle speed pullback & FOV expansion
    const dist = preset.dist + speedRatio * 1.15;
    const targetFov = preset.fov + speedRatio * 6.5;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-5 * clampedDt));
      this.camera.updateProjectionMatrix();
    }

    const horizDist = dist * Math.cos(this.pitch);
    const vertOffset = preset.height + dist * Math.sin(this.pitch);

    // Rider positioned near lower-center of screen looking forward over the village road
    const anchorX = state.x;
    const anchorY = state.y + preset.lookHeight;
    const anchorZ = state.z;

    let rawCamX = anchorX + Math.sin(totalYaw) * horizDist;
    let rawCamZ = anchorZ + Math.cos(totalYaw) * horizDist;
    let rawCamY = state.y + vertOffset;

    // Wall / building collision pull-in
    if (collision) {
      const clip = collision.clipCameraSegment(anchorX, anchorZ, rawCamX, rawCamZ, rawCamY);
      if (clip.t < 1.0) {
        rawCamX = anchorX + (rawCamX - anchorX) * clip.t;
        rawCamZ = anchorZ + (rawCamZ - anchorZ) * clip.t;
      }
    }

    // Ground clearance safeguard
    const groundAtCam = getRideHeight(rawCamX, rawCamZ);
    rawCamY = Math.max(rawCamY, groundAtCam + 0.85);

    // Subtle motion bob at higher speed (gentle, non-nauseating)
    const bob = speedRatio > 0.15 ? Math.sin(elapsed * 8.5) * 0.03 * speedRatio : 0;

    this.desiredPos.set(rawCamX, rawCamY + bob, rawCamZ);

    // Look slightly ahead of the rider along heading so rider sits in lower-center of frame
    const aheadX = state.x - Math.sin(totalYaw) * 5.0;
    const aheadZ = state.z - Math.cos(totalYaw) * 5.0;
    this.desiredLook.set(aheadX, anchorY + 0.35, aheadZ);

    if (!this.initialized) {
      this.currentPos.copy(this.desiredPos);
      this.currentLook.copy(this.desiredLook);
      this.initialized = true;
    } else {
      const posAlpha = 1 - Math.exp(-7.5 * clampedDt);
      const lookAlpha = 1 - Math.exp(-9.5 * clampedDt);
      this.currentPos.lerp(this.desiredPos, posAlpha);
      this.currentLook.lerp(this.desiredLook, lookAlpha);
    }

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }
}
