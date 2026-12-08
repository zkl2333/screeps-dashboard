const ROOM_MAP_STATIC_KEYS = ['w', 'r', 'pb', 'p', 's', 'm', 'c', 'k'];
const ROOM_MAP_STATIC_KEY_SET = new Set(ROOM_MAP_STATIC_KEYS);

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function sanitizeNewValue(value) {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) {
    return structuredClone(value);
  }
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

export function formatRoomMapChannel(shard, room) {
  return shard ? `roomMap2:${shard}/${room}` : `roomMap2:${room}`;
}

export function formatRoomChannel(shard, room) {
  return shard ? `room:${shard}/${room}` : `room:${room}`;
}

export function formatMapVisualChannel(userId, shard) {
  return shard ? `mapVisual:${userId}/${shard}` : `mapVisual:${userId}`;
}

export function mergeObjectPatch(prev, patch) {
  if (patch === null) return null;
  if (!isPlainObject(patch)) {
    return Array.isArray(patch) ? structuredClone(patch) : patch;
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
        ? mergeObjectPatch(next[key], value)
        : (sanitizeNewValue(value) || {});
    } else if (Array.isArray(value)) {
      next[key] = structuredClone(value);
    } else {
      next[key] = value;
    }
  }
  return next;
}

export function applyRoomDelta(prevState, delta) {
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
          nextObjects[id] = mergeObjectPatch(nextObjects[id], patch);
        }
      }
    }

    if (isPlainObject(delta.users)) {
      for (const [userId, userPatch] of Object.entries(delta.users)) {
        if (userPatch === null) {
          delete nextUsers[userId];
        } else if (isPlainObject(userPatch)) {
          nextUsers[userId] = mergeObjectPatch(nextUsers[userId], userPatch);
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
    nextFlags = Array.isArray(delta.flags) ? structuredClone(delta.flags) : delta.flags;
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

function filterCoordList(points) {
  if (!Array.isArray(points)) return [];
  const valid = [];
  for (const pt of points) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const x = pt[0];
    const y = pt[1];
    if (
      Number.isInteger(x) && Number.isInteger(y)
      && x >= 0 && x <= 49
      && y >= 0 && y <= 49
    ) {
      valid.push([x, y]);
    }
  }
  return valid;
}

export function normalizeRoomMap2Payload(payload) {
  const result = {
    w: [],
    r: [],
    pb: [],
    p: [],
    s: [],
    m: [],
    c: [],
    k: [],
    users: {},
  };
  if (!isPlainObject(payload)) return result;

  for (const key of ROOM_MAP_STATIC_KEYS) {
    if (Array.isArray(payload[key])) {
      result[key] = filterCoordList(payload[key]);
    }
  }

  for (const [key, value] of Object.entries(payload)) {
    if (ROOM_MAP_STATIC_KEY_SET.has(key)) continue;
    if (!Array.isArray(value)) continue;
    const coords = filterCoordList(value);
    if (coords.length > 0) {
      result.users[key] = coords;
    }
  }

  return result;
}
