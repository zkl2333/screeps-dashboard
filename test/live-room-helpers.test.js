import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyClientRoomDelta,
  buildBadgeUrlMap,
  computeNeighborRoomName,
  parseRoomFlags,
  roomTileToScreen,
  screenToRoomTile,
  selectObjectsAtTile,
  summarizeRoomObject,
} from '../frontend/lib/live-room-helpers.js';
import {createLiveRoomStreamCache} from '../frontend/lib/live-room-stream-cache.js';
import {ensureIdempotentPixiAssetsAdd, prewarmAssetsIntoPixi} from '../frontend/lib/official-renderer-loader.js';
import {prepareRendererState} from '../frontend/lib/screeps-renderer-assets.js';

test('computeNeighborRoomName handles normal rooms, 0-axis crossings, and invalid inputs', () => {
  assert.equal(computeNeighborRoomName('E43N29', 1, 0), 'E44N29');
  assert.equal(computeNeighborRoomName('E43N29', -1, 0), 'E42N29');
  assert.equal(computeNeighborRoomName('E43N29', 0, -1), 'E43N30');
  assert.equal(computeNeighborRoomName('E43N29', 0, 1), 'E43N28');

  // 0-axis crossings
  assert.equal(computeNeighborRoomName('E0N0', -1, 0), 'W0N0');
  assert.equal(computeNeighborRoomName('W0N0', 1, 0), 'E0N0');
  assert.equal(computeNeighborRoomName('E0N0', 0, 1), 'E0S0');
  assert.equal(computeNeighborRoomName('E0S0', 0, -1), 'E0N0');
  assert.equal(computeNeighborRoomName('W0S0', 1, -1), 'E0N0');
  assert.equal(computeNeighborRoomName('e0s0', -1, 1), 'W0S1');
  assert.equal(computeNeighborRoomName('W0S0', -1, 1), 'W1S1');

  // Invalid & out-of-bounds protection
  assert.equal(computeNeighborRoomName('bad', 1, 0), null);
  assert.equal(computeNeighborRoomName('', 0, 0), null);
  assert.equal(computeNeighborRoomName('E43N29', 0.5, 0), null);
  assert.equal(computeNeighborRoomName('E120N0', 1, 0), null);
});

test('applyClientRoomDelta merges patches, deletes null tombstones, handles null initial gameTime, and clears visual on tick advance', () => {
  const first = applyClientRoomDelta(null, {
    objects: {
      c1: {_id: 'c1', type: 'creep', x: 10, y: 12, store: {energy: 50}},
      sp1: {_id: 'sp1', type: 'spawn', x: 25, y: 25, spawning: {name: 'H1', remainingTime: 8}},
    },
    users: {
      u1: {_id: 'u1', username: 'alice'},
    },
    flags: 'Flag1~1~3~15~16',
    info: {mode: 'world'},
  });

  assert.equal(first.gameTime, null);
  assert.equal(Object.keys(first.objects).length, 2);
  assert.equal(first.users.u1.username, 'alice');

  const second = applyClientRoomDelta(first, {
    gameTime: 500,
    objects: {
      c1: {x: 11, store: {energy: 0, L: 25}},
      sp1: {spawning: null},
    },
    visual: '{"t":"circle","x":11,"y":12}\n',
  });

  assert.equal(second.gameTime, 500);
  assert.equal(second.objects.c1.x, 11);
  assert.deepEqual(second.objects.c1.store, {energy: 0, L: 25});
  assert.equal('spawning' in second.objects.sp1, false);
  assert.equal(second.visual, '{"t":"circle","x":11,"y":12}\n');

  const third = applyClientRoomDelta(second, {
    gameTime: 501,
    objects: {c1: null},
  });
  assert.equal('c1' in third.objects, false);
  assert.equal(third.visual, '');
});

test('screenToRoomTile and roomTileToScreen convert coordinates accurately and reject out-of-bounds', () => {
  const rect = {left: 100, top: 50, width: 600, height: 600};
  const camera = {offsetX: 50, offsetY: 50, tilePx: 10};

  const screen = roomTileToScreen(25, 10, rect, camera);
  assert.deepEqual(screen, {
    x: 400,
    y: 200,
    centerX: 405,
    centerY: 205,
    size: 10,
  });

  assert.deepEqual(screenToRoomTile(screen.centerX, screen.centerY, rect, camera), {x: 25, y: 10});
  assert.deepEqual(screenToRoomTile(rect.left + 50, rect.top + 50, rect, camera), {x: 0, y: 0});
  assert.deepEqual(screenToRoomTile(rect.left + 50 + 499, rect.top + 50 + 499, rect, camera), {x: 49, y: 49});

  // Out of 0..49 tile bounds
  assert.equal(screenToRoomTile(rect.left + 49, rect.top + 50, rect, camera), null);
  assert.equal(screenToRoomTile(rect.left + 555, rect.top + 50, rect, camera), null);
  assert.equal(roomTileToScreen(-1, 0, rect, camera), null);
  assert.equal(roomTileToScreen(50, 0, rect, camera), null);
});

