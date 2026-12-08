import {parseRoomFlags, parseRoomVisualLines} from './live-room-helpers.js';
import {decodeTerrainMask, isValidTerrainString} from './terrain-cache.js';

function applyVisualStrokeStyle(ctx, style = {}, tilePx) {
  const widthScale = Math.max(0.8, tilePx * (Number(style.width) || 0.1));
  ctx.lineWidth = style.strokeWidth !== undefined
    ? Math.max(0.8, tilePx * Number(style.strokeWidth))
    : widthScale;
  ctx.strokeStyle = style.stroke || style.color || '#ffffff';
  if (style.lineStyle === 'dashed') {
    ctx.setLineDash([Math.max(4, tilePx * 0.25), Math.max(3, tilePx * 0.18)]);
  } else if (style.lineStyle === 'dotted') {
    ctx.setLineDash([Math.max(1.5, tilePx * 0.08), Math.max(2, tilePx * 0.14)]);
  } else {
    ctx.setLineDash([]);
  }
}

export function drawRoomVisualOverlay(ctx, {
  visualStr = '',
  showVisual = true,
  camera,
  selectedTile = null,
  hoveredTile = null,
  width,
  height,
}) {
  ctx.clearRect(0, 0, width, height);
  if (!camera || !Number.isFinite(camera.tilePx) || camera.tilePx <= 0) return;

  const {offsetX, offsetY, tilePx} = camera;

  // RoomVisual primitive rendering
  if (showVisual && typeof visualStr === 'string' && visualStr.trim()) {
    const items = parseRoomVisualLines(visualStr);
    for (const item of items) {
      const s = item.s || {};
      const baseAlpha = Number.isFinite(Number(s.opacity)) ? Math.max(0, Math.min(1, Number(s.opacity))) : 0.65;
      ctx.save();
      ctx.globalAlpha = baseAlpha;

      if (item.t === 'c' && Number.isFinite(item.x) && Number.isFinite(item.y)) {
        const cx = offsetX + (item.x + 0.5) * tilePx;
        const cy = offsetY + (item.y + 0.5) * tilePx;
        const r = Math.max(1.5, (Number(s.radius) || 0.15) * tilePx);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        if (s.fill !== null) {
          ctx.fillStyle = s.fill || '#ffffff';
          ctx.fill();
        }
        if (s.stroke) {
          applyVisualStrokeStyle(ctx, s, tilePx);
          ctx.stroke();
        }
      } else if (item.t === 'r' && Number.isFinite(item.x) && Number.isFinite(item.y)) {
        const rx = offsetX + item.x * tilePx;
        const ry = offsetY + item.y * tilePx;
        const rw = (Number(item.w) || 1) * tilePx;
        const rh = (Number(item.h) || 1) * tilePx;
        if (s.fill !== null) {
          ctx.fillStyle = s.fill || '#ffffff';
          ctx.fillRect(rx, ry, rw, rh);
        }
        if (s.stroke) {
          applyVisualStrokeStyle(ctx, s, tilePx);
          ctx.strokeRect(rx, ry, rw, rh);
        }
      } else if (item.t === 'l' && Number.isFinite(item.x1) && Number.isFinite(item.y1) && Number.isFinite(item.x2) && Number.isFinite(item.y2)) {
        applyVisualStrokeStyle(ctx, {...s, stroke: s.color || '#ffffff', strokeWidth: s.width ?? 0.1}, tilePx);
        ctx.beginPath();
        ctx.moveTo(offsetX + (item.x1 + 0.5) * tilePx, offsetY + (item.y1 + 0.5) * tilePx);
        ctx.lineTo(offsetX + (item.x2 + 0.5) * tilePx, offsetY + (item.y2 + 0.5) * tilePx);
        ctx.stroke();
      } else if (item.t === 'p' && Array.isArray(item.points) && item.points.length >= 2) {
        ctx.beginPath();
        item.points.forEach((pt, idx) => {
          if (!Array.isArray(pt) || pt.length < 2) return;
          const px = offsetX + (pt[0] + 0.5) * tilePx;
          const py = offsetY + (pt[1] + 0.5) * tilePx;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        if (s.fill) {
          ctx.fillStyle = s.fill;
          ctx.fill();
        }
        if (s.stroke !== undefined || !s.fill) {
          applyVisualStrokeStyle(ctx, s, tilePx);
          ctx.stroke();
        }
      } else if (item.t === 't' && typeof item.text === 'string' && Number.isFinite(item.x) && Number.isFinite(item.y)) {
        const tx = offsetX + (item.x + 0.5) * tilePx;
        const ty = offsetY + (item.y + 0.5) * tilePx;
        const fontMatch = typeof s.font === 'string' ? s.font.match(/(\d+(?:\.\d+)?)/) : (typeof s.font === 'number' ? [null, String(s.font)] : null);
        const relSize = fontMatch ? Math.max(0.25, Math.min(1.6, Number(fontMatch[1]))) : 0.45;
        const fontSize = Math.max(7, Math.min(28, Math.round(tilePx * relSize)));
        ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, monospace`;
        ctx.textAlign = s.align === 'left' || s.align === 'right' ? s.align : 'center';
        ctx.textBaseline = 'middle';
        if (s.backgroundColor) {
          const tw = ctx.measureText(item.text).width;
          const pad = Math.max(2, (Number(s.backgroundPadding) || 0.15) * tilePx);
          const bx = ctx.textAlign === 'center' ? tx - tw / 2 - pad : ctx.textAlign === 'right' ? tx - tw - pad : tx - pad;
          ctx.fillStyle = s.backgroundColor;
          ctx.fillRect(bx, ty - fontSize * 0.65 - pad * 0.3, tw + pad * 2, fontSize * 1.3 + pad * 0.6);
        }
        if (s.stroke) {
          ctx.strokeStyle = s.stroke;
          ctx.lineWidth = Math.max(1.5, (Number(s.strokeWidth) || 0.12) * tilePx);
          ctx.strokeText(item.text, tx, ty);
        }
        ctx.fillStyle = s.color || '#ffffff';
        ctx.fillText(item.text, tx, ty);
      }

      ctx.restore();
    }
  }

  // Hovered tile outline
  if (hoveredTile && hoveredTile.x >= 0 && hoveredTile.x <= 49 && hoveredTile.y >= 0 && hoveredTile.y <= 49) {
    const hx = offsetX + hoveredTile.x * tilePx;
    const hy = offsetY + hoveredTile.y * tilePx;
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(hx + 0.5, hy + 0.5, Math.max(1, tilePx - 1), Math.max(1, tilePx - 1));
    ctx.restore();
  }

  // Selected tile highlight
  if (selectedTile && selectedTile.x >= 0 && selectedTile.x <= 49 && selectedTile.y >= 0 && selectedTile.y <= 49) {
    const sx = offsetX + selectedTile.x * tilePx;
    const sy = offsetY + selectedTile.y * tilePx;
    ctx.save();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
    ctx.fillRect(sx, sy, tilePx, tilePx);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + 1, sy + 1, Math.max(1, tilePx - 2), Math.max(1, tilePx - 2));
    ctx.restore();
  }
}

export function drawFallbackRoomCanvas(ctx, {
  terrain = null,
  objects = {},
  flags = '',
  selfUserId = null,
  camera,
  width,
  height,
}) {
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, width, height);
  if (!camera || !Number.isFinite(camera.tilePx) || camera.tilePx <= 0) return;

  const {offsetX, offsetY, tilePx} = camera;
  const roomW = tilePx * 50;
  const roomH = tilePx * 50;

  ctx.fillStyle = '#1d2430';
  ctx.fillRect(offsetX, offsetY, roomW, roomH);

  // Grid
  if (tilePx >= 10) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 50; i++) {
      const px = Math.round(offsetX + i * tilePx) + 0.5;
      ctx.moveTo(px, offsetY);
      ctx.lineTo(px, offsetY + roomH);
      const py = Math.round(offsetY + i * tilePx) + 0.5;
      ctx.moveTo(offsetX, py);
      ctx.lineTo(offsetX + roomW, py);
    }
    ctx.stroke();
  }

  // Terrain
  if (isValidTerrainString(terrain)) {
    for (let y = 0; y < 50; y++) {
      const off = y * 50;
      for (let x = 0; x < 50; x++) {
        const mask = decodeTerrainMask(terrain.charCodeAt(off + x));
        if (mask === 1) {
          ctx.fillStyle = '#0b0e14';
          ctx.fillRect(offsetX + x * tilePx, offsetY + y * tilePx, tilePx + 0.3, tilePx + 0.3);
        } else if (mask === 2) {
          ctx.fillStyle = '#243b24';
          ctx.fillRect(offsetX + x * tilePx, offsetY + y * tilePx, tilePx + 0.3, tilePx + 0.3);
        }
      }
    }
  }

  const allObjects = [
    ...Object.values(objects || {}).filter(Boolean),
    ...parseRoomFlags(flags),
  ];

  // Roads first, then ramparts, then structures, then creeps
  const order = {road: 1, constructedWall: 2, rampart: 3, creep: 9, powerCreep: 9, flag: 10};
  allObjects.sort((a, b) => (order[a.type] || 5) - (order[b.type] || 5));

  for (const obj of allObjects) {
    if (!Number.isInteger(obj.x) || !Number.isInteger(obj.y)) continue;
    const x = offsetX + obj.x * tilePx;
    const y = offsetY + obj.y * tilePx;
    const cx = x + tilePx / 2;
    const cy = y + tilePx / 2;
    const own = selfUserId && obj.user === selfUserId;

    if (obj.type === 'road') {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.5, tilePx * 0.16), 0, Math.PI * 2);
      ctx.fill();
    } else if (obj.type === 'constructedWall') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(x + 1, y + 1, Math.max(1, tilePx - 2), Math.max(1, tilePx - 2));
    } else if (obj.type === 'rampart') {
      ctx.fillStyle = own ? 'rgba(34, 197, 94, 0.25)' : 'rgba(244, 63, 94, 0.25)';
      ctx.strokeStyle = own ? '#4ade80' : '#fb7185';
      ctx.lineWidth = 1.5;
      ctx.fillRect(x + 0.5, y + 0.5, Math.max(1, tilePx - 1), Math.max(1, tilePx - 1));
      ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, tilePx - 1), Math.max(1, tilePx - 1));
    } else if (obj.type === 'source') {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, tilePx * 0.34), 0, Math.PI * 2);
      ctx.fill();
    } else if (obj.type === 'mineral') {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, tilePx * 0.32), 0, Math.PI * 2);
      ctx.fill();
    } else if (obj.type === 'controller') {
      ctx.strokeStyle = own ? '#4ade80' : '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2.5, tilePx * 0.38), 0, Math.PI * 2);
      ctx.stroke();
    } else if (obj.type === 'spawn') {
      ctx.fillStyle = own ? '#34d399' : '#fb7185';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3, tilePx * 0.42), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (obj.type === 'extension') {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, tilePx * 0.28), 0, Math.PI * 2);
      ctx.fill();
    } else if (obj.type === 'tower') {
      ctx.fillStyle = own ? '#60a5fa' : '#f43f5e';
      const s = Math.max(3, tilePx * 0.62);
      ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
    } else if (obj.type === 'storage' || obj.type === 'terminal' || obj.type === 'factory' || obj.type === 'nuker' || obj.type === 'powerSpawn') {
      ctx.fillStyle = '#fb923c';
      const s = Math.max(3, tilePx * 0.68);
      ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
    } else if (obj.type === 'creep' || obj.type === 'powerCreep') {
      ctx.fillStyle = own ? '#34d399' : obj.user === '2' || obj.user === '3' ? '#f59e0b' : '#fb7185';
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2.5, tilePx * 0.36), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (obj.type === 'flag') {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(cx, cy - tilePx * 0.35);
      ctx.lineTo(cx + tilePx * 0.3, cy - tilePx * 0.15);
      ctx.lineTo(cx, cy + tilePx * 0.05);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(cx - tilePx * 0.22, cy - tilePx * 0.22, tilePx * 0.44, tilePx * 0.44);
    }
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(offsetX, offsetY, roomW, roomH);
}
