import {getSupportedModes} from './calculator.js';

const PAGE_LIMIT = 20;
const MAX_OFFSET = 10_000;
const MAX_WATCH_PLAYERS = 10;

function pickLatestSeasonId(seasonsPayload) {
  const list = Array.isArray(seasonsPayload?.seasons) ? seasonsPayload.seasons : [];
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => {
    const da = a?.date ? Date.parse(a.date) : 0;
    const db = b?.date ? Date.parse(b.date) : 0;
    if (Number.isFinite(da) && Number.isFinite(db) && da !== db) return db - da;
    return String(b?._id || '').localeCompare(String(a?._id || ''));
  });
  return sorted[0]?._id || null;
}

function parseFindEntry(payload, seasonId) {
  if (!payload || typeof payload !== 'object') return null;
  if (payload.rank !== undefined && payload.user) {
    return payload;
  }
  if (Array.isArray(payload.list)) {
    const matched = seasonId
      ? payload.list.find(item => item?.season === seasonId)
      : payload.list[payload.list.length - 1];
    return matched || null;
  }
  return null;
}

export function parseWatchPlayersEnv(rawValue) {
  if (!rawValue) return [];
  const seen = new Set();
  const result = [];
  for (const part of String(rawValue).split(',')) {
    const name = part.trim();
    if (!name) continue;
    const lower = name.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    result.push(name);
    if (result.length >= MAX_WATCH_PLAYERS) break;
  }
  return result;
}

export class LeaderboardSampler {
  constructor({
    api,
    store,
    serverKind = 'season',
    defaultMe = 'zkl2333',
    resolveMe = null,
    watchPlayers = [],
    intervalMs = 600_000,
    refreshCooldownMs = 60_000,
    enabled = true,
    now = () => Date.now(),
    logger = console,
  }) {
    this.api = api;
    this.store = store;
    this.serverKind = serverKind === 'season' ? 'season' : 'main';
    this.defaultMe = defaultMe;
    this.resolveMe = resolveMe;
    this.watchPlayers = parseWatchPlayersEnv(Array.isArray(watchPlayers) ? watchPlayers.join(',') : watchPlayers);
    this.intervalMs = Math.max(10_000, Number(intervalMs) || 600_000);
    this.refreshCooldownMs = Math.max(0, Number(refreshCooldownMs) || 60_000);
    this.enabled = enabled;
    this.now = now;
    this.logger = logger;

    this.timer = null;
    this.inflight = null;
    this.lastManualRefreshMs = 0;
    this.lastAttemptAt = null;
    this.lastSuccessAt = null;
    this.lastError = null;
    this.lastSeason = null;
    this.lastGameTime = null;
    this.lastPlayerCounts = {};
  }

  getStatus() {
    const elapsed = this.lastManualRefreshMs ? Math.max(0, this.now() - this.lastManualRefreshMs) : Infinity;
    const cooldownRemainingMs = elapsed < this.refreshCooldownMs ? this.refreshCooldownMs - elapsed : 0;
    return {
      enabled: this.enabled,
      serverKind: this.serverKind,
      intervalMs: this.intervalMs,
      running: Boolean(this.inflight),
      lastAttemptAt: this.lastAttemptAt,
      lastSuccessAt: this.lastSuccessAt,
      lastError: this.lastError,
      lastSeason: this.lastSeason,
      lastGameTime: this.lastGameTime,
      lastPlayerCounts: {...this.lastPlayerCounts},
      cooldownRemainingMs,
    };
  }

  start() {
    if (!this.enabled || this.timer) return;
    void this.sample();
    this.timer = setInterval(() => {
      void this.sample();
    }, this.intervalMs);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async refreshWithCooldown() {
    const nowMs = this.now();
    if (this.lastManualRefreshMs && nowMs - this.lastManualRefreshMs < this.refreshCooldownMs) {
      return {
        throttled: true,
        retryAfterMs: this.refreshCooldownMs - (nowMs - this.lastManualRefreshMs),
        result: null,
      };
    }
    this.lastManualRefreshMs = nowMs;
    const result = await this.sample();
    return {
      throttled: false,
      retryAfterMs: 0,
      result,
    };
  }

  async sample() {
    if (this.inflight) return this.inflight;

    this.inflight = this.#runSample();
    try {
      return await this.inflight;
    } finally {
      this.inflight = null;
    }
  }

  async #runSample() {
    const nowIso = new Date(this.now()).toISOString();
    this.lastAttemptAt = nowIso;

    try {
      const apiOptions = this.serverKind === 'season' ? {shard: 'shardSeason'} : {};
      const seasonsPayload = await this.api.get('/api/leaderboard/seasons', {}, apiOptions);
      const seasonId = pickLatestSeasonId(seasonsPayload);
      if (!seasonId) {
        throw new Error('No active season returned from /api/leaderboard/seasons');
      }

      const modes = getSupportedModes(this.serverKind);
      const modeResults = {};

      if (this.serverKind === 'season') {
        modeResults.world = await this.#sampleSeasonWorld(seasonId, nowIso);
      } else {
        const meUsername = await this.#resolveMeUsername();
        for (const mode of modes) {
          modeResults[mode] = await this.#sampleMainMode(mode, seasonId, meUsername, nowIso);
        }
      }

      this.lastSuccessAt = nowIso;
      this.lastError = null;
      this.lastSeason = seasonId;
      return {season: seasonId, collectedAt: nowIso, modes: modeResults};
    } catch (error) {
      this.lastError = error?.message || String(error);
      this.logger.error?.(`Leaderboard sampling failed (${this.serverKind}): ${this.lastError}`);
      return null;
    }
  }

