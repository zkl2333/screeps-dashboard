import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHttpServer} from '../src/http-server.js';
import {DashboardService} from '../src/dashboard-service.js';
import {SnapshotStore} from '../src/snapshot-store.js';
import {LiveRoomHub} from '../src/live-room-hub.js';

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

async function readSseUntil(url, predicate, {timeoutMs = 2000} = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const events = [];
  let buffer = '';
  try {
    const res = await fetch(url, {signal: controller.signal});
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/event-stream/);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, {stream: true});
      let sepIndex;
      while ((sepIndex = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, sepIndex);
        buffer = buffer.slice(sepIndex + 2);
        if (!block || block.startsWith(':')) continue;
        let eventName = 'message';
        let dataRaw = '';
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
        }
        events.push({event: eventName, data: dataRaw ? JSON.parse(dataRaw) : null});
        if (predicate(events)) {
          controller.abort();
          return events;
        }
      }
    }
    return events;
  } catch (err) {
    if (err.name === 'AbortError' && predicate(events)) {
      return events;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

test('serves /api/live/map-stream, /api/live/room-stream, /api/live/badge, /api/live/status, and /api/system/status live field', async () => {
  const listeners = new Map();
  const wsClient = {
    authenticated: true,
    userId: 'u-live',
    subscribeChannel(channel, fn) {
      let set = listeners.get(channel);
      if (!set) {
        set = new Set();
        listeners.set(channel, set);
      }
      set.add(fn);
      return () => {
        set.delete(fn);
        if (set.size === 0) listeners.delete(channel);
      };
    },
    emit(channel, payload) {
      for (const fn of listeners.get(channel) || []) {
        fn({channel, payload, receivedAt: '2026-12-08T00:00:00.000Z'});
      }
    },
  };

  const validTerrain = '0'.repeat(2500);
  const liveRoomHub = new LiveRoomHub({
    wsClient,
    serverUrl: 'https://screeps.com',
    defaultShard: 'shard2',
    unsubscribeGraceMs: 0,
    dashboard: {
      async getRoomTerrain(room, shard) {
        return {shard, room, terrain: validTerrain};
      },
    },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: {get: () => 'image/svg+xml'},
      async text() {
        return '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>';
      },
    }),
  });

  try {
    await withServer(async base => {
      // Validation checks
      assert.equal((await fetch(`${base}/api/live/map-stream?shard=bad&rooms=E1N1`)).status, 400);
      assert.equal((await fetch(`${base}/api/live/map-stream?shard=shard2&rooms=`)).status, 400);
      assert.equal((await fetch(`${base}/api/live/room-stream?shard=shard2&room=bad`)).status, 400);
      assert.equal((await fetch(`${base}/api/live/badge?username=bad/name`)).status, 400);

      // Badge proxy
      const badgeRes = await fetch(`${base}/api/live/badge?username=Player_1`);
      assert.equal(badgeRes.status, 200);
      assert.match(badgeRes.headers.get('content-type') || '', /image\/svg\+xml/);
      assert.match(badgeRes.headers.get('cache-control') || '', /max-age=3600/);
      assert.match(await badgeRes.text(), /^<svg/);

      // map-stream SSE
      const mapPromise = readSseUntil(
        `${base}/api/live/map-stream?shard=shard2&rooms=E43N29,E44N28`,
        evts => evts.some(e => e.event === 'map_update'),
      );
      await new Promise(resolve => setTimeout(resolve, 25));
      wsClient.emit('roomMap2:shard2/E43N29', {'u-live': [[25, 25]], s: [[10, 10]]});
      const mapEvents = await mapPromise;
      assert.equal(mapEvents[0].event, 'connected');
      assert.deepEqual(mapEvents[0].data.rooms, ['E43N29', 'E44N28']);
      assert.equal(mapEvents[0].data.selfUserId, 'u-live');
      const mapUpdate = mapEvents.find(e => e.event === 'map_update');
      assert.deepEqual(mapUpdate.data.map.users['u-live'], [[25, 25]]);

      // map-visual/stream SSE (works without rooms even at far zoom)
      const mvPromise = readSseUntil(
        `${base}/api/live/map-visual/stream?shard=shard2`,
        evts => evts.some(e => e.event === 'map_visual'),
      );
      await new Promise(resolve => setTimeout(resolve, 25));
      const mvLine = '{"t":"t","text":"测试","x":10,"y":10,"n":"E43N29"}\n';
      wsClient.emit('mapVisual:u-live/shard2', mvLine);
      const mvEvents = await mvPromise;
      assert.equal(mvEvents[0].event, 'connected');
      assert.equal(mvEvents[0].data.shard, 'shard2');
      const mvEvt = mvEvents.find(e => e.event === 'map_visual');
      assert.equal(mvEvt.data.visual, mvLine);

      // map-stream with mapVisual=1 and empty rooms also succeeds and replays cached map_visual
      const mvMapEvents = await readSseUntil(
        `${base}/api/live/map-stream?shard=shard2&mapVisual=1`,
        evts => evts.some(e => e.event === 'map_visual'),
      );
      assert.equal(mvMapEvents.find(e => e.event === 'map_visual')?.data?.visual, mvLine);

      // room-stream SSE
      const roomPromise = readSseUntil(
        `${base}/api/live/room-stream?shard=shard2&room=E43N29`,
        evts => evts.some(e => e.event === 'room_delta'),
      );
      await new Promise(resolve => setTimeout(resolve, 25));
      wsClient.emit('room:shard2/E43N29', {
        gameTime: 500,
        objects: {c1: {type: 'creep', x: 20, y: 20}},
      });
      await new Promise(resolve => setTimeout(resolve, 15));
      wsClient.emit('room:shard2/E43N29', {
        gameTime: 501,
        objects: {c1: {x: 21}},
      });
      const roomEvents = await roomPromise;
      assert.equal(roomEvents[0].event, 'connected');
      assert.equal(roomEvents[1].event, 'room_snapshot');
      assert.equal(roomEvents[1].data.terrain, validTerrain);
      assert.equal(roomEvents[2].event, 'room_delta');
      assert.equal(roomEvents[2].data.gameTime, 501);

      // Give server close handlers a moment to clean up
      await new Promise(resolve => setTimeout(resolve, 20));
      const liveStatus = await fetch(`${base}/api/live/status`).then(r => r.json());
      assert.equal(liveStatus.wsAuthenticated, true);
      assert.equal(liveStatus.mapClients, 0);
      assert.equal(liveStatus.roomClients, 0);

      const sysStatus = await fetch(`${base}/api/system/status`).then(r => r.json());
      assert.equal(sysStatus.live.wsAuthenticated, true);
    }, {liveRoomHub});
  } finally {
    liveRoomHub.close();
  }
});

