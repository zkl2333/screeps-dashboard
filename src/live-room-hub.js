import {formatMapVisualChannel, formatRoomChannel, formatRoomMapChannel, normalizeRoomMap2Payload, applyRoomDelta} from './live-room-state.js';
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
    roomUnsubscribeGraceMs = 45_000,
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
    this.roomUnsubscribeGraceMs = roomUnsubscribeGraceMs;
    this.fetchImpl = fetchImpl;
    this.logger = logger;
    this.now = now;

    this.mapPools = new Map();
    this.mapClients = new Set();
    this.mapCache = new Map();

    this.mapVisualPools = new Map();
    this.mapVisualCache = new Map();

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

  #handleMapVisualFrame(shard, frame) {
    const pool = this.mapVisualPools.get(shard);
    if (!pool) return;

    const visual = typeof frame?.payload === 'string' ? frame.payload : null;
    const updatedAt = frame?.receivedAt || new Date(this.now()).toISOString();
    this.mapVisualCache.set(shard, {visual, updatedAt});

    const data = {
      shard,
      visual,
      selfUserId: this.#resolveSelfUserId(shard),
      updatedAt,
    };

    for (const client of [...pool.clients]) {
      this.#safeEmit(client, 'map_visual', data);
    }
  }

  #attachMapVisualChannel(pool) {
    if (!pool || pool.wsUnsubscribe || pool.resolving || !this.wsClient?.subscribeChannel) return;
    const subscribeWithUserId = userId => {
      if (this.closed || pool.clients.size === 0 || pool.wsUnsubscribe) return;
      // Screeps single-shard private servers omit shard from mapVisual channel when defaultShard is empty,
      // while multi-shard servers use mapVisual:<userId>/<shard>.
      const channel = formatMapVisualChannel(userId, pool.shard);
      pool.channel = channel;
      pool.wsUnsubscribe = this.wsClient.subscribeChannel(channel, frame => {
        this.#handleMapVisualFrame(pool.shard, frame);
      });
    };

    const userId = this.#resolveSelfUserId(pool.shard);
    if (userId) {
      subscribeWithUserId(userId);
      return;
    }
    if (this.api?.get) {
      pool.resolving = true;
      void this.api.get('/api/auth/me')
        .then(me => {
          pool.resolving = false;
          if (me?._id) {
            if (this.wsClient && !this.wsClient.userId) {
              this.wsClient.userId = me._id;
            }
            subscribeWithUserId(me._id);
          }
        })
        .catch(error => {
          pool.resolving = false;
          this.logger?.warn?.(`Failed to resolve userId for mapVisual (${pool.shard}): ${error?.message || error}`);
        });
    }
  }

  subscribeMapVisual({shard = this.defaultShard, onEvent} = {}) {
    if (this.closed) throw makeHttpError(503, 'LiveRoomHub is closed');
    const resolvedShard = shard || this.defaultShard;
    this.#assertValidShard(resolvedShard);
    if (typeof onEvent !== 'function') {
      throw makeHttpError(400, 'onEvent callback is required');
    }

    let pool = this.mapVisualPools.get(resolvedShard);
    if (!pool) {
      pool = {
        shard: resolvedShard,
        channel: null,
        clients: new Set(),
        graceTimer: null,
        wsUnsubscribe: null,
        resolving: false,
      };
      this.mapVisualPools.set(resolvedShard, pool);
    }

    if (pool.graceTimer) {
      clearTimeout(pool.graceTimer);
      pool.graceTimer = null;
    }

    const client = {
      shard: resolvedShard,
      onEvent,
      active: true,
    };
    pool.clients.add(client);
    this.#attachMapVisualChannel(pool);

    const cached = this.mapVisualCache.get(resolvedShard);
    if (cached) {
      this.#safeEmit(client, 'map_visual', {
        shard: resolvedShard,
        visual: cached.visual,
        selfUserId: this.#resolveSelfUserId(resolvedShard),
        updatedAt: cached.updatedAt,
      });
    }

    const unsubscribe = () => {
      if (!client.active) return;
      client.active = false;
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
          pool.wsUnsubscribe = null;
          this.mapVisualPools.delete(resolvedShard);
        };

        if (this.unsubscribeGraceMs <= 0) {
          releasePool();
        } else {
          pool.graceTimer = setTimeout(releasePool, this.unsubscribeGraceMs);
          pool.graceTimer.unref?.();
        }
      }
    };

    return {
      shard: resolvedShard,
      unsubscribe,
    };
  }

  subscribeMapRooms({shard = this.defaultShard, rooms, includeMapVisual = false, onEvent} = {}) {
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

    if (deduped.length === 0 && !includeMapVisual) {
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

    const mapVisualSub = includeMapVisual
      ? this.subscribeMapVisual({shard: resolvedShard, onEvent})
      : null;

    const unsubscribe = () => {
      if (!client.active) return;
      client.active = false;
      this.mapClients.delete(client);
      mapVisualSub?.unsubscribe();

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
      includeMapVisual: Boolean(includeMapVisual),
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

  #releaseRoomPool(key, pool, {force = false} = {}) {
    if (pool.graceTimer) {
      clearTimeout(pool.graceTimer);
      pool.graceTimer = null;
    }
    if (!force && pool.clients.size > 0) return;
    try {
      pool.wsUnsubscribe?.();
    } catch {
      // ignore
    }
    pool.wsUnsubscribe = null;
    this.roomPools.delete(key);
  }

  #evictIdleRoomPoolIfNeeded() {
    while (this.roomPools.size >= this.maxActiveRoomStreams) {
      let oldestKey = null;
      let oldestPool = null;
      let oldestIdleSince = Infinity;
      for (const [k, p] of this.roomPools.entries()) {
        if (p.clients.size > 0) continue;
        const idleAt = p.idleSince ?? 0;
        if (idleAt < oldestIdleSince) {
          oldestIdleSince = idleAt;
          oldestKey = k;
          oldestPool = p;
        }
      }
      if (!oldestKey || !oldestPool) break;
      this.#releaseRoomPool(oldestKey, oldestPool, {force: true});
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
    if (!pool) {
      this.#evictIdleRoomPoolIfNeeded();
      if (this.roomPools.size >= this.maxActiveRoomStreams) {
        throw makeHttpError(429, `Too many active room streams (max ${this.maxActiveRoomStreams})`);
      }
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
        graceTimer: null,
        idleSince: null,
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
    } else {
      if (pool.graceTimer) {
        clearTimeout(pool.graceTimer);
        pool.graceTimer = null;
      }
      pool.idleSince = null;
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
      if (pool.clients.size === 0 && !pool.graceTimer) {
        if (this.roomUnsubscribeGraceMs <= 0) {
          this.#releaseRoomPool(key, pool);
        } else {
          pool.idleSince = this.now();
          pool.graceTimer = setTimeout(() => {
            pool.graceTimer = null;
            if (pool.clients.size === 0) {
              this.#releaseRoomPool(key, pool);
            }
          }, this.roomUnsubscribeGraceMs);
          pool.graceTimer.unref?.();
        }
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
    let mapVisualClients = 0;
    for (const pool of this.mapVisualPools.values()) {
      mapVisualClients += pool.clients.size;
    }
    const activeRooms = [];
    const warmRooms = [];
    for (const [key, pool] of this.roomPools.entries()) {
      if (pool.clients.size > 0) activeRooms.push(key);
      else warmRooms.push(key);
    }
    return {
      wsAuthenticated: Boolean(this.wsClient?.authenticated),
      activeMapChannels: this.mapPools.size,
      activeMapVisualChannels: this.mapVisualPools.size,
      activeRoomChannels: activeRooms.length,
      warmRoomChannels: warmRooms.length,
      mapClients: this.mapClients.size,
      mapVisualClients,
      roomClients: this.roomClients.size,
      activeRooms,
      warmRooms,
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
    for (const pool of this.mapVisualPools.values()) {
      if (pool.graceTimer) {
        clearTimeout(pool.graceTimer);
        pool.graceTimer = null;
      }
      try {
        pool.wsUnsubscribe?.();
      } catch {
        // ignore
      }
      for (const c of pool.clients) c.active = false;
      pool.clients.clear();
    }
    for (const pool of this.roomPools.values()) {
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
    this.mapPools.clear();
    this.mapVisualPools.clear();
    this.roomPools.clear();
    for (const c of this.mapClients) c.active = false;
    for (const c of this.roomClients) c.active = false;
    this.mapClients.clear();
    this.roomClients.clear();
  }
}