  async #resolveMeUsername() {
    if (typeof this.resolveMe === 'function') {
      try {
        const resolved = await this.resolveMe();
        if (resolved) return resolved;
      } catch {
        // fallback below
      }
    }
    return this.defaultMe || 'zkl2333';
  }

  async #sampleSeasonWorld(seasonId, collectedAt) {
    const timePayload = await this.api.get('/api/game/time', {shard: 'shardSeason'});
    const gameTime = Number(timePayload?.time);
    if (!Number.isFinite(gameTime) || gameTime <= 0) {
      throw new Error(`Invalid season gameTime: ${timePayload?.time}`);
    }

    if (this.store.hasGameTimeSnapshot('season', 'world', seasonId, gameTime)) {
      this.lastGameTime = Math.floor(gameTime);
      return {count: 0, gameTime: Math.floor(gameTime), skippedDuplicateTick: true};
    }

    const byUserId = new Map();
    let offset = 0;
    let totalCount = Infinity;

    while (offset < totalCount && offset < MAX_OFFSET) {
      const page = await this.api.get(
        '/api/leaderboard/list',
        {limit: PAGE_LIMIT, mode: 'world', offset, season: seasonId},
        {shard: 'shardSeason'},
      );
      if (Number.isFinite(Number(page?.count))) {
        totalCount = Number(page.count);
      }
      const list = Array.isArray(page?.list) ? page.list : [];
      const users = page?.users && typeof page.users === 'object' ? page.users : {};
      if (list.length === 0) break;

      for (const entry of list) {
        const userId = String(entry?.user || '').trim();
        if (!userId || byUserId.has(userId)) continue;
        const username = String(users[userId]?.username || userId);
        const rank = Number(entry?.rank);
        const score = Number(entry?.score);
        if (!Number.isFinite(rank) || !Number.isFinite(score)) continue;
        byUserId.set(userId, {
          userId,
          username,
          rank: Math.floor(rank) + 1,
          score,
        });
      }

      offset += list.length;
      if (list.length < PAGE_LIMIT) break;
    }

    const entries = [...byUserId.values()].sort((a, b) => a.rank - b.rank);
    const saved = this.store.saveSnapshot({
      serverKind: 'season',
      mode: 'world',
      season: seasonId,
      collectedAt,
      gameTime: Math.floor(gameTime),
      entries,
    });

    this.lastGameTime = Math.floor(gameTime);
    this.lastPlayerCounts.world = entries.length;

    return {
      count: entries.length,
      gameTime: Math.floor(gameTime),
      skippedDuplicateTick: saved.skippedDuplicateTick,
    };
  }

  async #sampleMainMode(mode, seasonId, meUsername, collectedAt) {
    const byUserId = new Map();
    const seenUsernames = new Set();

    const mergeListPage = page => {
      const list = Array.isArray(page?.list) ? page.list : [];
      const users = page?.users && typeof page.users === 'object' ? page.users : {};
      for (const entry of list) {
        const userId = String(entry?.user || '').trim();
        if (!userId) continue;
        const username = String(users[userId]?.username || byUserId.get(userId)?.username || userId);
        const rank = Number(entry?.rank);
        const score = Number(entry?.score);
        if (!Number.isFinite(rank) || !Number.isFinite(score)) continue;
        byUserId.set(userId, {
          userId,
          username,
          rank: Math.floor(rank) + 1,
          score,
        });
        seenUsernames.add(username.toLowerCase());
      }
    };

    const topPage = await this.api.get('/api/leaderboard/list', {
      limit: PAGE_LIMIT,
      mode,
      offset: 0,
      season: seasonId,
    });
    mergeListPage(topPage);

    const findPlayer = async username => {
      if (!username) return null;
      try {
        const res = await this.api.get('/api/leaderboard/find', {
          mode,
          username,
          season: seasonId,
        });
        return parseFindEntry(res, seasonId);
      } catch {
        return null;
      }
    };

    if (meUsername) {
      const meEntry = await findPlayer(meUsername);
      if (meEntry && Number.isFinite(Number(meEntry.rank))) {
        const rawRank = Math.floor(Number(meEntry.rank));
        if (rawRank >= PAGE_LIMIT) {
          const neighborOffset = Math.max(0, rawRank - 10);
          const neighborPage = await this.api.get('/api/leaderboard/list', {
            limit: PAGE_LIMIT,
            mode,
            offset: neighborOffset,
            season: seasonId,
          });
          mergeListPage(neighborPage);
        }
        const meUserId = String(meEntry.user || '').trim();
        if (meUserId && !byUserId.has(meUserId)) {
          byUserId.set(meUserId, {
            userId: meUserId,
            username: meUsername,
            rank: rawRank + 1,
            score: Number(meEntry.score) || 0,
          });
          seenUsernames.add(meUsername.toLowerCase());
        }
      }
    }

    for (const watchName of this.watchPlayers) {
      if (seenUsernames.has(watchName.toLowerCase())) continue;
      const found = await findPlayer(watchName);
      if (!found || !found.user || !Number.isFinite(Number(found.rank))) continue;
      const uid = String(found.user).trim();
      if (!byUserId.has(uid)) {
        byUserId.set(uid, {
          userId: uid,
          username: watchName,
          rank: Math.floor(Number(found.rank)) + 1,
          score: Number(found.score) || 0,
        });
        seenUsernames.add(watchName.toLowerCase());
      }
    }

    const entries = [...byUserId.values()].sort((a, b) => a.rank - b.rank);
    this.store.saveSnapshot({
      serverKind: 'main',
      mode,
      season: seasonId,
      collectedAt,
      gameTime: null,
      entries,
      skipDuplicateTick: false,
    });

    this.lastPlayerCounts[mode] = entries.length;
    return {count: entries.length};
  }
}
