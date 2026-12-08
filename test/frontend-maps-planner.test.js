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
  classifyRoomKindByName,
  computeEffectiveEmpireLayers,
  computeFitRoomInViewportCamera,
  computeOfficialBadgeRadius,
  computeParallelLinkOffsets,
  computeRoomBounds,
  computeRoomScreenRect,
  computeVisibleRoomsForLiveStream,
  DEFAULT_EMPIRE_LAYERS,
  DEFAULT_OFFICIAL_DISPLAY_MODE,
  EMPIRE_MAX_CELL_PX,
  enumerateVisibleWorldRooms,
  formatHoverRoomTooltipData,
  formatRoomStoreEnergy,
  formatSignDate,
  formatWorldX,
  formatWorldY,
  getDefaultWorldBounds,
  isEmpireLinkVisible,
  mergeEmpireShards,
  MINERAL_BADGE_META,
  OFFICIAL_DISPLAY_MODE_MAP,
  OFFICIAL_DISPLAY_MODES,
  resolveInitialEmpireShard,
  resolveSeamlessZoomFocus,
  SEAMLESS_LIVE_ENTER_CELL_PX,
  SEAMLESS_LIVE_EXIT_CELL_PX,
  shouldDrawPanelRoomLabels,
  shouldSkipEmpireRoom,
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

test('seamless zoom state machine handles enter threshold, hysteresis band, cross-room drag margin, and fit camera', () => {
  const width = 1042;
  const height = 626;
  // Center of drawable area (rulerLeft=42, rulerTop=26): (542, 326)
  // Put center at E43N29 (wx=43, wy=-30 -> center wx=43.5, wy=-29.5)
  const centerCamAt = (cellPx, wx = 43.5, wy = -29.5) => ({
    cellPx,
    pan: {
      offsetX: 542 - wx * cellPx,
      offsetY: 326 - wy * cellPx,
    },
  });

  // Below enter threshold -> stays null
  const below = centerCamAt(SEAMLESS_LIVE_ENTER_CELL_PX - 1);
  assert.equal(resolveSeamlessZoomFocus({
    currentFocusRoom: null,
    pan: below.pan,
    cellPx: below.cellPx,
    canvasWidth: width,
    canvasHeight: height,
  }), null);

  // At enter threshold -> enters E43N29
  const atEnter = centerCamAt(SEAMLESS_LIVE_ENTER_CELL_PX);
  assert.equal(resolveSeamlessZoomFocus({
    currentFocusRoom: null,
    pan: atEnter.pan,
    cellPx: atEnter.cellPx,
    canvasWidth: width,
    canvasHeight: height,
  }), 'E43N29');

  // Inside hysteresis band (between exit and enter) -> stays active if already focused, stays null if not
  const midHyst = centerCamAt(SEAMLESS_LIVE_EXIT_CELL_PX);
  assert.equal(resolveSeamlessZoomFocus({
    currentFocusRoom: 'E43N29',
    pan: midHyst.pan,
    cellPx: midHyst.cellPx,
    canvasWidth: width,
    canvasHeight: height,
  }), 'E43N29');
  assert.equal(resolveSeamlessZoomFocus({
    currentFocusRoom: null,
    pan: midHyst.pan,
    cellPx: midHyst.cellPx,
    canvasWidth: width,
    canvasHeight: height,
  }), null);

  // Below exit threshold -> exits back to null
  const belowExit = centerCamAt(SEAMLESS_LIVE_EXIT_CELL_PX - 1);
  assert.equal(resolveSeamlessZoomFocus({
    currentFocusRoom: 'E43N29',
    pan: belowExit.pan,
    cellPx: belowExit.cellPx,
    canvasWidth: width,
    canvasHeight: height,
  }), null);

  // Drag barely past East border (wx = 44.05, only 5% into E44N29) -> keeps E43N29 due to 15% border margin
  const bareCross = centerCamAt(500, 44.05, -29.5);
  assert.equal(resolveSeamlessZoomFocus({
    currentFocusRoom: 'E43N29',
    pan: bareCross.pan,
    cellPx: bareCross.cellPx,
    canvasWidth: width,
    canvasHeight: height,
  }), 'E43N29');

  // Drag firmly past East border (wx = 44.20, 20% into E44N29) -> switches to E44N29
  const firmCross = centerCamAt(500, 44.2, -29.5);
  assert.equal(resolveSeamlessZoomFocus({
    currentFocusRoom: 'E43N29',
    pan: firmCross.pan,
    cellPx: firmCross.cellPx,
    canvasWidth: width,
    canvasHeight: height,
  }), 'E44N29');

  // computeFitRoomInViewportCamera centers room and satisfies enter threshold
  const fit = computeFitRoomInViewportCamera({
    roomName: 'E43N29',
    canvasWidth: width,
    canvasHeight: height,
  });
  assert.ok(fit.cellPx >= SEAMLESS_LIVE_ENTER_CELL_PX && fit.cellPx <= EMPIRE_MAX_CELL_PX);
  const rect = computeRoomScreenRect({roomName: 'E43N29', pan: fit, cellPx: fit.cellPx});
  assert.ok(Math.abs((rect.x + rect.width / 2) - 542) < 1e-6);
  assert.ok(Math.abs((rect.y + rect.height / 2) - 326) < 1e-6);
  assert.equal(rect.tilePx, fit.cellPx / 50);
  assert.equal(resolveSeamlessZoomFocus({
    currentFocusRoom: null,
    pan: fit,
    cellPx: fit.cellPx,
    canvasWidth: width,
    canvasHeight: height,
  }), 'E43N29');
});

