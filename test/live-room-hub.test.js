import test from 'node:test';
import assert from 'node:assert/strict';
import {LiveRoomHub} from '../src/live-room-hub.js';

function createFakeWsClient({authenticated = true, userId = 'u-self'} = {}) {
  const listeners = new Map();
  const subscribeCalls = [];
  const unsubscribeCalls = [];
  return {
    authenticated,
    userId,
    subscribeCalls,
    unsubscribeCalls,
    subscribeChannel(channel, fn) {
      subscribeCalls.push(channel);
      let set = listeners.get(channel);
      if (!set) {
        set = new Set();
        listeners.set(channel, set);
      }
      set.add(fn);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        set.delete(fn);
        if (set.size === 0) listeners.delete(channel);
        unsubscribeCalls.push(channel);
      };
    },
    emitFrame(channel, payload, receivedAt = new Date().toISOString()) {
      const set = listeners.get(channel);
      if (!set) return;
      for (const fn of [...set]) {
        fn({channel, payload, receivedAt});
      }
    },
  };
}

test('LiveRoomHub subscribeMapRooms deduplicates, truncates, caches snapshots, and applies unsubscribe grace', async () => {
  const wsClient = createFakeWsClient();
  const hub = new LiveRoomHub({
    wsClient,
    defaultShard: 'shard2',
    maxMapRoomsPerClient: 3,
    unsubscribeGraceMs: 40,
  });

  // Validation errors
  assert.throws(
    () => hub.subscribeMapRooms({shard: 'badShard', rooms: ['E1N1'], onEvent: () => {}}),
    err => err.statusCode === 400,
  );
  assert.throws(
    () => hub.subscribeMapRooms({shard: 'shard2', rooms: ['not-a-room'], onEvent: () => {}}),
    err => err.statusCode === 400,
  );

  const eventsA = [];
  const subA = hub.subscribeMapRooms({
    shard: 'shard2',
    rooms: ['E1N1', 'E1N1', 'E2N1', 'E3N1', 'E4N1'],
    onEvent: evt => eventsA.push(evt),
  });
  assert.deepEqual(subA.rooms, ['E1N1', 'E2N1', 'E3N1']);
  assert.equal(subA.truncated, true);
  assert.deepEqual(wsClient.subscribeCalls, [
    'roomMap2:shard2/E1N1',
    'roomMap2:shard2/E2N1',
    'roomMap2:shard2/E3N1',
  ]);

  wsClient.emitFrame('roomMap2:shard2/E1N1', {
    w: [[1, 1]],
    s: [[10, 10]],
    'u-self': [[25, 25]],
    enemy: [[30, 30]],
  });
  assert.equal(eventsA.length, 1);
  assert.equal(eventsA[0].event, 'map_update');
  assert.equal(eventsA[0].data.selfUserId, 'u-self');
  assert.deepEqual(eventsA[0].data.map.users['u-self'], [[25, 25]]);

  // Second client joining E1N1 receives cached map_snapshot immediately without duplicate WS subscribe
  const eventsB = [];
  const subB = hub.subscribeMapRooms({
    shard: 'shard2',
    rooms: ['E1N1'],
    onEvent: evt => eventsB.push(evt),
  });
  assert.equal(eventsB.length, 1);
  assert.equal(eventsB[0].event, 'map_snapshot');
  assert.deepEqual(eventsB[0].data.map.s, [[10, 10]]);
  assert.equal(wsClient.subscribeCalls.length, 3);

  // Unsubscribe A -> E2N1/E3N1 enter grace period (not immediately unsubscribed)
  subA.unsubscribe();
  subA.unsubscribe(); // idempotent
  assert.equal(wsClient.unsubscribeCalls.length, 0);

  // Re-subscribe E2N1 before grace expires -> cancels unsubscribe
  const subC = hub.subscribeMapRooms({
    shard: 'shard2',
    rooms: ['E2N1'],
    onEvent: () => {},
  });
  await new Promise(resolve => setTimeout(resolve, 65));
  assert.deepEqual(wsClient.unsubscribeCalls, ['roomMap2:shard2/E3N1']);

  subB.unsubscribe();
  subC.unsubscribe();
  hub.close();
});

