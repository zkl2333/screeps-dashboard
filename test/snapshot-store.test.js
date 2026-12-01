import test from 'node:test';
import assert from 'node:assert/strict';
import {SnapshotStore} from '../src/snapshot-store.js';

test('stores overview snapshots and returns room history', () => {
  const store = new SnapshotStore(':memory:');
  store.saveOverview({
    collectedAt: '2026-01-01T00:00:00.000Z',
    gameTime: 100,
    account: {username: 'player', gcl: 123},
    rooms: [{
      name: 'E1N1', shard: 'shard2', rcl: 4, progressPercent: 12.5,
      energyAvailable: 500, energyCapacity: 800, storedEnergy: 12000,
      creeps: 8, hostileCreeps: 1, constructionSites: 2,
      officialStats: {energyHarvested: 3000, energyConstruction: 1000},
    }],
  });

  assert.deepEqual(store.getRoomHistory('E1N1', 'shard2', 10), [{
    collectedAt: '2026-01-01T00:00:00.000Z',
    gameTime: 100,
    rcl: 4,
    progressPercent: 12.5,
    energyAvailable: 500,
    energyCapacity: 800,
    storedEnergy: 12000,
    creeps: 8,
    hostileCreeps: 1,
    constructionSites: 2,
    energyHarvested: 3000,
    energyConstruction: 1000,
  }]);
  store.close();
});

test('caches valid 2500-char room_terrains per shard and rejects invalid payloads', () => {
  const store = new SnapshotStore(':memory:');
  const terrainA = '0123'.repeat(625);
  const terrainB = '1'.repeat(2500);

  assert.equal(store.getRoomTerrain('shard2', 'E1N1'), null);
  assert.equal(store.saveRoomTerrain('shard2', 'E1N1', 'short'), false);
  assert.equal(store.saveRoomTerrain('shard2', 'E1N1', 'x'.repeat(2500)), false);
  assert.equal(store.saveRoomTerrain('shard2', 'not-a-room', terrainA), false);
  assert.equal(store.getRoomTerrain('shard2', 'E1N1'), null);

  assert.equal(store.saveRoomTerrain('shard2', 'E1N1', terrainA), true);
  assert.equal(store.getRoomTerrain('shard2', 'E1N1'), terrainA);
  assert.equal(store.getRoomTerrain('shardSeason', 'E1N1'), null);

  assert.equal(store.saveRoomTerrain('shardSeason', 'E1N1', terrainB), true);
  assert.equal(store.getRoomTerrain('shardSeason', 'E1N1'), terrainB);
  assert.equal(store.getRoomTerrain('shard2', 'E1N1'), terrainA);

  store.close();
});
