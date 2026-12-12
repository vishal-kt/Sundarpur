import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILDINGS,
  CANAL,
  FIELDS,
  LANDMARKS,
  PLAYER_SPAWN,
  POND,
  ROADS,
  TEMPLE_HILL,
  getRideHeight,
  getTerrainHeight,
  isInsidePondWater,
  isOnBridge,
} from './worldData';

test('world layout has deterministic terrain and valid spawn on open road', () => {
  const h1 = getTerrainHeight(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
  const h2 = getTerrainHeight(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
  assert.equal(h1, h2, 'terrain height must be deterministic');
  assert.equal(isInsidePondWater(PLAYER_SPAWN.x, PLAYER_SPAWN.z), false, 'spawn is dry');
  assert.ok(ROADS.length >= 4, 'multiple interconnected village roads exist');
  assert.ok(BUILDINGS.length >= 10, 'village has rich cluster of homes and shops');
  assert.ok(FIELDS.length >= 6, 'multiple mustard, wheat, and green fields exist');
  assert.equal(LANDMARKS.length, 5, '5 core landmarks for discovery loop');
});

test('pond basin sits below water surface and temple hill rises prominently', () => {
  const pondCenterY = getTerrainHeight(POND.x, POND.z);
  assert.ok(pondCenterY < POND.waterY - 0.5, 'pond bed is submerged below water surface');

  const templeY = getTerrainHeight(TEMPLE_HILL.x, TEMPLE_HILL.z);
  assert.ok(templeY > 14, 'hilltop temple-fort sits prominently elevated on northern hill');
});

test('canal bridge keeps rider dry above canal water', () => {
  assert.equal(isOnBridge(CANAL.bridgeX, CANAL.bridgeZ), true);
  const bridgeY = getRideHeight(CANAL.bridgeX, CANAL.bridgeZ);
  assert.ok(bridgeY > CANAL.waterY + 1.0, 'bridge deck sits cleanly above canal water');
});
