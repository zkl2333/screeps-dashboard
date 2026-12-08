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

test('Screeps API client supports internal shard routing option without polluting query params', async () => {
  const calls = [];
  const client = new ScreepsApiClient({
    serverUrl: 'https://screeps.com',
    token: 'secret-token',
    fetch: async (url, options) => {
      calls.push({url, options});
      return new Response(JSON.stringify({ok: 1, seasons: []}), {status: 200});
    },
  });

  await client.get('/api/leaderboard/seasons', {}, {shard: 'shardSeason'});
  await client.get('/api/leaderboard/list', {limit: 20, mode: 'world', offset: 0, season: '2026-12'}, {shard: 'shardSeason'});

  assert.equal(calls[0].url, 'https://screeps.com/season/api/leaderboard/seasons');
  assert.equal(calls[1].url, 'https://screeps.com/season/api/leaderboard/list?limit=20&mode=world&offset=0&season=2026-12');
});

test('Screeps API client avoids double /season when serverUrl already points to /season', async () => {
  const calls = [];
  const client = new ScreepsApiClient({
    serverUrl: 'https://screeps.com/season',
    token: 'secret-token',
    fetch: async (url, options) => {
      calls.push({url, options});
      return new Response(JSON.stringify({ok: 1}), {status: 200});
    },
  });

  await client.get('/api/game/time', {shard: 'shardSeason'});
  await client.get('/api/auth/me');
  await client.get('/api/leaderboard/seasons', {}, {shard: 'shardSeason'});

  assert.equal(calls[0].url, 'https://screeps.com/season/api/game/time?shard=shardSeason');
  assert.equal(calls[1].url, 'https://screeps.com/season/api/auth/me');
  assert.equal(calls[2].url, 'https://screeps.com/season/api/leaderboard/seasons');
});
