/**
 * 严格只读的 Screeps HTTP API 帝国大地图拉取器。
 *
 * 安全约束：
 * - 仅允许 GET（以及官方只读批量地图查询 POST /game/map-stats）
 * - 复用 dashboard 配置的 token，绝不泄露到日志、异常或返回值中
 */

import {gunzipSync} from 'node:zlib';
import {
  isValidRoomName,
  isValidShard,
  isValidTerrainString,
  resolveApiRoot,
  SUPPORTED_SHARDS,
  TERRAIN_STRING_LENGTH,
  VALID_SHARD_RE,
} from '../screeps-routing.js';
import {extractRoomNameFromPos} from './coords.js';
import {encodeTerrainToPng} from './terrain-png.js';

export {isValidShard, resolveApiRoot, SUPPORTED_SHARDS, VALID_SHARD_RE};

export const MAP_STATS_CHUNK_SIZE = 250;
export const OFFICIAL_TERRAIN_CDN_BASE = 'https://d3os7yery2usni.cloudfront.net/map';
export const KEY_ROOM_DETAIL_LIMIT = 32;
export const ROOM_DETAIL_CONCURRENCY = 6;
const DEFAULT_TIMEOUT_MS = 25_000;
const CDN_TERRAIN_TIMEOUT_MS = 8_000;

export const VALID_MAP_STAT_NAMES = Object.freeze([
  'owner0',
  'claim0',
  'minerals0',
  'power0',
  'energyControl8',
  'energyControl180',
  'energyControl1440',
  'energyHarvested8',
  'energyHarvested180',
  'energyHarvested1440',
  'energyConstruction8',
  'energyConstruction180',
  'energyConstruction1440',
  'energyCreeps8',
  'energyCreeps180',
  'energyCreeps1440',
  'creepsProduced8',
  'creepsProduced180',
  'creepsProduced1440',
  'creepsLost8',
  'creepsLost180',
  'creepsLost1440',
  'powerProcessed8',
  'powerProcessed180',
  'powerProcessed1440',
]);

export const VALID_MAP_STAT_NAME_SET = new Set(VALID_MAP_STAT_NAMES);

export const COMPACT_ROOM_OBJECT_TYPES = new Set([
  'spawn',
  'storage',
  'terminal',
  'tower',
  'lab',
  'factory',
  'nuker',
  'powerSpawn',
  'observer',
  'link',
  'extractor',
  'rampart',
  'constructedWall',
  'extension',
  'container',
  'road',
  'source',
  'mineral',
  'controller',
  'keeperLair',
  'invaderCore',
  'portal',
]);

