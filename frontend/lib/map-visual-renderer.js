import {parseRoomNameCoords} from './live-room-helpers.js';

const DEFAULT_MAP_VISUAL_FONT_FAMILY = 'Roboto, sans-serif';
const DEFAULT_MAP_VISUAL_FONT_SIZE = 10;
const MIN_MAP_VISUAL_FONT_PX = 1.5;

function clampAlpha(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : fallback;
}

function resolveRoomCoords(roomName, cache) {
  if (typeof roomName !== 'string' || !roomName) return null;
  const cached = cache.get(roomName);
  if (cached !== undefined) return cached;
  const parsed = parseRoomNameCoords(roomName);
  cache.set(roomName, parsed);
  return parsed;
}

function toWorldCoord(roomCoords, tileCoord) {
  return {
    wx: roomCoords.wx + (tileCoord.x + 0.5) / 50,
    wy: roomCoords.wy + (tileCoord.y + 0.5) / 50,
  };
}

function applyMapStrokeStyle(ctx, style = {}, tilePx, defaultWidth = 0.5) {
  const widthVal = Number.isFinite(Number(style.strokeWidth))
    ? Number(style.strokeWidth)
    : (Number.isFinite(Number(style.width)) ? Number(style.width) : defaultWidth);
  ctx.lineWidth = Math.max(0.5, widthVal * tilePx);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = style.stroke || style.color || '#ffffff';
  if (style.lineStyle === 'dashed') {
    ctx.setLineDash([Math.max(4, tilePx * 1.2), Math.max(3, tilePx * 0.8)]);
  } else if (style.lineStyle === 'dotted') {
    ctx.setLineDash([Math.max(1.5, tilePx * 0.35), Math.max(2, tilePx * 0.65)]);
  } else {
    ctx.setLineDash([]);
  }
}

