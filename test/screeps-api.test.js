import test from 'node:test';
import assert from 'node:assert/strict';
import {ScreepsApiClient} from '../src/screeps-api.js';

function createClient(calls) {
  return new ScreepsApiClient({
    serverUrl: 'https://screeps.example',
    token: 'secret-token',
    fetch: async (url, options) => {
      calls.push({url, options});
      return new Response(JSON.stringify({ok: 1, value: 'ok'}), {status: 200});
    },
  });
}

test('Screeps API client uses authenticated GET requests', async () => {
  const calls = [];
  const client = createClient(calls);

  const result = await client.get('/api/game/time', {shard: 'shard2'});

  assert.deepEqual(result, {ok: 1, value: 'ok'});
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://screeps.example/api/game/time?shard=shard2');
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[0].options.headers['X-Token'], 'secret-token');
  assert.equal(calls[0].options.headers['X-Username'], 'secret-token');
});

test('Screeps API client rejects non-readonly methods', async () => {
  const client = createClient([]);
  await assert.rejects(() => client.request('POST', '/api/user/code'), /Only GET requests/);
});

test('Screeps API client surfaces upstream errors without credentials', async () => {
  const client = new ScreepsApiClient({
    serverUrl: 'https://screeps.example',
    token: 'secret-token',
    fetch: async () => new Response(JSON.stringify({error: 'unauthorized'}), {status: 401}),
  });
  await assert.rejects(() => client.get('/api/user/memory'), /Screeps API 401: unauthorized/);
});

test('Screeps API client routes shardSeason to /season/api automatically', async () => {
  const calls = [];
  const client = new ScreepsApiClient({
    serverUrl: 'https://screeps.com',
    token: 'secret-token',
    fetch: async (url, options) => {
      calls.push({url, options});
      return new Response(JSON.stringify({ok: 1, terrain: [{terrain: '0'.repeat(2500)}]}), {status: 200});
    },
  });

  await client.get('/api/game/room-terrain', {room: 'E1N1', shard: 'shardSeason', encoded: 1});
  assert.equal(
    calls[0].url,
    'https://screeps.com/season/api/game/room-terrain?room=E1N1&shard=shardSeason&encoded=1',
  );
});
