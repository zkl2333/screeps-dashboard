import {decodeTerrainMask, getTerrainLabel, isValidTerrainString} from './terrain-cache.js';

export const TERRAIN_COLORS = Object.freeze({
  plain: '#090d14',
  swamp: '#152920',
  wall: '#171c26',
});

export function buildRoomMapObjectIndex(mapObjects) {
  const index = new Map();
  if (!mapObjects || typeof mapObjects !== 'object') return index;

  const pushAt = (x, y, item) => {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 49 || y < 0 || y > 49) return;
    const key = y * 50 + x;
    let list = index.get(key);
    if (!list) {
      list = [];
      index.set(key, list);
    }
    list.push(item);
  };

  const pushCoords = (coords, type, label) => {
    if (!Array.isArray(coords)) return;
    for (const entry of coords) {
      if (!Array.isArray(entry)) continue;
      pushAt(entry[0], entry[1], {type, label, extra: entry[2] ?? null});
    }
  };

  pushCoords(mapObjects.roads, 'road', '道路');
  pushCoords(mapObjects.walls, 'constructedWall', '建筑墙壁');
  pushCoords(mapObjects.ramparts, 'rampart', '城墙');
  pushCoords(mapObjects.containers, 'container', '容器');
  pushCoords(mapObjects.extensions, 'extension', '扩展');
  pushCoords(mapObjects.links, 'link', 'Link');
  pushCoords(mapObjects.labs, 'lab', '实验室');
  pushCoords(mapObjects.towers, 'tower', '塔');
  pushCoords(mapObjects.spawns, 'spawn', '母巢');
  pushCoords(mapObjects.sources, 'source', '能量源');

  if (Array.isArray(mapObjects.storage)) {
    pushAt(mapObjects.storage[0], mapObjects.storage[1], {type: 'storage', label: '仓库'});
  }
  if (Array.isArray(mapObjects.terminal)) {
    pushAt(mapObjects.terminal[0], mapObjects.terminal[1], {type: 'terminal', label: '终端'});
  }
  if (Array.isArray(mapObjects.factory)) {
    pushAt(mapObjects.factory[0], mapObjects.factory[1], {type: 'factory', label: '工厂'});
  }
  if (Array.isArray(mapObjects.nuker)) {
    pushAt(mapObjects.nuker[0], mapObjects.nuker[1], {type: 'nuker', label: '核弹发射井'});
  }
  if (Array.isArray(mapObjects.powerSpawn)) {
    pushAt(mapObjects.powerSpawn[0], mapObjects.powerSpawn[1], {type: 'powerSpawn', label: '超能母巢'});
  }
  if (Array.isArray(mapObjects.observer)) {
    pushAt(mapObjects.observer[0], mapObjects.observer[1], {type: 'observer', label: '观察者'});
  }
  if (Array.isArray(mapObjects.extractor)) {
    pushAt(mapObjects.extractor[0], mapObjects.extractor[1], {type: 'extractor', label: '矿机'});
  }
  if (Array.isArray(mapObjects.controller)) {
    pushAt(mapObjects.controller[0], mapObjects.controller[1], {type: 'controller', label: '控制器'});
  }
  if (Array.isArray(mapObjects.mineral)) {
    const mType = mapObjects.mineral[2] ? ` (${mapObjects.mineral[2]})` : '';
    pushAt(mapObjects.mineral[0], mapObjects.mineral[1], {
      type: 'mineral',
      label: `矿物${mType}`,
      extra: mapObjects.mineral[2] ?? null,
    });
  }
  if (Array.isArray(mapObjects.ownCreeps)) {
    for (const c of mapObjects.ownCreeps) {
      if (!Array.isArray(c)) continue;
      pushAt(c[0], c[1], {
        type: 'ownCreep',
        label: c[2] ? `己方 creep (${c[2]})` : '己方 creep',
      });
    }
  }
  if (Array.isArray(mapObjects.hostileCreeps)) {
    for (const c of mapObjects.hostileCreeps) {
      if (!Array.isArray(c)) continue;
      pushAt(c[0], c[1], {
        type: 'hostileCreep',
        label: c[2] ? `敌方 creep (${c[2]})` : '敌方 creep',
      });
    }
  }
  if (Array.isArray(mapObjects.nukes)) {
    for (const n of mapObjects.nukes) {
      if (!Array.isArray(n)) continue;
      pushAt(n[0], n[1], {
        type: 'nuke',
        label: '在途核弹落点',
        extra: n[2] ?? null,
      });
    }
  }

  return index;
}

export function describeRoomTile({x, y, terrain, objectIndex}) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 49 || y < 0 || y > 49) {
    return null;
  }
  const idx = y * 50 + x;
  const terrainMask = isValidTerrainString(terrain) ? decodeTerrainMask(terrain.charCodeAt(idx)) : 0;
  const objects = objectIndex instanceof Map ? (objectIndex.get(idx) || []) : [];
  return {
    x,
    y,
    terrainMask,
    terrainLabel: isValidTerrainString(terrain) ? getTerrainLabel(terrainMask) : '地形加载中',
    objects,
  };
}
