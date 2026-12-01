import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHttpServer} from '../src/http-server.js';
import {SnapshotStore} from '../src/snapshot-store.js';
import {EmpireMapService} from '../src/empire-map/service.js';
import {encodeTerrainToPng} from '../src/empire-map/terrain-png.js';
import {fetchEmpireMapRaw} from '../src/empire-map/fetcher.js';

async function withEmpireServer(empireMap, handler) {
  const server = createHttpServer({
    publicDir: new URL('../public/', import.meta.url),
    publicConfig: {serverName: 'main', serverUrl: 'https://screeps.com', defaultShard: 'shard2'},
    dashboard: {
      collectOverview: async () => ({account: {username: 'player'}, rooms: [], collectedAt: 'now'}),
      collectRoom: async (name, shard) => ({name, shard}),
    },
    store: {getRoomHistory: () => []},
    empireMap,
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await handler(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

test('/api/empire-map/snapshot enforces 5m cache, 15s refresh throttle, inflight dedup, and 400/405 guards', async () => {
  let nowMs = 1_000_000;
  let fetchCount = 0;
  let releaseGate;
  let pendingGate = null;

  const empireMap = new EmpireMapService({
    defaultShard: 'shard2',
    now: () => nowMs,
    fetchSnapshot: async shard => {
      fetchCount++;
      if (pendingGate) await pendingGate;
      return {
        version: 1,
        shard,
        fetchedAt: new Date(nowMs).toISOString(),
        gameTime: 5000 + fetchCount,
        username: 'Tester',
        ownedRooms: ['E1N1'],
        memory: {},
        mapStats: {stats: {}, users: {}},
      };
    },
  });

  await withEmpireServer(empireMap, async base => {
    // 405 & 400 checks
    const postRes = await fetch(`${base}/api/empire-map/snapshot?shard=shard2`, {method: 'POST'});
    assert.equal(postRes.status, 405);
    assert.equal(postRes.headers.get('allow'), 'GET');

    const badShardRes = await fetch(`${base}/api/empire-map/snapshot?shard=shard999`);
    assert.equal(badShardRes.status, 400);
    assert.equal((await badShardRes.json()).ok, false);

    // Concurrent inflight deduplication
    pendingGate = new Promise(resolve => {
      releaseGate = resolve;
    });
    const p1 = fetch(`${base}/api/empire-map/snapshot?shard=shard2`).then(r => r.json());
    const p2 = fetch(`${base}/api/empire-map/snapshot?shard=shard2`).then(r => r.json());
    releaseGate();
    pendingGate = null;
    const [s1, s2] = await Promise.all([p1, p2]);
    assert.equal(fetchCount, 1);
    assert.equal(s1.ok, true);
    assert.equal(s1.cached, false);
    assert.equal(s2.snapshot.meta.gameTime, 5001);

    // Cache hit within 5 minutes
    nowMs += 60_000;
    const s3 = await (await fetch(`${base}/api/empire-map/snapshot?shard=shard2`)).json();
    assert.equal(s3.cached, true);
    assert.equal(fetchCount, 1);

    // refresh=1 throttled within 15s of last fetch
    nowMs = 1_000_000 + 10_000;
    const throttledRes = await (await fetch(`${base}/api/empire-map/snapshot?shard=shard2&refresh=1`)).json();
    assert.equal(throttledRes.cached, true);
    assert.equal(throttledRes.throttled, true);
    assert.equal(fetchCount, 1);

    // refresh=1 allowed after 15s
    nowMs += 10_000;
    const freshRes = await (await fetch(`${base}/api/empire-map/snapshot?shard=shard2&refresh=1`)).json();
    assert.equal(freshRes.cached, false);
    assert.equal(freshRes.throttled, false);
    assert.equal(freshRes.snapshot.meta.gameTime, 5002);
    assert.equal(fetchCount, 2);

    // Cache expired after 5 minutes
    nowMs += 5 * 60 * 1000 + 1;
    const expiredRes = await (await fetch(`${base}/api/empire-map/snapshot?shard=shard2`)).json();
    assert.equal(expiredRes.cached, false);
    assert.equal(fetchCount, 3);
  });
});

test('/api/empire-map/terrain-tile and /api/empire-map/room-detail support SQLite cache, LRU eviction, prewarm, and 400/405', async () => {
  const store = new SnapshotStore(':memory:');
  const terrain1 = '0'.repeat(2500);
  const terrain2 = '2'.repeat(2500);
  const terrain3 = '1'.repeat(2500);
  store.saveRoomTerrain('shard2', 'E1N1', terrain1);

  let nowMs = 2_000_000;
  let tileFetchCount = 0;
  let detailFetchCount = 0;

  const empireMap = new EmpireMapService({
    defaultShard: 'shard2',
    store,
    maxTerrainTileCacheEntries: 2,
    now: () => nowMs,
    fetchSnapshot: async shard => ({
      version: 1,
      shard,
      fetchedAt: new Date(nowMs).toISOString(),
      gameTime: 2000,
      username: 'Tester',
      userId: 'u1',
      ownedRooms: ['E2N2'],
      memory: {},
      mapStats: {stats: {}, users: {}},
      roomDetails: {
        E2N2: {
          roomName: 'E2N2',
          shard,
          fetchedAt: new Date(nowMs).toISOString(),
          terrain: terrain2,
          objects: [{x: 25, y: 25, type: 'spawn', own: true}],
          stats: {spawns: 1, towers: 0},
        },
      },
    }),
    fetchTerrainTile: async ({roomName}) => {
      tileFetchCount++;
      return encodeTerrainToPng(roomName === 'E3N3' ? terrain3 : terrain2);
    },
    fetchRoomDetail: async ({shard, roomName}) => {
      detailFetchCount++;
      return {
        roomName,
        shard,
        fetchedAt: new Date(nowMs).toISOString(),
        terrain: terrain3,
        objects: [{x: 10, y: 10, type: 'tower', own: false}],
        stats: {spawns: 0, towers: 1},
      };
    },
  });

  try {
    await withEmpireServer(empireMap, async base => {
      // Prewarm via snapshot
      assert.equal((await fetch(`${base}/api/empire-map/snapshot?shard=shard2`)).status, 200);

      // Terrain tile validation & 405
      assert.equal((await fetch(`${base}/api/empire-map/terrain-tile?shard=bad&room=E1N1`)).status, 400);
      assert.equal((await fetch(`${base}/api/empire-map/terrain-tile?shard=shard2&room=bad`)).status, 400);
      assert.equal((await fetch(`${base}/api/empire-map/terrain-tile?shard=shard2&room=E1N1`, {method: 'POST'})).status, 405);

      // E1N1 hits SQLite cache with 0 upstream tile fetches
      const tile1 = await fetch(`${base}/api/empire-map/terrain-tile?shard=shard2&room=E1N1`);
      assert.equal(tile1.status, 200);
      assert.equal(tile1.headers.get('content-type'), 'image/png');
      assert.equal(tile1.headers.get('cache-control'), 'public, max-age=86400');
      assert.ok(Buffer.from(await tile1.arrayBuffer()).equals(encodeTerrainToPng(terrain1)));
      assert.equal(tileFetchCount, 0);

      // E2N2 was persisted to SQLite during snapshot prewarm
      const tile2 = await fetch(`${base}/api/empire-map/terrain-tile?shard=shard2&room=E2N2`);
      assert.equal(tile2.status, 200);
      assert.ok(Buffer.from(await tile2.arrayBuffer()).equals(encodeTerrainToPng(terrain2)));
      assert.equal(tileFetchCount, 0);

      // E3N3 misses both caches -> fetches once and evicts oldest (E1N1) from 2-slot LRU
      const tile3 = await fetch(`${base}/api/empire-map/terrain-tile?shard=shardSeason&room=E3N3`);
      assert.equal(tile3.status, 200);
      assert.equal(tileFetchCount, 1);
      assert.equal(empireMap.terrainTileCache.size, 2);
      assert.equal(empireMap.terrainTileCache.has('shard2/E1N1'), false);

      // E3N3 hits LRU cache
      await fetch(`${base}/api/empire-map/terrain-tile?shard=shardSeason&room=E3N3`);
      assert.equal(tileFetchCount, 1);

      // Room detail validation & 405
      assert.equal((await fetch(`${base}/api/empire-map/room-detail?shard=bad&room=E1N1`)).status, 400);
      assert.equal((await fetch(`${base}/api/empire-map/room-detail?shard=shard2&room=bad`)).status, 400);
      assert.equal((await fetch(`${base}/api/empire-map/room-detail?shard=shard2&room=E1N1`, {method: 'POST'})).status, 405);

      // Prewarmed E2N2 room-detail hits cache
      const dPre = await (await fetch(`${base}/api/empire-map/room-detail?shard=shard2&room=E2N2`)).json();
      assert.equal(dPre.ok, true);
      assert.equal(dPre.cached, true);
      assert.equal(detailFetchCount, 0);

      // Uncached E9N9 fetches -> 60s cache -> refresh=1 forces fetch
      const d1 = await (await fetch(`${base}/api/empire-map/room-detail?shard=shard2&room=E9N9`)).json();
      assert.equal(d1.cached, false);
      assert.equal(detailFetchCount, 1);

      nowMs += 30_000;
      const d2 = await (await fetch(`${base}/api/empire-map/room-detail?shard=shard2&room=E9N9`)).json();
      assert.equal(d2.cached, true);
      assert.equal(detailFetchCount, 1);

      const d3 = await (await fetch(`${base}/api/empire-map/room-detail?shard=shard2&room=E9N9&refresh=1`)).json();
      assert.equal(d3.cached, false);
      assert.equal(detailFetchCount, 2);
    });
  } finally {
    store.close();
  }
});

test('fetchEmpireMapRaw routes shardSeason to /season/api, decodes gz memory, and masks token on error', async () => {
  const requests = [];
  const gzMemory = 'gz:' + gzipSync(JSON.stringify({strategy: {remoteHarvesting: {rooms: ['E2N2']}}})).toString('base64');
  const terrain = '0'.repeat(2500);

  const raw = await fetchEmpireMapRaw({
    shard: 'shardSeason',
    token: 'super-secret-token',
    serverUrl: 'https://screeps.com',
    fetchImpl: async url => {
      requests.push(url);
      if (url.includes('/auth/me')) {
        return new Response(JSON.stringify({ok: 1, _id: 'u1', username: 'Commander'}), {status: 200});
      }
      if (url.includes('/game/time')) {
        return new Response(JSON.stringify({ok: 1, time: 999}), {status: 200});
      }
      if (url.includes('/user/memory')) {
        return new Response(JSON.stringify({ok: 1, data: gzMemory}), {status: 200});
      }
      if (url.includes('/user/rooms')) {
        return new Response(JSON.stringify({ok: 1, shards: {shardSeason: ['E1N1']}}), {status: 200});
      }
      if (url.includes('/game/map-stats')) {
        return new Response(JSON.stringify({ok: 1, stats: {E1N1: {own: {user: 'u1', level: 5}}}, users: {u1: {username: 'Commander'}}}), {status: 200});
      }
      if (url.includes('/game/room-terrain')) {
        return new Response(JSON.stringify({ok: 1, terrain: [{terrain}]}), {status: 200});
      }
      if (url.includes('/game/room-objects')) {
        return new Response(JSON.stringify({ok: 1, objects: [{type: 'controller', user: 'u1', x: 10, y: 10}]}), {status: 200});
      }
      throw new Error(`unexpected url ${url}`);
    },
  });

  assert.equal(raw.apiTarget, 'season');
  assert.ok(requests.every(u => u.startsWith('https://screeps.com/season/api/')));
  assert.deepEqual(raw.ownedRooms, ['E1N1']);
  assert.equal(raw.roomDetails.E1N1.terrain, terrain);

  await assert.rejects(
    () =>
      fetchEmpireMapRaw({
        shard: 'shard2',
        token: 'secret-abc-123',
        fetchImpl: async () => {
          throw new Error('boom with secret-abc-123');
        },
      }),
    err => !err.message.includes('secret-abc-123') && err.message.includes('***'),
  );
});