test('classifyRoomKindByName and formatRoomStoreEnergy handle arbitrary rooms and storage/terminal energy', () => {
  assert.equal(classifyRoomKindByName('E40N30'), 'highway');
  assert.equal(classifyRoomKindByName('W0N10'), 'highway');
  assert.equal(classifyRoomKindByName('E45N35'), 'center');
  assert.equal(classifyRoomKindByName('E44N35'), 'sk');
  assert.equal(classifyRoomKindByName('E46N33'), 'normal');

  assert.equal(formatRoomStoreEnergy(null), '无');
  assert.equal(formatRoomStoreEnergy(undefined), '无');
  assert.equal(formatRoomStoreEnergy(null, true), '有');
  assert.equal(formatRoomStoreEnergy(0), '0');
  assert.equal(formatRoomStoreEnergy(850), '850');
  assert.equal(formatRoomStoreEnergy(420_000), '420k');
  assert.equal(formatRoomStoreEnergy(12_345), '12.3k');
  assert.equal(formatRoomStoreEnergy(1_500_000), '1.5M');
});

test('computeParallelLinkOffsets filters visible layers, groups undirected pairs, and separates parallel links symmetrically', () => {
  const rooms = {
    E43N29: {roomName: 'E43N29', wx: 43, wy: -30},
    E46N33: {roomName: 'E46N33', wx: 46, wy: -34},
    E44N29: {roomName: 'E44N29', wx: 44, wy: -30},
  };
  const view = {offsetX: 0, offsetY: 0, cellPx: 50};
  const allLayers = {remotes: true, expand: true, combat: true, orders: true};

  assert.equal(isEmpireLinkVisible({kind: 'garrison'}, {combat: false}), false);
  assert.equal(isEmpireLinkVisible({kind: 'garrison'}, {combat: true}), true);
  assert.equal(isEmpireLinkVisible({kind: 'remote-active'}, {remotes: false}), false);
  assert.equal(isEmpireLinkVisible({kind: 'shipment'}, {orders: true}), true);

  // Two links between same pair (even in opposite directions!) must offset along canonical normal without overlapping
  const links = [
    {from: 'E46N33', to: 'E43N29', kind: 'combat-mission'},
    {from: 'E43N29', to: 'E46N33', kind: 'garrison'},
    {from: 'E43N29', to: 'E44N29', kind: 'remote-active'},
  ];

  const laidOut = computeParallelLinkOffsets({links, rooms, layers: allLayers, view});
  assert.equal(laidOut.length, 3);

  const pairLinks = laidOut.filter(item => item.groupSize === 2);
  assert.equal(pairLinks.length, 2);
  // Stable order: combat-mission before garrison
  assert.equal(pairLinks[0].link.kind, 'combat-mission');
  assert.equal(pairLinks[1].link.kind, 'garrison');
  // Symmetric non-zero offsets
  assert.ok(pairLinks[0].offsetPx < 0);
  assert.ok(pairLinks[1].offsetPx > 0);
  assert.equal(pairLinks[0].offsetPx, -pairLinks[1].offsetPx);
  // Perpendicular separation between the two parallel lines equals spacingPx (cell=50 -> 50*0.08 = 4px)
  const mid1x = (pairLinks[0].x1 + pairLinks[0].x2) / 2;
  const mid1y = (pairLinks[0].y1 + pairLinks[0].y2) / 2;
  const mid2x = (pairLinks[1].x1 + pairLinks[1].x2) / 2;
  const mid2y = (pairLinks[1].y1 + pairLinks[1].y2) / 2;
  const sep = Math.hypot(mid2x - mid1x, mid2y - mid1y);
  assert.ok(Math.abs(sep - 4) < 1e-6);

  // Single link on E43N29 <-> E44N29 has zero offset
  const single = laidOut.find(item => item.groupSize === 1);
  assert.equal(single.offsetPx, 0);

  // Hiding combat collapses visible links to only remote-active (1 link)
  const withoutCombat = computeParallelLinkOffsets({
    links,
    rooms,
    layers: {...allLayers, combat: false},
    view,
  });
  assert.equal(withoutCombat.length, 1);
  assert.equal(withoutCombat[0].link.kind, 'remote-active');

  // Disabling panelOverlaysEnabled hides all strategic links
  assert.deepEqual(
    computeParallelLinkOffsets({links, rooms, layers: allLayers, panelOverlaysEnabled: false, view}),
    [],
  );
  assert.equal(isEmpireLinkVisible({kind: 'remote-active'}, {...allLayers, panelOverlaysEnabled: false}), false);
});

