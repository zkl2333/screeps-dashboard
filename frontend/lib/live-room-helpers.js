import {formatHits, formatNumber, formatTicks, STRUCTURE_LABELS} from './format.js';

const ROOM_NAME_RE = /^([EW])(\d+)([NS])(\d+)$/i;
const MAX_ROOM_COORD = 120;

const EXTRA_OBJECT_LABELS = Object.freeze({
  creep: 'creep',
  powerCreep: '超能 creep',
  source: '能量源',
  mineral: '矿物',
  deposit: '沉积物',
  keeperLair: '守卫巢穴',
  invaderCore: '入侵核心',
  powerBank: '超能宝库',
  tombstone: '墓碑',
  ruin: '废墟',
  flag: '旗帜',
  portal: '传送门',
  energy: '地面能量',
  resource: '地面资源',
  nuke: '核弹',
});

const BODY_PART_LABELS = Object.freeze({
  move: 'MOVE',
  work: 'WORK',
  carry: 'CARRY',
  attack: 'ATTACK',
  ranged_attack: 'RANGED',
  heal: 'HEAL',
  tough: 'TOUGH',
  claim: 'CLAIM',
});

const OBJECT_PRIORITY_GROUPS = new Map([
  ['creep', 0],
  ['powerCreep', 0],
  ['spawn', 10],
  ['tower', 11],
  ['storage', 12],
  ['terminal', 13],
  ['controller', 14],
  ['lab', 15],
  ['nuker', 16],
  ['powerSpawn', 17],
  ['factory', 18],
  ['observer', 19],
  ['link', 20],
  ['extension', 21],
  ['extractor', 22],
  ['container', 23],
  ['keeperLair', 24],
  ['invaderCore', 25],
  ['powerBank', 26],
  ['portal', 27],
  ['source', 30],
  ['mineral', 31],
  ['deposit', 32],
  ['tombstone', 33],
  ['ruin', 34],
  ['energy', 35],
  ['resource', 35],
  ['nuke', 36],
  ['flag', 37],
  ['constructionSite', 40],
  ['rampart', 50],
  ['constructedWall', 51],
  ['road', 60],
]);

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function cloneValue(value) {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

function sanitizeNewValue(value) {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) return cloneValue(value);
  if (isPlainObject(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const sanitized = sanitizeNewValue(v);
      if (sanitized !== undefined) {
        out[k] = sanitized;
      }
    }
    return out;
  }
  return value;
}

export function mergeClientObjectPatch(prev, patch) {
  if (patch === null) return null;
  if (!isPlainObject(patch)) {
    return Array.isArray(patch) ? cloneValue(patch) : patch;
  }
  if (!isPlainObject(prev)) {
    return sanitizeNewValue(patch) || {};
  }

  const next = {...prev};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) {
      delete next[key];
      continue;
    }
    if (value === undefined) continue;
    if (isPlainObject(value)) {
      next[key] = isPlainObject(next[key])
        ? mergeClientObjectPatch(next[key], value)
        : (sanitizeNewValue(value) || {});
    } else if (Array.isArray(value)) {
      next[key] = cloneValue(value);
    } else {
      next[key] = value;
    }
  }
  return next;
}

export function applyClientRoomDelta(prevState, delta) {
  const prev = isPlainObject(prevState) ? prevState : {};
  const nextObjects = isPlainObject(prev.objects) ? {...prev.objects} : {};
  const nextUsers = isPlainObject(prev.users) ? {...prev.users} : {};
  const nextInfo = isPlainObject(prev.info) ? {...prev.info} : {};

  let nextGameTime = Number.isFinite(Number(prev.gameTime)) && prev.gameTime !== null
    ? Number(prev.gameTime)
    : null;
  let gameTimeAdvanced = false;

  if (isPlainObject(delta)) {
    if (delta.gameTime !== undefined && delta.gameTime !== null && Number.isFinite(Number(delta.gameTime))) {
      const parsedTime = Number(delta.gameTime);
      gameTimeAdvanced = nextGameTime === null || parsedTime > nextGameTime;
      nextGameTime = parsedTime;
    }

    if (isPlainObject(delta.objects)) {
      for (const [id, patch] of Object.entries(delta.objects)) {
        if (patch === null) {
          delete nextObjects[id];
        } else if (patch !== undefined) {
          nextObjects[id] = mergeClientObjectPatch(nextObjects[id], patch);
        }
      }
    }

    if (isPlainObject(delta.users)) {
      for (const [userId, userPatch] of Object.entries(delta.users)) {
        if (userPatch === null) {
          delete nextUsers[userId];
        } else if (isPlainObject(userPatch)) {
          nextUsers[userId] = mergeClientObjectPatch(nextUsers[userId], userPatch);
        } else if (userPatch !== undefined) {
          nextUsers[userId] = userPatch;
        }
      }
    }

    if (isPlainObject(delta.info)) {
      Object.assign(nextInfo, delta.info);
    }
  }

  let nextFlags = prev.flags !== undefined ? prev.flags : '';
  if (isPlainObject(delta) && delta.flags !== undefined) {
    nextFlags = Array.isArray(delta.flags) ? cloneValue(delta.flags) : delta.flags;
  }

  let nextVisual = typeof prev.visual === 'string' ? prev.visual : '';
  if (isPlainObject(delta) && typeof delta.visual === 'string') {
    nextVisual = delta.visual;
  } else if (gameTimeAdvanced) {
    nextVisual = '';
  }

  return {
    gameTime: nextGameTime,
    objects: nextObjects,
    users: nextUsers,
    flags: nextFlags,
    visual: nextVisual,
    info: nextInfo,
  };
}