test('LiveRoomHub subscribeRoom enforces concurrency limit, sends authoritative room_snapshot with terrain, and broadcasts room_delta', async () => {
  const wsClient = createFakeWsClient();
  const validTerrain = '0'.repeat(2500);
  let terrainCalls = 0;
  const hub = new LiveRoomHub({
    wsClient,
    defaultShard: 'shard2',
    maxActiveRoomStreams: 2,
    dashboard: {
      async getRoomTerrain(room, shard) {
        terrainCalls++;
        await new Promise(resolve => setTimeout(resolve, 15));
        return {shard, room, terrain: validTerrain};
      },
    },
  });

  const events1 = [];
  const sub1 = hub.subscribeRoom({
    shard: 'shard2',
    room: 'E43N29',
    onEvent: evt => events1.push(evt),
  });

  // First tick arrives while terrain is still fetching, second tick also arrives before terrain finishes
  wsClient.emitFrame('room:shard2/E43N29', {
    gameTime: 100,
    objects: {
      c1: {type: 'creep', x: 10, y: 10, store: {energy: 50}},
    },
    users: {'u-self': {username: 'me'}},
    flags: 'F1~1~1~E43N29~5~5',
    visual: '{"t":"circle"}',
  });
  wsClient.emitFrame('room:shard2/E43N29', {
    gameTime: 101,
    objects: {
      c1: {x: 11, store: {energy: 0}},
    },
  });

  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(terrainCalls, 1);
  assert.equal(events1.length, 1);
  assert.equal(events1[0].event, 'room_snapshot');
  assert.equal(events1[0].data.gameTime, 101);
  assert.equal(events1[0].data.terrain, validTerrain);
  assert.equal(events1[0].data.objects.c1.x, 11);
  assert.equal(events1[0].data.visual, ''); // cleared on tick 101 advance
  assert.equal(events1[0].data.selfUserId, 'u-self');

  // Subsequent delta goes out as room_delta
  wsClient.emitFrame('room:shard2/E43N29', {
    gameTime: 102,
    objects: {c1: null},
  });
  assert.equal(events1.length, 2);
  assert.equal(events1[1].event, 'room_delta');
  assert.equal(events1[1].data.gameTime, 102);
  assert.equal(events1[1].data.objectCount, 0);

  // Second client joining same room gets authoritative room_snapshot immediately and does NOT count against maxActiveRoomStreams
  const events2 = [];
  const sub2 = hub.subscribeRoom({
    shard: 'shard2',
    room: 'E43N29',
    onEvent: evt => events2.push(evt),
  });
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(events2.length, 1);
  assert.equal(events2[0].event, 'room_snapshot');
  assert.equal(events2[0].data.objectCount ?? Object.keys(events2[0].data.objects).length, 0);

  // Room 2 succeeds
  const subRoom2 = hub.subscribeRoom({shard: 'shard2', room: 'E44N28', onEvent: () => {}});
  // Room 3 exceeds maxActiveRoomStreams (2) -> 429
  assert.throws(
    () => hub.subscribeRoom({shard: 'shard2', room: 'E45N28', onEvent: () => {}}),
    err => err.statusCode === 429,
  );

  assert.equal(hub.getStatus().activeRoomChannels, 2);
  assert.equal(hub.getStatus().roomClients, 3);

  sub1.unsubscribe();
  sub2.unsubscribe();
  subRoom2.unsubscribe();
  assert.equal(hub.getStatus().activeRoomChannels, 0);
  hub.close();
});

test('LiveRoomHub getUserBadgeSvg validates username, fetches SVG, and caches with LRU', async () => {
  let fetchCount = 0;
  const hub = new LiveRoomHub({
    serverUrl: 'https://screeps.com/',
    fetchImpl: async url => {
      fetchCount++;
      assert.match(String(url), /^https:\/\/screeps\.com\/api\/user\/badge-svg\?username=/);
      return {
        ok: true,
        status: 200,
        headers: {get: name => (name.toLowerCase() === 'content-type' ? 'image/svg+xml' : null)},
        async text() {
          return '<svg xmlns="http://www.w3.org/2000/svg"><circle r="10"/></svg>';
        },
      };
    },
  });

  await assert.rejects(
    () => hub.getUserBadgeSvg('../bad'),
    err => err.statusCode === 400,
  );

  const svg1 = await hub.getUserBadgeSvg('Player_1');
  const svg2 = await hub.getUserBadgeSvg('Player_1');
  assert.match(svg1, /^<svg/);
  assert.equal(svg1, svg2);
  assert.equal(fetchCount, 1);
  hub.close();
});

