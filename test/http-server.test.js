import test from 'node:test';
import assert from 'node:assert/strict';
import {createHttpServer} from '../src/http-server.js';

async function withServer(handler) {
  const server = createHttpServer({
    publicDir: new URL('../public/', import.meta.url),
    publicConfig: {serverName: 'main', serverUrl: 'https://screeps.com', defaultShard: 'shard2'},
    dashboard: {
      collectOverview: async () => ({account: {username: 'player'}, rooms: [], collectedAt: 'now'}),
      collectRoom: async (name, shard) => ({name, shard}),
    },
    store: {getRoomHistory: (name, shard) => [{name, shard}]},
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