export function parseRoomNameCoords(roomName) {
  if (typeof roomName !== 'string') return null;
  const match = ROOM_NAME_RE.exec(roomName.trim());
  if (!match) return null;
  const [, ew, xStr, ns, yStr] = match;
  const x = Number(xStr);
  const y = Number(yStr);
  if (!Number.isInteger(x) || !Number.isInteger(y) || x > MAX_ROOM_COORD || y > MAX_ROOM_COORD) {
    return null;
  }
  const wx = ew.toUpperCase() === 'W' ? -x - 1 : x;
  const wy = ns.toUpperCase() === 'N' ? -y - 1 : y;
  return {wx, wy};
}

export function formatRoomNameFromCoords(wx, wy) {
  if (!Number.isInteger(wx) || !Number.isInteger(wy)) return null;
  const xPart = wx < 0 ? `W${-wx - 1}` : `E${wx}`;
  const yPart = wy < 0 ? `N${-wy - 1}` : `S${wy}`;
  const xAbs = wx < 0 ? -wx - 1 : wx;
  const yAbs = wy < 0 ? -wy - 1 : wy;
  if (xAbs > MAX_ROOM_COORD || yAbs > MAX_ROOM_COORD) return null;
  return `${xPart}${yPart}`;
}

export function computeNeighborRoomName(roomName, dx = 0, dy = 0) {
  if (!Number.isInteger(dx) || !Number.isInteger(dy)) return null;
  const coords = parseRoomNameCoords(roomName);
  if (!coords) return null;
  return formatRoomNameFromCoords(coords.wx + dx, coords.wy + dy);
}

export function screenToRoomTile(clientX, clientY, rect, camera) {
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
  if (!camera || !Number.isFinite(camera.tilePx) || camera.tilePx <= 0) return null;
  if (!Number.isFinite(camera.offsetX) || !Number.isFinite(camera.offsetY)) return null;

  const left = Number.isFinite(rect?.left) ? rect.left : 0;
  const top = Number.isFinite(rect?.top) ? rect.top : 0;
  const localX = clientX - left;
  const localY = clientY - top;

  if (Number.isFinite(rect?.width) && (localX < 0 || localX >= rect.width)) return null;
  if (Number.isFinite(rect?.height) && (localY < 0 || localY >= rect.height)) return null;

  const x = Math.floor((localX - camera.offsetX) / camera.tilePx);
  const y = Math.floor((localY - camera.offsetY) / camera.tilePx);
  if (x < 0 || x > 49 || y < 0 || y > 49) return null;
  return {x, y};
}

export function roomTileToScreen(tileX, tileY, rect, camera) {
  if (!Number.isInteger(tileX) || !Number.isInteger(tileY) || tileX < 0 || tileX > 49 || tileY < 0 || tileY > 49) {
    return null;
  }
  if (!camera || !Number.isFinite(camera.tilePx) || camera.tilePx <= 0) return null;
  if (!Number.isFinite(camera.offsetX) || !Number.isFinite(camera.offsetY)) return null;

  const left = Number.isFinite(rect?.left) ? rect.left : 0;
  const top = Number.isFinite(rect?.top) ? rect.top : 0;
  const x = left + camera.offsetX + tileX * camera.tilePx;
  const y = top + camera.offsetY + tileY * camera.tilePx;
  return {
    x,
    y,
    centerX: x + camera.tilePx / 2,
    centerY: y + camera.tilePx / 2,
    size: camera.tilePx,
  };
}

