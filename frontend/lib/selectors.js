import {classifyResource, computeGclProgress} from './format.js';

export function evaluateRoomAlertState(room) {
  const hasNuke = (room?.incomingNukes?.count || 0) > 0;
  const hasHostiles = (room?.hostileCreeps || 0) > 0;
  const lowTower = (room?.towerCount || 0) > 0 && room?.towerMinEnergy !== null && room.towerMinEnergy < 200;
  const lowDowngrade = room?.ticksToDowngrade !== null && room?.ticksToDowngrade !== undefined && room.ticksToDowngrade < 5000;
  const lowEnergy = (room?.rcl || 0) >= 6 && (room?.storedEnergy || 0) < 30_000;
  const upgrading = (room?.rcl || 0) > 0 && (room?.rcl || 0) < 8 && (room?.progressTotal || 0) > 0;

  let severity = 'ok';
  if (hasNuke || hasHostiles || lowDowngrade) {
    severity = 'alert';
  } else if (lowTower || lowEnergy) {
    severity = 'low_energy';
  }

  return {
    hasNuke,
    hasHostiles,
    lowTower,
    lowDowngrade,
    lowEnergy,
    upgrading,
    severity,
    isAlert: hasNuke || hasHostiles || lowDowngrade || lowTower,
  };
}

export function filterRooms(rooms = [], {shard = 'all', status = 'all', query = ''} = {}) {
  const q = String(query || '').trim().toLowerCase();
  return rooms.filter(room => {
    if (shard && shard !== 'all' && room.shard !== shard) return false;
    const state = evaluateRoomAlertState(room);
    if (status === 'alert' && !state.isAlert) return false;
    if (status === 'low_energy' && !state.lowEnergy && !state.lowTower) return false;
    if (status === 'upgrading' && !state.upgrading) return false;
    if (q) {
      const hay = `${room.name} ${room.shard} ${room.mineral?.type || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function getActiveShards(overview, heartbeats = []) {
  const set = new Set();
  for (const s of overview?.shards || []) {
    if (s) set.add(s);
  }
  for (const r of overview?.rooms || []) {
    if (r?.shard) set.add(r.shard);
  }
  for (const hb of heartbeats || []) {
    if (hb?.shard) set.add(hb.shard);
  }
  return [...set].sort();
}

export function computeEmpireKpis(overview, heartbeats = [], alertsSummary = null, selectedShard = 'all') {
  const allRooms = overview?.rooms || [];
  const rooms = selectedShard && selectedShard !== 'all'
    ? allRooms.filter(r => r.shard === selectedShard)
    : allRooms;

  const account = overview?.account || {};
  const gcl = computeGclProgress(account.gcl || 0);
  const credits = (Number(account.money) || 0) / 1000;

  const activeHeartbeats = selectedShard && selectedShard !== 'all'
    ? heartbeats.filter(h => h.shard === selectedShard)
    : heartbeats;

  let cpuUsedTotal = 0;
  let cpuLimitTotal = 0;
  let minBucket = null;
  let downShards = 0;
  for (const hb of activeHeartbeats) {
    if (Number.isFinite(hb.lastCpuUsed)) cpuUsedTotal += hb.lastCpuUsed;
    if (Number.isFinite(hb.lastCpuLimit)) cpuLimitTotal += hb.lastCpuLimit;
    if (Number.isFinite(hb.lastCpuBucket)) {
      minBucket = minBucket === null ? hb.lastCpuBucket : Math.min(minBucket, hb.lastCpuBucket);
    }
    if (hb.state === 'down') downShards++;
  }

  let totalStorageTerminalEnergy = 0;
  let totalStoredEnergy = 0;
  let hostileRooms = 0;
  let incomingNukeCount = 0;
  let totalCreeps = 0;
  for (const room of rooms) {
    totalStorageTerminalEnergy += (room.storageEnergy || 0) + (room.terminalEnergy || 0);
    totalStoredEnergy += room.storedEnergy || 0;
    totalCreeps += room.creeps || 0;
    if ((room.hostileCreeps || 0) > 0) hostileRooms++;
    incomingNukeCount += room.incomingNukes?.count || 0;
  }

  const unackedTotal = alertsSummary?.unackedTotal || 0;
  const unackedByLevel = alertsSummary?.unackedByLevel || {critical: 0, warning: 0, info: 0, audit: 0};

  return {
    roomCount: rooms.length,
    totalCreeps,
    gcl,
    credits,
    cpuUsedTotal,
    cpuLimitTotal: cpuLimitTotal || account.cpu || 0,
    minBucket,
    downShards,
    shardCount: activeHeartbeats.length || (overview?.shards?.length || 0),
    unackedTotal,
    unackedByLevel,
    totalStorageTerminalEnergy,
    totalStoredEnergy,
    hostileRooms,
    incomingNukeCount,
  };
}

export function aggregateResources(rooms = [], shard = 'all') {
  const filtered = shard && shard !== 'all' ? rooms.filter(r => r.shard === shard) : rooms;
  const map = new Map();

  for (const room of filtered) {
    for (const [sym, amount] of Object.entries(room.resources || {})) {
      const val = Number(amount) || 0;
      if (val <= 0) continue;
      if (!map.has(sym)) {
        map.set(sym, {
          symbol: sym,
          category: classifyResource(sym),
          total: 0,
          rooms: [],
        });
      }
      const entry = map.get(sym);
      entry.total += val;
      entry.rooms.push({name: room.name, shard: room.shard, amount: val});
    }
  }

  const priorityOrder = ['energy', 'battery', 'H', 'O', 'U', 'L', 'K', 'Z', 'X', 'G', 'ops', 'power'];
  const items = [...map.values()].map(item => ({
    ...item,
    rooms: item.rooms.sort((a, b) => b.amount - a.amount),
  }));

  items.sort((a, b) => {
    const ia = priorityOrder.indexOf(a.symbol);
    const ib = priorityOrder.indexOf(b.symbol);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return b.total - a.total;
  });

  return items;
}

export function groupAlertsWithRepeatCount(alerts = []) {
  const counts = new Map();
  for (const alert of alerts) {
    const key = alert.dedupeKey || `id:${alert.id}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return alerts.map(alert => ({
    ...alert,
    repeatCount: counts.get(alert.dedupeKey || `id:${alert.id}`) || 1,
  }));
}
