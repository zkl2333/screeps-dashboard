import {formatRoomNameFromCoords, parseRoomNameCoords} from './live-room-helpers.js';

export const OFFICIAL_EMPIRE_SHARDS = ['shard2', 'shard3', 'shardX', 'shard0', 'shard1'];
export const SEASON_EMPIRE_SHARDS = ['shardSeason'];
export const EMPIRE_SHARDS = ['shard2', 'shard3', 'shardX', 'shardSeason', 'shard0', 'shard1'];

export const ROLE_META = Object.freeze({
  owned: {label: '己方主房', fill: '#163f2a', tint: 'rgba(16, 185, 129, 0.24)', stroke: '#34d399', text: '#a7f3d0'},
  'remote-active': {label: '活跃外矿', fill: '#123348', tint: 'rgba(56, 189, 248, 0.22)', stroke: '#38bdf8', text: '#bae6fd'},
  'remote-draining': {label: '收缩外矿', fill: '#403412', tint: 'rgba(250, 204, 21, 0.24)', stroke: '#facc15', text: '#fef08a'},
  'remote-retired': {label: '退避外矿', fill: '#3a2415', tint: 'rgba(217, 119, 6, 0.24)', stroke: '#f59e0b', text: '#fed7aa'},
  ally: {label: '盟友主房', fill: '#133d3b', tint: 'rgba(45, 212, 191, 0.22)', stroke: '#2dd4bf', text: '#99f6e4'},
  hostile: {label: '敌占房间', fill: '#471c22', tint: 'rgba(244, 63, 94, 0.30)', stroke: '#fb7185', text: '#fecdd3'},
  'reserved-other': {label: '他人预订', fill: '#38202d', tint: 'rgba(244, 114, 182, 0.24)', stroke: '#f472b6', text: '#fbcfe8'},
  sk: {label: '守卫巢穴', fill: '#272033', tint: 'rgba(139, 92, 246, 0.22)', stroke: '#8b5cf6', text: '#ddd6fe'},
  highway: {label: '过道房间', fill: '#171b22', tint: 'rgba(30, 41, 59, 0.22)', stroke: '#334155', text: '#94a3b8'},
  neutral: {label: '中立房间', fill: '#1c212b', tint: 'rgba(30, 35, 44, 0.20)', stroke: '#475569', text: '#cbd5e1'},
});

export const KIND_LABELS = Object.freeze({
  normal: '普通房',
  highway: '过道房',
  sk: '守卫巢穴房',
  center: '中心房',
});

export const STATUS_LABELS = Object.freeze({
  normal: '正常',
  closed: '已关闭',
  novice: '新手区',
  respawn: '重生区',
  unknown: '未知',
});

export const LIVE_MAP_MIN_CELL_PX = 36;
export const EMPIRE_MIN_CELL_PX = 10;
export const EMPIRE_MAX_CELL_PX = 2500;
export const SEAMLESS_LIVE_ENTER_CELL_PX = 260;
export const SEAMLESS_LIVE_EXIT_CELL_PX = 220;
export const SEAMLESS_SWITCH_MARGIN_RATIO = 0.15;

export function computeViewportCenterWorld({
  pan = {offsetX: 0, offsetY: 0},
  cellPx = 0,
  canvasWidth = 0,
  canvasHeight = 0,
  rulerLeft = 42,
  rulerTop = 26,
} = {}) {
  if (!Number.isFinite(cellPx) || cellPx <= 0) return null;
  if (!Number.isFinite(canvasWidth) || !Number.isFinite(canvasHeight)) return null;
  if (canvasWidth <= rulerLeft || canvasHeight <= rulerTop) return null;

  const offsetX = Number.isFinite(pan?.offsetX) ? pan.offsetX : (Number.isFinite(pan?.x) ? pan.x : 0);
  const offsetY = Number.isFinite(pan?.offsetY) ? pan.offsetY : (Number.isFinite(pan?.y) ? pan.y : 0);

  const centerScreenX = rulerLeft + (canvasWidth - rulerLeft) / 2;
  const centerScreenY = rulerTop + (canvasHeight - rulerTop) / 2;
  const wx = (centerScreenX - offsetX) / cellPx;
  const wy = (centerScreenY - offsetY) / cellPx;
  const roomX = Math.floor(wx);
  const roomY = Math.floor(wy);
  const roomName = formatRoomNameFromCoords(roomX, roomY);
  return {wx, wy, roomX, roomY, roomName};
}