test('selectObjectsAtTile orders objects by interaction priority', () => {
  const objectsMap = {
    r1: {_id: 'r1', type: 'road', x: 20, y: 20},
    ram1: {_id: 'ram1', type: 'rampart', x: 20, y: 20},
    cs1: {_id: 'cs1', type: 'constructionSite', x: 20, y: 20, structureType: 'tower'},
    t1: {_id: 't1', type: 'tower', x: 20, y: 20},
    c1: {_id: 'c1', type: 'creep', x: 20, y: 20},
    other: {_id: 'other', type: 'creep', x: 21, y: 20},
  };

  const selected = selectObjectsAtTile(objectsMap, 20, 20);
  assert.deepEqual(
    selected.map(o => o.type),
    ['creep', 'tower', 'constructionSite', 'rampart', 'road'],
  );

  const tombVsSite = selectObjectsAtTile([
    {_id: 's1', type: 'constructionSite', x: 5, y: 5},
    {_id: 'tb1', type: 'tombstone', x: 5, y: 5},
    {_id: 'src1', type: 'source', x: 5, y: 5},
  ], 5, 5);
  assert.deepEqual(tombVsSite.map(o => o.type), ['source', 'tombstone', 'constructionSite']);
});

test('buildBadgeUrlMap and parseRoomFlags handle user badges and string/array flags', () => {
  const badges = buildBadgeUrlMap({
    u1: {username: 'alice'},
    u2: {username: 'User Name'},
    u3: {},
  });
  assert.deepEqual(badges, {
    alice: '/api/live/badge?username=alice',
    'User Name': '/api/live/badge?username=User%20Name',
  });

  const parsedStr = parseRoomFlags('Rally~1~6~12~34|Defend~5~10~E43N29~40~2', 'E43N29');
  assert.equal(parsedStr.length, 2);
  assert.deepEqual(
    {name: parsedStr[0].name, color: parsedStr[0].color, secondaryColor: parsedStr[0].secondaryColor, x: parsedStr[0].x, y: parsedStr[0].y},
    {name: 'Rally', color: 1, secondaryColor: 6, x: 12, y: 34},
  );
  assert.deepEqual(
    {name: parsedStr[1].name, x: parsedStr[1].x, y: parsedStr[1].y},
    {name: 'Defend', x: 40, y: 2},
  );
});

test('summarizeRoomObject produces Chinese official terminology, body/boost counts, store, and timers', () => {
  const users = {u1: {_id: 'u1', username: 'alice'}};
  const creepSummary = summarizeRoomObject({
    _id: 'c1',
    type: 'creep',
    name: 'W_1',
    user: 'u1',
    x: 12,
    y: 18,
    hits: 2400,
    hitsMax: 2500,
    ageTime: 1800,
    store: {energy: 150, XGH2O: 50},
    storeCapacity: 200,
    body: [
      {type: 'work', hits: 100, boost: 'XGH2O'},
      {type: 'work', hits: 100, boost: 'XGH2O'},
      {type: 'carry', hits: 100},
      {type: 'move', hits: 50},
    ],
  }, users, 1000);

  assert.equal(creepSummary.title, 'creep');
  assert.equal(creepSummary.subtitle, 'W_1');
  assert.equal(creepSummary.owner, 'alice');
  assert.deepEqual(creepSummary.hits, {current: 2400, max: 2500});
  assert.equal(creepSummary.body.total, 4);
  assert.deepEqual(creepSummary.body.boosts, {XGH2O: 2});
  assert.equal(creepSummary.body.damaged, 1);
  assert.equal(creepSummary.timers[0].ticks, 800);
  assert.equal(creepSummary.store[0].resource, 'energy');

  const rampartSummary = summarizeRoomObject({type: 'rampart', x: 5, y: 5, hits: 1_500_000, hitsMax: 300_000_000, isPublic: false}, users, 1000);
  assert.equal(rampartSummary.title, '城墙');
  const wallSummary = summarizeRoomObject({type: 'constructedWall', x: 6, y: 6, hits: 5_000_000, hitsMax: 300_000_000}, users, 1000);
  assert.equal(wallSummary.title, '建筑墙壁');
  const spawnSummary = summarizeRoomObject({type: 'spawn', name: 'Spawn1', x: 25, y: 25, spawning: {name: 'H_1', spawnTime: 1012}}, users, 1000);
  assert.equal(spawnSummary.title, '母巢');
  assert.equal(spawnSummary.timers[0].ticks, 12);
});

