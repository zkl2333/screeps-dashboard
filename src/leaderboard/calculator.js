export const SUPPORTED_WINDOWS = Object.freeze(['6h', '24h', '72h', '7d', 'all']);

const WINDOW_MS = Object.freeze({
  '6h': 6 * 3_600_000,
  '24h': 24 * 3_600_000,
  '72h': 72 * 3_600_000,
  '7d': 7 * 24 * 3_600_000,
  all: null,
});

const HOUR_MS = 3_600_000;
const AVG_HORIZONS = Object.freeze([
  ['h1', HOUR_MS],
  ['h6', 6 * HOUR_MS],
  ['h24', 24 * HOUR_MS],
]);

export function getSupportedModes(serverKind) {
  return serverKind === 'season' ? ['world'] : ['world', 'power'];
}

export function getDefaultUnit(serverKind) {
  return serverKind === 'season' ? 'per_tick' : 'per_hour';
}

export function getSupportedUnits(serverKind) {
  return serverKind === 'season'
    ? ['per_tick', 'per_hour', 'score']
    : ['per_hour', 'per_day', 'score'];
}

function finiteOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Pure rate computation for a single player's chronological points.
 * - `ratePerTick` is only computed when both points have positive increasing `gameTime`.
 * - `ratePerHour` / `ratePerDay` are computed when timestamps strictly increase.
 * - First valid point always has `null` rates; duplicate/backwards ticks/timestamps never produce NaN/Infinity.
 */
export function computePlayerRateSeries(points = []) {
  const sorted = [...points]
    .map(pt => ({
      collectedAt: String(pt.collectedAt || ''),
      tMs: Date.parse(pt.collectedAt),
      gameTime: pt.gameTime === null || pt.gameTime === undefined ? null : Number(pt.gameTime),
      score: Number(pt.score),
    }))
    .filter(pt => Number.isFinite(pt.tMs) && Number.isFinite(pt.score))
    .sort((a, b) => a.tMs - b.tMs);

  let prevTimePoint = null;
  let prevTickPoint = null;
  const output = [];

  for (const pt of sorted) {
    let ratePerHour = null;
    let ratePerDay = null;
    let ratePerTick = null;

    if (prevTimePoint && pt.tMs > prevTimePoint.tMs) {
      const hours = (pt.tMs - prevTimePoint.tMs) / HOUR_MS;
      if (hours > 0) {
        ratePerHour = finiteOrNull((pt.score - prevTimePoint.score) / hours);
        ratePerDay = ratePerHour !== null ? finiteOrNull(ratePerHour * 24) : null;
      }
      prevTimePoint = pt;
    } else if (!prevTimePoint) {
      prevTimePoint = pt;
    }

    const hasValidTick = pt.gameTime !== null && Number.isFinite(pt.gameTime) && pt.gameTime > 0;
    if (hasValidTick) {
      if (prevTickPoint && pt.gameTime > prevTickPoint.gameTime) {
        const dt = pt.gameTime - prevTickPoint.gameTime;
        ratePerTick = finiteOrNull((pt.score - prevTickPoint.score) / dt);
        prevTickPoint = pt;
      } else if (!prevTickPoint) {
        prevTickPoint = pt;
      }
    }

    output.push({
      collectedAt: pt.collectedAt,
      tMs: pt.tMs,
      gameTime: hasValidTick ? pt.gameTime : null,
      score: pt.score,
      ratePerTick,
      ratePerHour,
      ratePerDay,
    });
  }

  return output;
}

function computeWindowStats(playerPoints, latestMs, horizonMs) {
  const cutoff = latestMs - horizonMs;
  const inWindow = playerPoints.filter(pt => pt.tMs >= cutoff && pt.tMs <= latestMs);
  if (inWindow.length < 2) {
    return {perTick: null, perHour: null, perDay: null, gain: null};
  }
  const first = inWindow[0];
  const last = inWindow[inWindow.length - 1];
  const gain = finiteOrNull(last.score - first.score);

  let perHour = null;
  let perDay = null;
  if (last.tMs > first.tMs) {
    const hours = (last.tMs - first.tMs) / HOUR_MS;
    if (hours > 0) {
      perHour = finiteOrNull((last.score - first.score) / hours);
      perDay = perHour !== null ? finiteOrNull(perHour * 24) : null;
    }
  }

  let perTick = null;
  const tickPoints = inWindow.filter(pt => pt.gameTime !== null && pt.gameTime > 0);
  if (tickPoints.length >= 2) {
    const firstTick = tickPoints[0];
    const lastTick = tickPoints[tickPoints.length - 1];
    if (lastTick.gameTime > firstTick.gameTime) {
      perTick = finiteOrNull((lastTick.score - firstTick.score) / (lastTick.gameTime - firstTick.gameTime));
    }
  }

  return {perTick, perHour, perDay, gain};
}

