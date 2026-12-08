import {parseRoomVisualLines} from './live-room-helpers.js';

export const DEFAULT_ROOM_VISUAL_FONT_SIZE = 0.7;
export const DEFAULT_ROOM_VISUAL_FONT_FAMILY = 'Roboto, "Helvetica Neue", Arial, "PingFang SC", "Microsoft YaHei", sans-serif';
export const MIN_RENDERABLE_FONT_PX = 1.5;

const FONT_PREFIX_KEYWORD_RE = /^(italic|oblique|small-caps|bold|bolder|lighter|normal)\b\s*/i;
const FONT_NUMERIC_WEIGHT_RE = /^([1-9]00)\s+(?=\d)/;
const FONT_SIZE_AND_FAMILY_RE = /^(\d+(?:\.\d+)?)(px)?(?:\s*\/\s*\d+(?:\.\d+)?(?:px|%)?)?(?:\s+(.*))?$/i;

function clampAlpha(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : fallback;
}

export function parseRoomVisualFont(font, tilePx) {
  const safeTilePx = Number.isFinite(Number(tilePx)) && Number(tilePx) > 0 ? Number(tilePx) : 1;
  const prefixTokens = [];
  let relSize = DEFAULT_ROOM_VISUAL_FONT_SIZE;
  let fontSizePx = relSize * safeTilePx;
  let isAbsolutePx = false;
  let fontFamily = DEFAULT_ROOM_VISUAL_FONT_FAMILY;

  if (typeof font === 'number') {
    if (Number.isFinite(font) && font > 0) {
      relSize = font;
      fontSizePx = font * safeTilePx;
    }
  } else if (typeof font === 'string') {
    const trimmed = font.trim();
    if (trimmed) {
      if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
        const parsedNum = Number(trimmed);
        if (Number.isFinite(parsedNum) && parsedNum > 0) {
          relSize = parsedNum;
          fontSizePx = parsedNum * safeTilePx;
        }
      } else {
        let rest = trimmed;
        while (rest) {
          const kwMatch = FONT_PREFIX_KEYWORD_RE.exec(rest);
          if (kwMatch) {
            const token = kwMatch[1].toLowerCase();
            if (token !== 'normal') prefixTokens.push(token);
            rest = rest.slice(kwMatch[0].length);
            continue;
          }
          const wtMatch = FONT_NUMERIC_WEIGHT_RE.exec(rest);
          if (wtMatch) {
            prefixTokens.push(wtMatch[1]);
            rest = rest.slice(wtMatch[0].length);
            continue;
          }
          break;
        }

        const sizeMatch = FONT_SIZE_AND_FAMILY_RE.exec(rest);
        if (sizeMatch) {
          const num = Number(sizeMatch[1]);
          const hasPx = Boolean(sizeMatch[2]);
          const fam = (sizeMatch[3] || '').trim();
          if (fam) fontFamily = fam;
          if (Number.isFinite(num) && num > 0) {
            isAbsolutePx = hasPx;
            fontSizePx = hasPx ? num : num * safeTilePx;
            relSize = hasPx ? num / safeTilePx : num;
          }
        } else if (rest.trim()) {
          fontFamily = rest.trim();
        }
      }
    }
  }

  const formattedPx = Number(fontSizePx.toFixed(2));
  const prefix = prefixTokens.join(' ');
  const ctxFont = [...prefixTokens, `${formattedPx}px`, fontFamily].join(' ');
  const skip = !Number.isFinite(fontSizePx) || fontSizePx < MIN_RENDERABLE_FONT_PX;

  return {
    fontSizePx: formattedPx,
    relSize,
    isAbsolutePx,
    prefix,
    fontFamily,
    ctxFont,
    skip,
  };
}