test('createLiveRoomStreamCache handles LRU eviction, TTL expiration, and terrain preservation', () => {
  const cache = createLiveRoomStreamCache({maxEntries: 2, ttlMs: 1000});
  const terrainA = '0'.repeat(2500);
  const stateA = {gameTime: 100, objects: {sp1: {type: 'spawn'}}};
  const stateB = {gameTime: 200, objects: {sp2: {type: 'spawn'}}};
  const stateC = {gameTime: 300, objects: {sp3: {type: 'spawn'}}};

  cache.set('shard2', 'E43N29', {roomState: stateA, terrain: terrainA, selfUserId: 'u1'}, 10_000);
  cache.set('shard2', 'E44N28', {roomState: stateB, selfUserId: 'u1'}, 10_100);

  // Touch E43N29 so E44N28 becomes LRU
  const hitA = cache.get('shard2', 'E43N29', 10_200);
  assert.equal(hitA.roomState.gameTime, 100);
  assert.equal(hitA.terrain, terrainA);

  // Update without terrain preserves previous valid terrain
  cache.set('shard2', 'E43N29', {roomState: {...stateA, gameTime: 101}}, 10_250);
  assert.equal(cache.get('shard2', 'E43N29', 10_300).terrain, terrainA);

  // Adding 3rd entry evicts E44N28 (LRU)
  cache.set('shard2', 'E45N28', {roomState: stateC}, 10_400);
  assert.equal(cache.size(), 2);
  assert.equal(cache.get('shard2', 'E44N28', 10_400), null);
  assert.ok(cache.get('shard2', 'E43N29', 10_400));

  // Expired entry returns null
  assert.equal(cache.get('shard2', 'E43N29', 11_500), null);
});

test('prewarmAssetsIntoPixi adds missing aliases and calls backgroundLoad', async () => {
  const added = [];
  const bgLoaded = [];
  const fakePixi = {
    Assets: {
      resolver: {
        hasKey: key => key === 'spawn',
      },
      add(entry) {
        added.push(entry);
      },
      async backgroundLoad(keys) {
        bgLoaded.push(...keys);
      },
    },
  };

  const ok = await prewarmAssetsIntoPixi(fakePixi, {spawn: '/a/spawn.svg', tower: '/a/tower.svg'});
  assert.equal(ok, true);
  assert.deepEqual(added, [{alias: 'tower', src: '/a/tower.svg'}]);
  assert.deepEqual(bgLoaded, ['spawn', 'tower']);
});

test('ensureIdempotentPixiAssetsAdd prevents duplicate Assets.add calls for already registered alias+src', () => {
  const registered = new Set();
  const underlyingAdds = [];
  const fakePixi = {
    Assets: {
      resolver: {
        hasKey: key => registered.has(key),
      },
      add(entry) {
        underlyingAdds.push(entry);
        if (entry?.alias) registered.add(entry.alias);
      },
    },
  };

  ensureIdempotentPixiAssetsAdd(fakePixi);
  fakePixi.Assets.add({alias: 'spawn', src: '/screeps-assets/spawn.svg'});
  fakePixi.Assets.add({alias: 'spawn', src: '/screeps-assets/spawn.svg'});
  fakePixi.Assets.add({alias: 'tower', src: '/screeps-assets/tower.svg'});
  assert.deepEqual(underlyingAdds, [
    {alias: 'spawn', src: '/screeps-assets/spawn.svg'},
    {alias: 'tower', src: '/screeps-assets/tower.svg'},
  ]);
});

test('prepareRendererState normalizes missing actionLog on structures and creeps', () => {
  const prepared = prepareRendererState({
    roomName: 'E43N29',
    gameTime: 500,
    objects: {
      tw1: {type: 'tower', x: 20, y: 20, store: {energy: 500}},
      c1: {type: 'creep', x: 21, y: 21},
    },
  });
  const tw = prepared.objects.find(o => o.type === 'tower');
  const cr = prepared.objects.find(o => o.type === 'creep');
  assert.deepEqual(tw.actionLog, {});
  assert.deepEqual(cr.actionLog, {});
  assert.deepEqual(cr.body, []);
  assert.deepEqual(cr.store, {});
});