test('overlay split helpers keep terrain/liveUnits/mapVisual independent while toggling panel overlays and roomLabels', () => {
  assert.equal(DEFAULT_EMPIRE_LAYERS.roomLabels, true);
  assert.equal(DEFAULT_EMPIRE_LAYERS.mapVisual, true);

  // Turning off panelOverlaysEnabled must NOT suppress terrain, liveUnits, or mapVisual
  const effectiveOff = computeEffectiveEmpireLayers({
    layers: {...DEFAULT_EMPIRE_LAYERS, resources: true},
    panelOverlaysEnabled: false,
  });
  assert.equal(effectiveOff.terrain, true);
  assert.equal(effectiveOff.liveUnits, true);
  assert.equal(effectiveOff.mapVisual, true);
  assert.equal(effectiveOff.owned, false);
  assert.equal(effectiveOff.remotes, false);
  assert.equal(effectiveOff.combat, false);
  assert.equal(effectiveOff.hostileNeutral, false);
  assert.equal(effectiveOff.expand, false);
  assert.equal(effectiveOff.resources, false);
  assert.equal(effectiveOff.orders, false);
  assert.equal(effectiveOff.roomLabels, false);

  // Turning off panelOverlaysEnabled must NEVER skip hostile/neutral rooms (terrain/liveUnits still draw)
  const hostileRoom = {roomName: 'E41N29', role: 'hostile'};
  assert.equal(
    shouldSkipEmpireRoom({room: hostileRoom, layers: {...DEFAULT_EMPIRE_LAYERS, hostileNeutral: false}, panelOverlaysEnabled: true}),
    true,
  );
  assert.equal(
    shouldSkipEmpireRoom({room: hostileRoom, layers: {...DEFAULT_EMPIRE_LAYERS, hostileNeutral: false}, panelOverlaysEnabled: false}),
    false,
  );

  // Room labels require both panelOverlaysEnabled and layers.roomLabels
  assert.equal(shouldDrawPanelRoomLabels({layers: DEFAULT_EMPIRE_LAYERS, panelOverlaysEnabled: true}), true);
  assert.equal(shouldDrawPanelRoomLabels({layers: {...DEFAULT_EMPIRE_LAYERS, roomLabels: false}, panelOverlaysEnabled: true}), false);
  assert.equal(shouldDrawPanelRoomLabels({layers: DEFAULT_EMPIRE_LAYERS, panelOverlaysEnabled: false}), false);
});