test('LiveRoomHub subscribeMapVisual shares one WS subscription per shard, caches latest visual, and supports empty-rooms map-stream', async () => {
  const wsClient = createFakeWsClient({userId: 'u-mv'});
  const hub = new LiveRoomHub({
    wsClient,
    defaultShard: 'shard2',
    maxMapRoomsPerClient: 2,
    unsubscribeGraceMs: 40,
  });

  const eventsA = [];
  const subA = hub.subscribeMapVisual({
    shard: 'shard2',
    onEvent: evt => eventsA.push(evt),
  });
  assert.deepEqual(wsClient.subscribeCalls, ['mapVisual:u-mv/shard2']);

  // Second client on same shard reuses single upstream subscription
  const eventsB = [];
  const subB = hub.subscribeMapVisual({
    shard: 'shard2',
    onEvent: evt => eventsB.push(evt),
  });
  assert.equal(wsClient.subscribeCalls.length, 1);
  assert.equal(hub.getStatus().activeMapVisualChannels, 1);

  const line = '{"t":"t","text":"hi","x":10,"y":10,"n":"E43N29"}\n';
  wsClient.emitFrame('mapVisual:u-mv/shard2', line);
  assert.equal(eventsA.length, 1);
  assert.equal(eventsA[0].event, 'map_visual');
  assert.equal(eventsA[0].data.visual, line);
  assert.equal(eventsB.length, 1);

  // New subscriber receives cached visual immediately, and subscribeMapRooms with includeMapVisual=true allows rooms: []
  const eventsC = [];
  const subC = hub.subscribeMapRooms({
    shard: 'shard2',
    rooms: [],
    includeMapVisual: true,
    onEvent: evt => eventsC.push(evt),
  });
  assert.deepEqual(subC.rooms, []);
  assert.equal(eventsC.length, 1);
  assert.equal(eventsC[0].event, 'map_visual');
  assert.equal(eventsC[0].data.visual, line);

  // Null payload (e.g. season server with nothing drawn) updates cache and clears visual
  wsClient.emitFrame('mapVisual:u-mv/shard2', null);
  assert.equal(eventsC[1].event, 'map_visual');
  assert.equal(eventsC[1].data.visual, null);

  // Unsubscribe all -> grace period before upstream unsubscribe
  subA.unsubscribe();
  subB.unsubscribe();
  subC.unsubscribe();
  assert.equal(wsClient.unsubscribeCalls.length, 0);
  await new Promise(resolve => setTimeout(resolve, 65));
  assert.deepEqual(wsClient.unsubscribeCalls, ['mapVisual:u-mv/shard2']);
  hub.close();
});

test('LiveRoomHub keeps roomPools warm during grace period, replays snapshot instantly on re-subscribe, and LRU-evicts idle pools instead of 429', async () => {
  const wsClient = createFakeWsClient();
  let clock = 1_000;
  const hub = new LiveRoomHub({
    wsClient,
    defaultShard: 'shard2',
    maxActiveRoomStreams: 2,
    roomUnsubscribeGraceMs: 80,
    now: () => clock,
    dashboard: {
      async getRoomTerrain(room, shard) {
        return {shard, room, terrain: '0'.repeat(2500)};
      },
    },
  });

  // Subscribe E43N29 and emit frame
  const evts1 = [];
  const sub1 = hub.subscribeRoom({shard: 'shard2', room: 'E43N29', onEvent: evt => evts1.push(evt)});
  await new Promise(resolve => setTimeout(resolve, 10));
  wsClient.emitFrame('room:shard2/E43N29', {
    gameTime: 500,
    objects: {sp1: {type: 'spawn', x: 25, y: 25}},
  });
  assert.equal(evts1.length, 1);
  assert.equal(evts1[0].event, 'room_snapshot');

  // Unsubscribe E43N29 -> enters warm grace, NOT immediately unsubscribed
  clock = 1_100;
  sub1.unsubscribe();
  assert.equal(wsClient.unsubscribeCalls.length, 0);
  assert.equal(hub.getStatus().activeRoomChannels, 0);
  assert.equal(hub.getStatus().warmRoomChannels, 1);

  // Frame arriving during grace updates cached state
  wsClient.emitFrame('room:shard2/E43N29', {
    gameTime: 501,
    objects: {sp1: {x: 26}},
  });

  // Re-subscribe E43N29 within grace -> immediate room_snapshot with latest state, no new WS subscribe
  const evtsRejoin = [];
  const sub1b = hub.subscribeRoom({shard: 'shard2', room: 'E43N29', onEvent: evt => evtsRejoin.push(evt)});
  assert.equal(evtsRejoin.length, 1);
  assert.equal(evtsRejoin[0].event, 'room_snapshot');
  assert.equal(evtsRejoin[0].data.gameTime, 501);
  assert.equal(evtsRejoin[0].data.objects.sp1.x, 26);
  assert.equal(wsClient.subscribeCalls.length, 1);

  // Move sub1b to idle at t=1200, subscribe E44N28 and move it to idle at t=1300
  clock = 1_200;
  sub1b.unsubscribe();
  const sub2 = hub.subscribeRoom({shard: 'shard2', room: 'E44N28', onEvent: () => {}});
  clock = 1_300;
  sub2.unsubscribe();
  assert.equal(hub.getStatus().warmRoomChannels, 2);

  // Subscribing a 3rd room (maxActiveRoomStreams=2) should evict oldest idle (E43N29) instead of throwing 429
  const sub3 = hub.subscribeRoom({shard: 'shard2', room: 'E45N28', onEvent: () => {}});
  assert.ok(wsClient.unsubscribeCalls.includes('room:shard2/E43N29'));
  assert.equal(hub.getStatus().activeRoomChannels, 1);
  assert.equal(hub.getStatus().warmRoomChannels, 1);

  // Wait past grace period so E44N28 expires naturally
  await new Promise(resolve => setTimeout(resolve, 110));
  assert.ok(wsClient.unsubscribeCalls.includes('room:shard2/E44N28'));
  assert.equal(hub.getStatus().warmRoomChannels, 0);

  sub3.unsubscribe();
  hub.close();
});
