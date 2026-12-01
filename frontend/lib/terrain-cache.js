import {api} from './api.js';

const ROOM_NAME_RE = /^[EW]\d+[NS]\d+$/;
const terrainCache = new Map();
const inflightRequests = new Map();

export function isValidTerrainString(terrain) {
  return typeof terrain === 'string' && terrain.length === 2500;
}

/**
 * 解析单格地形字符（0=平原, 1=自然墙, 2=沼泽, 3=自然墙+沼泽）。
 */
export function decodeTerrainMask(charCode) {
  const code = charCode - 48;
  if (code & 1) return 1;
  if (code & 2) return 2;
  return 0;
}

export function getTerrainLabel(mask) {
  if (mask === 1) return '自然墙';
  if (mask === 2) return '沼泽';
  return '平原';
}

export function makeTerrainKey(roomName, shard = 'shard2') {
  return `${shard || 'shard2'}:${roomName}`;
}

export function getCachedRoomTerrain(roomName, shard = 'shard2') {
  if (!roomName) return null;
  return terrainCache.get(makeTerrainKey(roomName, shard)) || null;
}

export function seedRoomTerrainCache(roomName, shard = 'shard2', terrain) {
  if (!roomName || !isValidTerrainString(terrain)) return;
  terrainCache.set(makeTerrainKey(roomName, shard), terrain);
}

export function clearRoomTerrainCache() {
  terrainCache.clear();
  inflightRequests.clear();
}

/**
 * 按 shard:room 缓存并去重获取真实 2500 字符房间地形。
 */
export async function fetchRoomTerrain(roomName, shard = 'shard2', fetcher = api) {
  if (!roomName || !ROOM_NAME_RE.test(roomName)) {
    throw new Error(`非法房间名：${String(roomName)}`);
  }
  const resolvedShard = shard || 'shard2';
  const key = makeTerrainKey(roomName, resolvedShard);
  const hit = terrainCache.get(key);
  if (isValidTerrainString(hit)) {
    return hit;
  }

  if (inflightRequests.has(key)) {
    return await inflightRequests.get(key);
  }

  const promise = (async () => {
    const query = `shard=${encodeURIComponent(resolvedShard)}`;
    const res = await fetcher(`/api/rooms/${encodeURIComponent(roomName)}/terrain?${query}`);
    const terrain = res?.terrain;
    if (!isValidTerrainString(terrain)) {
      throw new Error(`房间 ${resolvedShard}/${roomName} 地形数据无效`);
    }
    terrainCache.set(key, terrain);
    return terrain;
  })();

  inflightRequests.set(key, promise);
  try {
    return await promise;
  } finally {
    if (inflightRequests.get(key) === promise) {
      inflightRequests.delete(key);
    }
  }
}