test('official display modes, mineral palette, badge radius scaling, hover tooltip, and visible world room enumeration', () => {
  assert.equal(DEFAULT_OFFICIAL_DISPLAY_MODE, 'owner0');
  assert.equal(OFFICIAL_DISPLAY_MODES.length, 26);
  assert.equal(OFFICIAL_DISPLAY_MODE_MAP.none.label, '无');
  assert.equal(OFFICIAL_DISPLAY_MODE_MAP.owner0.label, '所有者的房间控制等级');
  assert.equal(OFFICIAL_DISPLAY_MODE_MAP.energyHarvested180.label, '过去24小时能量采集');
  assert.equal(OFFICIAL_DISPLAY_MODE_MAP.powerProcessed1440.label, '过去7天超能处理');

  for (const m of ['H', 'O', 'U', 'L', 'K', 'Z', 'X']) {
    assert.ok(MINERAL_BADGE_META[m]?.color);
  }

  const rRcl1 = computeOfficialBadgeRadius({cellPx: 100, level: 1, isReserved: false});
  const rRcl8 = computeOfficialBadgeRadius({cellPx: 100, level: 8, isReserved: false});
  const rReserved = computeOfficialBadgeRadius({cellPx: 100, level: 0, isReserved: true});
  assert.ok(Math.abs(rRcl1 - 15) < 1e-6);
  assert.ok(Math.abs(rRcl8 - 25) < 1e-6);
  assert.ok(Math.abs(rReserved - 8.5) < 1e-6);
  assert.ok(rReserved < rRcl1 && rRcl1 < rRcl8);
  assert.equal(computeOfficialBadgeRadius({cellPx: 0, level: 8}), 0);

  const dateText = formatSignDate(new Date(2026, 3, 30, 12, 0, 0).getTime());
  assert.equal(dateText, '2026/4/30');
  assert.equal(formatSignDate(null), null);

  const claimedTip = formatHoverRoomTooltipData({
    roomName: 'E48N33',
    displayMode: 'energyHarvested180',
    viewportStat: {
      status: 'normal',
      own: {user: 'u1', level: 8, username: '0xDEADFEED'},
      mineral: {type: 'X'},
      statValue: 145_200,
      sign: {user: 'u2', username: 'Jasper_185', text: 'Hello Screeps', datetime: new Date(2026, 3, 30).getTime()},
    },
    snapshotRoom: {remoteNetValue: 12.5},
  });
  assert.equal(claimedTip.roomName, 'E48N33');
  assert.equal(claimedTip.headerBadgeText, '8');
  assert.equal(claimedTip.headerBadgeTone, 'rcl');
  assert.equal(claimedTip.owner.username, '0xDEADFEED');
  assert.equal(claimedTip.owner.isReserved, false);
  assert.equal(claimedTip.mineral.type, 'X');
  assert.equal(claimedTip.statLine.valueText, '145.2k');
  assert.equal(claimedTip.sign.username, 'Jasper_185');
  assert.equal(claimedTip.sign.dateText, '2026/4/30');
  assert.match(claimedTip.botSummary, /12\.5\/t/);

  const reservedTip = formatHoverRoomTooltipData({
    roomName: 'E47N33',
    viewportStat: {status: 'normal', own: {user: 'u2', level: 0, username: 'Jasper_185'}},
  });
  assert.equal(reservedTip.headerBadgeText, '已预订');
  assert.equal(reservedTip.owner.isReserved, true);
  assert.equal(reservedTip.sign, null);

  const closedTip = formatHoverRoomTooltipData({
    roomName: 'E60N30',
    viewportStat: {status: 'closed'},
  });
  assert.equal(closedTip.headerBadgeText, '未开放');

  const seasonBounds = getDefaultWorldBounds('shardSeason', null);
  assert.deepEqual(seasonBounds, {minX: -20, maxX: 19, minY: -20, maxY: 19});

  // Cross E0/W0 and N0/S0 axes + exclude closed room + clamp to worldBounds
  const visible = enumerateVisibleWorldRooms({
    pan: {offsetX: 242, offsetY: 226}, // center (wx=0, wy=0) at (242, 226)
    cellPx: 50,
    canvasWidth: 442,
    canvasHeight: 426,
    rulerLeft: 42,
    rulerTop: 26,
    worldBounds: {minX: -1, maxX: 1, minY: -1, maxY: 1},
    excludedRooms: new Set(['W0N0']),
    maxRooms: 20,
  });
  const visibleNames = visible.map(item => item.roomName);
  assert.equal(visibleNames.includes('W0N0'), false);
  assert.equal(visibleNames.includes('E0S0'), true);
  assert.equal(visibleNames.includes('W0S0'), true);
  assert.equal(visibleNames.includes('E0N0'), true);
  assert.equal(visibleNames.length, 8);
});
