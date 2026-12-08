export const PLAYER_PALETTE = Object.freeze([
  '#14b8a6', // teal
  '#3b82f6', // blue
  '#f87171', // coral red
  '#8b5cf6', // violet
  '#22c55e', // emerald
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#f97316', // orange
  '#a855f7', // purple
  '#84cc16', // lime
]);

export const ME_PLAYER_COLOR = '#f59e0b'; // amber gold

export const RACE_TIME_WINDOWS = Object.freeze([
  {id: '6h', label: '6 小时'},
  {id: '24h', label: '24 小时'},
  {id: '72h', label: '72 小时'},
  {id: '7d', label: '7 天'},
  {id: 'all', label: '全季'},
]);

export const RACE_UNIT_OPTIONS = Object.freeze({
  season: [
    {id: 'per_tick', label: '实时速率 (/tick)'},
    {id: 'per_hour', label: '小时速率 (/h)'},
    {id: 'score', label: '总量'},
  ],
  main: [
    {id: 'per_hour', label: '小时速率 (/h)'},
    {id: 'per_day', label: '日均速率 (/d)'},
    {id: 'score', label: '总量'},
  ],
});

export function resolveServerKind(config) {
  if (!config) return 'main';
  if (config.serverName === 'season' || config.defaultShard === 'shardSeason') return 'season';
  const url = String(config.serverUrl || '');
  if (/\/season(?:\/|$)/.test(url)) return 'season';
  return 'main';
}

export function getServerBadgeMeta(serverKind) {
  return serverKind === 'season'
    ? {label: '赛季服', color: 'amber', short: 'SEASON'}
    : {label: '正式服', color: 'sky', short: 'MAIN'};
}

export function getLeaderboardStorageKey(serverKind = 'season', mode = 'world') {
  return `screeps-dashboard:leaderboard-players:${serverKind}:${mode}`;
}

export function assignPlayerColors(playerNames = [], meUsername = null) {
  const colors = new Map();
  let paletteIdx = 0;
  const meLower = meUsername ? meUsername.toLowerCase() : null;

  for (const name of playerNames) {
    if (meLower && name.toLowerCase() === meLower) {
      colors.set(name, ME_PLAYER_COLOR);
    } else {
      colors.set(name, PLAYER_PALETTE[paletteIdx % PLAYER_PALETTE.length]);
      paletteIdx++;
    }
  }
  return colors;
}

export function mergeSelectedPlayers({savedList, defaultPlayers = [], allPlayers = []}) {
  const availableNames = new Set(allPlayers.map(p => p.username));
  if (Array.isArray(savedList) && savedList.length > 0) {
    const valid = [];
    const seen = new Set();
    for (const name of savedList) {
      if (typeof name === 'string' && availableNames.has(name) && !seen.has(name)) {
        seen.add(name);
        valid.push(name);
      }
    }
    if (valid.length > 0) return valid;
  }
  return [...defaultPlayers];
}

export function formatRaceScore(score) {
  const n = Number(score);
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

export function formatDeltaScore(delta) {
  if (delta === null || delta === undefined) return '';
  const n = Number(delta);
  if (!Number.isFinite(n)) return '';
  if (Math.abs(n) < 0.5) return '±0';
  const sign = n > 0 ? '+' : '-';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}k`;
  return `${sign}${Math.round(abs)}`;
}

export function formatCompactDecimal(value, maxDecimals = 4) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return String(Number(n.toFixed(maxDecimals)));
}

export function formatRaceValue(value, unit = 'per_tick', {withSign = true} = {}) {
  if (value === null || value === undefined) return '待下帧';
  const n = Number(value);
  if (!Number.isFinite(n)) return '待下帧';

  if (unit === 'score') {
    return formatRaceScore(n);
  }

  const sign = withSign ? (n >= 0 ? '+' : '-') : (n < 0 ? '-' : '');
  const abs = Math.abs(n);

  if (unit === 'per_tick') {
    if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M/t`;
    if (abs >= 10_000) return `${sign}${(abs / 1_000).toFixed(2)}k/t`;
    return `${sign}${formatCompactDecimal(abs, abs >= 1000 ? 2 : 4)}/t`;
  }

  const suffix = unit === 'per_day' ? '/d' : '/h';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M${suffix}`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(2)}k${suffix}`;
  return `${sign}${formatCompactDecimal(abs, 2)}${suffix}`;
}

export function formatChartAxisValue(value, unit = 'per_tick') {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  if (unit === 'score' || Math.abs(n) >= 1000) {
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 1_000_000) return `${sign}${Number((abs / 1_000_000).toFixed(2))}M`;
    if (abs >= 1_000) return `${sign}${Number((abs / 1_000).toFixed(1))}k`;
  }
  return String(Number(n.toFixed(2)));
}

export function formatChartTimeLabel(iso, windowId = '24h') {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = n => String(n).padStart(2, '0');
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  if (windowId === '6h') {
    return `${hh}:${mm}`;
  }
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${hh}:${mm}`;
}

export function buildChartRows(series = [], {unit = 'per_tick', windowId = '24h'} = {}) {
  const field = unit === 'score'
    ? 'scores'
    : unit === 'per_tick'
      ? 'ratePerTick'
      : unit === 'per_day'
        ? 'ratePerDay'
        : 'ratePerHour';

  return (series || []).map(pt => ({
    collectedAt: pt.collectedAt,
    gameTime: pt.gameTime ?? null,
    label: formatChartTimeLabel(pt.collectedAt, windowId),
    values: pt[field] || {},
  }));
}

export function getPlayerLatestValue(player, unit = 'per_tick') {
  if (!player) return null;
  if (unit === 'score') return player.score ?? null;
  if (unit === 'per_tick') return player.latestRatePerTick ?? null;
  if (unit === 'per_day') return player.latestRatePerDay ?? null;
  return player.latestRatePerHour ?? null;
}

export function getPlayerAvgValue(player, horizon, unit = 'per_tick') {
  if (!player) return null;
  const effectiveUnit = unit === 'score' ? (player.avgRates?.per_tick?.h1 !== undefined && player.latestRatePerTick !== null ? 'per_tick' : 'per_hour') : unit;
  return player.avgRates?.[effectiveUnit]?.[horizon] ?? null;
}

export function sortLeaderboardPlayers(players = [], {sortKey = 'rank', sortDir = 'asc', unit = 'per_tick'} = {}) {
  const mult = sortDir === 'desc' ? -1 : 1;
  const getVal = player => {
    switch (sortKey) {
      case 'rank': return player.rank;
      case 'username': return player.username.toLowerCase();
      case 'score': return player.score;
      case 'latestRate': return getPlayerLatestValue(player, unit === 'score' ? 'per_hour' : unit);
      case 'avg1h': return getPlayerAvgValue(player, 'h1', unit);
      case 'avg6h': return getPlayerAvgValue(player, 'h6', unit);
      case 'avg24h': return getPlayerAvgValue(player, 'h24', unit);
      case 'gain24h': return player.gain24h;
      default: return player.rank;
    }
  };

  return [...players].sort((a, b) => {
    const va = getVal(a);
    const vb = getVal(b);
    if (va === null || va === undefined) return vb === null || vb === undefined ? a.rank - b.rank : 1;
    if (vb === null || vb === undefined) return -1;
    if (typeof va === 'string' && typeof vb === 'string') {
      return va.localeCompare(vb) * mult || a.rank - b.rank;
    }
    const diff = (Number(va) - Number(vb)) * mult;
    return diff !== 0 ? diff : a.rank - b.rank;
  });
}