test('serves /screeps-assets/* with immutable cache + ETag/304 while keeping index.html no-cache', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'screeps-http-static-'));
  mkdirSync(join(dir, 'screeps-assets'), {recursive: true});
  writeFileSync(join(dir, 'index.html'), '<!doctype html><html><body>hi</body></html>');
  writeFileSync(join(dir, 'screeps-assets', 'spawn.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');

  try {
    await withServer(async base => {
      const indexRes = await fetch(`${base}/`);
      assert.equal(indexRes.status, 200);
      assert.equal(indexRes.headers.get('cache-control'), 'no-cache');

      const assetRes = await fetch(`${base}/screeps-assets/spawn.svg`);
      assert.equal(assetRes.status, 200);
      assert.match(assetRes.headers.get('cache-control') || '', /max-age=86400/);
      assert.match(assetRes.headers.get('cache-control') || '', /immutable/);
      const etag = assetRes.headers.get('etag');
      assert.ok(etag, 'Static screeps asset must include ETag');

      const cachedRes = await fetch(`${base}/screeps-assets/spawn.svg`, {
        headers: {'If-None-Match': etag},
      });
      assert.equal(cachedRes.status, 304);
      assert.equal(cachedRes.headers.get('etag'), etag);
    }, {publicDir: pathToFileURL(`${dir}/`)});
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});
