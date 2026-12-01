/**
 * 全帝国大地图坐标解析、房间分类与边界计算纯函数。
 *
 * Screeps 世界坐标映射约定（确保东西/南北跨越 0 轴连续相邻）：
 * - E0 -> wx = 0, E1 -> wx = 1, ...
 * - W0 -> wx = -1, W1 -> wx = -2, ...（W0 在 E0 正左侧，间距 1）
 * - S0 -> wy = 0, S1 -> wy = 1, ...
 * - N0 -> wy = -1, N1 -> wy = -2, ...（N0 在 S0 正上方，间距 1）
 */

import {isValidRoomName, VALID_ROOM_NAME_RE} from '../screeps-routing.js';

export {isValidRoomName, VALID_ROOM_NAME_RE};

const ENCODED_POS_ROOM_RE = /^([EW]\d+[NS]\d+)(?:@\d+x\d+|:\d+:\d+)$/;

export function extractRoomNameFromPos(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (VALID_ROOM_NAME_RE.test(trimmed)) return trimmed;
  const match = ENCODED_POS_ROOM_RE.exec(trimmed);
  return match ? match[1] : null;
}

export function parseRoomName(roomName) {
  if (typeof roomName !== 'string') return null;
  const match = VALID_ROOM_NAME_RE.exec(roomName.trim());
  if (!match) return null;

  const xDir = match[1];
  const xNum = Number(match[2]);
  const yDir = match[3];
  const yNum = Number(match[4]);
  if (!Number.isSafeInteger(xNum) || !Number.isSafeInteger(yNum)) return null;

  const wx = xDir === 'W' ? -xNum - 1 : xNum;
  const wy = yDir === 'N' ? -yNum - 1 : yNum;

  return {wx, wy, xDir, xNum, yDir, yNum};
}

export function formatWorldX(wx) {
  return wx < 0 ? `W${-wx - 1}` : `E${wx}`;
}

export function formatWorldY(wy) {
  return wy < 0 ? `N${-wy - 1}` : `S${wy}`;
}

export function formatRoomName(wx, wy) {
  return `${formatWorldX(wx)}${formatWorldY(wy)}`;
}

export function getRoomGridDistance(roomA, roomB) {
  const a = typeof roomA === 'string' ? parseRoomName(roomA) : roomA;
  const b = typeof roomB === 'string' ? parseRoomName(roomB) : roomB;
  if (!a || !b) return null;

  const dx = Math.abs(a.wx - b.wx);
  const dy = Math.abs(a.wy - b.wy);
  return {
    dx,
    dy,
    manhattan: dx + dy,
    chebyshev: Math.max(dx, dy),
  };
}

export function classifyRoomKind(roomName) {
  const parsed = parseRoomName(roomName);
  if (!parsed) {
    throw new Error(`非法房间名：${String(roomName)}`);
  }

  const mx = parsed.xNum % 10;
  const my = parsed.yNum % 10;

  if (mx === 0 || my === 0) return 'highway';
  if (mx === 5 && my === 5) return 'center';
  if (mx >= 4 && mx <= 6 && my >= 4 && my <= 6) return 'sk';
  return 'normal';
}

export function computeBounds(rooms) {
  if (!rooms) return null;

  const items = Array.isArray(rooms)
    ? rooms
    : typeof rooms === 'object'
      ? Object.entries(rooms).map(([key, value]) => {
          if (value && typeof value === 'object' && typeof value.wx === 'number' && typeof value.wy === 'number') {
            return value;
          }
          if (value && typeof value === 'object' && typeof value.roomName === 'string') {
            return value.roomName;
          }
          return key;
        })
      : [];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const item of items) {
    let wx;
    let wy;
    if (typeof item === 'string') {
      const parsed = parseRoomName(item);
      if (!parsed) continue;
      wx = parsed.wx;
      wy = parsed.wy;
    } else if (item && typeof item === 'object') {
      if (typeof item.wx === 'number' && typeof item.wy === 'number') {
        wx = item.wx;
        wy = item.wy;
      } else if (typeof item.roomName === 'string') {
        const parsed = parseRoomName(item.roomName);
        if (!parsed) continue;
        wx = parsed.wx;
        wy = parsed.wy;
      } else {
        continue;
      }
    } else {
      continue;
    }

    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy;
    if (wy > maxY) maxY = wy;
  }

  if (!Number.isFinite(minX)) return null;
  return {minX, maxX, minY, maxY};
}
