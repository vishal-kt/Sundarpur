import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from './collision';
import {
  BIKE_CONFIG,
  createInitialBikeState,
  speedToKmh,
  stepBicyclePhysics,
  type BikeInput,
} from './physics';
import { POND } from './worldData';

const IDLE_INPUT: BikeInput = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  sprint: false,
  handbrake: false,
};

test('bicycle accelerates forward and respects speed caps', () => {
  let state = createInitialBikeState();
  const startZ = state.z;

  for (let i = 0; i < 120; i++) {
    state = stepBicyclePhysics(state, { ...IDLE_INPUT, forward: true }, 1 / 60);
  }
  assert.ok(state.speed > 4.5, 'bicycle should accelerate meaningfully');
  assert.ok(state.speed <= BIKE_CONFIG.maxSpeedNormal + 0.05, 'normal speed should stay capped');
  assert.ok(state.z < startZ - 4, 'heading 0 should ride north (-Z)');
  assert.ok(state.wheelSpin > 5, 'wheels should rotate with distance');

  // Sprint increases speed beyond normal cap
  for (let i = 0; i < 120; i++) {
    state = stepBicyclePhysics(state, { ...IDLE_INPUT, forward: true, sprint: true }, 1 / 60);
  }
  assert.ok(state.speed > BIKE_CONFIG.maxSpeedNormal + 0.8, 'sprint should exceed normal max speed');
  assert.ok(speedToKmh(state.speed) <= 40, 'bicycle speed in km/h should remain believable');
});

test('braking stops bicycle and holding S reverses slowly only from near rest', () => {
  let state = createInitialBikeState();
  for (let i = 0; i < 80; i++) {
    state = stepBicyclePhysics(state, { ...IDLE_INPUT, forward: true }, 1 / 60);
  }
  const peakSpeed = state.speed;
  assert.ok(peakSpeed > 3);

  // Handbrake brings bicycle down rapidly
  for (let i = 0; i < 40; i++) {
    state = stepBicyclePhysics(state, { ...IDLE_INPUT, handbrake: true }, 1 / 60);
  }
  assert.ok(state.speed < 0.2, 'handbrake should bring speed near zero');

  // Holding S from rest slowly reverses
  for (let i = 0; i < 40; i++) {
    state = stepBicyclePhysics(state, { ...IDLE_INPUT, backward: true }, 1 / 60);
  }
  assert.ok(state.speed < -0.5, 'bicycle should reverse slowly');
  assert.ok(state.speed >= -BIKE_CONFIG.maxReverseSpeed - 0.05, 'reverse speed stays slow');
});

test('steering turns bicycle smoothly and leans into the turn', () => {
  let state = createInitialBikeState();
  for (let i = 0; i < 90; i++) {
    state = stepBicyclePhysics(state, { ...IDLE_INPUT, forward: true, left: true }, 1 / 60);
  }
  assert.ok(state.heading > 0.3, 'left steering should turn heading positive (CCW)');
  assert.ok(state.leanAngle > 0.04, 'turning at speed should lean into the turn');
});

test('collision world blocks building penetration and pond entry', () => {
  const world = new CollisionWorld();
  world.addBox(0, 100, 10, 10, 0, 5, 'test_house');

  // Pushing into box resolves outside box bounds
  const boxRes = world.resolvePlayer(0, 104.2, 0.72);
  assert.equal(boxRes.hit, true);
  assert.equal(boxRes.hitTag, 'test_house');
  assert.ok(boxRes.z >= 105.6, 'player pushed outside house wall');

  // Trying to ride into pond pushes back to shore
  const pondRes = world.resolvePlayer(POND.x, POND.z, 0.72);
  assert.equal(pondRes.hit, true);
  assert.equal(pondRes.hitTag, 'pond');
});
