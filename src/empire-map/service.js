import {isValidRoomName, isValidShard, isValidTerrainString, SUPPORTED_SHARDS} from '../screeps-routing.js';
import {
  fetchEmpireMapRaw,
  fetchRoomDetail as defaultFetchRoomDetail,
  fetchTerrainTilePng as defaultFetchTerrainTilePng,
  fetchViewportMapStats as defaultFetchViewportMapStats,
  VALID_MAP_STAT_NAME_SET,
} from './fetcher.js';
import {buildEmpireMapSnapshot} from './model.js';
import {encodeTerrainToPng} from './terrain-png.js';

export const EMPIRE_SNAPSHOT_CACHE_TTL_MS = 5 * 60 * 1000;
export const EMPIRE_FORCE_REFRESH_MIN_INTERVAL_MS = 15 * 1000;
export const EMPIRE_ROOM_DETAIL_CACHE_TTL_MS = 60 * 1000;
export const EMPIRE_VIEWPORT_STATS_TTL_MS = 5 * 60 * 1000;
export const MAX_TERRAIN_TILE_CACHE_ENTRIES = 2500;
export const MAX_VIEWPORT_STATS_CACHE_ENTRIES = 4000;
export const MAX_VIEWPORT_STATS_ROOMS = 256;

function makeBadRequestError(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function setLruMapEntry(map, key, value, maxEntries) {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, value);
}

function resolveUserInfo(usersMap, userId, fallbackUsername = null) {
  if (!userId) return {username: fallbackUsername ?? null};
  const info = usersMap instanceof Map ? usersMap.get(userId) : usersMap?.[userId];
  return {
    username: info?.username ?? fallbackUsername ?? null,
    badge: info?.badge ?? null,
  };
}

function normalizeStatPayload(rawStat, statName, usersMap) {
  if (!rawStat || typeof rawStat !== 'object') {
    return {stat: null, statValue: null, statUsers: null};
  }

  if (statName === 'owner0') {
    const rawOwn = rawStat.own || (rawStat.owner0 && typeof rawStat.owner0 === 'object' ? rawStat.owner0 : null);
    if (!rawOwn?.user) return {stat: null, statValue: null, statUsers: null};
    const level = Number(rawOwn.level) || 0;
    const {username} = resolveUserInfo(usersMap, rawOwn.user, rawOwn.username);
    return {
      stat: {user: String(rawOwn.user), level, value: level, username},
      statValue: level,
      statUsers: [{user: String(rawOwn.user), value: level, username}],
    };
  }

  if (statName === 'minerals0') {
    const rawMin = rawStat.minerals0 || rawStat.mineral;
    if (!rawMin || typeof rawMin !== 'object' || !rawMin.type) {
      return {stat: null, statValue: null, statUsers: null};
    }
    return {
      stat: {type: String(rawMin.type), density: rawMin.density ?? null},
      statValue: null,
      statUsers: null,
    };
  }

  if (statName === 'power0') {
    const enabled = Boolean(rawStat.isPowerEnabled || rawStat.power0);
    return {
      stat: {value: enabled ? 1 : 0, enabled},
      statValue: enabled ? 1 : 0,
      statUsers: null,
    };
  }

  const rawVal = rawStat[statName];
  if (statName === 'claim0') {
    if (rawVal === undefined || rawVal === null) {
      return {stat: null, statValue: null, statUsers: null};
    }
    const claimable = typeof rawVal === 'boolean'
      ? rawVal
      : typeof rawVal === 'number'
        ? rawVal > 0
        : Boolean(rawVal?.value ?? rawVal?.claimable ?? true);
    const value = claimable ? 1 : 0;
    return {
      stat: {value, claimable},
      statValue: value,
      statUsers: null,
    };
  }

  if (Array.isArray(rawVal)) {
    const statUsers = rawVal
      .filter(item => item && typeof item === 'object')
      .map(item => {
        const uid = item.user ? String(item.user) : null;
        const val = Number(item.value) || 0;
        const {username} = resolveUserInfo(usersMap, uid, item.username);
        return {user: uid, value: val, username};
      });
    const statValue = statUsers.reduce((sum, item) => sum + item.value, 0);
    return {
      stat: {value: statValue, users: statUsers},
      statValue,
      statUsers,
    };
  }

  if (rawVal && typeof rawVal === 'object') {
    const uid = rawVal.user ? String(rawVal.user) : null;
    const val = Number(rawVal.value ?? rawVal.amount ?? rawVal.count ?? 0) || 0;
    const {username} = resolveUserInfo(usersMap, uid, rawVal.username);
    const statUsers = uid ? [{user: uid, value: val, username}] : [];
    return {
      stat: {value: val, ...(uid ? {user: uid} : {}), users: statUsers},
      statValue: val,
      statUsers,
    };
  }

  if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
    return {
      stat: {value: rawVal},
      statValue: rawVal,
      statUsers: [],
    };
  }

  if (typeof rawVal === 'boolean') {
    const val = rawVal ? 1 : 0;
    return {
      stat: {value: val, enabled: rawVal},
      statValue: val,
      statUsers: [],
    };
  }

  return {stat: null, statValue: null, statUsers: null};
}