export function getObjectSelectPriority(obj) {
  if (!obj || typeof obj !== 'object') return 999;
  const base = OBJECT_PRIORITY_GROUPS.get(obj.type);
  if (base !== undefined) return base;
  return 45;
}

export function selectObjectsAtTile(objectsMap, x, y) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 49 || y < 0 || y > 49) {
    return [];
  }
  let list = [];
  if (Array.isArray(objectsMap)) {
    list = objectsMap;
  } else if (objectsMap instanceof Map) {
    list = [...objectsMap.values()];
  } else if (isPlainObject(objectsMap)) {
    list = Object.entries(objectsMap).map(([id, item]) => (
      item && typeof item === 'object' && item._id === undefined ? {_id: id, ...item} : item
    ));
  }

  const matched = list.filter(obj => obj && obj.x === x && obj.y === y);
  matched.sort((a, b) => {
    const diff = getObjectSelectPriority(a) - getObjectSelectPriority(b);
    if (diff !== 0) return diff;
    return String(a._id || a.name || a.type || '').localeCompare(String(b._id || b.name || b.type || ''));
  });
  return matched;
}

export function buildBadgeUrlMap(users) {
  const result = {};
  if (!isPlainObject(users)) return result;
  for (const user of Object.values(users)) {
    if (!isPlainObject(user) || typeof user.username !== 'string') continue;
    const username = user.username.trim();
    if (!username) continue;
    result[username] = `/api/live/badge?username=${encodeURIComponent(username)}`;
  }
  return result;
}

export function parseRoomFlags(flags, roomName = '') {
  if (!flags) return [];
  const list = [];
  if (Array.isArray(flags)) {
    for (const f of flags) {
      if (!isPlainObject(f)) continue;
      const x = Number(f.x);
      const y = Number(f.y);
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 49 || y < 0 || y > 49) continue;
      list.push({
        _id: f._id || `flag:${f.name || `${x},${y}`}`,
        type: 'flag',
        room: f.room || roomName,
        name: f.name || 'Flag',
        color: Number(f.color) || 10,
        secondaryColor: Number(f.secondaryColor) || Number(f.color) || 10,
        x,
        y,
      });
    }
    return list;
  }

  if (typeof flags !== 'string' || !flags.trim()) return [];
  for (const raw of flags.split('|')) {
    const entry = raw.trim();
    if (!entry) continue;
    const parts = entry.split('~');
    if (parts.length < 5) continue;
    const name = parts[0];
    const color = Number(parts[1]) || 10;
    const secondaryColor = Number(parts[2]) || color;
    const hasRoom = parts.length >= 6 && /^[EW]\d+[NS]\d+$/i.test(parts[3]);
    const flagRoom = hasRoom ? parts[3].toUpperCase() : roomName;
    const x = Number(hasRoom ? parts[4] : parts[3]);
    const y = Number(hasRoom ? parts[5] : parts[4]);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 49 || y < 0 || y > 49) continue;
    list.push({
      _id: `flag:${name}:${x}:${y}`,
      type: 'flag',
      room: flagRoom,
      name,
      color,
      secondaryColor,
      x,
      y,
    });
  }
  return list;
}

export function parseRoomVisualLines(visualStr) {
  if (typeof visualStr !== 'string' || !visualStr.trim()) return [];
  const items = [];
  for (const line of visualStr.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        items.push(parsed);
      }
    } catch {
      // ignore malformed visual line
    }
  }
  return items;
}

export function getObjectTypeLabel(type) {
  if (!type) return '未知对象';
  return STRUCTURE_LABELS[type] || EXTRA_OBJECT_LABELS[type] || type;
}

function resolveUserLabel(userId, users) {
  if (!userId) return null;
  if (userId === '2') return 'Invader (NPC)';
  if (userId === '3') return 'Source Keeper (NPC)';
  const userObj = isPlainObject(users) ? users[userId] : null;
  return userObj?.username || String(userId);
}

