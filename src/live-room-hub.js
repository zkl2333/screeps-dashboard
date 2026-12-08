import {formatRoomChannel, formatRoomMapChannel, normalizeRoomMap2Payload, applyRoomDelta} from './live-room-state.js';
import {isValidRoomName, isValidShard, isValidTerrainString, SUPPORTED_SHARDS} from './screeps-routing.js';

const USERNAME_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const BADGE_CACHE_TTL_MS = 60 * 60 * 1000;
const BADGE_CACHE_MAX_ENTRIES = 500;
const MAP_CACHE_MAX_ENTRIES = 500;

function makeHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export class LiveRoomHub {
  constructor({
    wsClient = null,
    api = null,
    dashboard = null,
    empireMap = null,
    serverUrl = 'https://screeps.com',
    defaultShard = 'shard2',
    maxMapRoomsPerClient = 25,
    maxActiveRoomStreams = 4,
    unsubscribeGraceMs = 4000,
    fetchImpl = globalThis.fetch,
    logger = console,
    now = () => Date.now(),
  } = {}) {
    this.wsClient = wsClient;
    this.api = api;
    this.dashboard = dashboard;
    this.empireMap = empireMap;
    this.serverUrl = serverUrl;
    this.defaultShard = defaultShard;
    this.maxMapRoomsPerClient = maxMapRoomsPerClient;
    this.maxActiveRoomStreams = maxActiveRoomStreams;
    this.unsubscribeGraceMs = unsubscribeGraceMs;
    this.fetchImpl = fetchImpl;
    this.logger = logger;
    this.now = now;

    this.mapPools = new Map();
    this.mapClients = new Set();
    this.mapCache = new Map();

    this.roomPools = new Map();
    this.roomClients = new Set();

    this.badgeCache = new Map();
    this.badgeInflight = new Map();
    this.closed = false;
  }

  #assertValidShard(shard) {
    if (!isValidShard(shard)) {
      throw makeHttpError(400, `Invalid shard: ${String(shard)} (supported: ${SUPPORTED_SHARDS.join(', ')})`);
    }
  }

  #assertValidRoom(room) {
    if (!isValidRoomName(room)) {
      throw makeHttpError(400, `Invalid room name: ${String(room)}`);
    }
  }

  #resolveSelfUserId(shard) {
    return this.wsClient?.userId || this.empireMap?.shardUserContext?.get?.(shard)?.userId || null;
  }

  #setMapCache(key, entry) {
    if (this.mapCache.has(key)) {
      this.mapCache.delete(key);
    } else if (this.mapCache.size >= MAP_CACHE_MAX_ENTRIES) {
      const oldestKey = this.mapCache.keys().next().value;
      if (oldestKey !== undefined) this.mapCache.delete(oldestKey);
    }
    this.mapCache.set(key, entry);
  }

  #safeEmit(client, event, data) {
    if (!client.active) return;
    try {
      client.onEvent({event, data});
    } catch (error) {
      this.logger?.warn?.(`LiveRoomHub listener error (${event}): ${error?.message || error}`);
    }
  }

  #handleMapFrame(shard, room, frame) {
    const key = `${shard}/${room}`;
    const pool = this.mapPools.get(key);
    if (!pool) return;

    const map = normalizeRoomMap2Payload(frame?.payload);
    const updatedAt = frame?.receivedAt || new Date(this.now()).toISOString();
    this.#setMapCache(key, {map, updatedAt});

    const data = {
      shard,
      room,
      map,
      selfUserId: this.#resolveSelfUserId(shard),
      updatedAt,
    };

    for (const client of [...pool.clients]) {
      this.#safeEmit(client, 'map_update', data);
    }
  }

  subscribeMapRooms({shard = this.defaultShard, rooms, onEvent} = {}) {
    if (this.closed) throw makeHttpError(503, 'LiveRoomHub is closed');
    const resolvedShard = shard || this.defaultShard;
    this.#assertValidShard(resolvedShard);

    if (!Array.isArray(rooms)) {
      throw makeHttpError(400, 'rooms must be a non-empty array');
    }
    if (typeof onEvent !== 'function') {
      throw makeHttpError(400, 'onEvent callback is required');
    }

    const deduped = [];
    const seen = new Set();
    for (const rawRoom of rooms) {
      const roomName = typeof rawRoom === 'string' ? rawRoom.trim() : '';
      this.#assertValidRoom(roomName);
      if (!seen.has(roomName)) {
        seen.add(roomName);
        deduped.push(roomName);
      }
    }

    if (deduped.length === 0) {
      throw makeHttpError(400, 'At least one valid room is required');
    }

    const truncated = deduped.length > this.maxMapRoomsPerClient;
    const selectedRooms = truncated ? deduped.slice(0, this.maxMapRoomsPerClient) : deduped;

    const client = {
      shard: resolvedShard,
      rooms: selectedRooms,
      onEvent,
      active: true,
    };
    this.mapClients.add(client);

    const snapshotPayloads = [];
    for (const room of selectedRooms) {
      const key = `${resolvedShard}/${room}`;
      let pool = this.mapPools.get(key);
      if (!pool) {
        const channel = formatRoomMapChannel(resolvedShard, room);
        pool = {
          shard: resolvedShard,
          room,
          channel,
          clients: new Set(),
          graceTimer: null,
          wsUnsubscribe: null,
        };
        this.mapPools.set(key, pool);
        if (this.wsClient?.subscribeChannel) {
          pool.wsUnsubscribe = this.wsClient.subscribeChannel(channel, frame => {
            this.#handleMapFrame(resolvedShard, room, frame);
          });
        }
      }

      if (pool.graceTimer) {
        clearTimeout(pool.graceTimer);
        pool.graceTimer = null;
      }
      pool.clients.add(client);

      const cached = this.mapCache.get(key);
      if (cached) {
        snapshotPayloads.push({
          shard: resolvedShard,
          room,
          map: cached.map,
          selfUserId: this.#resolveSelfUserId(resolvedShard),
          updatedAt: cached.updatedAt,
        });
      }
    }

    for (const payload of snapshotPayloads) {
      this.#safeEmit(client, 'map_snapshot', payload);
    }

    const unsubscribe = () => {
      if (!client.active) return;
      client.active = false;
      this.mapClients.delete(client);

      for (const room of selectedRooms) {
        const key = `${resolvedShard}/${room}`;
        const pool = this.mapPools.get(key);
        if (!pool) continue;
        pool.clients.delete(client);

        if (pool.clients.size === 0 && !pool.graceTimer) {
          const releasePool = () => {
            pool.graceTimer = null;
            if (pool.clients.size > 0) return;
            try {
              pool.wsUnsubscribe?.();
            } catch {
              // ignore unsubscribe errors
            }
            this.mapPools.delete(key);
          };

          if (this.unsubscribeGraceMs <= 0) {
            releasePool();
          } else {
            pool.graceTimer = setTimeout(releasePool, this.unsubscribeGraceMs);
            pool.graceTimer.unref?.();
          }
        }
      }
    };

    return {
      shard: resolvedShard,
      rooms: selectedRooms,
      truncated,
      unsubscribe,
    };
  }

  async #loadTerrainForRoom(shard, room) {
    try {
      const storeTerrain = this.empireMap?.store?.getRoomTerrain?.(shard, room);
      if (isValidTerrainString(storeTerrain)) return storeTerrain;

      if (this.dashboard?.getRoomTerrain) {
        const res = await this.dashboard.getRoomTerrain(room, shard);
        if (isValidTerrainString(res?.terrain)) return res.terrain;
      }

      if (this.api?.get) {
        const payload = await this.api.get('/api/game/room-terrain', {room, shard, encoded: 1});
        const encoded = payload?.terrain?.[0]?.terrain;
        if (isValidTerrainString(encoded)) {
          this.empireMap?.store?.saveRoomTerrain?.(shard, room, encoded);
          return encoded;
        }
      }
    } catch (error) {
      this.logger?.warn?.(`Failed to load terrain for ${shard}/${room}: ${error?.message || error}`);
    }
    return null;
  }

  #buildRoomSnapshotPayload(pool) {
    return {
      shard: pool.shard,
      room: pool.room,
      gameTime: pool.state?.gameTime ?? null,
      terrain: pool.terrain,
      objects: pool.state?.objects || {},
      users: pool.state?.users || {},
      flags: pool.state?.flags ?? '',
      visual: pool.state?.visual ?? '',
      info: pool.state?.info || {},
      selfUserId: this.#resolveSelfUserId(pool.shard),
    };
  }

  async #deliverInitialRoomSnapshot(pool, client) {
    if (pool.terrainPromise) {
      await pool.terrainPromise;
    }
    if (!client.active || !pool.state || client.hasSnapshot) return;
    client.hasSnapshot = true;
    this.#safeEmit(client, 'room_snapshot', this.#buildRoomSnapshotPayload(pool));
  }

  #handleRoomFrame(shard, room, frame) {
    const key = `${shard}/${room}`;
    const pool = this.roomPools.get(key);
    if (!pool) return;

    const delta = frame?.payload || {};
    pool.state = applyRoomDelta(pool.state, delta);
    const receivedAt = frame?.receivedAt || new Date(this.now()).toISOString();

    for (const client of [...pool.clients]) {
      if (!client.active) continue;
      if (!client.hasSnapshot) {
        if (pool.terrainReady) {
          client.hasSnapshot = true;
          this.#safeEmit(client, 'room_snapshot', this.#buildRoomSnapshotPayload(pool));
        } else if (!client.snapshotPending) {
          client.snapshotPending = true;
          void this.#deliverInitialRoomSnapshot(pool, client);
        }
        continue;
      }

      this.#safeEmit(client, 'room_delta', {
        shard,
        room,
        gameTime: pool.state.gameTime,
        delta,
        objectCount: Object.keys(pool.state.objects).length,
        receivedAt,
      });
    }
  }

  subscribeRoom({shard = this.defaultShard, room, onEvent} = {}) {
    if (this.closed) throw makeHttpError(503, 'LiveRoomHub is closed');
    const resolvedShard = shard || this.defaultShard;
    this.#assertValidShard(resolvedShard);
    this.#assertValidRoom(room);
    if (typeof onEvent !== 'function') {
      throw makeHttpError(400, 'onEvent callback is required');
    }

    const key = `${resolvedShard}/${room}`;
    let pool = this.roomPools.get(key);
    if (!pool && this.roomPools.size >= this.maxActiveRoomStreams) {
      throw makeHttpError(429, `Too many active room streams (max ${this.maxActiveRoomStreams})`);
    }

    if (!pool) {
      const channel = formatRoomChannel(resolvedShard, room);
      pool = {
        shard: resolvedShard,
        room,
        channel,
        clients: new Set(),
        state: null,
        terrain: null,
        terrainReady: false,
        terrainPromise: null,
        wsUnsubscribe: null,
      };
      this.roomPools.set(key, pool);

      pool.terrainPromise = this.#loadTerrainForRoom(resolvedShard, room).then(terrain => {
        pool.terrain = terrain;
        pool.terrainReady = true;
        return terrain;
      });

      if (this.wsClient?.subscribeChannel) {
        pool.wsUnsubscribe = this.wsClient.subscribeChannel(channel, frame => {
          this.#handleRoomFrame(resolvedShard, room, frame);
        });
      }
    }

    const client = {
      shard: resolvedShard,
      room,
      onEvent,
      active: true,
      hasSnapshot: false,
      snapshotPending: false,
    };
    pool.clients.add(client);
    this.roomClients.add(client);

    if (pool.state) {
      if (pool.terrainReady) {
        client.hasSnapshot = true;
        this.#safeEmit(client, 'room_snapshot', this.#buildRoomSnapshotPayload(pool));
      } else {
        client.snapshotPending = true;
        void this.#deliverInitialRoomSnapshot(pool, client);
      }
    }

    const unsubscribe = () => {
      if (!client.active) return;
      client.active = false;
      this.roomClients.delete(client);
      pool.clients.delete(client);
      if (pool.clients.size === 0) {
        try {
          pool.wsUnsubscribe?.();
        } catch {
          // ignore
        }
        this.roomPools.delete(key);
      }
    };

    return {
      shard: resolvedShard,
      room,
      unsubscribe,
    };
  }

  #setBadgeCache(username, svg) {
    if (this.badgeCache.has(username)) {
      this.badgeCache.delete(username);
    } else if (this.badgeCache.size >= BADGE_CACHE_MAX_ENTRIES) {
      const oldestKey = this.badgeCache.keys().next().value;
      if (oldestKey !== undefined) this.badgeCache.delete(oldestKey);
    }
    this.badgeCache.set(username, {
      svg,
      expiresAt: this.now() + BADGE_CACHE_TTL_MS,
    });
  }

  async getUserBadgeSvg(username) {
    if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
      throw makeHttpError(400, 'Invalid username');
    }

    const nowMs = this.now();
    const cached = this.badgeCache.get(username);
    if (cached && cached.expiresAt > nowMs) {
      this.badgeCache.delete(username);
      this.badgeCache.set(username, cached);
      return cached.svg;
    }
    if (cached) {
      this.badgeCache.delete(username);
    }

    if (this.badgeInflight.has(username)) {
      return await this.badgeInflight.get(username);
    }

    if (typeof this.fetchImpl !== 'function') {
      throw makeHttpError(503, 'Fetch implementation unavailable for badge proxy');
    }

    const promise = (async () => {
      const base = String(this.serverUrl || 'https://screeps.com').replace(/\/+$/, '');
      const url = `${base}/api/user/badge-svg?username=${encodeURIComponent(username)}`;
      const res = await this.fetchImpl(url, {method: 'GET'});
      if (!res?.ok) {
        throw makeHttpError(res?.status >= 400 ? res.status : 502, `Upstream badge request failed (${res?.status ?? 'error'})`);
      }
      const contentType = String(res.headers?.get?.('content-type') || '').toLowerCase();
      const text = await res.text();
      if (!contentType.includes('svg') && !text.trimStart().startsWith('<svg')) {
        throw makeHttpError(502, 'Upstream badge response is not SVG');
      }
      this.#setBadgeCache(username, text);
      return text;
    })();

    this.badgeInflight.set(username, promise);
    try {
      return await promise;
    } finally {
      if (this.badgeInflight.get(username) === promise) {
        this.badgeInflight.delete(username);
      }
    }
  }

  getStatus() {
    return {
      wsAuthenticated: Boolean(this.wsClient?.authenticated),
      activeMapChannels: this.mapPools.size,
      activeRoomChannels: this.roomPools.size,
      mapClients: this.mapClients.size,
      roomClients: this.roomClients.size,
      activeRooms: [...this.roomPools.keys()],
    };
  }

  close() {
    this.closed = true;
    for (const pool of this.mapPools.values()) {
      if (pool.graceTimer) {
        clearTimeout(pool.graceTimer);
        pool.graceTimer = null;
      }
      try {
        pool.wsUnsubscribe?.();
      } catch {
        // ignore
      }
    }
    for (const pool of this.roomPools.values()) {
      try {
        pool.wsUnsubscribe?.();
      } catch {
        // ignore
      }
    }
    this.mapPools.clear();
    this.roomPools.clear();
    for (const c of this.mapClients) c.active = false;
    for (const c of this.roomClients) c.active = false;
    this.mapClients.clear();
    this.roomClients.clear();
  }
}
