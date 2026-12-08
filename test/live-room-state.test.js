import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRoomDelta,
  formatMapVisualChannel,
  formatRoomChannel,
  formatRoomMapChannel,
  mergeObjectPatch,
  normalizeRoomMap2Payload,
} from '../src/live-room-state.js';

test('formatRoomMapChannel, formatRoomChannel, and formatMapVisualChannel handle optional shard', () => {
  assert.equal(formatRoomMapChannel('shard2', 'E43N29'), 'roomMap2:shard2/E43N29');
  assert.equal(formatRoomMapChannel('', 'E43N29'), 'roomMap2:E43N29');
  assert.equal(formatRoomMapChannel(null, 'W3N16'), 'roomMap2:W3N16');

  assert.equal(formatRoomChannel('shardX', 'E49N32'), 'room:shardX/E49N32');
  assert.equal(formatRoomChannel(undefined, 'E49N32'), 'room:E49N32');

  assert.equal(formatMapVisualChannel('u1', 'shard2'), 'mapVisual:u1/shard2');
  assert.equal(formatMapVisualChannel('u1', ''), 'mapVisual:u1');
  assert.equal(formatMapVisualChannel('u1', null), 'mapVisual:u1');
});

test('mergeObjectPatch deep-merges nested objects and strips null tombstones without mutating inputs', () => {
  const created = mergeObjectPatch(undefined, {
    _id: 'c1',
    type: 'creep',
    x: 10,
    y: 20,
    store: {energy: 50, U: null},
    spawning: null,
  });
  assert.deepEqual(created, {
    _id: 'c1',
    type: 'creep',
    x: 10,
    y: 20,
    store: {energy: 50},
  });

  const prev = {
    _id: 'c1',
    type: 'creep',
    x: 10,
    y: 20,
    store: {energy: 50, H: 100},
    actionLog: {move: {x: 10, y: 20}},
    reservation: {username: 'alice', ticksToEnd: 3000},
    fatigue: 4,
    body: [{type: 'move', hits: 100}],
  };
  const prevSnapshot = structuredClone(prev);

  const patched = mergeObjectPatch(prev, {
    x: 11,
    fatigue: null,
    store: {energy: 0, H: null, O: 25},
    actionLog: {harvest: {x: 12, y: 20}},
    body: [{type: 'move', hits: 50}],
  });

  assert.deepEqual(prev, prevSnapshot);
  assert.equal('fatigue' in patched, false);
  assert.deepEqual(patched.store, {energy: 0, O: 25});
  assert.deepEqual(patched.actionLog, {move: {x: 10, y: 20}, harvest: {x: 12, y: 20}});
  assert.deepEqual(patched.reservation, {username: 'alice', ticksToEnd: 3000});
  assert.deepEqual(patched.body, [{type: 'move', hits: 50}]);
});

test('applyRoomDelta merges objects, deletes null objects, updates users/flags/info, and clears stale visual on tick advance', () => {
  const s1 = applyRoomDelta(null, {
    gameTime: 100,
    objects: {
      c1: {type: 'creep', x: 5, y: 5, store: {energy: 50}},
      s1: {type: 'spawn', x: 25, y: 25, spawning: {name: 'A', needTime: 10, remainingTime: 5}},
    },
    users: {
      u1: {username: 'alice', badge: {type: 1}},
    },
    flags: 'Flag1~1~1~E43N29~10~10',
    visual: '{"t":"circle","x":10,"y":10}\n',
    info: {mode: 'world'},
  });

  assert.equal(s1.gameTime, 100);
  assert.equal(Object.keys(s1.objects).length, 2);
  assert.equal(s1.visual, '{"t":"circle","x":10,"y":10}\n');

  // Tick 101 without visual -> clears stale visual, deletes c1, updates s1.spawning & u2
  const s2 = applyRoomDelta(s1, {
    gameTime: 101,
    objects: {
      c1: null,
      s1: {spawning: null},
    },
    users: {
      u2: {username: 'bob'},
    },
    info: {status: 'normal'},
  });

  assert.equal(s2.gameTime, 101);
  assert.equal('c1' in s2.objects, false);
  assert.equal('spawning' in s2.objects.s1, false);
  assert.equal(s2.objects.s1.x, 25);
  assert.equal(s2.users.u1.username, 'alice');
  assert.equal(s2.users.u2.username, 'bob');
  assert.equal(s2.flags, 'Flag1~1~1~E43N29~10~10');
  assert.equal(s2.visual, '');
  assert.deepEqual(s2.info, {mode: 'world', status: 'normal'});

  // Same tick partial delta without visual keeps existing visual
  const s3 = applyRoomDelta(
    {...s2, visual: '{"t":"line"}'},
    {objects: {s1: {store: {energy: 300}}}},
  );
  assert.equal(s3.visual, '{"t":"line"}');
  assert.deepEqual(s3.objects.s1.store, {energy: 300});
});

test('normalizeRoomMap2Payload extracts valid 0..49 static keys and groups user coordinates', () => {
  const normalized = normalizeRoomMap2Payload({
    w: [[0, 0], [49, 49], [-1, 5], [50, 10], [10.5, 2], 'bad'],
    r: [[12, 13]],
    pb: [[20, 21]],
    p: [[30, 31]],
    s: [[5, 40]],
    m: [[41, 6]],
    c: [[25, 10]],
    k: [[14, 18], [35, 36]],
    userA: [[24, 24], [25, 25], [99, 99]],
    '2': [[15, 15]],
    ignoredMeta: 'hello',
  });

  assert.deepEqual(normalized.w, [[0, 0], [49, 49]]);
  assert.deepEqual(normalized.r, [[12, 13]]);
  assert.deepEqual(normalized.pb, [[20, 21]]);
  assert.deepEqual(normalized.p, [[30, 31]]);
  assert.deepEqual(normalized.s, [[5, 40]]);
  assert.deepEqual(normalized.m, [[41, 6]]);
  assert.deepEqual(normalized.c, [[25, 10]]);
  assert.deepEqual(normalized.k, [[14, 18], [35, 36]]);
  assert.deepEqual(normalized.users, {
    userA: [[24, 24], [25, 25]],
    '2': [[15, 15]],
  });
  assert.equal('k' in normalized.users, false);
});

test('applyRoomDelta supports initial frame without gameTime and with decorations, then transitions to tick delta', () => {
  const initial = applyRoomDelta(null, {
    objects: {
      c1: {_id: 'c1', room: 'E43N29', type: 'creep', x: 20, y: 20, user: 'u1'},
      sp1: {_id: 'sp1', room: 'E43N29', type: 'spawn', x: 25, y: 25, user: 'u1'},
    },
    users: {
      u1: {_id: 'u1', username: 'alice', badge: {type: 1}},
    },
    flags: [],
    info: {mode: 'world'},
    decorations: [{type: 'landscape'}],
  });

  assert.equal(initial.gameTime, null);
  assert.equal(Object.keys(initial.objects).length, 2);
  assert.equal(initial.users.u1.username, 'alice');
  assert.deepEqual(initial.flags, []);
  assert.equal(initial.visual, '');

  const second = applyRoomDelta(initial, {
    gameTime: 78_500_001,
    objects: {
      c1: {x: 21, y: 20},
    },
    visual: '{"t":"circle","x":21,"y":20}\n',
  });

  assert.equal(second.gameTime, 78_500_001);
  assert.equal(second.objects.c1.x, 21);
  assert.equal(second.objects.c1.y, 20);
  assert.equal(second.visual, '{"t":"circle","x":21,"y":20}\n');
});