export function decodeScreepsMemoryData(data) {
  if (data === null || data === undefined) return {};
  if (typeof data === 'object') return data;
  if (typeof data !== 'string') return {};

  const trimmed = data.trim();
  if (!trimmed || trimmed === 'Undefined') return {};

  let jsonText = trimmed;
  if (trimmed.startsWith('gz:')) {
    try {
      const compressed = Buffer.from(trimmed.slice(3), 'base64');
      jsonText = gunzipSync(compressed).toString('utf8');
    } catch (error) {
      throw new Error(`解压 Memory gzip 数据失败：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (!jsonText.trim() || jsonText.trim() === 'Undefined') return {};
  try {
    const parsed = JSON.parse(jsonText);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    throw new Error(`解析 Memory JSON 失败：${error instanceof Error ? error.message : String(error)}`);
  }
}

const TERMINAL_MISSION_STATES = new Set(['complete', 'completed', 'cancelled', 'cleared', 'done', 'failed']);
const ASSAULT_HISTORY_LIMIT = 12;

export function isRelevantEmpireSquadName(name) {
  if (typeof name !== 'string' || !name) return false;
  return (
    name === 'interShardGarrison'
    || name === 'interShardExpansion'
    || name === 'interShardSupport'
    || name.startsWith('intershardAid:')
    || name.startsWith('intershardAidSupport:')
    || name.startsWith('interShardGarrisonSupport:')
    || name.startsWith('intershardReclaim')
    || name.startsWith('interShardReclaim')
    || name.startsWith('routeGarrison:')
  );
}

function compactAssaultGroups(groups) {
  const list = Array.isArray(groups) ? groups : groups && typeof groups === 'object' ? Object.values(groups) : [];
  const result = [];
  for (const group of list) {
    if (!group || typeof group !== 'object') continue;
    result.push({
      id: String(group.id ?? ''),
      ...(typeof group.sourceRoom === 'string' && group.sourceRoom ? {sourceRoom: group.sourceRoom} : {}),
      ...(typeof group.target === 'string' && group.target ? {target: group.target} : {}),
      ...(typeof group.formation === 'string' && group.formation ? {formation: group.formation} : {}),
      ...(typeof group.variant === 'string' && group.variant ? {variant: group.variant} : {}),
      ...(group.wavesStarted !== undefined ? {wavesStarted: Number(group.wavesStarted) || 0} : {}),
      ...(typeof group.endedReason === 'string' && group.endedReason ? {endedReason: group.endedReason} : {}),
    });
  }
  return result;
}

export function extractRelevantMemory(fullMemory) {
  if (!fullMemory || typeof fullMemory !== 'object') {
    return {
      strategy: {},
      nav: {rooms: {}},
      operations: {},
      rooms: {},
      missions: {},
      assault: {plans: [], history: []},
      squads: {},
      tradeRoutes: [],
      requests: {trade: {}, defense: {}},
    };
  }

  const srcStrategy = fullMemory.strategy && typeof fullMemory.strategy === 'object' ? fullMemory.strategy : {};
  const srcRemote = srcStrategy.remoteHarvesting && typeof srcStrategy.remoteHarvesting === 'object' ? srcStrategy.remoteHarvesting : null;
  const srcExpand = srcStrategy.expand && typeof srcStrategy.expand === 'object' ? srcStrategy.expand : null;

  const strategy = {};
  if (srcStrategy.roomList && typeof srcStrategy.roomList === 'object') {
    strategy.roomList = srcStrategy.roomList;
  }
  if (srcRemote) {
    strategy.remoteHarvesting = {
      rooms: Array.isArray(srcRemote.rooms) ? srcRemote.rooms : [],
      ...(srcRemote.candidateEconomics ? {candidateEconomics: srcRemote.candidateEconomics} : {}),
      ...(srcRemote.harvestLedgers ? {harvestLedgers: srcRemote.harvestLedgers} : {}),
      ...(srcRemote.lastEvaluation ? {lastEvaluation: srcRemote.lastEvaluation} : {}),
      ...(srcRemote.roomCapacities ? {roomCapacities: srcRemote.roomCapacities} : {}),
      ...(srcRemote.retired ? {retired: srcRemote.retired} : {}),
      ...(srcRemote.lastCpuShrink ? {lastCpuShrink: srcRemote.lastCpuShrink} : {}),
    };
  }
  if (srcExpand) {
    strategy.expand = {
      ...(srcExpand.currentTarget ? {currentTarget: srcExpand.currentTarget} : {}),
      ...(Array.isArray(srcExpand.failedExpansions) ? {failedExpansions: srcExpand.failedExpansions} : {}),
      ...(srcExpand.evacuatingRoom ? {evacuatingRoom: srcExpand.evacuatingRoom} : {}),
      ...(srcExpand.manualRequest ? {manualRequest: srcExpand.manualRequest} : {}),
    };
  }
  if (srcStrategy.invaderCore && typeof srcStrategy.invaderCore === 'object') strategy.invaderCore = srcStrategy.invaderCore;
  if (srcStrategy.power && typeof srcStrategy.power === 'object') strategy.power = srcStrategy.power;
  if (srcStrategy.deposits && typeof srcStrategy.deposits === 'object') strategy.deposits = srcStrategy.deposits;
  if (srcStrategy.enemySquads && typeof srcStrategy.enemySquads === 'object') strategy.enemySquads = srcStrategy.enemySquads;
  if (srcStrategy.routeGarrisons && typeof srcStrategy.routeGarrisons === 'object') {
    const compactGarrisons = {};
    for (const [roomName, record] of Object.entries(srcStrategy.routeGarrisons)) {
      if (!record || typeof record !== 'object') continue;
      const compactEntry = {
        room: record.room ?? roomName,
        ...(Array.isArray(record.sourceRooms) ? {sourceRooms: record.sourceRooms} : {}),
        ...(record.spawnRange !== undefined ? {spawnRange: Number(record.spawnRange)} : {}),
        ...(record.brawlers !== undefined ? {brawlers: Number(record.brawlers)} : {}),
        ...(record.max !== undefined ? {max: Number(record.max)} : {}),
        ...(record.boostTier !== undefined ? {boostTier: Number(record.boostTier)} : {}),
        ...(record.regroup !== undefined ? {regroup: Boolean(record.regroup)} : {}),
        ...(record.manual !== undefined ? {manual: Boolean(record.manual)} : {}),
        ...(typeof record.staging === 'string' && record.staging ? {staging: record.staging} : {}),
        ...(typeof record.rally === 'string' && record.rally ? {rally: record.rally} : {}),
        ...(record.allowOwned !== undefined ? {allowOwned: Boolean(record.allowOwned)} : {}),
        ...(Array.isArray(record.targets) ? {targets: [...record.targets]} : {}),
      };
      if (record.scale && typeof record.scale === 'object') {
        compactEntry.scale = {
          ...(record.scale.desired !== undefined ? {desired: Number(record.scale.desired)} : {}),
          ...(record.scale.boostTier !== undefined ? {boostTier: Number(record.scale.boostTier)} : {}),
          ...(record.scale.boostProfile && typeof record.scale.boostProfile === 'object' ? {boostProfile: {...record.scale.boostProfile}} : {}),
          ...(record.scale.lastRaiseAt !== undefined ? {lastRaiseAt: Number(record.scale.lastRaiseAt)} : {}),
          ...(record.scale.lastStepDownAt !== undefined ? {lastStepDownAt: Number(record.scale.lastStepDownAt)} : {}),
        };
      }
      if (record.performance && typeof record.performance === 'object') {
        compactEntry.performance = {
          kills: Number(record.performance.kills ?? 0),
          losses: Number(record.performance.losses ?? 0),
        };
      }
      if (record.auto !== undefined) {
        if (record.auto && typeof record.auto === 'object') {
          compactEntry.auto = {
            ...(record.auto.lastThreat !== undefined ? {lastThreat: Number(record.auto.lastThreat)} : {}),
            ...(Array.isArray(record.auto.sources) ? {sources: [...record.auto.sources]} : {}),
            ...(record.auto.allowOwned !== undefined ? {allowOwned: Boolean(record.auto.allowOwned)} : {}),
          };
        } else {
          compactEntry.auto = Boolean(record.auto);
        }
      }
      if (Array.isArray(record.snapshot?.members)) {
        compactEntry.activeMemberCount = record.snapshot.members.length;
      } else if (typeof record.activeMemberCount === 'number' && Number.isFinite(record.activeMemberCount)) {
        compactEntry.activeMemberCount = record.activeMemberCount;
      }
      compactGarrisons[roomName] = compactEntry;
    }
    strategy.routeGarrisons = compactGarrisons;
  }
  if (srcStrategy.garrisonRetaliation && typeof srcStrategy.garrisonRetaliation === 'object') {
    const compactRetaliation = {};
    for (const [roomName, rec] of Object.entries(srcStrategy.garrisonRetaliation)) {
      if (!rec || typeof rec !== 'object') continue;
      compactRetaliation[roomName] = {
        ...(rec.tick !== undefined ? {tick: Number(rec.tick)} : {}),
        attackerCount: Array.isArray(rec.attackers) ? rec.attackers.length : Number(rec.attackerCount ?? 0),
        ourCount: Array.isArray(rec.ours) ? rec.ours.length : Number(rec.ourCount ?? 0),
      };
    }
    if (Object.keys(compactRetaliation).length > 0) {
      strategy.garrisonRetaliation = compactRetaliation;
    }
  }

  const missions = {};
  if (fullMemory.missions && typeof fullMemory.missions === 'object') {
    const missionEntries = Array.isArray(fullMemory.missions)
      ? fullMemory.missions.map((m, idx) => [String(m?.id ?? idx), m])
      : Object.entries(fullMemory.missions);
    for (const [key, m] of missionEntries) {
      if (!m || typeof m !== 'object') continue;
      if (m.cancelled === true) continue;
      if (typeof m.state === 'string' && TERMINAL_MISSION_STATES.has(m.state)) continue;

      const id = typeof m.id === 'string' && m.id ? m.id : key;
      const spawnRoom = typeof m.spawnRoom === 'string' && m.spawnRoom ? m.spawnRoom : typeof m.homeRoom === 'string' && m.homeRoom ? m.homeRoom : undefined;
      const holdReason =
        typeof m.holdReason === 'string' && m.holdReason
          ? m.holdReason
          : typeof m.blockedReason === 'string' && m.blockedReason
            ? m.blockedReason
            : typeof m.spawnHold === 'string' && m.spawnHold
              ? m.spawnHold
              : undefined;
      const requestedBy = m.requestedBy ?? m.source;
      const dispatchedHaulerCount = Array.isArray(m.dispatchedHaulers)
        ? m.dispatchedHaulers.length
        : typeof m.dispatchedHaulerCount === 'number' && Number.isFinite(m.dispatchedHaulerCount)
          ? m.dispatchedHaulerCount
          : undefined;
      const lostHaulerCount = Array.isArray(m.lostHaulers)
        ? m.lostHaulers.length
        : typeof m.lostHaulerCount === 'number' && Number.isFinite(m.lostHaulerCount)
          ? m.lostHaulerCount
          : undefined;

      missions[id] = {
        id,
        ...(typeof m.type === 'string' ? {type: m.type} : {}),
        ...(typeof m.room === 'string' ? {room: m.room} : {}),
        ...(typeof m.state === 'string' ? {state: m.state} : {}),
        ...(spawnRoom ? {spawnRoom} : {}),
        ...(typeof m.sourceRoom === 'string' && m.sourceRoom ? {sourceRoom: m.sourceRoom} : {}),
        ...(typeof m.resourceType === 'string' && m.resourceType ? {resourceType: m.resourceType} : {}),
        ...(m.amount !== undefined ? {amount: Number(m.amount)} : {}),
        ...(typeof m.targetShard === 'string' && m.targetShard ? {targetShard: m.targetShard} : {}),
        ...(typeof m.targetRoom === 'string' && m.targetRoom ? {targetRoom: m.targetRoom} : {}),
        ...(typeof m.portalRoom === 'string' && m.portalRoom ? {portalRoom: m.portalRoom} : {}),
        ...(typeof m.portalDestRoom === 'string' && m.portalDestRoom ? {portalDestRoom: m.portalDestRoom} : {}),
        ...(typeof m.origin === 'string' && m.origin ? {origin: m.origin} : {}),
        ...(m.dispatchedAmount !== undefined ? {dispatchedAmount: Number(m.dispatchedAmount)} : {}),
        ...(dispatchedHaulerCount !== undefined ? {dispatchedHaulerCount} : {}),
        ...(lostHaulerCount !== undefined ? {lostHaulerCount} : {}),
        ...(m.remainingHits !== undefined ? {remainingHits: Number(m.remainingHits)} : {}),
        ...(holdReason ? {holdReason} : {}),
        ...(typeof m.goal === 'string' && m.goal ? {goal: m.goal} : {}),
        ...(typeof requestedBy === 'string' && requestedBy ? {requestedBy} : {}),
        ...(m.updatedAt !== undefined ? {updatedAt: Number(m.updatedAt)} : {}),
      };
    }
  }

  const assault = {plans: [], history: []};
  if (fullMemory.assault && typeof fullMemory.assault === 'object') {
    const rawPlans = fullMemory.assault.plans;
    const planEntries = Array.isArray(rawPlans)
      ? rawPlans.map((p, idx) => [String(p?.id ?? idx), p])
      : rawPlans && typeof rawPlans === 'object'
        ? Object.entries(rawPlans)
        : [];
    for (const [key, plan] of planEntries) {
      if (!plan || typeof plan !== 'object') continue;
      const groups = compactAssaultGroups(plan.groups);
      const stateVal =
        typeof plan.state === 'string' && plan.state
          ? plan.state
          : plan.cancelled
            ? 'cancelled'
            : groups.length > 0 && groups.every(g => Boolean(g.endedReason))
              ? 'ended'
              : 'active';
      assault.plans.push({
        id: plan.id ?? key,
        targets: Array.isArray(plan.targets) ? [...plan.targets] : [],
        state: stateVal,
        ...(plan.createdAt !== undefined ? {createdAt: Number(plan.createdAt)} : {}),
        ...(typeof plan.targetShard === 'string' && plan.targetShard ? {targetShard: plan.targetShard} : {}),
        ...(typeof plan.relay === 'string' && plan.relay ? {relay: plan.relay} : {}),
        groups,
      });
    }

    if (Array.isArray(fullMemory.assault.history)) {
      const recentHistory = fullMemory.assault.history.slice(-ASSAULT_HISTORY_LIMIT);
      for (const item of recentHistory) {
        if (!item || typeof item !== 'object') continue;
        assault.history.push({
          id: item.id,
          targets: Array.isArray(item.targets) ? [...item.targets] : [],
          ...(item.createdAt !== undefined ? {createdAt: Number(item.createdAt)} : {}),
          ...(item.endedAt !== undefined ? {endedAt: Number(item.endedAt)} : {}),
          groups: compactAssaultGroups(item.groups),
        });
      }
    }
  }

  const squads = {};
  if (fullMemory.squads && typeof fullMemory.squads === 'object') {
    for (const [squadName, sq] of Object.entries(fullMemory.squads)) {
      if (!isRelevantEmpireSquadName(squadName)) continue;
      if (!sq || typeof sq !== 'object') continue;
      const entry = {};
      if (typeof sq.spawnRoom === 'string' && sq.spawnRoom) entry.spawnRoom = sq.spawnRoom;
      if (typeof sq.targetPos === 'string' && sq.targetPos) entry.targetPos = sq.targetPos;
      if (sq.composition && typeof sq.composition === 'object') {
        const comp = {};
        for (const [unitType, count] of Object.entries(sq.composition)) {
          const num = Number(count);
          if (Number.isFinite(num) && num > 0) comp[unitType] = num;
        }
        entry.composition = comp;
      }
      if (sq.intershardArrival && typeof sq.intershardArrival === 'object') {
        const ia = sq.intershardArrival;
        entry.intershardArrival = {
          ...(typeof ia.room === 'string' && ia.room ? {room: ia.room} : {}),
          ...(typeof ia.portalRoom === 'string' && ia.portalRoom ? {portalRoom: ia.portalRoom} : {}),
          ...(typeof ia.rally === 'string' && ia.rally ? {rally: ia.rally} : {}),
          releasedCount: Array.isArray(ia.released) ? ia.released.length : Number(ia.releasedCount ?? 0),
        };
      }
      squads[squadName] = entry;
    }
  }

  const tradeRoutes = [];
  if (fullMemory.tradeRoutes && typeof fullMemory.tradeRoutes === 'object') {
    const routeEntries = Array.isArray(fullMemory.tradeRoutes)
      ? fullMemory.tradeRoutes.map((r, idx) => [String(r?.id ?? idx), r])
      : Object.entries(fullMemory.tradeRoutes);
    for (const [key, route] of routeEntries) {
      if (!route || typeof route !== 'object') continue;
      if (route.active === false) continue;
      const from = typeof route.from === 'string' && route.from ? route.from : typeof route.origin === 'string' && route.origin ? route.origin : null;
      const to = typeof route.to === 'string' && route.to ? route.to : typeof route.target === 'string' && route.target ? route.target : null;
      if (!from && !to) continue;
      const travel = route.travel !== undefined ? Number(route.travel) : route.travelLength !== undefined ? Number(route.travelLength) : undefined;
      tradeRoutes.push({
        id: typeof route.id === 'string' && route.id ? route.id : key,
        ...(from ? {from} : {}),
        ...(to ? {to} : {}),
        ...(typeof route.resourceType === 'string' && route.resourceType ? {resourceType: route.resourceType} : {}),
        active: route.active !== false,
        ...(travel !== undefined && Number.isFinite(travel) ? {travel} : {}),
        ...(route.amount !== undefined && Number.isFinite(Number(route.amount)) ? {amount: Number(route.amount)} : {}),
      });
    }
  }

  const requests = {trade: {}, defense: {}};
  if (fullMemory.requests && typeof fullMemory.requests === 'object') {
    if (fullMemory.requests.trade && typeof fullMemory.requests.trade === 'object') {
      for (const [resourceType, byRoom] of Object.entries(fullMemory.requests.trade)) {
        if (!byRoom || typeof byRoom !== 'object') continue;
        const compactByRoom = {};
        for (const [roomName, req] of Object.entries(byRoom)) {
          if (!req || typeof req !== 'object') continue;
          compactByRoom[roomName] = {
            amount: Number(req.amount ?? 0),
            priority: Number(req.priority ?? 0),
            lastSeen: Number(req.lastSeen ?? 0),
            ...(req.timeout !== undefined ? {timeout: Number(req.timeout)} : {}),
          };
        }
        if (Object.keys(compactByRoom).length > 0) {
          requests.trade[resourceType] = compactByRoom;
        }
      }
    }
    if (fullMemory.requests.defense && typeof fullMemory.requests.defense === 'object') {
      for (const [roomName, req] of Object.entries(fullMemory.requests.defense)) {
        if (!req || typeof req !== 'object') continue;
        requests.defense[roomName] = {
          priority: Number(req.priority ?? 0),
          lastSeen: Number(req.lastSeen ?? 0),
          ...(req.timeout !== undefined ? {timeout: Number(req.timeout)} : {}),
        };
      }
    }
  }

  const navRooms = {};
  const srcNavRooms = fullMemory.nav?.rooms;
  if (srcNavRooms && typeof srcNavRooms === 'object') {
    for (const [roomName, navInfo] of Object.entries(srcNavRooms)) {
      if (!navInfo || typeof navInfo !== 'object') continue;
      navRooms[roomName] = {
        exits: Array.isArray(navInfo.exits) ? navInfo.exits.map(e => ({id: e.id, center: e.center})) : [],
        ...(Array.isArray(navInfo.regions) ? {regions: navInfo.regions.map(r => ({exits: r.exits, center: r.center}))} : {}),
        ...(Array.isArray(navInfo.portals)
          ? {
              portals: navInfo.portals.map(p => ({
                room: p.room,
                pos: p.pos,
                ...(p.expiresAt !== undefined ? {expiresAt: p.expiresAt} : {}),
              })),
            }
          : {}),
        ...(navInfo.gen !== undefined ? {gen: navInfo.gen} : {}),
        ...(navInfo.v !== undefined ? {v: navInfo.v} : {}),
      };
    }
  }

  const operations = {};
  if (fullMemory.operations && typeof fullMemory.operations === 'object') {
    for (const [opKey, op] of Object.entries(fullMemory.operations)) {
      if (!op || typeof op !== 'object') continue;
      operations[opKey] = {
        type: op.type,
        ...(op.roomName ? {roomName: op.roomName} : {}),
        ...(op.lastActive !== undefined ? {lastActive: op.lastActive} : {}),
        ...(op.shouldTerminate !== undefined ? {shouldTerminate: op.shouldTerminate} : {}),
        ...(op.drainingSince !== undefined ? {drainingSince: op.drainingSince} : {}),
        ...(op.age !== undefined ? {age: op.age} : {}),
      };
    }
  }

  const rooms = {};
  if (fullMemory.rooms && typeof fullMemory.rooms === 'object') {
    for (const [roomName, roomMem] of Object.entries(fullMemory.rooms)) {
      if (!roomMem || typeof roomMem !== 'object') continue;
      const entry = {};
      if (roomMem.enemies && typeof roomMem.enemies === 'object') {
        entry.enemies = {
          damage: Number(roomMem.enemies.damage ?? 0),
          heal: Number(roomMem.enemies.heal ?? 0),
          lastSeen: Number(roomMem.enemies.lastSeen ?? 0),
          expires: roomMem.enemies.expires ?? null,
          safe: Boolean(roomMem.enemies.safe),
          ...(roomMem.enemies.owners ? {owners: roomMem.enemies.owners} : {}),
          ...(roomMem.enemies.hasInvaderCore ? {hasInvaderCore: true} : {}),
          ...(roomMem.enemies.invaderCoreDeploying ? {invaderCoreDeploying: true} : {}),
          ...(roomMem.enemies.invaderCoreLevel !== undefined ? {invaderCoreLevel: roomMem.enemies.invaderCoreLevel} : {}),
        };
      }
      if (roomMem.isStripmine) entry.isStripmine = true;
      if (roomMem.isEvacuating) entry.isEvacuating = true;
      if (Object.keys(entry).length > 0) {
        rooms[roomName] = entry;
      }
    }
  }

  const allies = [];
  const memAllies = fullMemory.hivemind?.relations?.allies ?? fullMemory.hivemind?.settings?.relations?.allies;
  if (Array.isArray(memAllies)) {
    for (const name of memAllies) {
      if (typeof name === 'string' && name.trim()) allies.push(name.trim());
    }
  }

  return {
    strategy,
    nav: {rooms: navRooms},
    operations,
    rooms,
    missions,
    assault,
    squads,
    tradeRoutes,
    requests,
    ...(allies.length > 0 ? {allies} : {}),
  };
}

export function collectKnownRoomNames(memory, ownedRooms = []) {
  const set = new Set();
  const add = name => {
    if (isValidRoomName(name)) set.add(name);
  };
  const addPos = val => {
    const extracted = extractRoomNameFromPos(val);
    if (extracted) set.add(extracted);
  };

  for (const r of ownedRooms || []) add(r);

  const strategy = memory?.strategy || {};
  for (const r of Object.keys(strategy.roomList || {})) {
    add(r);
    add(strategy.roomList[r]?.origin);
  }

  const rh = strategy.remoteHarvesting || {};
  for (const r of rh.rooms || []) add(r);
  for (const r of Object.keys(rh.candidateEconomics || {})) add(r);
  for (const r of Object.keys(rh.harvestLedgers || {})) add(r);
  for (const r of Object.keys(rh.roomCapacities || {})) add(r);
  for (const r of Object.keys(rh.retired || {})) add(r);

  const expand = strategy.expand || {};
  if (expand.currentTarget) {
    add(expand.currentTarget.roomName);
    add(expand.currentTarget.spawnRoom);
    for (const sup of expand.currentTarget.supportingRooms || []) add(sup);
  }
  for (const failed of expand.failedExpansions || []) add(failed?.roomName);

  for (const r of Object.keys(strategy.invaderCore?.blockedUntil || {})) add(r);
  for (const r of Object.keys(strategy.power?.rooms || {})) add(r);
  for (const r of Object.keys(strategy.deposits?.rooms || {})) add(r);
  for (const squad of Object.values(strategy.enemySquads || {})) add(squad?.roomName);
  for (const [key, mission] of Object.entries(strategy.routeGarrisons || {})) {
    add(key);
    add(mission?.room);
    addPos(mission?.rally);
    addPos(mission?.staging);
    for (const sr of mission?.sourceRooms || []) add(sr);
  }
  for (const r of Object.keys(strategy.garrisonRetaliation || {})) add(r);

  const missions = memory?.missions && typeof memory.missions === 'object' ? Object.values(memory.missions) : [];
  for (const m of missions) {
    if (!m || typeof m !== 'object') continue;
    add(m.spawnRoom);
    add(m.homeRoom);
    add(m.sourceRoom);
    add(m.portalRoom);
    if (m.type !== 'shipment') {
      add(m.room);
      add(m.targetRoom);
    }
  }

  const assaultPlans = Array.isArray(memory?.assault?.plans)
    ? memory.assault.plans
    : memory?.assault?.plans && typeof memory.assault.plans === 'object'
      ? Object.values(memory.assault.plans)
      : [];
  for (const plan of assaultPlans) {
    if (!plan || typeof plan !== 'object') continue;
    if (!plan.targetShard) {
      for (const t of plan.targets || []) add(t);
    }
    const groups = Array.isArray(plan.groups) ? plan.groups : plan.groups && typeof plan.groups === 'object' ? Object.values(plan.groups) : [];
    for (const g of groups) {
      add(g?.sourceRoom);
      if (!plan.targetShard) add(g?.target);
    }
  }

  for (const sq of Object.values(memory?.squads || {})) {
    if (!sq || typeof sq !== 'object') continue;
    add(sq.spawnRoom);
    addPos(sq.targetPos);
    add(sq.intershardArrival?.room);
    add(sq.intershardArrival?.portalRoom);
    addPos(sq.intershardArrival?.rally);
  }

  const tradeRoutes = Array.isArray(memory?.tradeRoutes)
    ? memory.tradeRoutes
    : memory?.tradeRoutes && typeof memory.tradeRoutes === 'object'
      ? Object.values(memory.tradeRoutes)
      : [];
  for (const tr of tradeRoutes) {
    if (!tr || typeof tr !== 'object' || tr.active === false) continue;
    add(tr.from ?? tr.origin);
    add(tr.to ?? tr.target);
  }

  const reqs = memory?.requests || {};
  for (const byRoom of Object.values(reqs.trade || {})) {
    if (!byRoom || typeof byRoom !== 'object') continue;
    for (const r of Object.keys(byRoom)) add(r);
  }
  for (const r of Object.keys(reqs.defense || {})) add(r);

  for (const [opKey, op] of Object.entries(memory?.operations || {})) {
    add(op?.roomName);
    const idx = opKey.indexOf(':');
    if (idx !== -1) add(opKey.slice(idx + 1));
  }

  for (const [r, navInfo] of Object.entries(memory?.nav?.rooms || {})) {
    add(r);
    for (const portal of navInfo?.portals || []) add(portal?.room);
  }

  for (const r of Object.keys(memory?.rooms || {})) add(r);

  return [...set].sort();
}

function sanitizeErrorMessage(message, token) {
  let text = String(message ?? '未知错误');
  if (token && text.includes(token)) {
    text = text.replaceAll(token, '***');
  }
  return text;
}

async function fetchJsonReadOnly(url, {method = 'GET', headers, body, fetchImpl, token, label, timeoutMs = DEFAULT_TIMEOUT_MS}) {
  const normalizedMethod = String(method || 'GET').toUpperCase();
  const isReadOnlyMapStats = normalizedMethod === 'POST' && new URL(url).pathname.endsWith('/game/map-stats');
  if (normalizedMethod !== 'GET' && !isReadOnlyMapStats) {
    throw new Error('Only read-only GET or /game/map-stats requests are allowed');
  }

  let res;
  try {
    const init = {
      method: normalizedMethod,
      headers,
      signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined,
    };
    if (body !== undefined) {
      init.body = JSON.stringify(body);
    }
    res = await fetchImpl(url, init);
  } catch (error) {
    const detail = sanitizeErrorMessage(error instanceof Error ? error.message : String(error), token);
    throw new Error(`${label} 网络请求失败：${detail}`);
  }

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(`${label} 认证失败 (HTTP ${res.status})，请检查 Screeps 只读凭据配置`);
    }
    const err = new Error(`${label} 请求失败 (HTTP ${res.status})`);
    if (res.status === 404) {
      err.statusCode = 404;
    }
    throw err;
  }

  let data;
  try {
    data = await res.json();
  } catch (error) {
    const detail = sanitizeErrorMessage(error instanceof Error ? error.message : String(error), token);
    throw new Error(`${label} 响应 JSON 解析失败：${detail}`);
  }

  if (data && typeof data === 'object' && data.error) {
    throw new Error(`${label} 接口返回错误：${sanitizeErrorMessage(data.error, token)}`);
  }
  return data;
}

export async function fetchMapStatsBatched({baseApi, shard, roomNames, headers, fetchImpl, token}) {
  const mergedStats = {};
  const mergedUsers = {};
  if (!Array.isArray(roomNames) || roomNames.length === 0) {
    return {stats: mergedStats, users: mergedUsers};
  }

  const url = `${baseApi}/game/map-stats`;
  const postHeaders = {...headers, 'Content-Type': 'application/json'};

  for (let i = 0; i < roomNames.length; i += MAP_STATS_CHUNK_SIZE) {
    const chunk = roomNames.slice(i, i + MAP_STATS_CHUNK_SIZE);
    const [ownerRes, mineralRes] = await Promise.all([
      fetchJsonReadOnly(url, {
        method: 'POST',
        headers: postHeaders,
        body: {rooms: chunk, shard, statName: 'owner0'},
        fetchImpl,
        token,
        label: `拉取地图归属统计 (owner0, 第 ${Math.floor(i / MAP_STATS_CHUNK_SIZE) + 1} 批)`,
      }),
      fetchJsonReadOnly(url, {
        method: 'POST',
        headers: postHeaders,
        body: {rooms: chunk, shard, statName: 'minerals0'},
        fetchImpl,
        token,
        label: `拉取地图矿物统计 (minerals0, 第 ${Math.floor(i / MAP_STATS_CHUNK_SIZE) + 1} 批)`,
      }),
    ]);

    for (const response of [ownerRes, mineralRes]) {
      if (response?.users && typeof response.users === 'object') {
        for (const [uid, info] of Object.entries(response.users)) {
          if (!info || typeof info !== 'object') continue;
          mergedUsers[uid] = {
            _id: info._id ?? uid,
            username: info.username ?? mergedUsers[uid]?.username ?? null,
            ...(info.badge !== undefined ? {badge: info.badge} : mergedUsers[uid]?.badge !== undefined ? {badge: mergedUsers[uid].badge} : {}),
          };
        }
      }
      if (response?.stats && typeof response.stats === 'object') {
        for (const [roomName, stat] of Object.entries(response.stats)) {
          if (!stat || typeof stat !== 'object') continue;
          mergedStats[roomName] = {
            ...(mergedStats[roomName] || {}),
            ...stat,
          };
        }
      }
    }
  }

  return {stats: mergedStats, users: mergedUsers};
}

export async function fetchViewportMapStats({
  shard,
  roomNames,
  statName = 'owner0',
  token = null,
  serverUrl = null,
  fetchImpl = fetch,
}) {
  if (!isValidShard(shard)) {
    throw new Error(`非法 shard 名称：${String(shard)}`);
  }
  if (!VALID_MAP_STAT_NAME_SET.has(statName)) {
    throw new Error(`非法地图统计维度：${String(statName)}`);
  }

  const dedupedRooms = [...new Set((Array.isArray(roomNames) ? roomNames : []).filter(isValidRoomName))];
  const mergedStats = {};
  const mergedUsers = {};
  let statsMax = 0;

  if (dedupedRooms.length === 0) {
    return {stats: mergedStats, users: mergedUsers, statsMax: 0};
  }

  const baseApi = resolveApiRoot(shard, serverUrl || undefined);
  const url = `${baseApi}/game/map-stats`;
  const headers = {'Content-Type': 'application/json'};
  if (token) {
    headers['X-Token'] = token;
    headers['X-Username'] = token;
  }

  const requestChunk = async (chunk, requestedStatName, batchIdx) => {
    try {
      return await fetchJsonReadOnly(url, {
        method: 'POST',
        headers,
        body: {rooms: chunk, shard, statName: requestedStatName},
        fetchImpl,
        token,
        label: `拉取视口地图统计 (${requestedStatName}, 第 ${batchIdx + 1} 批)`,
      });
    } catch (error) {
      if (requestedStatName === 'power0') {
        return await fetchJsonReadOnly(url, {
          method: 'POST',
          headers,
          body: {rooms: chunk, shard, statName: 'owner0'},
          fetchImpl,
          token,
          label: `拉取视口地图超能回退统计 (owner0, 第 ${batchIdx + 1} 批)`,
        });
      }
      throw error;
    }
  };

  for (let i = 0; i < dedupedRooms.length; i += MAP_STATS_CHUNK_SIZE) {
    const chunk = dedupedRooms.slice(i, i + MAP_STATS_CHUNK_SIZE);
    const response = await requestChunk(chunk, statName, Math.floor(i / MAP_STATS_CHUNK_SIZE));
    if (Number.isFinite(Number(response?.statsMax))) {
      statsMax = Math.max(statsMax, Number(response.statsMax));
    }
    if (response?.users && typeof response.users === 'object') {
      for (const [uid, info] of Object.entries(response.users)) {
        if (!info || typeof info !== 'object') continue;
        mergedUsers[uid] = {
          _id: info._id ?? uid,
          username: info.username ?? mergedUsers[uid]?.username ?? null,
          ...(info.badge !== undefined ? {badge: info.badge} : mergedUsers[uid]?.badge !== undefined ? {badge: mergedUsers[uid].badge} : {}),
        };
      }
    }
    if (response?.stats && typeof response.stats === 'object') {
      for (const [roomName, stat] of Object.entries(response.stats)) {
        if (!stat || typeof stat !== 'object') continue;
        mergedStats[roomName] = {
          ...(mergedStats[roomName] || {}),
          ...stat,
        };
      }
    }
  }

  return {stats: mergedStats, users: mergedUsers, statsMax};
}

export function parseUserRoomsResponse(res, targetShard) {
  const availableShards = [];
  let ownedRooms = [];

  if (res?.shards && typeof res.shards === 'object') {
    for (const [shardName, rooms] of Object.entries(res.shards)) {
      if (Array.isArray(rooms)) {
        availableShards.push(shardName);
        if (shardName === targetShard) {
          ownedRooms = rooms.filter(isValidRoomName);
        }
      }
    }
  } else if (Array.isArray(res?.rooms)) {
    availableShards.push(targetShard);
    ownedRooms = res.rooms.filter(isValidRoomName);
  }

  if (!availableShards.includes(targetShard)) {
    availableShards.push(targetShard);
  }

  return {
    ownedRooms: [...new Set(ownedRooms)].sort(),
    availableShards,
  };
}

function isPngBuffer(buf) {
  return (
    Buffer.isBuffer(buf)
    && buf.length >= 24
    && buf[0] === 0x89
    && buf[1] === 0x50
    && buf[2] === 0x4e
    && buf[3] === 0x47
    && buf[4] === 0x0d
    && buf[5] === 0x0a
    && buf[6] === 0x1a
    && buf[7] === 0x0a
  );
}

function readObjectEnergy(obj) {
  if (!obj || typeof obj !== 'object') return 0;
  if (obj.store && typeof obj.store === 'object' && obj.store.energy !== undefined) {
    const n = Number(obj.store.energy);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }
  if (obj.energy !== undefined) {
    const n = Number(obj.energy);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }
  return 0;
}

export function compactRoomObjects(objects, selfUserId = null) {
  if (!Array.isArray(objects)) return [];
  const compacted = [];

  for (const obj of objects) {
    if (!obj || typeof obj !== 'object') continue;
    const type = obj.type;
    if (typeof type !== 'string' || !COMPACT_ROOM_OBJECT_TYPES.has(type)) continue;

    const x = Number(obj.x);
    const y = Number(obj.y);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 49 || y < 0 || y > 49) continue;

    const item = {x, y, type};

    if (selfUserId) {
      const objUser =
        typeof obj.user === 'string' && obj.user
          ? obj.user
          : typeof obj.reservation?.user === 'string' && obj.reservation.user
            ? obj.reservation.user
            : null;
      if (objUser !== null) {
        item.own = objUser === selfUserId;
      }
    } else if (typeof obj.own === 'boolean') {
      item.own = obj.own;
    }

    if (typeof obj.hits === 'number' && Number.isFinite(obj.hits)) {
      item.hits = obj.hits;
    }

    compacted.push(item);
  }

  return compacted;
}

export function summarizeRoomObjects(objects, ownerUserId = null) {
  let spawns = 0;
  let towers = 0;
  let labs = 0;
  let extensions = 0;
  let ramparts = 0;
  let minRampartHits = null;
  let walls = 0;
  let storageEnergy = null;
  let terminalEnergy = null;
  let sources = 0;
  let mineralType = null;
  let hasFactory = false;
  let hasNuker = false;
  let hasPowerSpawn = false;
  let hasObserver = false;

  const filterOwner = typeof ownerUserId === 'string' && ownerUserId.length > 0 ? ownerUserId : null;

  for (const obj of Array.isArray(objects) ? objects : []) {
    if (!obj || typeof obj !== 'object') continue;
    const type = obj.type;
    if (typeof type !== 'string') continue;

    if (filterOwner && typeof obj.user === 'string' && obj.user && obj.user !== filterOwner) {
      continue;
    }

    if (type === 'spawn') {
      spawns++;
    } else if (type === 'tower') {
      towers++;
    } else if (type === 'lab') {
      labs++;
    } else if (type === 'extension') {
      extensions++;
    } else if (type === 'rampart') {
      ramparts++;
      if (typeof obj.hits === 'number' && Number.isFinite(obj.hits)) {
        minRampartHits = minRampartHits === null ? obj.hits : Math.min(minRampartHits, obj.hits);
      }
    } else if (type === 'constructedWall') {
      walls++;
    } else if (type === 'storage') {
      storageEnergy = (storageEnergy ?? 0) + readObjectEnergy(obj);
    } else if (type === 'terminal') {
      terminalEnergy = (terminalEnergy ?? 0) + readObjectEnergy(obj);
    } else if (type === 'source') {
      sources++;
    } else if (type === 'mineral') {
      if (mineralType === null && typeof obj.mineralType === 'string' && obj.mineralType) {
        mineralType = obj.mineralType;
      }
    } else if (type === 'factory') {
      hasFactory = true;
    } else if (type === 'nuker') {
      hasNuker = true;
    } else if (type === 'powerSpawn') {
      hasPowerSpawn = true;
    } else if (type === 'observer') {
      hasObserver = true;
    }
  }

  return {
    spawns,
    towers,
    labs,
    extensions,
    ramparts,
    minRampartHits,
    walls,
    storageEnergy,
    terminalEnergy,
    sources,
    mineralType,
    hasFactory,
    hasNuker,
    hasPowerSpawn,
    hasObserver,
  };
}

export function selectKeyRoomsForDetail(memory, ownedRooms = [], limit = KEY_ROOM_DETAIL_LIMIT) {
  const result = [];
  const seen = new Set();
  const add = name => {
    if (result.length >= limit) return;
    if (!isValidRoomName(name) || seen.has(name)) return;
    seen.add(name);
    result.push(name);
  };

  for (const r of ownedRooms || []) add(r);

  const expandTarget = memory?.strategy?.expand?.currentTarget?.roomName;
  if (expandTarget) add(expandTarget);

  for (const r of memory?.strategy?.remoteHarvesting?.rooms || []) add(r);

  for (const [opKey, op] of Object.entries(memory?.operations || {})) {
    if (!op || typeof op !== 'object') continue;
    if (op.shouldTerminate) continue;
    if (op.type !== 'mining' && !opKey.startsWith('mine:')) continue;
    const colonIdx = opKey.indexOf(':');
    const roomName = isValidRoomName(op.roomName) ? op.roomName : colonIdx !== -1 ? opKey.slice(colonIdx + 1) : null;
    if (roomName) add(roomName);
  }

  return result;
}

export async function fetchEncodedRoomTerrain({baseApi, shard, roomName, headers, fetchImpl, token, terrainStore = null}) {
  const cached = terrainStore?.getRoomTerrain?.(shard, roomName);
  if (isValidTerrainString(cached)) {
    return cached;
  }

  const terrainUrl = `${baseApi}/game/room-terrain?room=${encodeURIComponent(roomName)}&encoded=1&shard=${encodeURIComponent(shard)}`;
  const terrainData = await fetchJsonReadOnly(terrainUrl, {
    headers,
    fetchImpl,
    token,
    label: `拉取房间地形 (${shard}/${roomName})`,
  });
  const encodedTerrain = terrainData?.terrain?.[0]?.terrain;
  if (Array.isArray(terrainData?.terrain) && terrainData.terrain.length === 0) {
    const err = new Error(`房间 ${shard}/${roomName} 不存在或超出世界边界`);
    err.statusCode = 404;
    throw err;
  }
  if (typeof encodedTerrain !== 'string' || encodedTerrain.length !== TERRAIN_STRING_LENGTH || !isValidTerrainString(encodedTerrain)) {
    const err = new Error(`房间 ${shard}/${roomName} 未返回有效 ${TERRAIN_STRING_LENGTH} 字符地形`);
    if (terrainData?.terrain === null || terrainData?.terrain === undefined) {
      err.statusCode = 404;
    }
    throw err;
  }
  terrainStore?.saveRoomTerrain?.(shard, roomName, encodedTerrain);
  return encodedTerrain;
}

function isDefaultOfficialServerUrl(serverUrl) {
  if (!serverUrl) return true;
  try {
    const parsed = new URL(serverUrl);
    return parsed.hostname === 'screeps.com';
  } catch {
    return false;
  }
}

export async function fetchTerrainTilePng({shard, roomName, token = null, serverUrl = null, fetchImpl = fetch, terrainStore = null}) {
  if (!isValidShard(shard)) {
    throw new Error(`非法 shard 名称：${String(shard)}`);
  }
  if (!isValidRoomName(roomName)) {
    throw new Error(`非法房间名：${String(roomName)}`);
  }

  const cachedTerrain = terrainStore?.getRoomTerrain?.(shard, roomName);
  if (isValidTerrainString(cachedTerrain)) {
    return encodeTerrainToPng(cachedTerrain);
  }

  const isOfficialDefault = shard !== 'shardSeason' && isDefaultOfficialServerUrl(serverUrl);
  if (isOfficialDefault) {
    const cdnUrl = `${OFFICIAL_TERRAIN_CDN_BASE}/${encodeURIComponent(shard)}/${encodeURIComponent(roomName)}.png`;
    try {
      const res = await fetchImpl(cdnUrl, {
        method: 'GET',
        signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(CDN_TERRAIN_TIMEOUT_MS) : undefined,
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (isPngBuffer(buf)) {
          return buf;
        }
      }
    } catch {
      // CDN 失败或超时时自动回退到 /game/room-terrain 实时合成。
    }
  }

  const baseApi = resolveApiRoot(shard, serverUrl || undefined);
  const headers = {};
  if (token) {
    headers['X-Token'] = token;
    headers['X-Username'] = token;
  }
  const encodedTerrain = await fetchEncodedRoomTerrain({
    baseApi,
    shard,
    roomName,
    headers,
    fetchImpl,
    token,
    terrainStore,
  });
  return encodeTerrainToPng(encodedTerrain);
}

export async function fetchRoomDetail({shard, roomName, token = null, serverUrl = null, username = null, userId = null, fetchImpl = fetch, terrainStore = null}) {
  if (!isValidShard(shard)) {
    throw new Error(`非法 shard 名称：${String(shard)}`);
  }
  if (!isValidRoomName(roomName)) {
    throw new Error(`非法房间名：${String(roomName)}`);
  }

  const baseApi = resolveApiRoot(shard, serverUrl || undefined);
  const headers = {};
  if (token) {
    headers['X-Token'] = token;
    headers['X-Username'] = token;
  }

  const objectsUrl = `${baseApi}/game/room-objects?room=${encodeURIComponent(roomName)}&shard=${encodeURIComponent(shard)}`;
  const [terrain, objectsRes] = await Promise.all([
    fetchEncodedRoomTerrain({
      baseApi,
      shard,
      roomName,
      headers,
      fetchImpl,
      token,
      terrainStore,
    }),
    fetchJsonReadOnly(objectsUrl, {
      headers,
      fetchImpl,
      token,
      label: `拉取房间对象 (${shard}/${roomName})`,
    }),
  ]);

  const rawObjects = Array.isArray(objectsRes?.objects) ? objectsRes.objects : [];

  let resolvedSelfUserId = typeof userId === 'string' && userId ? userId : null;
  if (!resolvedSelfUserId && typeof username === 'string' && username && objectsRes?.users && typeof objectsRes.users === 'object') {
    for (const [uid, info] of Object.entries(objectsRes.users)) {
      if (info && typeof info === 'object' && info.username === username) {
        resolvedSelfUserId = info._id || uid;
        break;
      }
    }
  }

  const controllerObj = rawObjects.find(obj => obj && obj.type === 'controller' && typeof obj.user === 'string' && obj.user);
  const roomOwnerUserId = controllerObj ? controllerObj.user : null;

  return {
    roomName,
    shard,
    fetchedAt: new Date().toISOString(),
    terrain,
    objects: compactRoomObjects(rawObjects, resolvedSelfUserId),
    stats: summarizeRoomObjects(rawObjects, roomOwnerUserId),
  };
}

async function runWithConcurrency(items, limit, worker) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return;
  const workerCount = Math.max(1, Math.min(limit, list.length));
  let cursor = 0;
  const runners = Array.from({length: workerCount}, async () => {
    while (cursor < list.length) {
      const index = cursor++;
      await worker(list[index], index);
    }
  });
  await Promise.all(runners);
}

export async function fetchEmpireMapRaw({shard = 'shard2', token, serverUrl = null, fetchImpl = fetch, terrainStore = null}) {
  if (!isValidShard(shard)) {
    throw new Error(`非法 shard 名称：${String(shard)}（支持 ${SUPPORTED_SHARDS.join(' / ')}）`);
  }
  if (!token) {
    throw new Error('缺少 Screeps API Token，无法拉取帝国大地图快照');
  }

  const baseApi = resolveApiRoot(shard, serverUrl || undefined);
  const headers = {
    'X-Token': token,
    'X-Username': token,
  };

  const [meRes, timeRes, memoryRes] = await Promise.all([
    fetchJsonReadOnly(`${baseApi}/auth/me`, {
      headers,
      fetchImpl,
      token,
      label: '获取账号信息 (/auth/me)',
    }),
    fetchJsonReadOnly(`${baseApi}/game/time?shard=${encodeURIComponent(shard)}`, {
      headers,
      fetchImpl,
      token,
      label: `获取游戏时间 (/game/time?shard=${shard})`,
    }),
    fetchJsonReadOnly(`${baseApi}/user/memory?shard=${encodeURIComponent(shard)}`, {
      headers,
      fetchImpl,
      token,
      label: `拉取只读 Memory (/user/memory?shard=${shard})`,
    }),
  ]);

  const username = typeof meRes?.username === 'string' ? meRes.username : null;
  const userId = typeof meRes?._id === 'string' ? meRes._id : null;
  const gameTime = Number.isFinite(Number(timeRes?.time)) ? Number(timeRes.time) : 0;

  const fullMemory = decodeScreepsMemoryData(memoryRes?.data);
  const memory = extractRelevantMemory(fullMemory);

  let ownedRooms = [];
  let availableShards = [shard];
  if (userId) {
    const userRoomsRes = await fetchJsonReadOnly(`${baseApi}/user/rooms?id=${encodeURIComponent(userId)}`, {
      headers,
      fetchImpl,
      token,
      label: '获取己方房间列表 (/user/rooms)',
    });
    const parsed = parseUserRoomsResponse(userRoomsRes, shard);
    ownedRooms = parsed.ownedRooms;
    availableShards = parsed.availableShards;
  }

  const knownRooms = collectKnownRoomNames(memory, ownedRooms);
  const mapStats = await fetchMapStatsBatched({
    baseApi,
    shard,
    roomNames: knownRooms,
    headers,
    fetchImpl,
    token,
  });

  const keyRooms = selectKeyRoomsForDetail(memory, ownedRooms, KEY_ROOM_DETAIL_LIMIT);
  const roomDetails = {};
  await runWithConcurrency(keyRooms, ROOM_DETAIL_CONCURRENCY, async roomName => {
    try {
      roomDetails[roomName] = await fetchRoomDetail({
        shard,
        roomName,
        token,
        serverUrl,
        username,
        userId,
        fetchImpl,
        terrainStore,
      });
    } catch {
      // 单房容错跳过，不阻塞整份快照。
    }
  });

  return {
    version: 1,
    shard,
    apiTarget: shard === 'shardSeason' ? 'season' : 'official',
    fetchedAt: new Date().toISOString(),
    gameTime,
    username,
    userId,
    availableShards,
    ownedRooms,
    memory,
    mapStats,
    roomDetails,
    ...(Array.isArray(memory.allies) ? {allies: memory.allies} : {}),
  };
}