export function normalizeViewportRoomStat({roomName, rawStat, statName = 'owner0', usersMap = null}) {
  if (!rawStat || typeof rawStat !== 'object') {
    return {
      roomName,
      status: 'normal',
      novice: null,
      respawnArea: null,
      openTime: null,
      own: null,
      sign: null,
      safeMode: false,
      isPowerEnabled: false,
      mineral: null,
      stat: null,
      statValue: null,
      statUsers: null,
    };
  }

  const rawOwn = rawStat.own
    || (statName === 'owner0' && rawStat.owner0 && typeof rawStat.owner0 === 'object' ? rawStat.owner0 : null)
    || (rawStat.reservation && typeof rawStat.reservation === 'object' && rawStat.reservation.user
      ? {user: rawStat.reservation.user, level: 0}
      : null);

  const own = rawOwn && rawOwn.user
    ? {
        user: String(rawOwn.user),
        level: Number(rawOwn.level) || 0,
        username: resolveUserInfo(usersMap, String(rawOwn.user), rawOwn.username).username,
      }
    : null;

  const sign = rawStat.sign && typeof rawStat.sign === 'object'
    ? {
        user: rawStat.sign.user ? String(rawStat.sign.user) : null,
        username: resolveUserInfo(usersMap, rawStat.sign.user ? String(rawStat.sign.user) : null, rawStat.sign.username).username,
        text: typeof rawStat.sign.text === 'string' ? rawStat.sign.text : '',
        time: rawStat.sign.time ?? null,
        datetime: rawStat.sign.datetime ?? null,
      }
    : null;

  const rawMineral = rawStat.minerals0 || (statName === 'minerals0' ? rawStat.mineral : null);
  const mineral = rawMineral && typeof rawMineral === 'object' && typeof rawMineral.type === 'string' && rawMineral.type
    ? {type: rawMineral.type, density: rawMineral.density ?? null}
    : null;

  const {stat, statValue, statUsers} = normalizeStatPayload(rawStat, statName, usersMap);

  return {
    roomName,
    status: typeof rawStat.status === 'string' && rawStat.status ? rawStat.status : 'normal',
    novice: rawStat.novice ?? null,
    respawnArea: rawStat.respawnArea ?? null,
    openTime: rawStat.openTime ?? null,
    own,
    sign,
    safeMode: Boolean(rawStat.safeMode),
    isPowerEnabled: Boolean(rawStat.isPowerEnabled || rawStat.power0),
    mineral,
    stat,
    statValue,
    statUsers,
  };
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
    viewportStatsCacheTtlMs = EMPIRE_VIEWPORT_STATS_TTL_MS,
    maxTerrainTileCacheEntries = MAX_TERRAIN_TILE_CACHE_ENTRIES,
    maxViewportStatsCacheEntries = MAX_VIEWPORT_STATS_CACHE_ENTRIES,
    now = () => Date.now(),
    fetchSnapshot = null,
    fetchTerrainTile = null,
    fetchRoomDetail = null,
    fetchViewportStats = null,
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
    this.viewportStatsCacheTtlMs = viewportStatsCacheTtlMs;
    this.maxTerrainTileCacheEntries = maxTerrainTileCacheEntries;
    this.maxViewportStatsCacheEntries = maxViewportStatsCacheEntries;
    this.now = now;
    this.fetchSnapshotImpl = fetchSnapshot;
    this.fetchTerrainTileImpl = fetchTerrainTile;
    this.fetchRoomDetailImpl = fetchRoomDetail;
    this.fetchViewportStatsImpl = fetchViewportStats;

    this.snapshotCache = new Map();
    this.snapshotInflight = new Map();
    this.terrainTileCache = new Map();
    this.terrainTileInflight = new Map();
    this.roomDetailCache = new Map();
    this.roomDetailInflight = new Map();
    this.shardUserContext = new Map();
    this.viewportStatsBuckets = new Map();
    this.viewportStatsMaxByBucket = new Map();
    this.viewportUsersCache = new Map();
    this.viewportStatsInflight = new Map();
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
    setLruMapEntry(this.terrainTileCache, key, pngBuffer, this.maxTerrainTileCacheEntries);
  }

  #getViewportBucket(shard, statName) {
    const bucketKey = `${shard}:${statName}`;
    let bucket = this.viewportStatsBuckets.get(bucketKey);
    if (!bucket) {
      bucket = new Map();
      this.viewportStatsBuckets.set(bucketKey, bucket);
    }
    return bucket;
  }

  #getViewportUsersMap(shard) {
    let usersMap = this.viewportUsersCache.get(shard);
    if (!usersMap) {
      usersMap = new Map();
      this.viewportUsersCache.set(shard, usersMap);
    }
    return usersMap;
  }

  #mergeViewportUsers(shard, rawUsers) {
    const usersMap = this.#getViewportUsersMap(shard);
    if (!rawUsers || typeof rawUsers !== 'object') return usersMap;
    for (const [uid, info] of Object.entries(rawUsers)) {
      if (!info || typeof info !== 'object') continue;
      const id = String(info._id ?? uid);
      const prev = usersMap.get(id);
      usersMap.set(id, {
        _id: id,
        username: info.username ?? prev?.username ?? null,
        ...(info.badge !== undefined ? {badge: info.badge} : prev?.badge !== undefined ? {badge: prev.badge} : {}),
      });
    }
    return usersMap;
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

  async getViewportStats({shard = this.defaultShard, rooms, statName = 'owner0'} = {}) {
    this.#assertValidShard(shard);
    const resolvedStatName = statName == null || statName === '' ? 'owner0' : String(statName);
    if (!VALID_MAP_STAT_NAME_SET.has(resolvedStatName)) {
      throw makeBadRequestError(`非法统计维度 statName：${String(statName)}`);
    }
    if (!Array.isArray(rooms)) {
      throw makeBadRequestError('参数 rooms 必须为房间名数组');
    }

    const dedupedRooms = [...new Set(rooms.map(r => (typeof r === 'string' ? r.trim().toUpperCase() : '')).filter(isValidRoomName))];
    if (dedupedRooms.length > MAX_VIEWPORT_STATS_ROOMS) {
      throw makeBadRequestError(`单次视口统计最多支持 ${MAX_VIEWPORT_STATS_ROOMS} 个房间，当前：${dedupedRooms.length}`);
    }
    if (dedupedRooms.length === 0) {
      return {
        ok: true,
        shard,
        statName: resolvedStatName,
        rooms: {},
        users: {},
        statsMax: 0,
        cachedCount: 0,
        fetchedCount: 0,
      };
    }

    const nowMs = this.now();
    const bucketKey = `${shard}:${resolvedStatName}`;
    const bucket = this.#getViewportBucket(shard, resolvedStatName);
    const usersMap = this.#getViewportUsersMap(shard);

    const resultRooms = {};
    const pendingInflight = [];
    const missingRooms = [];
    let cachedCount = 0;

    for (const roomName of dedupedRooms) {
      const hit = bucket.get(roomName);
      if (hit && nowMs - hit.fetchedAtMs < this.viewportStatsCacheTtlMs) {
        setLruMapEntry(bucket, roomName, hit, this.maxViewportStatsCacheEntries);
        resultRooms[roomName] = hit.entry;
        cachedCount++;
        continue;
      }
      const inflightKey = `${bucketKey}:${roomName}`;
      const existingPromise = this.viewportStatsInflight.get(inflightKey);
      if (existingPromise) {
        pendingInflight.push({roomName, promise: existingPromise});
      } else {
        missingRooms.push(roomName);
      }
    }

    let fetchedCount = 0;
    if (missingRooms.length > 0) {
      fetchedCount = missingRooms.length;
      const batchPromise = (async () => {
        const raw = typeof this.fetchViewportStatsImpl === 'function'
          ? await this.fetchViewportStatsImpl({shard, roomNames: missingRooms, statName: resolvedStatName})
          : await defaultFetchViewportMapStats({
              shard,
              roomNames: missingRooms,
              statName: resolvedStatName,
              token: this.token,
              serverUrl: this.serverUrl,
              fetchImpl: this.fetch,
            });
        const mergedUsers = this.#mergeViewportUsers(shard, raw?.users);
        const fetchedAtMs = this.now();
        const rawStats = raw?.stats && typeof raw.stats === 'object' ? raw.stats : {};
        const rawStatsMax = Number(raw?.statsMax);
        if (Number.isFinite(rawStatsMax) && rawStatsMax > 0) {
          const prevMax = this.viewportStatsMaxByBucket.get(bucketKey) || 0;
          this.viewportStatsMaxByBucket.set(bucketKey, Math.max(prevMax, rawStatsMax));
        }

        const ownerBucket = resolvedStatName === 'owner0' ? bucket : this.#getViewportBucket(shard, 'owner0');
        const mineralBucket = resolvedStatName === 'minerals0' ? bucket : this.#getViewportBucket(shard, 'minerals0');
        const entriesByRoom = {};

        for (const roomName of missingRooms) {
          const rawStat = rawStats[roomName] || null;
          const entry = normalizeViewportRoomStat({
            roomName,
            rawStat,
            statName: resolvedStatName,
            usersMap: mergedUsers,
          });
          if (!entry.mineral) {
            const cachedMineral = mineralBucket.get(roomName);
            if (cachedMineral && fetchedAtMs - cachedMineral.fetchedAtMs < this.viewportStatsCacheTtlMs && cachedMineral.entry?.mineral) {
              entry.mineral = cachedMineral.entry.mineral;
            }
          }
          setLruMapEntry(bucket, roomName, {entry, fetchedAtMs}, this.maxViewportStatsCacheEntries);
          entriesByRoom[roomName] = entry;

          if (entry.statValue !== null && resolvedStatName !== 'owner0' && resolvedStatName !== 'claim0' && resolvedStatName !== 'power0') {
            const prevMax = this.viewportStatsMaxByBucket.get(bucketKey) || 0;
            if (entry.statValue > prevMax) {
              this.viewportStatsMaxByBucket.set(bucketKey, entry.statValue);
            }
          }

          if (rawStat && resolvedStatName !== 'owner0') {
            const existingOwner = ownerBucket.get(roomName);
            if (!existingOwner || fetchedAtMs - existingOwner.fetchedAtMs >= this.viewportStatsCacheTtlMs) {
              const ownerEntry = normalizeViewportRoomStat({
                roomName,
                rawStat,
                statName: 'owner0',
                usersMap: mergedUsers,
              });
              setLruMapEntry(ownerBucket, roomName, {entry: ownerEntry, fetchedAtMs}, this.maxViewportStatsCacheEntries);
            }
          }

          if (rawStat?.minerals0 && resolvedStatName !== 'minerals0') {
            const existingMin = mineralBucket.get(roomName);
            if (!existingMin || fetchedAtMs - existingMin.fetchedAtMs >= this.viewportStatsCacheTtlMs) {
              const minEntry = normalizeViewportRoomStat({
                roomName,
                rawStat,
                statName: 'minerals0',
                usersMap: mergedUsers,
              });
              setLruMapEntry(mineralBucket, roomName, {entry: minEntry, fetchedAtMs}, this.maxViewportStatsCacheEntries);
            }
          }
        }
        return entriesByRoom;
      })();

      const inflightEntries = [];
      for (const roomName of missingRooms) {
        const inflightKey = `${bucketKey}:${roomName}`;
        const perRoomPromise = batchPromise.then(map => map[roomName]);
        // 避免 Node 对分支 promise 报 UnhandledPromiseRejection（实际异常由 batchPromise 统一抛出）。
        perRoomPromise.catch(() => {});
        this.viewportStatsInflight.set(inflightKey, perRoomPromise);
        inflightEntries.push({inflightKey, perRoomPromise});
      }

      try {
        const fetchedEntries = await batchPromise;
        Object.assign(resultRooms, fetchedEntries);
      } finally {
        for (const {inflightKey, perRoomPromise} of inflightEntries) {
          if (this.viewportStatsInflight.get(inflightKey) === perRoomPromise) {
            this.viewportStatsInflight.delete(inflightKey);
          }
        }
      }
    }

    if (pendingInflight.length > 0) {
      const resolvedInflight = await Promise.all(
        pendingInflight.map(async item => ({roomName: item.roomName, entry: await item.promise})),
      );
      for (const {roomName, entry} of resolvedInflight) {
        if (entry) resultRooms[roomName] = entry;
      }
    }

    const mineralBucket = resolvedStatName === 'minerals0' ? bucket : this.#getViewportBucket(shard, 'minerals0');
    const resultUsers = {};
    let statsMax = this.viewportStatsMaxByBucket.get(bucketKey) || 0;

    for (const roomName of dedupedRooms) {
      const entry = resultRooms[roomName];
      if (!entry) continue;
      if (!entry.mineral) {
        const minHit = mineralBucket.get(roomName);
        if (minHit && nowMs - minHit.fetchedAtMs < this.viewportStatsCacheTtlMs && minHit.entry?.mineral) {
          entry.mineral = minHit.entry.mineral;
        }
      }
      if (typeof entry.statValue === 'number' && Number.isFinite(entry.statValue) && entry.statValue > statsMax) {
        statsMax = entry.statValue;
      }
      const userIds = new Set();
      if (entry.own?.user) userIds.add(entry.own.user);
      if (entry.sign?.user) userIds.add(entry.sign.user);
      for (const u of entry.statUsers || []) {
        if (u?.user) userIds.add(u.user);
      }
      for (const uid of userIds) {
        const info = usersMap.get(uid);
        if (info) {
          resultUsers[uid] = info;
        }
      }
    }

    return {
      ok: true,
      shard,
      statName: resolvedStatName,
      rooms: resultRooms,
      users: resultUsers,
      statsMax,
      cachedCount,
      fetchedCount,
    };
  }
}