export function computeRoomScreenRect({
  roomName = null,
  wx = null,
  wy = null,
  pan = {offsetX: 0, offsetY: 0},
  cellPx = 0,
} = {}) {
  if (!Number.isFinite(cellPx) || cellPx <= 0) return null;
  let resolvedWx = Number.isFinite(wx) ? wx : null;
  let resolvedWy = Number.isFinite(wy) ? wy : null;
  if (resolvedWx === null || resolvedWy === null) {
    const parsed = parseRoomNameCoords(roomName);
    if (!parsed) return null;
    resolvedWx = parsed.wx;
    resolvedWy = parsed.wy;
  }
  const offsetX = Number.isFinite(pan?.offsetX) ? pan.offsetX : (Number.isFinite(pan?.x) ? pan.x : 0);
  const offsetY = Number.isFinite(pan?.offsetY) ? pan.offsetY : (Number.isFinite(pan?.y) ? pan.y : 0);
  return {
    wx: resolvedWx,
    wy: resolvedWy,
    x: offsetX + resolvedWx * cellPx,
    y: offsetY + resolvedWy * cellPx,
    width: cellPx,
    height: cellPx,
    tilePx: cellPx / 50,
  };
}

export function computeFitRoomInViewportCamera({
  roomName = null,
  wx = null,
  wy = null,
  canvasWidth = 800,
  canvasHeight = 600,
  rulerLeft = 42,
  rulerTop = 26,
  padding = 16,
  minCellPx = SEAMLESS_LIVE_ENTER_CELL_PX,
  maxCellPx = EMPIRE_MAX_CELL_PX,
} = {}) {
  let resolvedWx = Number.isFinite(wx) ? wx : null;
  let resolvedWy = Number.isFinite(wy) ? wy : null;
  if (resolvedWx === null || resolvedWy === null) {
    const parsed = parseRoomNameCoords(roomName);
    if (!parsed) return null;
    resolvedWx = parsed.wx;
    resolvedWy = parsed.wy;
  }
  const safeW = Math.max(rulerLeft + 100, Number.isFinite(canvasWidth) ? canvasWidth : 800);
  const safeH = Math.max(rulerTop + 100, Number.isFinite(canvasHeight) ? canvasHeight : 600);
  const availW = Math.max(100, safeW - rulerLeft - padding * 2);
  const availH = Math.max(100, safeH - rulerTop - padding * 2);
  const cellPx = Math.max(minCellPx, Math.min(maxCellPx, Math.floor(Math.min(availW, availH))));
  return {
    cellPx,
    offsetX: rulerLeft + (safeW - rulerLeft) / 2 - (resolvedWx + 0.5) * cellPx,
    offsetY: rulerTop + (safeH - rulerTop) / 2 - (resolvedWy + 0.5) * cellPx,
  };
}

export function resolveSeamlessZoomFocus({
  currentFocusRoom = null,
  pan = {offsetX: 0, offsetY: 0},
  cellPx = 0,
  canvasWidth = 0,
  canvasHeight = 0,
  rulerLeft = 42,
  rulerTop = 26,
  enterThreshold = SEAMLESS_LIVE_ENTER_CELL_PX,
  exitThreshold = SEAMLESS_LIVE_EXIT_CELL_PX,
  switchMarginRatio = SEAMLESS_SWITCH_MARGIN_RATIO,
} = {}) {
  if (!Number.isFinite(cellPx) || cellPx <= 0) return null;

  if (!currentFocusRoom) {
    if (cellPx < enterThreshold) return null;
    const center = computeViewportCenterWorld({pan, cellPx, canvasWidth, canvasHeight, rulerLeft, rulerTop});
    return center?.roomName || null;
  }

  if (cellPx < exitThreshold) return null;

  const center = computeViewportCenterWorld({pan, cellPx, canvasWidth, canvasHeight, rulerLeft, rulerTop});
  if (!center || !center.roomName) return currentFocusRoom;
  if (center.roomName === currentFocusRoom) return currentFocusRoom;

  const cur = parseRoomNameCoords(currentFocusRoom);
  if (!cur) return center.roomName;

  const dxOut = center.wx < cur.wx
    ? cur.wx - center.wx
    : (center.wx > cur.wx + 1 ? center.wx - (cur.wx + 1) : 0);
  const dyOut = center.wy < cur.wy
    ? cur.wy - center.wy
    : (center.wy > cur.wy + 1 ? center.wy - (cur.wy + 1) : 0);

  if (Math.max(dxOut, dyOut) >= switchMarginRatio) {
    return center.roomName;
  }
  return currentFocusRoom;
}

export function formatWorldX(wx) {
  return wx < 0 ? `W${-wx - 1}` : `E${wx}`;
}

export function formatWorldY(wy) {
  return wy < 0 ? `N${-wy - 1}` : `S${wy}`;
}

export function formatRoomName(wx, wy) {
  return `${formatWorldX(wx)}${formatWorldY(wy)}`;
}

