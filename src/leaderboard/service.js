import {
  buildLeaderboardRacePayload,
  getSupportedModes,
  SUPPORTED_WINDOWS,
} from './calculator.js';

const VALID_SEASON_RE = /^[a-zA-Z0-9_-]{1,32}$/;
const WINDOW_LOAD_MS = {
  '6h': 24 * 3_600_000,
  '24h': 48 * 3_600_000,
  '72h': 96 * 3_600_000,
  '7d': 8 * 24 * 3_600_000,
  all: null,
};

export class LeaderboardService {
  constructor({
    store,
    sampler = null,
    serverKind = 'season',
    api = null,
    getDefaultMe = null,
    fallbackMe = 'zkl2333',
  }) {
    this.store = store;
    this.sampler = sampler;
    this.serverKind = serverKind === 'season' ? 'season' : 'main';
    this.api = api;
    this.getDefaultMe = getDefaultMe;
    this.fallbackMe = fallbackMe;
    this.cachedAccountUsername = null;
  }

  async #resolveMe(requestedMe) {
    if (requestedMe && typeof requestedMe === 'string' && requestedMe.trim()) {
      return requestedMe.trim();
    }
    const fromOverview = this.getDefaultMe?.();
    if (fromOverview) return fromOverview;
    if (this.cachedAccountUsername) return this.cachedAccountUsername;
    if (this.api) {
      try {
        const account = await this.api.get('/api/auth/me');
        if (account?.username) {
          this.cachedAccountUsername = account.username;
          return account.username;
        }
      } catch {
        // ignore fallback
      }
    }
    return this.fallbackMe;
  }

  async getRace({
    mode = 'world',
    season = null,
    window = '24h',
    me = null,
    refresh = false,
  } = {}) {
    const allowedModes = getSupportedModes(this.serverKind);
    if (!allowedModes.includes(mode)) {
      const error = new Error(`Unsupported leaderboard mode "${mode}" for ${this.serverKind} server (allowed: ${allowedModes.join(', ')})`);
      error.statusCode = 400;
      throw error;
    }

    if (!SUPPORTED_WINDOWS.includes(window)) {
      const error = new Error(`Invalid window "${window}" (supported: ${SUPPORTED_WINDOWS.join(', ')})`);
      error.statusCode = 400;
      throw error;
    }

    if (season !== null && season !== undefined && season !== '' && !VALID_SEASON_RE.test(season)) {
      const error = new Error(`Invalid season "${season}"`);
      error.statusCode = 400;
      throw error;
    }

    let refreshThrottled = false;
    if (refresh && this.sampler) {
      const res = await this.sampler.refreshWithCooldown();
      refreshThrottled = Boolean(res?.throttled);
    }

    let seasons = this.store.listSeasons(this.serverKind, mode);
    if (seasons.length === 0 && this.sampler?.enabled && !refresh) {
      await this.sampler.sample();
      seasons = this.store.listSeasons(this.serverKind, mode);
    }

    const activeSeason = (season && season.trim()) || seasons[0]?.season || null;
    const latestMeta = activeSeason ? this.store.getLatestMeta(this.serverKind, mode, activeSeason) : {latestCollectedAt: null};

    let sinceIso = null;
    const loadSpanMs = WINDOW_LOAD_MS[window] ?? null;
    if (loadSpanMs !== null && latestMeta.latestCollectedAt) {
      const latestMs = Date.parse(latestMeta.latestCollectedAt);
      if (Number.isFinite(latestMs)) {
        sinceIso = new Date(latestMs - loadSpanMs).toISOString();
      }
    }

    const rows = activeSeason
      ? this.store.getSnapshotRows({
          serverKind: this.serverKind,
          mode,
          season: activeSeason,
          sinceIso,
        })
      : [];

    const resolvedMe = await this.#resolveMe(me);
    return buildLeaderboardRacePayload(rows, {
      serverKind: this.serverKind,
      mode,
      season: activeSeason,
      window,
      me: resolvedMe,
      seasons,
      samplerStatus: this.sampler?.getStatus?.() || null,
      refreshThrottled,
    });
  }
}
