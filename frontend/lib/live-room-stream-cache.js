import {isValidTerrainString} from './terrain-cache.js';

export const LIVE_ROOM_STREAM_CACHE_MAX = 6;
export const LIVE_ROOM_STREAM_CACHE_TTL_MS = 120_000;

export function createLiveRoomStreamCache({
  maxEntries = LIVE_ROOM_STREAM_CACHE_MAX,
  ttlMs = LIVE_ROOM_STREAM_CACHE_TTL_MS,
} = {}) {
  const entries = new Map();

  function makeKey(shard, roomName) {
    return `${shard || ''}/${roomName || ''}`;
  }

  function get(shard, roomName, now = Date.now()) {
    if (!shard || !roomName) return null;
    const key = makeKey(shard, roomName);
    const entry = entries.get(key);
    if (!entry) return null;
    if (now - entry.updatedAt > ttlMs) {
      entries.delete(key);
      return null;
    }
    // Refresh LRU order
    entries.delete(key);
    entries.set(key, entry);
    return entry;
  }

  function set(shard, roomName, {roomState, terrain = null, selfUserId = null} = {}, now = Date.now()) {
    if (!shard || !roomName || !roomState) return null;
    const key = makeKey(shard, roomName);
    const prev = entries.get(key);
    if (entries.has(key)) {
      entries.delete(key);
    } else if (entries.size >= maxEntries) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey !== undefined) entries.delete(oldestKey);
    }
    const nextEntry = {
      roomState,
      terrain: isValidTerrainString(terrain) ? terrain : (prev?.terrain || null),
      selfUserId: selfUserId || prev?.selfUserId || null,
      updatedAt: now,
    };
    entries.set(key, nextEntry);
    return nextEntry;
  }

  function clear() {
    entries.clear();
  }

  function size() {
    return entries.size;
  }

  return {get, set, clear, size};
}

export const defaultLiveRoomStreamCache = createLiveRoomStreamCache();