export function summarizeRoomObject(obj, users = {}, gameTime = null) {
  if (!isPlainObject(obj)) return null;

  const title = getObjectTypeLabel(obj.type);
  let subtitle = '';
  if (obj.name) subtitle = String(obj.name);
  else if (obj.type === 'controller' && obj.level !== undefined) subtitle = `RCL ${obj.level}`;
  else if (obj.type === 'mineral' && obj.mineralType) subtitle = String(obj.mineralType);
  else if (obj.type === 'deposit' && obj.depositType) subtitle = String(obj.depositType);
  else if (obj.type === 'constructionSite' && obj.structureType) {
    subtitle = `建造：${getObjectTypeLabel(obj.structureType)}`;
  }

  let owner = resolveUserLabel(obj.user, users);
  if (!owner && obj.reservation?.username) {
    owner = `${obj.reservation.username}（预订）`;
  } else if (!owner && obj.sign?.username) {
    owner = `${obj.sign.username}（签名）`;
  }

  const hits = Number.isFinite(Number(obj.hits))
    ? {current: Number(obj.hits), max: Number.isFinite(Number(obj.hitsMax)) ? Number(obj.hitsMax) : null}
    : null;

  const storeEntries = [];
  if (isPlainObject(obj.store)) {
    for (const [res, amt] of Object.entries(obj.store)) {
      const num = Number(amt);
      if (Number.isFinite(num) && num > 0) {
        storeEntries.push({resource: res, amount: num});
      }
    }
    storeEntries.sort((a, b) => {
      if (a.resource === 'energy' && b.resource !== 'energy') return -1;
      if (b.resource === 'energy' && a.resource !== 'energy') return 1;
      return b.amount - a.amount;
    });
  } else if (Number.isFinite(Number(obj.energy)) && Number(obj.energy) > 0) {
    storeEntries.push({resource: 'energy', amount: Number(obj.energy)});
  } else if (Number.isFinite(Number(obj.amount)) && obj.amount > 0) {
    storeEntries.push({resource: obj.resourceType || 'energy', amount: Number(obj.amount)});
  }

  const energyAmount = isPlainObject(obj.store) && Number.isFinite(Number(obj.store.energy))
    ? Number(obj.store.energy)
    : (Number.isFinite(Number(obj.energy)) ? Number(obj.energy) : null);
  const energyCap = isPlainObject(obj.storeCapacityResource) && Number.isFinite(Number(obj.storeCapacityResource.energy))
    ? Number(obj.storeCapacityResource.energy)
    : (Number.isFinite(Number(obj.energyCapacity))
      ? Number(obj.energyCapacity)
      : (Number.isFinite(Number(obj.storeCapacity)) ? Number(obj.storeCapacity) : null));
  const energy = energyAmount !== null || energyCap !== null
    ? {current: energyAmount ?? 0, capacity: energyCap}
    : null;

  const storeCapacity = Number.isFinite(Number(obj.storeCapacity))
    ? Number(obj.storeCapacity)
    : (isPlainObject(obj.storeCapacityResource)
      ? Object.values(obj.storeCapacityResource).reduce((acc, v) => acc + (Number(v) || 0), 0)
      : null);

  let body = null;
  if (Array.isArray(obj.body) && obj.body.length > 0) {
    const counts = {};
    const boosts = {};
    let damaged = 0;
    for (const part of obj.body) {
      if (!part || !part.type) continue;
      counts[part.type] = (counts[part.type] || 0) + 1;
      if (part.boost) {
        boosts[part.boost] = (boosts[part.boost] || 0) + 1;
      }
      if (Number.isFinite(Number(part.hits)) && part.hits < 100) {
        damaged++;
      }
    }
    body = {
      total: obj.body.length,
      counts,
      boosts,
      damaged,
      summary: Object.entries(counts)
        .map(([part, cnt]) => `${BODY_PART_LABELS[part] || part}×${cnt}`)
        .join(' · '),
    };
  }

  const timers = [];
  const hasTime = Number.isFinite(Number(gameTime)) && gameTime !== null;
  const nowTick = hasTime ? Number(gameTime) : null;

  const pushTickDelta = (label, targetTick) => {
    if (nowTick === null || !Number.isFinite(Number(targetTick))) return;
    const remain = Math.max(0, Math.round(Number(targetTick) - nowTick));
    timers.push({label, ticks: remain, value: formatTicks(remain)});
  };

  if (obj.ageTime !== undefined) pushTickDelta('剩余寿命 (TTL)', obj.ageTime);
  if (obj.spawning) {
    const spawnName = obj.spawning.name || 'creep';
    if (nowTick !== null && Number.isFinite(Number(obj.spawning.spawnTime))) {
      const rem = Math.max(0, Math.round(Number(obj.spawning.spawnTime) - nowTick));
      timers.push({label: `孵化中 (${spawnName})`, ticks: rem, value: formatTicks(rem)});
    } else if (Number.isFinite(Number(obj.spawning.remainingTime))) {
      timers.push({
        label: `孵化中 (${spawnName})`,
        ticks: obj.spawning.remainingTime,
        value: formatTicks(obj.spawning.remainingTime),
      });
    }
  }
  if (obj.type === 'controller') {
    if (obj.downgradeTime !== undefined) pushTickDelta('降级倒计时', obj.downgradeTime);
    if (nowTick !== null && Number.isFinite(Number(obj.safeMode)) && obj.safeMode > nowTick) {
      pushTickDelta('安全模式剩余', obj.safeMode);
    }
    if (obj.reservation?.endTime !== undefined) {
      pushTickDelta('预订剩余', obj.reservation.endTime);
    } else if (Number.isFinite(Number(obj.reservation?.ticksToEnd))) {
      timers.push({
        label: '预订剩余',
        ticks: obj.reservation.ticksToEnd,
        value: formatTicks(obj.reservation.ticksToEnd),
      });
    }
  }
  if (Number.isFinite(Number(obj.cooldown)) && Number(obj.cooldown) > 0) {
    timers.push({label: '冷却', ticks: Number(obj.cooldown), value: formatTicks(obj.cooldown)});
  } else if (nowTick !== null && Number.isFinite(Number(obj.cooldownTime)) && obj.cooldownTime > nowTick) {
    pushTickDelta('冷却结束', obj.cooldownTime);
  }
  if (obj.nextRegenerationTime !== undefined) pushTickDelta('再生倒计时', obj.nextRegenerationTime);
  if (obj.decayTime !== undefined) pushTickDelta('衰减倒计时', obj.decayTime);
  if (obj.landTime !== undefined) pushTickDelta('核弹着陆', obj.landTime);

  const details = [];
  if (Number.isInteger(obj.x) && Number.isInteger(obj.y)) {
    details.push({label: '坐标', value: `(${obj.x}, ${obj.y})`});
  }
  if (owner) details.push({label: '归属', value: owner});
  if (hits) {
    details.push({
      label: '耐久',
      value: hits.max ? `${formatHits(hits.current)} / ${formatHits(hits.max)}` : formatHits(hits.current),
    });
  }
  if (obj.type === 'controller') {
    details.push({label: 'RCL 等级', value: `RCL ${obj.level ?? 0}`});
    if (obj.progressTotal > 0) {
      const pct = ((Number(obj.progress || 0) / obj.progressTotal) * 100).toFixed(1);
      details.push({
        label: '升级进度',
        value: `${formatNumber(obj.progress || 0)} / ${formatNumber(obj.progressTotal)} (${pct}%)`,
      });
    }
    if (obj.safeModeAvailable !== undefined) {
      details.push({label: '可用安全模式', value: `${obj.safeModeAvailable} 次`});
    }
    if (obj.sign?.text) {
      details.push({label: '控制器签名', value: obj.sign.text});
    }
  }
  if (obj.type === 'constructionSite' && obj.progressTotal > 0) {
    const pct = ((Number(obj.progress || 0) / obj.progressTotal) * 100).toFixed(1);
    details.push({
      label: '建造进度',
      value: `${formatNumber(obj.progress || 0)} / ${formatNumber(obj.progressTotal)} (${pct}%)`,
    });
  }
  if (obj.type === 'mineral' && obj.mineralAmount !== undefined) {
    details.push({label: '剩余储量', value: formatNumber(obj.mineralAmount, 'full')});
  }
  if (obj.type === 'factory' && obj.level !== undefined) {
    details.push({label: '工厂等级', value: `Lv.${obj.level}`});
  }
  if (obj.type === 'creep' && Number.isFinite(Number(obj.fatigue)) && obj.fatigue > 0) {
    details.push({label: '疲劳值', value: String(obj.fatigue)});
  }
  if (obj.type === 'rampart') {
    details.push({label: '通行权限', value: obj.isPublic ? '公开通行' : '仅友方'});
  }
  if (obj.say?.message) {
    details.push({label: '发言气泡', value: obj.say.message});
  }

  return {
    id: obj._id || `${obj.type}:${obj.x}:${obj.y}`,
    type: obj.type,
    title,
    subtitle,
    owner,
    hits,
    energy,
    store: storeEntries,
    storeCapacity,
    body,
    timers,
    details,
  };
}
