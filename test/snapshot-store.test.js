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
