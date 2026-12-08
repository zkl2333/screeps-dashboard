export const SUPPORTED_SHARDS = Object.freeze(['shard0', 'shard1', 'shard2', 'shard3', 'shardX', 'shardSeason']);
export const VALID_SHARD_RE = /^shard(?:[0-3]|X|Season)$/;
export const VALID_ROOM_NAME_RE = /^([EW])(\d+)([NS])(\d+)$/;
export const TERRAIN_STRING_LENGTH = 2500;
export const VALID_TERRAIN_RE = /^[0-3]{2500}$/;

export function isValidShard(shard) {
  return typeof shard === 'string' && VALID_SHARD_RE.test(shard);
}

export function isValidRoomName(roomName) {
  return typeof roomName === 'string' && VALID_ROOM_NAME_RE.test(roomName);
}

export function isValidTerrainString(encoded) {
  return typeof encoded === 'string' && VALID_TERRAIN_RE.test(encoded);
}

export function isSeasonServerConfig({serverName, serverUrl, defaultShard} = {}) {
  if (serverName === 'season' || defaultShard === 'shardSeason') return true;
  if (typeof serverUrl === 'string' && serverUrl) {
    try {
      const {pathname} = new URL(serverUrl);
      return pathname === '/season' || pathname.startsWith('/season/');
    } catch {
      return /(?:^|\/)season(?:\/|$)/.test(serverUrl);
    }
  }
  return false;
}

export function resolveApiRoot(shard, serverUrl = 'https://screeps.com') {
  const base = String(serverUrl || 'https://screeps.com').replace(/\/+$/, '');
  if (base.endsWith('/season/api')) return base;
  if (base.endsWith('/season')) return `${base}/api`;
  if (shard === 'shardSeason') {
    if (base.endsWith('/api')) return `${base.slice(0, -4)}/season/api`;
    return `${base}/season/api`;
  }
  if (base.endsWith('/api')) return base;
  return `${base}/api`;
}