export function computeVisibleRoomsForLiveStream({
  bounds = null,
  pan = {offsetX: 0, offsetY: 0},
  cellPx = 0,
  canvasWidth = 0,
  canvasHeight = 0,
  rulerLeft = 42,
  rulerTop = 26,
  maxRooms = 25,
} = {}) {
  if (!Number.isFinite(cellPx) || cellPx <= 0) return [];
  if (!Number.isFinite(canvasWidth) || !Number.isFinite(canvasHeight)) return [];
  if (canvasWidth <= rulerLeft || canvasHeight <= rulerTop) return [];
  const cap = Math.max(0, Math.floor(maxRooms));
  if (cap === 0) return [];

  const offsetX = Number.isFinite(pan?.offsetX) ? pan.offsetX : (Number.isFinite(pan?.x) ? pan.x : 0);
  const offsetY = Number.isFinite(pan?.offsetY) ? pan.offsetY : (Number.isFinite(pan?.y) ? pan.y : 0);

  let minVisWx = Math.floor((rulerLeft - offsetX) / cellPx);
  let maxVisWx = Math.floor((canvasWidth - offsetX - 1e-6) / cellPx);
  let minVisWy = Math.floor((rulerTop - offsetY) / cellPx);
  let maxVisWy = Math.floor((canvasHeight - offsetY - 1e-6) / cellPx);

  const worldMinX = Number.isFinite(bounds?.minX) ? Math.max(-100, Math.floor(bounds.minX)) : -70;
  const worldMaxX = Number.isFinite(bounds?.maxX) ? Math.min(100, Math.floor(bounds.maxX)) : 70;
  const worldMinY = Number.isFinite(bounds?.minY) ? Math.max(-100, Math.floor(bounds.minY)) : -70;
  const worldMaxY = Number.isFinite(bounds?.maxY) ? Math.min(100, Math.floor(bounds.maxY)) : 70;

  minVisWx = Math.max(minVisWx, worldMinX);
  maxVisWx = Math.min(maxVisWx, worldMaxX);
  minVisWy = Math.max(minVisWy, worldMinY);
  maxVisWy = Math.min(maxVisWy, worldMaxY);

  if (minVisWx > maxVisWx || minVisWy > maxVisWy) return [];

  const centerScreenX = rulerLeft + (canvasWidth - rulerLeft) / 2;
  const centerScreenY = rulerTop + (canvasHeight - rulerTop) / 2;
  const centerWx = (centerScreenX - offsetX) / cellPx;
  const centerWy = (centerScreenY - offsetY) / cellPx;

  const candidates = [];
  for (let wx = minVisWx; wx <= maxVisWx; wx++) {
    for (let wy = minVisWy; wy <= maxVisWy; wy++) {
      const dx = wx + 0.5 - centerWx;
      const dy = wy + 0.5 - centerWy;
      candidates.push({
        roomName: formatRoomName(wx, wy),
        distSq: dx * dx + dy * dy,
      });
    }
  }

  candidates.sort((a, b) => a.distSq - b.distSq || a.roomName.localeCompare(b.roomName));
  return candidates.slice(0, cap).map(item => item.roomName);
}

export function mergeEmpireShards(snapshotShards = [], overviewShards = [], options = {}) {
  const serverKind = options?.serverKind || null;
  if (serverKind === 'season') {
    const seasonList = [...(snapshotShards || []), ...(overviewShards || [])]
      .filter(s => typeof s === 'string' && s === 'shardSeason');
    return seasonList.length > 0 ? ['shardSeason'] : [...SEASON_EMPIRE_SHARDS];
  }

  const baseShards = serverKind === 'main' ? OFFICIAL_EMPIRE_SHARDS : EMPIRE_SHARDS;
  const seen = new Set();
  const list = [];
  for (const s of [...baseShards, ...(snapshotShards || []), ...(overviewShards || [])]) {
    if (typeof s !== 'string' || !s) continue;
    if (serverKind === 'main' && s === 'shardSeason') continue;
    if (!seen.has(s)) {
      seen.add(s);
      list.push(s);
    }
  }
  return list;
}

export function resolveInitialEmpireShard({selectedShard, defaultShard, availableShards = [], serverKind = null} = {}) {
  if (serverKind === 'season') return 'shardSeason';
  if (selectedShard && selectedShard !== 'all') {
    if (serverKind !== 'main' || selectedShard !== 'shardSeason') return selectedShard;
  }
  if (defaultShard) {
    if (serverKind !== 'main' || defaultShard !== 'shardSeason') return defaultShard;
  }
  const firstValid = (availableShards || []).find(s => typeof s === 'string' && s && (serverKind !== 'main' || s !== 'shardSeason'));
  return firstValid || 'shard2';
}

export function computeRoomBounds(roomList = []) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const r of roomList) {
    if (typeof r?.wx !== 'number' || typeof r?.wy !== 'number') continue;
    if (r.wx < minX) minX = r.wx;
    if (r.wx > maxX) maxX = r.wx;
    if (r.wy < minY) minY = r.wy;
    if (r.wy > maxY) maxY = r.wy;
  }
  if (!Number.isFinite(minX)) return null;
  return {minX, maxX, minY, maxY};
}
