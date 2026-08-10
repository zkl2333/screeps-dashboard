import test from 'node:test';
import assert from 'node:assert/strict';
import {DashboardService} from '../src/dashboard-service.js';

class FakeApi {
  constructor() { this.calls = []; }
  async get(endpoint, query = {}) {
    this.calls.push({endpoint, query});
    if (endpoint === '/api/auth/me') return {ok: 1, _id: 'u1', username: 'player', gcl: 1000, cpu: 20};
    if (endpoint === '/api/game/shards/info') return {ok: 1, shards: [{name: 'shard1'}, {name: 'shard2'}]};
    if (endpoint === '/api/user/rooms') return {ok: 1, shards: {shard1: [], shard2: ['E1N1']}};
    if (endpoint === '/api/game/time') return {ok: 1, time: 100};
    if (endpoint === '/api/game/room-objects') return {ok: 1, objects: [
      {type: 'controller', user: 'u1', level: 3, progress: 10, progressTotal: 100},
      {type: 'spawn', user: 'u1', name: 'Spawn1', store: {energy: 300}, storeCapacityResource: {energy: 300}},
    ]};
    if (endpoint === '/api/game/room-overview') return {ok: 1, totals: {energyHarvested: 1200}};
    throw new Error(`unexpected endpoint ${endpoint}`);
  }
}

test('collects generic account, shard, room object and official stats data', async () => {
  const api = new FakeApi();
  const service = new DashboardService({api, defaultShard: 'shard2'});

  const result = await service.collectOverview();

  assert.equal(result.account.username, 'player');
  assert.equal(result.gameTime, 100);
  assert.deepEqual(result.shards, ['shard1', 'shard2']);
  assert.equal(result.rooms.length, 1);
  assert.equal(result.rooms[0].name, 'E1N1');
  assert.equal(result.rooms[0].shard, 'shard2');
  assert.deepEqual(result.rooms[0].officialStats, {energyHarvested: 1200});
  assert.ok(result.collectedAt);
  assert.deepEqual(api.calls.find(call => call.endpoint === '/api/user/rooms').query, {id: 'u1'});
});

test('can collect an arbitrary public room without bot-specific memory', async () => {
  const service = new DashboardService({api: new FakeApi(), defaultShard: 'shard2'});
  const room = await service.collectRoom('E2N2', 'shard1');
  assert.equal(room.name, 'E2N2');
  assert.equal(room.shard, 'shard1');
});
