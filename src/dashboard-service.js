import {summarizeRoom} from './room-summary.js';
import {isValidRoomName, isValidShard, isValidTerrainString} from './screeps-routing.js';

function sanitizeAccount(account) {
  return {
    id: account._id,
    username: account.username,
    gcl: account.gcl,
    power: account.power,
    money: account.money,
    cpu: account.cpu,
    badge: account.badge,
  };
}

export class DashboardService {
  constructor({api, defaultShard, store = null}) {
    this.api = api;
    this.defaultShard = defaultShard;
    this.store = store;
    this.terrainInflight = new Map();
  }

  async collectOverview() {
    const [accountPayload, shardsPayload] = await Promise.all([
      this.api.get('/api/auth/me'),
      this.api.get('/api/game/shards/info').catch(() => null),
    ]);
    const account = sanitizeAccount(accountPayload);
    const roomPayload = await this.api.get('/api/user/rooms', {id: account.id});
    const shardSet = new Set((shardsPayload?.shards || []).map(shard => shard?.name).filter(Boolean));
    const roomRefs = [];
    if (roomPayload?.shards && typeof roomPayload.shards === 'object') {
      for (const [shard, roomNames] of Object.entries(roomPayload.shards)) {
        shardSet.add(shard);
        for (const name of roomNames || []) roomRefs.push({name, shard});
      }
    } else if (Array.isArray(roomPayload?.rooms)) {
      shardSet.add(this.defaultShard);
      for (const name of roomPayload.rooms) roomRefs.push({name, shard: this.defaultShard});
    }
    if (!shardSet.size && this.defaultShard) shardSet.add(this.defaultShard);
    const shards = [...shardSet];

    const gameTimePayload = await this.api.get('/api/game/time', {shard: this.defaultShard});
    const activeShards = [...new Set([this.defaultShard, ...roomRefs.map(ref => ref.shard)])];
    const shardTimes = {[this.defaultShard]: gameTimePayload.time};
    await Promise.all(
      activeShards
        .filter(shard => shard !== this.defaultShard)
        .map(async shard => {
          const payload = await this.api.get('/api/game/time', {shard}).catch(() => null);
          if (payload?.time !== undefined) shardTimes[shard] = payload.time;
        }),
    );

    const rooms = await Promise.all(roomRefs.map(ref => this.collectRoom(ref.name, ref.shard, account.id, shardTimes[ref.shard] ?? gameTimePayload.time)));

    return {
      account,
      shards,
      gameTime: gameTimePayload.time,
      shardTimes,
      defaultShard: this.defaultShard,
      rooms,
      collectedAt: new Date().toISOString(),
    };
  }

  async collectRoom(name, shard = this.defaultShard, userId, gameTime) {
    let resolvedUserId = userId;
    let resolvedGameTime = gameTime;
    if (!resolvedUserId || resolvedGameTime === undefined) {
      const [account, time] = await Promise.all([
        resolvedUserId ? null : this.api.get('/api/auth/me'),
        resolvedGameTime === undefined ? this.api.get('/api/game/time', {shard}) : null,
      ]);
      resolvedUserId ||= account?._id;
      resolvedGameTime ??= time?.time || 0;
    }

    const [objectPayload, statsPayload] = await Promise.all([
      this.api.get('/api/game/room-objects', {room: name, shard}),
      this.api.get('/api/game/room-overview', {room: name, interval: 8, shard}).catch(() => ({totals: {}})),
    ]);

    return {
      ...summarizeRoom(name, objectPayload.objects || [], resolvedUserId, resolvedGameTime, objectPayload.users || null),
      shard,
      officialStats: statsPayload.totals || {},
    };
  }

  async getRoomTerrain(roomName, shard = this.defaultShard) {
    if (!isValidRoomName(roomName)) {
      const error = new Error('Invalid room name');
      error.statusCode = 400;
      throw error;
    }
    if (!isValidShard(shard)) {
      const error = new Error(`Invalid shard: ${shard}`);
      error.statusCode = 400;
      throw error;
    }

    const cachedTerrain = this.store?.getRoomTerrain?.(shard, roomName);
    if (isValidTerrainString(cachedTerrain)) {
      return {shard, room: roomName, terrain: cachedTerrain, cached: true};
    }

    const key = `${shard}/${roomName}`;
    if (this.terrainInflight.has(key)) {
      const terrain = await this.terrainInflight.get(key);
      return {shard, room: roomName, terrain, cached: false};
    }

    const promise = (async () => {
      const payload = await this.api.get('/api/game/room-terrain', {room: roomName, shard, encoded: 1});
      const encoded = payload?.terrain?.[0]?.terrain;
      if (!isValidTerrainString(encoded)) {
        throw new Error(`Invalid room terrain response for ${shard}/${roomName}`);
      }
      this.store?.saveRoomTerrain?.(shard, roomName, encoded);
      return encoded;
    })();

    this.terrainInflight.set(key, promise);
    try {
      const terrain = await promise;
      return {shard, room: roomName, terrain, cached: false};
    } finally {
      if (this.terrainInflight.get(key) === promise) {
        this.terrainInflight.delete(key);
      }
    }
  }
}