function findPlayerByUsername(players, targetUsername) {
  if (!targetUsername) return null;
  const exact = players.find(p => p.username === targetUsername);
  if (exact) return exact;
  const lower = targetUsername.toLowerCase();
  return players.find(p => p.username.toLowerCase() === lower) || null;
}

export function buildLeaderboardRacePayload(
  rows = [],
  {
    serverKind = 'season',
    mode = 'world',
    season = null,
    window = '24h',
    me = 'zkl2333',
    seasons = [],
    samplerStatus = null,
    refreshThrottled = false,
  } = {},
) {
  const availableModes = getSupportedModes(serverKind);
  const defaultUnit = getDefaultUnit(serverKind);
  const supportedUnits = getSupportedUnits(serverKind);

  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      ok: true,
      serverKind,
      availableModes,
      mode,
      defaultUnit,
      supportedUnits,
      seasons,
      season,
      window,
      refreshThrottled,
      latest: {
        collectedAt: null,
        gameTime: null,
        totalPlayers: 0,
        sampleCount: 0,
        sampler: samplerStatus,
      },
      me,
      defaultPlayers: [],
      allPlayers: [],
      series: [],
    };
  }

  // Group rows into chronological frames keyed by collectedAt
  const frameMap = new Map();
  const pointsByUser = new Map();

  for (const row of rows) {
    const collectedAt = String(row.collectedAt || '');
    const tMs = Date.parse(collectedAt);
    const score = Number(row.score);
    const rank = Number(row.rank);
    const userId = String(row.userId || '');
    const username = String(row.username || userId);
    if (!collectedAt || !Number.isFinite(tMs) || !Number.isFinite(score) || !Number.isFinite(rank) || !userId) {
      continue;
    }
    const gameTime = row.gameTime === null || row.gameTime === undefined || !Number.isFinite(Number(row.gameTime))
      ? null
      : Math.floor(Number(row.gameTime));

    if (!frameMap.has(collectedAt)) {
      frameMap.set(collectedAt, {collectedAt, tMs, gameTime, entries: new Map()});
    }
    const frame = frameMap.get(collectedAt);
    if (gameTime !== null && (frame.gameTime === null || gameTime > frame.gameTime)) {
      frame.gameTime = gameTime;
    }
    frame.entries.set(userId, {userId, username, rank, score});

    if (!pointsByUser.has(userId)) {
      pointsByUser.set(userId, []);
    }
    pointsByUser.get(userId).push({collectedAt, gameTime, score});
  }

  const frames = [...frameMap.values()].sort((a, b) => a.tMs - b.tMs);
  if (frames.length === 0) {
    return buildLeaderboardRacePayload([], {
      serverKind,
      mode,
      season,
      window,
      me,
      seasons,
      samplerStatus,
      refreshThrottled,
    });
  }

  const latestFrame = frames[frames.length - 1];
  const latestEntries = [...latestFrame.entries.values()].sort((a, b) => a.rank - b.rank);

  // Compute per-player rate series across all loaded frames, keyed by collectedAt
  const rateByUserAtTime = new Map();
  const seriesByUser = new Map();
  for (const [userId, pts] of pointsByUser.entries()) {
    const computed = computePlayerRateSeries(pts);
    seriesByUser.set(userId, computed);
    const byTime = new Map();
    for (const pt of computed) {
      byTime.set(pt.collectedAt, pt);
    }
    rateByUserAtTime.set(userId, byTime);
  }

  // Canonical latest username per userId
  const usernameByUserId = new Map();
  for (const frame of frames) {
    for (const entry of frame.entries.values()) {
      usernameByUserId.set(entry.userId, entry.username);
    }
  }

  const meEntry = findPlayerByUsername(latestEntries, me);
  const meScore = meEntry ? meEntry.score : null;

  const allPlayers = latestEntries.map(entry => {
    const playerSeries = seriesByUser.get(entry.userId) || [];
    const lastPt = playerSeries[playerSeries.length - 1] || null;
    const h1Stats = computeWindowStats(playerSeries, latestFrame.tMs, AVG_HORIZONS[0][1]);
    const h6Stats = computeWindowStats(playerSeries, latestFrame.tMs, AVG_HORIZONS[1][1]);
    const h24Stats = computeWindowStats(playerSeries, latestFrame.tMs, AVG_HORIZONS[2][1]);

    const avgRates = {
      per_tick: {h1: h1Stats.perTick, h6: h6Stats.perTick, h24: h24Stats.perTick},
      per_hour: {h1: h1Stats.perHour, h6: h6Stats.perHour, h24: h24Stats.perHour},
      per_day: {h1: h1Stats.perDay, h6: h6Stats.perDay, h24: h24Stats.perDay},
    };
    const activeAvg = avgRates[defaultUnit] || avgRates.per_hour;

    return {
      userId: entry.userId,
      username: entry.username,
      rank: entry.rank,
      score: entry.score,
      latestRatePerTick: lastPt?.ratePerTick ?? null,
      latestRatePerHour: lastPt?.ratePerHour ?? null,
      latestRatePerDay: lastPt?.ratePerDay ?? null,
      avg1h: activeAvg.h1,
      avg6h: activeAvg.h6,
      avg24h: activeAvg.h24,
      avgRates,
      gain24h: h24Stats.gain,
      deltaFromMe: meScore !== null ? finiteOrNull(entry.score - meScore) : null,
      isMe: Boolean(meEntry && meEntry.userId === entry.userId),
    };
  });

  // defaultPlayers: Top 5 + me + TheLastPiece (if present), deduped & sorted by rank asc
  const selected = new Map();
  for (const player of allPlayers.slice(0, 5)) {
    selected.set(player.userId, player);
  }
  const meSummary = findPlayerByUsername(allPlayers, me);
  if (meSummary) selected.set(meSummary.userId, meSummary);
  const lastPieceSummary = findPlayerByUsername(allPlayers, 'TheLastPiece');
  if (lastPieceSummary) selected.set(lastPieceSummary.userId, lastPieceSummary);

  const defaultPlayers = [...selected.values()]
    .sort((a, b) => a.rank - b.rank)
    .map(p => p.username);

  // Slice frames to requested window anchored at latestFrame.tMs
  const windowMs = WINDOW_MS[window] ?? null;
  const visibleFrames = windowMs === null
    ? frames
    : frames.filter(frame => frame.tMs >= latestFrame.tMs - windowMs);

  const series = visibleFrames.map(frame => {
    const ratePerTick = {};
    const ratePerHour = {};
    const ratePerDay = {};
    const scores = {};

    for (const entry of frame.entries.values()) {
      const canonicalName = usernameByUserId.get(entry.userId) || entry.username;
      scores[canonicalName] = entry.score;
      const computedPt = rateByUserAtTime.get(entry.userId)?.get(frame.collectedAt);
      if (computedPt) {
        ratePerTick[canonicalName] = computedPt.ratePerTick;
        ratePerHour[canonicalName] = computedPt.ratePerHour;
        ratePerDay[canonicalName] = computedPt.ratePerDay;
      }
    }

    return {
      collectedAt: frame.collectedAt,
      gameTime: frame.gameTime,
      ratePerTick,
      ratePerHour,
      ratePerDay,
      scores,
    };
  });

  return {
    ok: true,
    serverKind,
    availableModes,
    mode,
    defaultUnit,
    supportedUnits,
    seasons,
    season,
    window,
    refreshThrottled,
    latest: {
      collectedAt: latestFrame.collectedAt,
      gameTime: latestFrame.gameTime,
      totalPlayers: latestEntries.length,
      sampleCount: frames.length,
      sampler: samplerStatus,
    },
    me: meSummary?.username || me,
    defaultPlayers,
    allPlayers,
    series,
  };
}
