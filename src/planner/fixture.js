import {TERRAIN_MASK_SWAMP_VALUE, TERRAIN_MASK_WALL_VALUE} from './runtime-shim.js';

export function encodeTerrainGrid(grid) {
  if (!Array.isArray(grid) || grid.length !== 50) {
    throw new Error(`terrainGrid 必须为 50 行数组，当前行数：${Array.isArray(grid) ? grid.length : typeof grid}`);
  }
  const chars = new Array(2500);
  for (let y = 0; y < 50; y++) {
    const row = grid[y];
    if (typeof row !== 'string' || row.length !== 50) {
      throw new Error(`terrainGrid 第 ${y} 行长度必须为 50`);
    }
    for (let x = 0; x < 50; x++) {
      const ch = row[x];
      if (ch === '#' || ch === '1' || ch === '3') {
        chars[y * 50 + x] = '1';
      } else if (ch === '~' || ch === '2') {
        chars[y * 50 + x] = '2';
      } else {
        chars[y * 50 + x] = '0';
      }
    }
  }
  return chars.join('');
}

export function decodeTerrainString(encoded) {
  if (typeof encoded !== 'string' || encoded.length !== 2500) {
    throw new Error(`地形编码必须为 2500 字符字符串，当前长度：${typeof encoded === 'string' ? encoded.length : typeof encoded}`);
  }
  const masks = new Uint8Array(2500);
  for (let i = 0; i < 2500; i++) {
    const code = encoded.charCodeAt(i) - 48;
    if (code < 0 || code > 3) {
      throw new Error(`地形编码第 ${i} 位存在非法字符：${JSON.stringify(encoded[i])}`);
    }
    if (code & TERRAIN_MASK_WALL_VALUE) {
      masks[i] = TERRAIN_MASK_WALL_VALUE;
    } else if (code & TERRAIN_MASK_SWAMP_VALUE) {
      masks[i] = TERRAIN_MASK_SWAMP_VALUE;
    } else {
      masks[i] = 0;
    }
  }
  return masks;
}

function countFreeAdjacentTiles(masks, x, y) {
  let count = 0;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= 50 || ny < 0 || ny >= 50) continue;
      if (masks[ny * 50 + nx] !== TERRAIN_MASK_WALL_VALUE) count++;
    }
  }
  return count;
}

export function summarizeTerrain(masks) {
  let wall = 0;
  let swamp = 0;
  let plain = 0;
  let exit = 0;
  for (let y = 0; y < 50; y++) {
    for (let x = 0; x < 50; x++) {
      const mask = masks[y * 50 + x];
      if (mask === TERRAIN_MASK_WALL_VALUE) {
        wall++;
      } else {
        if (mask === TERRAIN_MASK_SWAMP_VALUE) swamp++;
        else plain++;
        if (x === 0 || x === 49 || y === 0 || y === 49) exit++;
      }
    }
  }
  return {plain, swamp, wall, exit};
}

export function normalizeRoomFixture(raw, overrides = {}) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('房间数据必须是 JSON 对象');
  }

  const roomName = String(overrides.roomName ?? raw.roomName ?? '').trim();
  if (!roomName) {
    throw new Error('房间数据缺少 roomName 字段');
  }

  let terrainEncoded;
  if (typeof raw.terrain === 'string' && raw.terrain.length === 2500) {
    terrainEncoded = raw.terrain;
  } else if (Array.isArray(raw.terrainGrid)) {
    terrainEncoded = encodeTerrainGrid(raw.terrainGrid);
  } else {
    throw new Error(`房间 ${roomName} 缺少有效的 2500 字符 terrain 或 50×50 terrainGrid`);
  }

  const terrainMasks = decodeTerrainString(terrainEncoded);

  const controller =
    raw.controller && typeof raw.controller.x === 'number' && typeof raw.controller.y === 'number'
      ? {
          id: String(raw.controller.id ?? 'controller-0'),
          x: raw.controller.x,
          y: raw.controller.y,
        }
      : null;

  const sources = Array.isArray(raw.sources)
    ? raw.sources.map((src, index) => ({
        id: String(src.id ?? `source-${index}`),
        x: Number(src.x),
        y: Number(src.y),
        free: typeof src.free === 'number' ? src.free : countFreeAdjacentTiles(terrainMasks, Number(src.x), Number(src.y)),
      }))
    : [];

  const minerals = Array.isArray(raw.minerals)
    ? raw.minerals.map((min, index) => ({
        id: String(min.id ?? `mineral-${index}`),
        type: String(min.type ?? min.mineralType ?? 'H'),
        amount: Number(min.amount ?? min.mineralAmount ?? 50_000),
        x: Number(min.x),
        y: Number(min.y),
      }))
    : [];

  const shard = overrides.shard ?? raw.shard ?? 'shard2';
  const isStripmine = overrides.isStripmine ?? Boolean(raw.isStripmine);

  return {
    roomName,
    shard,
    terrain: terrainEncoded,
    terrainMasks,
    terrainSummary: summarizeTerrain(terrainMasks),
    controller,
    sources,
    minerals,
    isStripmine,
    safeDirections: raw.safeDirections ?? null,
  };
}

export function extractRoomObjectsForPlanner(objects) {
  let controller = null;
  const sources = [];
  const minerals = [];

  for (const obj of Array.isArray(objects) ? objects : []) {
    if (!obj || typeof obj !== 'object') continue;
    const x = Number(obj.x);
    const y = Number(obj.y);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 49 || y < 0 || y > 49) continue;

    if (obj.type === 'controller' && !controller) {
      controller = {id: String(obj._id ?? 'controller-0'), x, y};
    } else if (obj.type === 'source') {
      sources.push({id: String(obj._id ?? `source-${sources.length}`), x, y});
    } else if (obj.type === 'mineral') {
      minerals.push({
        id: String(obj._id ?? `mineral-${minerals.length}`),
        type: String(obj.mineralType ?? 'H'),
        amount: Number(obj.mineralAmount ?? 50_000),
        x,
        y,
      });
    }
  }

  return {controller, sources, minerals};
}
