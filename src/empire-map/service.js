import {isValidRoomName, isValidShard, isValidTerrainString, SUPPORTED_SHARDS} from '../screeps-routing.js';
import {
  fetchEmpireMapRaw,
  fetchRoomDetail as defaultFetchRoomDetail,
  fetchTerrainTilePng as defaultFetchTerrainTilePng,
} from './fetcher.js';
import {buildEmpireMapSnapshot} from './model.js';
import {encodeTerrainToPng} from './terrain-png.js';

export const EMPIRE_SNAPSHOT_CACHE_TTL_MS = 5 * 60 * 1000;
export const EMPIRE_FORCE_REFRESH_MIN_INTERVAL_MS = 15 * 1000;
export const EMPIRE_ROOM_DETAIL_CACHE_TTL_MS = 60 * 1000;
export const MAX_TERRAIN_TILE_CACHE_ENTRIES = 2500;

function makeBadRequestError(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

export class EmpireMapService {
  constructor({
    token = null,
    serverUrl = 'https://screeps.com',
    defaultShard = 'shard2',
    store = null,
    fetch = globalThis.fetch,
    snapshotCacheTtlMs = EMPIRE_SNAPSHOT_CACHE_TTL_MS,
    forceRefreshMinIntervalMs = EMPIRE_FORCE_REFRESH_MIN_INTERVAL_MS,
    roomDetailCacheTtlMs = EMPIRE_ROOM_DETAIL_CACHE_TTL_MS,
    maxTerrainTileCacheEntries = MAX_TERRAIN_TILE_CACHE_ENTRIES,
    now = () => Date.now(),
    fetchSnapshot = null,
    fetchTerrainTile = null,
    fetchRoomDetail = null,
  } = {}) {
    if (!isValidShard(defaultShard)) {
      throw new Error(`非法默认 shard：${String(defaultShard)}`);
    }
    this.token = token;
    this.serverUrl = serverUrl;
    this.defaultShard = defaultShard;
    this.store = store;
    this.fetch = fetch;
    this.snapshotCacheTtlMs = snapshotCacheTtlMs;
    this.forceRefreshMinIntervalMs = forceRefreshMinIntervalMs;
    this.roomDetailCacheTtlMs = roomDetailCacheTtlMs;
    this.maxTerrainTileCacheEntries = maxTerrainTileCacheEntries;
    this.now = now;
    this.fetchSnapshotImpl = fetchSnapshot;
    this.fetchTerrainTileImpl = fetchTerrainTile;
    this.fetchRoomDetailImpl = fetchRoomDetail;

    this.snapshotCache = new Map();
    this.snapshotInflight = new Map();
    this.terrainTileCache = new Map();
    this.terrainTileInflight = new Map();
    this.roomDetailCache = new Map();
    this.roomDetailInflight = new Map();
    this.shardUserContext = new Map();
  }

  #assertValidShard(shard) {
    if (!isValidShard(shard)) {
      throw makeBadRequestError(`非法 shard 名称：${String(shard)}（允许 ${SUPPORTED_SHARDS.join(' / ')}）`);
    }
  }

  #assertValidRoom(roomName) {
    if (!isValidRoomName(roomName)) {
      throw makeBadRequestError(`非法房间名：${String(roomName)}`);
    }
  }

  #setTerrainTileCache(key, pngBuffer) {
    if (this.terrainTileCache.has(key)) {
      this.terrainTileCache.delete(key);
    } else if (this.terrainTileCache.size >= this.maxTerrainTileCacheEntries) {
      const oldestKey = this.terrainTileCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.terrainTileCache.delete(oldestKey);
      }
    }
    this.terrainTileCache.set(key, pngBuffer);
  }

  #warmRoomDetailsFromSnapshot(snapshot, fetchedAtMs) {
    if (!snapshot || !snapshot.roomDetails || typeof snapshot.roomDetails !== 'object') return;
    const snapShard = snapshot.meta?.shard || this.defaultShard;
    for (const [roomName, detail] of Object.entries(snapshot.roomDetails)) {
      if (!isValidRoomName(roomName) || !detail || typeof detail !== 'object') continue;
      this.roomDetailCache.set(`${snapShard}/${roomName}`, {detail, fetchedAtMs});
      if (isValidTerrainString(detail.terrain)) {
        this.store?.saveRoomTerrain?.(snapShard, roomName, detail.terrain);
      }
    }
  }

  async getSnapshot(shard = this.defaultShard, {refresh = false} = {}) {
    this.#assertValidShard(shard);

    const nowMs = this.now();
    const hit = this.snapshotCache.get(shard);
    if (!refresh && hit && nowMs - hit.fetchedAtMs < this.snapshotCacheTtlMs) {
      return {ok: true, cached: true, throttled: false, snapshot: hit.snapshot};
    }

    if (refresh && hit && nowMs - hit.fetchedAtMs < this.forceRefreshMinIntervalMs) {
      return {ok: true, cached: true, throttled: true, snapshot: hit.snapshot};
    }

    if (this.snapshotInflight.has(shard)) {
      const snapshot = await this.snapshotInflight.get(shard);
      return {ok: true, cached: false, throttled: false, snapshot};
    }

    const promise = (async () => {
      const raw = typeof this.fetchSnapshotImpl === 'function'
        ? await this.fetchSnapshotImpl(shard)
        : await fetchEmpireMapRaw({
            shard,
            token: this.token,
            serverUrl: this.serverUrl,
            fetchImpl: this.fetch,
            terrainStore: this.store,
          });
      const snapshot = buildEmpireMapSnapshot(raw);
      const fetchedAtMs = this.now();
      this.snapshotCache.set(shard, {snapshot, fetchedAtMs});
      this.shardUserContext.set(shard, {
        userId: typeof raw?.userId === 'string' && raw.userId ? raw.userId : null,
        username: snapshot.meta?.username || null,
      });
      this.#warmRoomDetailsFromSnapshot(snapshot, fetchedAtMs);
      return snapshot;
    })();

    this.snapshotInflight.set(shard, promise);
    try {
      const snapshot = await promise;
      return {ok: true, cached: false, throttled: false, snapshot};
    } finally {
      if (this.snapshotInflight.get(shard) === promise) {
        this.snapshotInflight.delete(shard);
      }
    }
  }

  async getTerrainTile(shard = this.defaultShard, roomName) {
    this.#assertValidShard(shard);
    this.#assertValidRoom(roomName);

    const key = `${shard}/${roomName}`;
    const memHit = this.terrainTileCache.get(key);
    if (memHit) {
      this.#setTerrainTileCache(key, memHit);
      return memHit;
    }

    const dbTerrain = this.store?.getRoomTerrain?.(shard, roomName);
    if (isValidTerrainString(dbTerrain)) {
      const png = encodeTerrainToPng(dbTerrain);
      this.#setTerrainTileCache(key, png);
      return png;
    }

    if (this.terrainTileInflight.has(key)) {
      return await this.terrainTileInflight.get(key);
    }

    const promise = (async () => {
      const png = typeof this.fetchTerrainTileImpl === 'function'
        ? await this.fetchTerrainTileImpl({shard, roomName})
        : await defaultFetchTerrainTilePng({
            shard,
            roomName,
            token: this.token,
            serverUrl: this.serverUrl,
            fetchImpl: this.fetch,
            terrainStore: this.store,
          });
      const buf = Buffer.isBuffer(png) ? png : Buffer.from(png);
      this.#setTerrainTileCache(key, buf);
      return buf;
    })();

    this.terrainTileInflight.set(key, promise);
    try {
      return await promise;
    } finally {
      if (this.terrainTileInflight.get(key) === promise) {
        this.terrainTileInflight.delete(key);
      }
    }
  }

  async getRoomDetail(shard = this.defaultShard, roomName, {refresh = false} = {}) {
    this.#assertValidShard(shard);
    this.#assertValidRoom(roomName);

    const key = `${shard}/${roomName}`;
    const nowMs = this.now();
    const hit = this.roomDetailCache.get(key);
    if (!refresh && hit && nowMs - hit.fetchedAtMs < this.roomDetailCacheTtlMs) {
      return {ok: true, cached: true, detail: hit.detail};
    }

    if (!refresh && this.roomDetailInflight.has(key)) {
      const detail = await this.roomDetailInflight.get(key);
      return {ok: true, cached: false, detail};
    }

    const userCtx = this.shardUserContext.get(shard) || {userId: null, username: null};
    const promise = (async () => {
      const detail = typeof this.fetchRoomDetailImpl === 'function'
        ? await this.fetchRoomDetailImpl({shard, roomName, username: userCtx.username, userId: userCtx.userId})
        : await defaultFetchRoomDetail({
            shard,
            roomName,
            token: this.token,
            serverUrl: this.serverUrl,
            username: userCtx.username,
            userId: userCtx.userId,
            fetchImpl: this.fetch,
            terrainStore: this.store,
          });
      this.roomDetailCache.set(key, {detail, fetchedAtMs: this.now()});
      if (isValidTerrainString(detail?.terrain)) {
        this.store?.saveRoomTerrain?.(shard, roomName, detail.terrain);
      }
      return detail;
    })();

    this.roomDetailInflight.set(key, promise);
    try {
      const detail = await promise;
      return {ok: true, cached: false, detail};
    } finally {
      if (this.roomDetailInflight.get(key) === promise) {
        this.roomDetailInflight.delete(key);
      }
    }
  }
}