function applyVisualStrokeStyle(ctx, style = {}, tilePx) {
  const widthVal = Number.isFinite(Number(style.strokeWidth))
    ? Number(style.strokeWidth)
    : (Number.isFinite(Number(style.width)) ? Number(style.width) : 0.1);
  ctx.lineWidth = Math.max(0.5, tilePx * widthVal);
  ctx.lineJoin = 'round';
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
      const defaultOpacity = item.t === 't' ? 1 : 0.5;
      const baseAlpha = clampAlpha(s.opacity, defaultOpacity);
      if (baseAlpha <= 0) continue;
      ctx.save();
      ctx.globalAlpha = baseAlpha;

      if (item.t === 'c' && Number.isFinite(item.x) && Number.isFinite(item.y)) {
        const cx = offsetX + (item.x + 0.5) * tilePx;
        const cy = offsetY + (item.y + 0.5) * tilePx;
        const relRadius = Number.isFinite(Number(s.radius)) ? Number(s.radius) : 0.15;
        const r = Math.max(0.5, relRadius * tilePx);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        if (s.fill !== null && s.fill !== 'transparent') {
          ctx.fillStyle = s.fill || '#ffffff';
          ctx.fill();
        }
        if (s.stroke && s.stroke !== 'transparent') {
          applyVisualStrokeStyle(ctx, s, tilePx);
          ctx.stroke();
        }
      } else if (item.t === 'r' && Number.isFinite(item.x) && Number.isFinite(item.y)) {
        const rx = offsetX + (item.x + 0.5) * tilePx;
        const ry = offsetY + (item.y + 0.5) * tilePx;
        const rw = (Number.isFinite(Number(item.w)) ? Number(item.w) : 1) * tilePx;
        const rh = (Number.isFinite(Number(item.h)) ? Number(item.h) : 1) * tilePx;
        if (s.fill !== null && s.fill !== 'transparent') {
          ctx.fillStyle = s.fill || '#ffffff';
          ctx.fillRect(rx, ry, rw, rh);
        }
        if (s.stroke && s.stroke !== 'transparent') {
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
        let moved = false;
        for (const pt of item.points) {
          let pxVal;
          let pyVal;
          if (Array.isArray(pt) && pt.length >= 2) {
            pxVal = Number(pt[0]);
            pyVal = Number(pt[1]);
          } else if (pt && typeof pt === 'object') {
            pxVal = Number(pt.x);
            pyVal = Number(pt.y);
          }
          if (!Number.isFinite(pxVal) || !Number.isFinite(pyVal)) continue;
          const px = offsetX + (pxVal + 0.5) * tilePx;
          const py = offsetY + (pyVal + 0.5) * tilePx;
          if (!moved) {
            ctx.moveTo(px, py);
            moved = true;
          } else {
            ctx.lineTo(px, py);
          }
        }
        if (moved) {
          if (s.fill && s.fill !== 'transparent') {
            ctx.fillStyle = s.fill;
            ctx.fill();
          }
          const shouldStroke = (s.stroke !== undefined && s.stroke !== null && s.stroke !== 'transparent')
            || (!s.fill || s.fill === 'transparent');
          if (shouldStroke && s.stroke !== null && s.stroke !== 'transparent') {
            applyVisualStrokeStyle(ctx, s, tilePx);
            ctx.stroke();
          }
        }
      } else if (item.t === 't' && typeof item.text === 'string' && Number.isFinite(item.x) && Number.isFinite(item.y)) {
        const parsedFont = parseRoomVisualFont(s.font, tilePx);
        if (!parsedFont.skip) {
          const tx = offsetX + (item.x + 0.5) * tilePx;
          const ty = offsetY + (item.y + 0.5) * tilePx;
          const hasBg = Boolean(s.backgroundColor && s.backgroundColor !== 'transparent');
          ctx.font = parsedFont.ctxFont;
          ctx.textAlign = s.align === 'left' || s.align === 'right' ? s.align : 'center';
          ctx.textBaseline = hasBg ? 'middle' : 'alphabetic';
          if (hasBg) {
            const metrics = ctx.measureText(item.text);
            const tw = metrics.width;
            const pad = (Number.isFinite(Number(s.backgroundPadding)) ? Number(s.backgroundPadding) : 0.3) * tilePx;
            const ascent = Number.isFinite(metrics.actualBoundingBoxAscent) ? metrics.actualBoundingBoxAscent : parsedFont.fontSizePx * 0.5;
            const descent = Number.isFinite(metrics.actualBoundingBoxDescent) ? metrics.actualBoundingBoxDescent : parsedFont.fontSizePx * 0.5;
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
        }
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
