import test from 'node:test';
import assert from 'node:assert/strict';
import {LiveRoomHub} from '../src/live-room-hub.js';

function createFakeWsClient({authenticated = true, userId = 'u-self'} = {}) {
  const listeners = new Map();
  const subscribeCalls = [];
  const unsubscribeCalls = [];
  const events = [];
  let reconnectCalls = 0;
  return {
    authenticated,
    userId,
    subscribeCalls,
    unsubscribeCalls,
    events,
    get reconnectCalls() {
      return reconnectCalls;
    },
    reconnect() {
      reconnectCalls++;
      events.push({op: 'reconnect'});
      return true;
    },
    subscribeChannel(channel, fn) {
      subscribeCalls.push(channel);
      events.push({op: 'subscribe', channel});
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
        events.push({op: 'unsubscribe', channel});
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

test('LiveRoomHub immediately unsubscribes upstream WS on leave, caches warm snapshot in memory LRU, and refreshes authoritatively on re-subscribe', async () => {
  const wsClient = createFakeWsClient();
  let clock = 1_000;
  const hub = new LiveRoomHub({
    wsClient,
    defaultShard: 'shard2',
    maxActiveRoomStreams: 2,
    roomUnsubscribeGraceMs: 80,
    roomCacheMaxEntries: 2,
    now: () => clock,
    dashboard: {
      async getRoomTerrain(room, shard) {
        return {shard, room, terrain: '0'.repeat(2500)};
      },
    },
  });

  // Subscribe E43N29 and emit WS frame
  const evts1 = [];
  const sub1 = hub.subscribeRoom({shard: 'shard2', room: 'E43N29', onEvent: evt => evts1.push(evt)});
  await new Promise(resolve => setTimeout(resolve, 10));
  wsClient.emitFrame('room:shard2/E43N29', {
    gameTime: 500,
    objects: {
      sp1: {type: 'spawn', x: 25, y: 25},
      old1: {type: 'creep', x: 5, y: 5},
    },
  });
  assert.equal(evts1.length, 1);
  assert.equal(evts1[0].event, 'room_snapshot');
  assert.equal(evts1[0].data.gameTime, 500);

  // Unsubscribe last client -> IMMEDIATELY unsubscribes upstream WS (no idle room: channel left on WS)
  clock = 1_010;
  sub1.unsubscribe();
  assert.deepEqual(wsClient.unsubscribeCalls, ['room:shard2/E43N29']);
  assert.equal(hub.getStatus().activeRoomChannels, 0);
  assert.equal(hub.getStatus().warmRoomChannels, 1);
  assert.deepEqual(hub.getStatus().warmRooms, ['shard2/E43N29']);

  // Re-subscribe E43N29 within TTL -> instant cached room_snapshot AND background WS re-subscribe
  clock = 1_030;
  const evtsRejoin = [];
  const sub1b = hub.subscribeRoom({shard: 'shard2', room: 'E43N29', onEvent: evt => evtsRejoin.push(evt)});
  assert.equal(evtsRejoin.length, 1);
  assert.equal(evtsRejoin[0].event, 'room_snapshot');
  assert.equal(evtsRejoin[0].data.gameTime, 500);
  assert.equal(evtsRejoin[0].data.objects.sp1.x, 25);
  assert.equal(wsClient.subscribeCalls.length, 2);

  // When first real WS frame arrives on re-subscribe, emits authoritative room_snapshot (without stale old1)
  wsClient.emitFrame('room:shard2/E43N29', {
    gameTime: 505,
    objects: {sp1: {type: 'spawn', x: 26, y: 25}},
  });
  assert.equal(evtsRejoin.length, 2);
  assert.equal(evtsRejoin[1].event, 'room_snapshot');
  assert.equal(evtsRejoin[1].data.gameTime, 505);
  assert.equal(evtsRejoin[1].data.objects.sp1.x, 26);
  assert.equal(evtsRejoin[1].data.objects.old1, undefined);

  // Next WS frame goes out as room_delta
  wsClient.emitFrame('room:shard2/E43N29', {
    gameTime: 506,
    objects: {sp1: {x: 27}},
  });
  assert.equal(evtsRejoin.length, 3);
  assert.equal(evtsRejoin[2].event, 'room_delta');
  assert.equal(evtsRejoin[2].data.gameTime, 506);

  // Cache LRU eviction (roomCacheMaxEntries=2): cache E43N29, E44N28, E45N28 sequentially
  sub1b.unsubscribe();
  clock = 1_040;
  const sub2 = hub.subscribeRoom({shard: 'shard2', room: 'E44N28', onEvent: () => {}});
  await new Promise(resolve => setTimeout(resolve, 10));
  wsClient.emitFrame('room:shard2/E44N28', {gameTime: 600, objects: {s2: {type: 'spawn', x: 10, y: 10}}});
  sub2.unsubscribe();

  clock = 1_050;
  const sub3 = hub.subscribeRoom({shard: 'shard2', room: 'E45N28', onEvent: () => {}});
  await new Promise(resolve => setTimeout(resolve, 10));
  wsClient.emitFrame('room:shard2/E45N28', {gameTime: 700, objects: {s3: {type: 'spawn', x: 12, y: 12}}});
  sub3.unsubscribe();

  assert.equal(hub.getStatus().warmRoomChannels, 2);
  assert.deepEqual(hub.getStatus().warmRooms, ['shard2/E44N28', 'shard2/E45N28']);

  // Advance clock past TTL -> warm cache entries expire
  clock = 1_200;
  assert.equal(hub.getStatus().warmRoomChannels, 0);
  assert.deepEqual(hub.getStatus().warmRooms, []);

  hub.close();
});

test('LiveRoomHub enforces strict single upstream room: WS subscription on switch and promotes remaining active room on close', async () => {
  const wsClient = createFakeWsClient();
  const hub = new LiveRoomHub({
    wsClient,
    defaultShard: 'shard2',
    maxActiveRoomStreams: 4,
    dashboard: {
      async getRoomTerrain(room, shard) {
        return {shard, room, terrain: '0'.repeat(2500)};
      },
    },
  });

  // Tab 1 opens E43N29
  const evtsA = [];
  const subA = hub.subscribeRoom({shard: 'shard2', room: 'E43N29', onEvent: evt => evtsA.push(evt)});
  await new Promise(resolve => setTimeout(resolve, 10));
  wsClient.emitFrame('room:shard2/E43N29', {
    gameTime: 10,
    objects: {c1: {type: 'creep', x: 20, y: 20}},
  });
  assert.equal(evtsA.length, 1);

  // Tab 2 opens E44N28 while Tab 1 is still open -> MUST unsubscribe E43N29 BEFORE subscribing E44N28
  const evtsB = [];
  const subB = hub.subscribeRoom({shard: 'shard2', room: 'E44N28', onEvent: evt => evtsB.push(evt)});
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.deepEqual(wsClient.events, [
    {op: 'subscribe', channel: 'room:shard2/E43N29'},
    {op: 'unsubscribe', channel: 'room:shard2/E43N29'},
    {op: 'subscribe', channel: 'room:shard2/E44N28'},
  ]);

  wsClient.emitFrame('room:shard2/E44N28', {
    gameTime: 11,
    objects: {c2: {type: 'creep', x: 30, y: 30}},
  });
  assert.equal(evtsB.length, 1);
  assert.equal(evtsB[0].event, 'room_snapshot');

  // Closing Tab 2 immediately unsubscribes E44N28 and promotes Tab 1's active E43N29 back to upstream WS
  subB.unsubscribe();
  assert.deepEqual(wsClient.events.slice(-2), [
    {op: 'unsubscribe', channel: 'room:shard2/E44N28'},
    {op: 'subscribe', channel: 'room:shard2/E43N29'},
  ]);

  wsClient.emitFrame('room:shard2/E43N29', {
    gameTime: 15,
    objects: {c1: {type: 'creep', x: 21, y: 20}},
  });
  // Promoted room receives authoritative room_snapshot after re-attaching upstream WS
  assert.equal(evtsA.length, 2);
  assert.equal(evtsA[1].event, 'room_snapshot');
  assert.equal(evtsA[1].data.gameTime, 15);
  assert.equal(evtsA[1].data.objects.c1.x, 21);

  subA.unsubscribe();
  assert.deepEqual(wsClient.events.slice(-1), [
    {op: 'unsubscribe', channel: 'room:shard2/E43N29'},
  ]);
  hub.close();
});

test('LiveRoomHub cold room fetches REST room-objects first frame in parallel and replaces cleanly on first WS frame (no ghost objects)', async () => {
  const wsClient = createFakeWsClient();
  const apiCalls = [];
  const hub = new LiveRoomHub({
    wsClient,
    defaultShard: 'shard2',
    api: {
      async get(endpoint, query) {
        apiCalls.push({endpoint, query});
        await new Promise(resolve => setTimeout(resolve, 10));
        return {
          ok: 1,
          objects: [
            {_id: 'sp1', type: 'spawn', x: 25, y: 25},
            {_id: 'ghost1', type: 'creep', x: 5, y: 5},
          ],
          users: {'u-self': {username: 'me'}},
        };
      },
    },
    dashboard: {
      async getRoomTerrain(room, shard) {
        await new Promise(resolve => setTimeout(resolve, 15));
        return {shard, room, terrain: '0'.repeat(2500)};
      },
    },
  });

  const events = [];
  const sub = hub.subscribeRoom({
    shard: 'shardX',
    room: 'E46N33',
    onEvent: evt => events.push(evt),
  });

  await new Promise(resolve => setTimeout(resolve, 35));
  assert.deepEqual(apiCalls, [{endpoint: '/api/game/room-objects', query: {room: 'E46N33', shard: 'shardX'}}]);
  assert.equal(events.length, 1);
  assert.equal(events[0].event, 'room_snapshot');
  assert.equal(events[0].data.source, 'rest');
  assert.equal(events[0].data.objects.sp1.x, 25);
  assert.equal(events[0].data.objects.ghost1.x, 5);
  assert.equal(events[0].data.users['u-self'].username, 'me');

  // First authoritative WS frame arrives without ghost1 -> replaces cleanly (NO ghost1 residue!)
  wsClient.emitFrame('room:shardX/E46N33', {
    gameTime: 200,
    objects: {
      sp1: {type: 'spawn', x: 25, y: 25},
      c_new: {type: 'creep', x: 10, y: 10},
    },
    users: {'u-self': {username: 'me'}},
  });
  assert.equal(events.length, 2);
  assert.equal(events[1].event, 'room_snapshot');
  assert.equal(events[1].data.source, 'ws');
  assert.equal(events[1].data.gameTime, 200);
  assert.equal(events[1].data.objects.ghost1, undefined);
  assert.equal(events[1].data.objects.c_new.x, 10);

  // Subsequent frame arrives as room_delta
  wsClient.emitFrame('room:shardX/E46N33', {
    gameTime: 201,
    objects: {c_new: {x: 11}},
  });
  assert.equal(events.length, 3);
  assert.equal(events[2].event, 'room_delta');

  sub.unsubscribe();

  // Reverse race: WS arrives BEFORE slow REST resolves -> late REST must be ignored
  const slowHub = new LiveRoomHub({
    wsClient,
    defaultShard: 'shard2',
    api: {
      async get() {
        await new Promise(resolve => setTimeout(resolve, 45));
        return {
          ok: 1,
          objects: [{_id: 'stale_rest', type: 'creep', x: 1, y: 1}],
          users: {},
        };
      },
    },
    dashboard: {
      async getRoomTerrain(room, shard) {
        return {shard, room, terrain: '0'.repeat(2500)};
      },
    },
  });

  const raceEvents = [];
  const subRace = slowHub.subscribeRoom({
    shard: 'shardX',
    room: 'E45N33',
    onEvent: evt => raceEvents.push(evt),
  });
  await new Promise(resolve => setTimeout(resolve, 10));
  wsClient.emitFrame('room:shardX/E45N33', {
    gameTime: 300,
    objects: {real1: {type: 'spawn', x: 20, y: 20}},
  });
  await new Promise(resolve => setTimeout(resolve, 55));
  assert.equal(raceEvents.length, 1);
  assert.equal(raceEvents[0].data.source, 'ws');
  assert.equal(raceEvents[0].data.objects.stale_rest, undefined);
  assert.equal(raceEvents[0].data.objects.real1.x, 20);

  subRace.unsubscribe();
  hub.close();
  slowHub.close();
});

test('LiveRoomHub watchdog auto-resubscribes on silent WS channel and triggers wsClient.reconnect after max retries', async () => {
  const wsClient = createFakeWsClient();
  const hub = new LiveRoomHub({
    wsClient,
    defaultShard: 'shard2',
    wsFirstFrameTimeoutMs: 30,
    wsResubscribeDelayMs: 10,
    maxWsResubscribeAttempts: 2,
    dashboard: {
      async getRoomTerrain(room, shard) {
        return {shard, room, terrain: '0'.repeat(2500)};
      },
    },
  });

  const events = [];
  const sub = hub.subscribeRoom({
    shard: 'shard2',
    room: 'E43N29',
    onEvent: evt => events.push(evt),
  });

  // Wait past 1st timeout + resubscribe delay (30 + 10 = 40ms), before 2nd timeout
  await new Promise(resolve => setTimeout(resolve, 55));
  assert.equal(wsClient.subscribeCalls.filter(c => c === 'room:shard2/E43N29').length, 2);
  assert.equal(wsClient.unsubscribeCalls.filter(c => c === 'room:shard2/E43N29').length, 1);
  assert.equal(wsClient.reconnectCalls, 0);

  // Wait past 2nd resubscribe AND final reconnect threshold (~30+10+30+35ms)
  await new Promise(resolve => setTimeout(resolve, 110));
  assert.equal(wsClient.subscribeCalls.filter(c => c === 'room:shard2/E43N29').length, 3);
  assert.equal(wsClient.reconnectCalls, 1);

  // Once WS frame arrives, no further reconnects occur
  wsClient.emitFrame('room:shard2/E43N29', {
    gameTime: 900,
    objects: {sp1: {type: 'spawn', x: 25, y: 25}},
  });
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(wsClient.reconnectCalls, 1);
  assert.equal(events.length, 1);
  assert.equal(events[0].event, 'room_snapshot');

  sub.unsubscribe();
  hub.close();
});
