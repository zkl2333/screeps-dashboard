import test from 'node:test';
import assert from 'node:assert/strict';
import {createHttpServer} from '../src/http-server.js';
import {DashboardService} from '../src/dashboard-service.js';
import {SnapshotStore} from '../src/snapshot-store.js';

async function withServer(handler, extra = {}) {
  const server = createHttpServer({
    publicDir: new URL('../public/', import.meta.url),
    publicConfig: {serverName: 'main', serverUrl: 'https://screeps.com', defaultShard: 'shard2'},
    dashboard: extra.dashboard || {
      collectOverview: async () => ({account: {username: 'player'}, rooms: [], collectedAt: 'now'}),
      collectRoom: async (name, shard) => ({name, shard}),
    },
    store: extra.store || {getRoomHistory: (name, shard) => [{name, shard}]},
    ...extra,
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await handler(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

test('serves safe public config and overview API', async () => withServer(async base => {
  const config = await fetch(`${base}/api/config`).then(response => response.json());
  assert.equal(config.defaultShard, 'shard2');
  assert.equal(JSON.stringify(config).includes('token'), false);

  const overview = await fetch(`${base}/api/overview`).then(response => response.json());
  assert.equal(overview.account.username, 'player');
}));

test('serves room detail and history for valid room names', async () => withServer(async base => {
  const room = await fetch(`${base}/api/rooms/E1N1?shard=shard2`).then(response => response.json());
  assert.deepEqual(room, {name: 'E1N1', shard: 'shard2'});

  const history = await fetch(`${base}/api/rooms/E1N1/history?shard=shard2`).then(response => response.json());
  assert.deepEqual(history, [{name: 'E1N1', shard: 'shard2'}]);
}));

test('rejects invalid room names and unsupported methods', async () => withServer(async base => {
  assert.equal((await fetch(`${base}/api/rooms/not-a-room`)).status, 400);
  assert.equal((await fetch(`${base}/api/overview`, {method: 'POST'})).status, 405);
  assert.equal((await fetch(`${base}/api/alerts`, {method: 'POST'})).status, 405);
  assert.equal((await fetch(`${base}/api/alerts/1/ack`, {method: 'GET'})).status, 405);
}));

test('serves /api/rooms/:room/terrain with SQLite cache hit/miss and validation', async () => {
  const store = new SnapshotStore(':memory:');
  const encoded = '0'.repeat(2500);
  let fetchCalls = 0;
  const dashboard = new DashboardService({
    defaultShard: 'shard2',
    store,
    api: {
      async get(endpoint, query) {
        if (endpoint === '/api/game/room-terrain') {
          fetchCalls++;
          return {ok: 1, terrain: [{room: query.room, terrain: encoded}]};
        }
        throw new Error(`unexpected ${endpoint}`);
      },
    },
  });

  try {
    await withServer(async base => {
      assert.equal((await fetch(`${base}/api/rooms/bad-room/terrain`)).status, 400);
      assert.equal((await fetch(`${base}/api/rooms/E1N1/terrain?shard=shard99`)).status, 400);
      assert.equal((await fetch(`${base}/api/rooms/E1N1/terrain`, {method: 'POST'})).status, 405);

      const res1 = await fetch(`${base}/api/rooms/E1N1/terrain?shard=shardSeason`);
      assert.equal(res1.status, 200);
      const body1 = await res1.json();
      assert.deepEqual(body1, {shard: 'shardSeason', room: 'E1N1', terrain: encoded, cached: false});
      assert.equal(fetchCalls, 1);

      const res2 = await fetch(`${base}/api/rooms/E1N1/terrain?shard=shardSeason`);
      assert.equal(res2.status, 200);
      const body2 = await res2.json();
      assert.deepEqual(body2, {shard: 'shardSeason', room: 'E1N1', terrain: encoded, cached: true});
      assert.equal(fetchCalls, 1);
    }, {dashboard, store});
  } finally {
    store.close();
  }
});
