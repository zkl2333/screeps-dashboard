export const OFFICIAL_EMPIRE_SHARDS = ['shard2', 'shard3', 'shardX', 'shard0', 'shard1'];
export const SEASON_EMPIRE_SHARDS = ['shardSeason'];
export const EMPIRE_SHARDS = ['shard2', 'shard3', 'shardX', 'shardSeason', 'shard0', 'shard1'];

export const ROLE_META = Object.freeze({
  owned: {label: '己方主房', fill: '#163f2a', tint: 'rgba(16, 185, 129, 0.24)', stroke: '#34d399', text: '#a7f3d0'},
  'remote-active': {label: '活跃外矿', fill: '#123348', tint: 'rgba(56, 189, 248, 0.22)', stroke: '#38bdf8', text: '#bae6fd'},
  'remote-draining': {label: '收缩外矿', fill: '#403412', tint: 'rgba(250, 204, 21, 0.24)', stroke: '#facc15', text: '#fef08a'},
  'remote-retired': {label: '退避外矿', fill: '#3a2415', tint: 'rgba(217, 119, 6, 0.24)', stroke: '#f59e0b', text: '#fed7aa'},
  ally: {label: '盟友主房', fill: '#133d3b', tint: 'rgba(45, 212, 191, 0.22)', stroke: '#2dd4bf', text: '#99f6e4'},
  hostile: {label: '敌占房间', fill: '#471c22', tint: 'rgba(244, 63, 94, 0.30)', stroke: '#fb7185', text: '#fecdd3'},
  'reserved-other': {label: '他人预订', fill: '#38202d', tint: 'rgba(244, 114, 182, 0.24)', stroke: '#f472b6', text: '#fbcfe8'},
  sk: {label: '守卫巢穴', fill: '#272033', tint: 'rgba(139, 92, 246, 0.22)', stroke: '#8b5cf6', text: '#ddd6fe'},
  highway: {label: '过道房间', fill: '#171b22', tint: 'rgba(30, 41, 59, 0.22)', stroke: '#334155', text: '#94a3b8'},
  neutral: {label: '中立房间', fill: '#1c212b', tint: 'rgba(30, 35, 44, 0.20)', stroke: '#475569', text: '#cbd5e1'},
});

export const KIND_LABELS = Object.freeze({
  normal: '普通房',
  highway: '过道房',
  sk: '守卫巢穴房',
  center: '中心房',
});

export const STATUS_LABELS = Object.freeze({
  normal: '正常',
  closed: '已关闭',
  novice: '新手区',
  respawn: '重生区',
  unknown: '未知',
});

export function formatWorldX(wx) {
  return wx < 0 ? `W${-wx - 1}` : `E${wx}`;
}

export function formatWorldY(wy) {
  return wy < 0 ? `N${-wy - 1}` : `S${wy}`;
}

export function mergeEmpireShards(snapshotShards = [], overviewShards = [], options = {}) {
  const serverKind = options?.serverKind || null;
  if (serverKind === 'season') {
    const seasonList = [...(snapshotShards || []), ...(overviewShards || [])]
      .filter(s => typeof s === 'string' && s === 'shardSeason');
    return seasonList.length > 0 ? ['shardSeason'] : [...SEASON_EMPIRE_SHARDS];
  }

  const baseShards = serverKind === 'main' ? OFFICIAL_EMPIRE_SHARDS : EMPIRE_SHARDS;
  const seen = new Set();
  const list = [];
  for (const s of [...baseShards, ...(snapshotShards || []), ...(overviewShards || [])]) {
    if (typeof s !== 'string' || !s) continue;
    if (serverKind === 'main' && s === 'shardSeason') continue;
    if (!seen.has(s)) {
      seen.add(s);
      list.push(s);
    }
  }
  return list;
}

export function resolveInitialEmpireShard({selectedShard, defaultShard, availableShards = [], serverKind = null} = {}) {
  if (serverKind === 'season') return 'shardSeason';
  if (selectedShard && selectedShard !== 'all') {
    if (serverKind !== 'main' || selectedShard !== 'shardSeason') return selectedShard;
  }
  if (defaultShard) {
    if (serverKind !== 'main' || defaultShard !== 'shardSeason') return defaultShard;
  }
  const firstValid = (availableShards || []).find(s => typeof s === 'string' && s && (serverKind !== 'main' || s !== 'shardSeason'));
  return firstValid || 'shard2';
}

export function computeRoomBounds(roomList = []) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const r of roomList) {
    if (typeof r?.wx !== 'number' || typeof r?.wy !== 'number') continue;
    if (r.wx < minX) minX = r.wx;
    if (r.wx > maxX) maxX = r.wx;
    if (r.wy < minY) minY = r.wy;
    if (r.wy > maxY) maxY = r.wy;
  }
  if (!Number.isFinite(minX)) return null;
  return {minX, maxX, minY, maxY};
}
