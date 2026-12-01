import {summarizeRoom} from './room-summary.js';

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
  constructor({api, defaultShard}) {
    this.api = api;
    this.defaultShard = defaultShard;
  }

  async collectOverview() {
    const [accountPayload, shardsPayload] = await Promise.all([
      this.api.get('/api/auth/me'),
      this.api.get('/api/game/shards/info'),
    ]);
    const account = sanitizeAccount(accountPayload);
    const roomPayload = await this.api.get('/api/user/rooms', {id: account.id});
    const shards = (shardsPayload.shards || []).map(shard => shard.name);
    const roomRefs = [];
    for (const [shard, roomNames] of Object.entries(roomPayload.shards || {})) {
      for (const name of roomNames || []) roomRefs.push({name, shard});
    }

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
      ...summarizeRoom(name, objectPayload.objects || [], resolvedUserId, resolvedGameTime),
      shard,
      officialStats: statsPayload.totals || {},
    };
  }
}
