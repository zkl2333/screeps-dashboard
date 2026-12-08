import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

function normalizeIso(value, fallback = new Date().toISOString()) {
  if (!value) return fallback;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString();
}

export class LeaderboardStore {
  constructor(pathOrOptions = ':memory:') {
    const options = typeof pathOrOptions === 'string' ? {path: pathOrOptions} : (pathOrOptions || {});
    this.path = options.path || ':memory:';
    if (options.db) {
      this.db = options.db;
      this.ownsDb = false;
    } else {
      if (this.path !== ':memory:') mkdirSync(dirname(this.path), {recursive: true});
      this.db = new DatabaseSync(this.path);
      this.ownsDb = true;
      this.db.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA busy_timeout = 5000;
        PRAGMA synchronous = NORMAL;
      `);
    }

    this.#ensureSchema();
    this.#prepareStatements();
  }

  #ensureSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
        server_kind TEXT NOT NULL,
        mode TEXT NOT NULL,
        season TEXT NOT NULL,
        collected_at TEXT NOT NULL,
        game_time INTEGER,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        rank INTEGER NOT NULL,
        score REAL NOT NULL,
        PRIMARY KEY (server_kind, mode, season, collected_at, user_id)
      );
      CREATE INDEX IF NOT EXISTS idx_leaderboard_collected
        ON leaderboard_snapshots (server_kind, mode, season, collected_at);
      CREATE INDEX IF NOT EXISTS idx_leaderboard_user_collected
        ON leaderboard_snapshots (server_kind, mode, season, user_id, collected_at);
    `);
  }

  #prepareStatements() {
    this.stmtHasGameTime = this.db.prepare(`
      SELECT 1 AS found
      FROM leaderboard_snapshots
      WHERE server_kind = ? AND mode = ? AND season = ? AND game_time = ?
      LIMIT 1
    `);

    this.stmtInsert = this.db.prepare(`
      INSERT OR REPLACE INTO leaderboard_snapshots (
        server_kind, mode, season, collected_at, game_time, user_id, username, rank, score
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    this.stmtListSeasons = this.db.prepare(`
      SELECT
        season,
        COUNT(DISTINCT collected_at) AS sampleCount,
        MAX(collected_at) AS latestCollectedAt,
        MAX(game_time) AS latestGameTime
      FROM leaderboard_snapshots
      WHERE server_kind = ? AND mode = ?
      GROUP BY season
      ORDER BY latestCollectedAt DESC, season DESC
    `);

    this.stmtLatestMeta = this.db.prepare(`
      SELECT
        MAX(collected_at) AS latestCollectedAt,
        COUNT(DISTINCT collected_at) AS sampleCount
      FROM leaderboard_snapshots
      WHERE server_kind = ? AND mode = ? AND season = ?
    `);
  }

  hasGameTimeSnapshot(serverKind, mode, season, gameTime) {
    if (gameTime === null || gameTime === undefined) return false;
    const tick = Number(gameTime);
    if (!Number.isFinite(tick) || tick <= 0) return false;
    const row = this.stmtHasGameTime.get(serverKind, mode, season, Math.floor(tick));
    return Boolean(row?.found);
  }

  saveSnapshot({
    serverKind = 'season',
    mode = 'world',
    season,
    collectedAt = new Date().toISOString(),
    gameTime = null,
    entries = [],
    skipDuplicateTick = true,
  }) {
    if (!season || typeof season !== 'string') throw new Error('season is required');
    const iso = normalizeIso(collectedAt);
    const normalizedTick = gameTime === null || gameTime === undefined || !Number.isFinite(Number(gameTime))
      ? null
      : Math.floor(Number(gameTime));

    if (
      skipDuplicateTick
      && serverKind === 'season'
      && normalizedTick !== null
      && normalizedTick > 0
      && this.hasGameTimeSnapshot(serverKind, mode, season, normalizedTick)
    ) {
      return {saved: 0, skippedDuplicateTick: true, collectedAt: iso, gameTime: normalizedTick};
    }

    let saved = 0;
    this.db.exec('BEGIN');
    try {
      for (const entry of entries || []) {
        const userId = String(entry?.userId || '').trim();
        const username = String(entry?.username || userId || '').trim();
        const rank = Number(entry?.rank);
        const score = Number(entry?.score);
        if (!userId || !Number.isFinite(rank) || !Number.isFinite(score)) continue;
        this.stmtInsert.run(
          serverKind,
          mode,
          season,
          iso,
          normalizedTick,
          userId,
          username,
          Math.floor(rank),
          score,
        );
        saved++;
      }
      this.db.exec('COMMIT');
    } catch (error) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw error;
    }

    return {saved, skippedDuplicateTick: false, collectedAt: iso, gameTime: normalizedTick};
  }

  listSeasons(serverKind, mode = 'world') {
    return this.stmtListSeasons.all(serverKind, mode).map(row => ({
      season: row.season,
      sampleCount: Number(row.sampleCount || 0),
      latestCollectedAt: row.latestCollectedAt || null,
      latestGameTime: row.latestGameTime ?? null,
    }));
  }

  getLatestSeason(serverKind, mode = 'world') {
    const seasons = this.listSeasons(serverKind, mode);
    return seasons[0]?.season || null;
  }

  getLatestMeta(serverKind, mode, season) {
    if (!season) return {latestCollectedAt: null, sampleCount: 0};
    const row = this.stmtLatestMeta.get(serverKind, mode, season);
    return {
      latestCollectedAt: row?.latestCollectedAt || null,
      sampleCount: Number(row?.sampleCount || 0),
    };
  }

  getSnapshotRows({serverKind, mode = 'world', season, sinceIso = null} = {}) {
    if (!season) return [];
    const conditions = ['server_kind = ?', 'mode = ?', 'season = ?'];
    const params = [serverKind, mode, season];
    if (sinceIso) {
      conditions.push('collected_at >= ?');
      params.push(normalizeIso(sinceIso));
    }
    return this.db.prepare(`
      SELECT
        server_kind AS serverKind,
        mode,
        season,
        collected_at AS collectedAt,
        game_time AS gameTime,
        user_id AS userId,
        username,
        rank,
        score
      FROM leaderboard_snapshots
      WHERE ${conditions.join(' AND ')}
      ORDER BY collected_at ASC, rank ASC
    `).all(...params).map(row => ({...row}));
  }

  close() {
    if (this.ownsDb) this.db.close();
  }
}
