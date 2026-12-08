import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearRoomTerrainCache,
  decodeTerrainMask,
  fetchRoomTerrain,
  getCachedRoomTerrain,
  getTerrainLabel,
  seedRoomTerrainCache,
} from '../frontend/lib/terrain-cache.js';
import {buildRoomMapObjectIndex, describeRoomTile} from '../frontend/lib/room-map.js';
import {
  computeRoomBounds,
  computeVisibleRoomsForLiveStream,
  formatWorldX,
  formatWorldY,
  mergeEmpireShards,
  resolveInitialEmpireShard,
} from '../frontend/lib/empire-map-helpers.js';
import {
  buildTileTagIndex,
  getLayerPreset,
  isValidRoomInput,
} from '../frontend/lib/plan-sim-helpers.js';

test('terrain-cache deduplicates inflight requests and caches per shard:room', async () => {
  clearRoomTerrainCache();
  let calls = 0;
  const validTerrain = '0'.repeat(2500);
  const mockFetch = async path => {
    calls++;
    assert.equal(path, '/api/rooms/E43N29/terrain?shard=shard2');
    return {shard: 'shard2', room: 'E43N29', terrain: validTerrain};
  };

  const [a, b] = await Promise.all([
    fetchRoomTerrain('E43N29', 'shard2', mockFetch),
    fetchRoomTerrain('E43N29', 'shard2', mockFetch),
  ]);
  assert.equal(calls, 1);
  assert.equal(a, validTerrain);
  assert.equal(b, validTerrain);
  assert.equal(getCachedRoomTerrain('E43N29', 'shard2'), validTerrain);

  const c = await fetchRoomTerrain('E43N29', 'shard2', mockFetch);
  assert.equal(calls, 1);
  assert.equal(c, validTerrain);

  seedRoomTerrainCache('W3N16', 'shardSeason', '1'.repeat(2500));
  assert.equal(getCachedRoomTerrain('W3N16', 'shardSeason'), '1'.repeat(2500));
});

test('decodeTerrainMask and describeRoomTile resolve terrain and mapObjects coordinates', () => {
  assert.equal(decodeTerrainMask('0'.charCodeAt(0)), 0);
  assert.equal(decodeTerrainMask('1'.charCodeAt(0)), 1);
  assert.equal(decodeTerrainMask('2'.charCodeAt(0)), 2);
  assert.equal(decodeTerrainMask('3'.charCodeAt(0)), 1);
  assert.equal(getTerrainLabel(0), '平原');
  assert.equal(getTerrainLabel(1), '自然墙');
  assert.equal(getTerrainLabel(2), '沼泽');

  const terrainArr = Array.from({length: 2500}, () => '0');
  terrainArr[10 * 50 + 20] = '2';
  const terrain = terrainArr.join('');

  const objectIndex = buildRoomMapObjectIndex({
    spawns: [[20, 10]],
    ramparts: [[20, 10]],
    controller: [30, 30],
    mineral: [5, 5, 'L'],
  });
  const tile = describeRoomTile({x: 20, y: 10, terrain, objectIndex});
  assert.equal(tile.terrainLabel, '沼泽');
  assert.deepEqual(tile.objects.map(o => o.label), ['城墙', '母巢']);
});

test('empire-map-helpers formats world coordinates and merges shard lists', () => {
  assert.equal(formatWorldX(0), 'E0');
  assert.equal(formatWorldX(-1), 'W0');
  assert.equal(formatWorldY(0), 'S0');
  assert.equal(formatWorldY(-1), 'N0');

  const merged = mergeEmpireShards(['shard3', 'shardCustom'], ['shard2', 'shardX']);
  assert.ok(merged.includes('shardSeason'));
  assert.ok(merged.includes('shardCustom'));

  assert.deepEqual(
    mergeEmpireShards(['shard0', 'shard2', 'shardSeason'], ['shard3'], {serverKind: 'season'}),
    ['shardSeason'],
  );
  const officialOnly = mergeEmpireShards(['shardSeason', 'shard2'], ['shard3'], {serverKind: 'main'});
  assert.ok(!officialOnly.includes('shardSeason'));
  assert.ok(officialOnly.includes('shard2'));
  assert.ok(officialOnly.includes('shard3'));

  assert.equal(
    resolveInitialEmpireShard({selectedShard: 'shard2', defaultShard: 'shard2', serverKind: 'season'}),
    'shardSeason',
  );
  assert.equal(
    resolveInitialEmpireShard({selectedShard: 'shardSeason', defaultShard: 'shard2', serverKind: 'main'}),
    'shard2',
  );

  const bounds = computeRoomBounds([{wx: -2, wy: 3}, {wx: 5, wy: -4}]);
  assert.deepEqual(bounds, {minX: -2, maxX: 5, minY: -4, maxY: 3});
});

test('computeVisibleRoomsForLiveStream sorts visible bounded rooms by distance from viewport center and caps at maxRooms', () => {
  // Viewport 442x426 with rulerLeft=42, rulerTop=26 -> drawable area 400x400
  // cellPx = 50 -> 8x8 rooms visible; center at wx=0.5, wy=0.5 (E0S0)
  // offsetX = 42 + 200 - 0.5*50 = 217, offsetY = 26 + 200 - 0.5*50 = 201
  const rooms = computeVisibleRoomsForLiveStream({
    bounds: {minX: -10, maxX: 10, minY: -10, maxY: 10},
    pan: {offsetX: 217, offsetY: 201},
    cellPx: 50,
    canvasWidth: 442,
    canvasHeight: 426,
    rulerLeft: 42,
    rulerTop: 26,
    maxRooms: 5,
  });

  assert.equal(rooms.length, 5);
  assert.equal(rooms[0], 'E0S0');
  // 4 orthogonal neighbors at distance 1: W0S0, E1S0, E0N0, E0S1
  assert.deepEqual(new Set(rooms.slice(1, 5)), new Set(['W0S0', 'E1S0', 'E0N0', 'E0S1']));

  // Respects tight bounds so empty void outside bounds is excluded
  const bounded = computeVisibleRoomsForLiveStream({
    bounds: {minX: 0, maxX: 1, minY: 0, maxY: 0},
    pan: {offsetX: 217, offsetY: 201},
    cellPx: 50,
    canvasWidth: 442,
    canvasHeight: 426,
    rulerLeft: 42,
    rulerTop: 26,
    maxRooms: 25,
  });
  assert.deepEqual(bounded, ['E0S0', 'E1S0']);

  // Returns empty on invalid dimensions
  assert.deepEqual(computeVisibleRoomsForLiveStream({
    bounds: {minX: 0, maxX: 1, minY: 0, maxY: 1},
    pan: {offsetX: 0, offsetY: 0},
    cellPx: 0,
    canvasWidth: 400,
    canvasHeight: 400,
  }), []);
});

test('plan-sim-helpers builds tile tag index, presets, and room validation', () => {
  assert.equal(isValidRoomInput('e43n29'), true);
  assert.equal(isValidRoomInput('invalid'), false);

  const defense = getLayerPreset('defense');
  assert.equal(defense.rampart, true);
  assert.equal(defense.core, false);

  const idx = buildTileTagIndex({
    positionsByType: {
      spawn: [[25, 25]],
      rampart: [[25, 25]],
    },
  });
  assert.deepEqual(idx.get(25 * 50 + 25), ['rampart', 'spawn']);
});