export function parseMapVisualLines(visualStr) {
  if (typeof visualStr !== 'string' || !visualStr.trim()) return [];
  const roomCache = new Map();
  const primitives = [];

  for (const rawLine of visualStr.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    let item;
    try {
      item = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const s = item.s && typeof item.s === 'object' ? item.s : {};

    if (item.t === 'c' && Number.isFinite(item.x) && Number.isFinite(item.y)) {
      const rc = resolveRoomCoords(item.n, roomCache);
      if (!rc) continue;
      const {wx, wy} = toWorldCoord(rc, item);
      const radius = Number.isFinite(Number(s.radius)) ? Math.max(0, Number(s.radius)) : 2;
      const strokeW = s.stroke && s.stroke !== 'transparent'
        ? (Number.isFinite(Number(s.strokeWidth)) ? Math.max(0, Number(s.strokeWidth)) : 0.5)
        : 0;
      const padW = (radius + strokeW) / 50;
      primitives.push({
        t: 'c',
        worldX: wx,
        worldY: wy,
        radius,
        s,
        minWx: wx - padW,
        minWy: wy - padW,
        maxWx: wx + padW,
        maxWy: wy + padW,
      });
    } else if (item.t === 'r' && Number.isFinite(item.x) && Number.isFinite(item.y)) {
      const rc = resolveRoomCoords(item.n, roomCache);
      if (!rc) continue;
      const {wx, wy} = toWorldCoord(rc, item);
      const w = Number.isFinite(Number(item.w)) ? Number(item.w) : 1;
      const h = Number.isFinite(Number(item.h)) ? Number(item.h) : 1;
      const strokePad = (Number.isFinite(Number(s.strokeWidth)) ? Math.max(0, Number(s.strokeWidth)) : 0.5) / 50;
      const x2 = wx + w / 50;
      const y2 = wy + h / 50;
      primitives.push({
        t: 'r',
        worldX: wx,
        worldY: wy,
        w,
        h,
        s,
        minWx: Math.min(wx, x2) - strokePad,
        minWy: Math.min(wy, y2) - strokePad,
        maxWx: Math.max(wx, x2) + strokePad,
        maxWy: Math.max(wy, y2) + strokePad,
      });
    } else if (
      item.t === 'l'
      && Number.isFinite(item.x1) && Number.isFinite(item.y1)
      && Number.isFinite(item.x2) && Number.isFinite(item.y2)
    ) {
      const rc1 = resolveRoomCoords(item.n1 || item.n, roomCache);
      const rc2 = resolveRoomCoords(item.n2 || item.n1 || item.n, roomCache);
      if (!rc1 || !rc2) continue;
      const p1 = toWorldCoord(rc1, {x: item.x1, y: item.y1});
      const p2 = toWorldCoord(rc2, {x: item.x2, y: item.y2});
      const width = Number.isFinite(Number(s.width))
        ? Math.max(0, Number(s.width))
        : (Number.isFinite(Number(s.strokeWidth)) ? Math.max(0, Number(s.strokeWidth)) : 0.5);
      const padW = width / 50;
      primitives.push({
        t: 'l',
        wx1: p1.wx,
        wy1: p1.wy,
        wx2: p2.wx,
        wy2: p2.wy,
        s,
        minWx: Math.min(p1.wx, p2.wx) - padW,
        minWy: Math.min(p1.wy, p2.wy) - padW,
        maxWx: Math.max(p1.wx, p2.wx) + padW,
        maxWy: Math.max(p1.wy, p2.wy) + padW,
      });
    } else if (item.t === 'p' && Array.isArray(item.points) && item.points.length >= 2) {
      const points = [];
      let minWx = Infinity;
      let minWy = Infinity;
      let maxWx = -Infinity;
      let maxWy = -Infinity;
      for (const rawPt of item.points) {
        let px;
        let py;
        let pn;
        if (Array.isArray(rawPt) && rawPt.length >= 2) {
          px = Number(rawPt[0]);
          py = Number(rawPt[1]);
          pn = rawPt[2] || item.n;
        } else if (rawPt && typeof rawPt === 'object') {
          px = Number(rawPt.x);
          py = Number(rawPt.y);
          pn = rawPt.n || rawPt.roomName || item.n;
        }
        if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
        const rc = resolveRoomCoords(pn, roomCache);
        if (!rc) continue;
        const pt = toWorldCoord(rc, {x: px, y: py});
        points.push(pt);
        if (pt.wx < minWx) minWx = pt.wx;
        if (pt.wy < minWy) minWy = pt.wy;
        if (pt.wx > maxWx) maxWx = pt.wx;
        if (pt.wy > maxWy) maxWy = pt.wy;
      }
      if (points.length < 2) continue;
      const strokePad = (Number.isFinite(Number(s.strokeWidth)) ? Math.max(0, Number(s.strokeWidth)) : 0.5) / 50;
      primitives.push({
        t: 'p',
        points,
        s,
        minWx: minWx - strokePad,
        minWy: minWy - strokePad,
        maxWx: maxWx + strokePad,
        maxWy: maxWy + strokePad,
      });
    } else if (item.t === 't' && typeof item.text === 'string' && Number.isFinite(item.x) && Number.isFinite(item.y)) {
      const rc = resolveRoomCoords(item.n, roomCache);
      if (!rc) continue;
      const {wx, wy} = toWorldCoord(rc, item);
      const fontSize = Number.isFinite(Number(s.fontSize)) && Number(s.fontSize) > 0
        ? Number(s.fontSize)
        : DEFAULT_MAP_VISUAL_FONT_SIZE;
      const bgPad = Number.isFinite(Number(s.backgroundPadding)) ? Math.max(0, Number(s.backgroundPadding)) : 2;
      const align = s.align === 'left' || s.align === 'right' ? s.align : 'center';
      const estW = (Math.max(2, item.text.length) * fontSize * 0.9 + bgPad * 2) / 50;
      const estH = (fontSize * 1.6 + bgPad * 2) / 50;
      const padW = bgPad / 50 + 0.04;
      const minWx = align === 'left' ? wx - padW : align === 'right' ? wx - estW - padW : wx - estW / 2 - padW;
      const maxWx = align === 'left' ? wx + estW + padW : align === 'right' ? wx + padW : wx + estW / 2 + padW;
      primitives.push({
        t: 't',
        text: item.text,
        worldX: wx,
        worldY: wy,
        fontSize,
        align,
        s,
        minWx,
        minWy: wy - estH,
        maxWx,
        maxWy: wy + estH,
      });
    }
  }

  return primitives;
}

export function drawMapVisualLayer(ctx, {
  primitives = [],
  view,
  minVisWx = -Infinity,
  maxVisWx = Infinity,
  minVisWy = -Infinity,
  maxVisWy = Infinity,
}) {
  if (!Array.isArray(primitives) || primitives.length === 0) return 0;
  if (!view || !Number.isFinite(view.cellPx) || view.cellPx <= 0) return 0;

  const {offsetX, offsetY, cellPx} = view;
  const tilePx = cellPx / 50;
  let drawnCount = 0;

  for (const item of primitives) {
    if (
      item.maxWx < minVisWx
      || item.minWx > maxVisWx
      || item.maxWy < minVisWy
      || item.minWy > maxVisWy
    ) {
      continue;
    }

    const s = item.s || {};
    const defaultOpacity = item.t === 't' ? 1 : 0.5;
    const baseAlpha = clampAlpha(s.opacity, defaultOpacity);
    if (baseAlpha <= 0) continue;

    ctx.save();
    ctx.globalAlpha = baseAlpha;

    if (item.t === 'c') {
      const cx = offsetX + item.worldX * cellPx;
      const cy = offsetY + item.worldY * cellPx;
      const r = Math.max(0.5, item.radius * tilePx);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      if (s.fill !== null && s.fill !== 'transparent') {
        ctx.fillStyle = s.fill || '#ffffff';
        ctx.fill();
      }
      if (s.stroke && s.stroke !== 'transparent') {
        applyMapStrokeStyle(ctx, s, tilePx, 0.5);
        ctx.stroke();
      }
      drawnCount++;
    } else if (item.t === 'r') {
      const rx = offsetX + item.worldX * cellPx;
      const ry = offsetY + item.worldY * cellPx;
      const rw = item.w * tilePx;
      const rh = item.h * tilePx;
      if (s.fill !== null && s.fill !== 'transparent') {
        ctx.fillStyle = s.fill || '#ffffff';
        ctx.fillRect(rx, ry, rw, rh);
      }
      if (s.stroke && s.stroke !== 'transparent') {
        applyMapStrokeStyle(ctx, s, tilePx, 0.5);
        ctx.strokeRect(rx, ry, rw, rh);
      }
      drawnCount++;
    } else if (item.t === 'l') {
      applyMapStrokeStyle(ctx, {...s, stroke: s.color || s.stroke || '#ffffff', strokeWidth: s.width ?? s.strokeWidth ?? 0.5}, tilePx, 0.5);
      ctx.beginPath();
      ctx.moveTo(offsetX + item.wx1 * cellPx, offsetY + item.wy1 * cellPx);
      ctx.lineTo(offsetX + item.wx2 * cellPx, offsetY + item.wy2 * cellPx);
      ctx.stroke();
      drawnCount++;
    } else if (item.t === 'p') {
      ctx.beginPath();
      item.points.forEach((pt, idx) => {
        const px = offsetX + pt.wx * cellPx;
        const py = offsetY + pt.wy * cellPx;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      if (s.fill && s.fill !== 'transparent') {
        ctx.fillStyle = s.fill;
        ctx.fill();
      }
      const shouldStroke = (s.stroke !== undefined && s.stroke !== null && s.stroke !== 'transparent')
        || (!s.fill || s.fill === 'transparent');
      if (shouldStroke && s.stroke !== null && s.stroke !== 'transparent') {
        applyMapStrokeStyle(ctx, s, tilePx, 0.5);
        ctx.stroke();
      }
      drawnCount++;
    } else if (item.t === 't') {
      const fontSizePx = item.fontSize * tilePx;
      if (fontSizePx >= MIN_MAP_VISUAL_FONT_PX) {
        const tx = offsetX + item.worldX * cellPx;
        const ty = offsetY + item.worldY * cellPx;
        const fontFamily = typeof s.fontFamily === 'string' && s.fontFamily.trim()
          ? s.fontFamily.trim()
          : DEFAULT_MAP_VISUAL_FONT_FAMILY;
        const fontStyle = typeof s.fontStyle === 'string' && s.fontStyle.trim() ? s.fontStyle.trim() : 'normal';
        const fontVariant = typeof s.fontVariant === 'string' && s.fontVariant.trim() ? s.fontVariant.trim() : 'normal';
        const fontParts = [];
        if (fontStyle !== 'normal') fontParts.push(fontStyle);
        if (fontVariant !== 'normal') fontParts.push(fontVariant);
        fontParts.push(`${Number(fontSizePx.toFixed(2))}px`, fontFamily);
        ctx.font = fontParts.join(' ');
        ctx.textAlign = item.align;
        const hasBg = Boolean(s.backgroundColor && s.backgroundColor !== 'transparent');
        ctx.textBaseline = hasBg ? 'middle' : 'alphabetic';

        if (hasBg) {
          const metrics = ctx.measureText(item.text);
          const tw = metrics.width;
          const pad = (Number.isFinite(Number(s.backgroundPadding)) ? Number(s.backgroundPadding) : 2) * tilePx;
          const ascent = Number.isFinite(metrics.actualBoundingBoxAscent) ? metrics.actualBoundingBoxAscent : fontSizePx * 0.5;
          const descent = Number.isFinite(metrics.actualBoundingBoxDescent) ? metrics.actualBoundingBoxDescent : fontSizePx * 0.5;
          const bx = ctx.textAlign === 'center' ? tx - tw / 2 - pad : ctx.textAlign === 'right' ? tx - tw - pad : tx - pad;
          const by = ty - ascent - pad;
          ctx.fillStyle = s.backgroundColor;
          ctx.fillRect(bx, by, tw + pad * 2, ascent + descent + pad * 2);
        }

        if (s.stroke && s.stroke !== 'transparent') {
          ctx.strokeStyle = s.stroke;
          ctx.lineJoin = 'round';
          const strokeW = Number.isFinite(Number(s.strokeWidth)) ? Number(s.strokeWidth) : 0.15;
          ctx.lineWidth = Math.max(0.5, strokeW * tilePx);
          ctx.strokeText(item.text, tx, ty);
        }

        ctx.fillStyle = s.color || '#ffffff';
        ctx.fillText(item.text, tx, ty);
        drawnCount++;
      }
    }

    ctx.restore();
  }

  return drawnCount;
}
