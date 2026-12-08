import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ROOM_VISUAL_FONT_FAMILY,
  drawRoomVisualOverlay,
  parseRoomVisualFont,
} from '../frontend/lib/live-room-visual-renderer.js';

function createMockCtx() {
  const ops = [];
  let state = {
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineJoin: 'miter',
    lineDash: [],
  };
  const stack = [];
  return {
    ops,
    get font() { return state.font; },
    set font(v) { state.font = v; },
    get textAlign() { return state.textAlign; },
    set textAlign(v) { state.textAlign = v; },
    get textBaseline() { return state.textBaseline; },
    set textBaseline(v) { state.textBaseline = v; },
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v) { state.globalAlpha = v; },
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v) { state.fillStyle = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v) { state.strokeStyle = v; },
    get lineWidth() { return state.lineWidth; },
    set lineWidth(v) { state.lineWidth = v; },
    get lineJoin() { return state.lineJoin; },
    set lineJoin(v) { state.lineJoin = v; },
    save() { stack.push({...state}); },
    restore() { if (stack.length) state = stack.pop(); },
    clearRect(...args) { ops.push({op: 'clearRect', args}); },
    beginPath() { ops.push({op: 'beginPath'}); },
    arc(...args) { ops.push({op: 'arc', args}); },
    moveTo(...args) { ops.push({op: 'moveTo', args}); },
    lineTo(...args) { ops.push({op: 'lineTo', args}); },
    closePath() { ops.push({op: 'closePath'}); },
    setLineDash(dash) { state.lineDash = [...dash]; },
    fill() { ops.push({op: 'fill', alpha: state.globalAlpha, fillStyle: state.fillStyle}); },
    stroke() { ops.push({op: 'stroke', alpha: state.globalAlpha, strokeStyle: state.strokeStyle, lineWidth: state.lineWidth, lineDash: [...state.lineDash]}); },
    fillRect(...args) { ops.push({op: 'fillRect', args, alpha: state.globalAlpha, fillStyle: state.fillStyle}); },
    strokeRect(...args) { ops.push({op: 'strokeRect', args, alpha: state.globalAlpha, strokeStyle: state.strokeStyle, lineWidth: state.lineWidth}); },
    measureText(text) {
      const m = state.font.match(/(\d+(?:\.\d+)?)px/);
      const px = m ? Number(m[1]) : 10;
      return {
        width: text.length * px * 0.6,
        actualBoundingBoxAscent: px * 0.78,
        actualBoundingBoxDescent: px * 0.22,
      };
    },
    strokeText(text, x, y) {
      ops.push({
        op: 'strokeText',
        text,
        x,
        y,
        font: state.font,
        textAlign: state.textAlign,
        textBaseline: state.textBaseline,
        alpha: state.globalAlpha,
        strokeStyle: state.strokeStyle,
        lineWidth: state.lineWidth,
        lineJoin: state.lineJoin,
      });
    },
    fillText(text, x, y) {
      ops.push({
        op: 'fillText',
        text,
        x,
        y,
        font: state.font,
        textAlign: state.textAlign,
        textBaseline: state.textBaseline,
        alpha: state.globalAlpha,
        fillStyle: state.fillStyle,
      });
    },
  };
}

test('parseRoomVisualFont defaults to 0.7 tile size and official Roboto sans-serif family without 7..28 clamping', () => {
  const def = parseRoomVisualFont(undefined, 20);
  assert.equal(def.fontSizePx, 14);
  assert.equal(def.isAbsolutePx, false);
  assert.equal(def.skip, false);
  assert.equal(def.fontFamily, DEFAULT_ROOM_VISUAL_FONT_FAMILY);
  assert.equal(def.ctxFont, `14px ${DEFAULT_ROOM_VISUAL_FONT_FAMILY}`);
  assert.equal(def.ctxFont.includes('ui-monospace'), false);

  // Small lab badge font 0.26 at 20px tile = 5.2px (not clamped up to 7px!)
  const smallBadge = parseRoomVisualFont(0.26, 20);
  assert.ok(Math.abs(smallBadge.fontSizePx - 5.2) < 1e-6);
  assert.equal(smallBadge.skip, false);

  // Large zoomed-in font 0.7 at 60px tile = 42px (not clamped down to 28px!)
  const largeZoom = parseRoomVisualFont('0.7', 60);
  assert.ok(Math.abs(largeZoom.fontSizePx - 42) < 1e-6);
  assert.equal(largeZoom.skip, false);

  // Too small (< 1.5px) triggers skip
  const tiny = parseRoomVisualFont(0.25, 4);
  assert.ok(tiny.fontSizePx < 1.5);
  assert.equal(tiny.skip, true);
});

test('parseRoomVisualFont supports absolute px and full CSS font shorthands', () => {
  const absOnly = parseRoomVisualFont('20px', 50);
  assert.equal(absOnly.fontSizePx, 20);
  assert.equal(absOnly.isAbsolutePx, true);
  assert.equal(absOnly.ctxFont, `20px ${DEFAULT_ROOM_VISUAL_FONT_FAMILY}`);

  const absFull = parseRoomVisualFont('bold 14px monospace', 10);
  assert.equal(absFull.fontSizePx, 14);
  assert.equal(absFull.isAbsolutePx, true);
  assert.equal(absFull.ctxFont, 'bold 14px monospace');

  const serif = parseRoomVisualFont('0.7 serif', 30);
  assert.ok(Math.abs(serif.fontSizePx - 21) < 1e-6);
  assert.equal(serif.ctxFont, '21px serif');

  const boldItalic = parseRoomVisualFont('bold italic 1.5 Times New Roman', 20);
  assert.equal(boldItalic.fontSizePx, 30);
  assert.equal(boldItalic.ctxFont, 'bold italic 30px Times New Roman');

  const smallCaps = parseRoomVisualFont('small-caps bold 0.6 sans-serif', 25);
  assert.equal(smallCaps.fontSizePx, 15);
  assert.equal(smallCaps.ctxFont, 'small-caps bold 15px sans-serif');
});

test('drawRoomVisualOverlay aligns rect to +0.5 tile center, uses official opacities, baselines, padding, and stroke order', () => {
  const ctx = createMockCtx();
  const tilePx = 20;
  const offsetX = 100;
  const offsetY = 50;

  const lines = [
    // rect(1.5, 1.5, 9, 9) must start at (1.5+0.5)*20 + 100 = 140, (1.5+0.5)*20 + 50 = 90
    JSON.stringify({t: 'r', x: 1.5, y: 1.5, w: 9, h: 9, s: {fill: 'transparent', stroke: '#38bdf8'}}),
    // circle default opacity 0.5, default radius 0.15
    JSON.stringify({t: 'c', x: 5, y: 6, s: {fill: '#facc15'}}),
    // text without backgroundColor -> alphabetic baseline, opacity 1.0, stroke before fill
    JSON.stringify({t: 't', text: 'OK', x: 10, y: 12, s: {color: '#80ff80', stroke: '#000000', font: 'bold 0.5 sans-serif'}}),
    // text with backgroundColor -> middle baseline, 0.3 * tilePx padding
    JSON.stringify({t: 't', text: 'BG', x: 15, y: 16, s: {backgroundColor: '#111827', color: '#ffffff'}}),
    // tiny text (< 1.5px) -> skipped
    JSON.stringify({t: 't', text: 'TINY', x: 1, y: 1, s: {font: 0.05}}),
  ].join('\n');

  drawRoomVisualOverlay(ctx, {
    visualStr: lines,
    showVisual: true,
    camera: {offsetX, offsetY, tilePx},
    width: 1200,
    height: 1100,
  });

  // 1. Rect check: no fillRect for transparent rect, strokeRect at +0.5 tile center
  const strokeRects = ctx.ops.filter(o => o.op === 'strokeRect');
  assert.equal(strokeRects.length, 1);
  assert.deepEqual(strokeRects[0].args, [140, 90, 180, 180]);
  assert.equal(strokeRects[0].alpha, 0.5);

  // 2. Circle check: opacity 0.5, radius 0.15 * 20 = 3
  const arcs = ctx.ops.filter(o => o.op === 'arc');
  assert.equal(arcs.length, 1);
  assert.deepEqual(arcs[0].args.slice(0, 3), [offsetX + 5.5 * tilePx, offsetY + 6.5 * tilePx, 3]);
  const circleFill = ctx.ops.find(o => o.op === 'fill');
  assert.equal(circleFill.alpha, 0.5);

  // 3. Text without background -> alphabetic, opacity 1.0, strokeText before fillText
  const okStrokeIdx = ctx.ops.findIndex(o => o.op === 'strokeText' && o.text === 'OK');
  const okFillIdx = ctx.ops.findIndex(o => o.op === 'fillText' && o.text === 'OK');
  assert.ok(okStrokeIdx >= 0 && okFillIdx > okStrokeIdx);
  assert.equal(ctx.ops[okStrokeIdx].textBaseline, 'alphabetic');
  assert.equal(ctx.ops[okStrokeIdx].lineJoin, 'round');
  assert.equal(ctx.ops[okStrokeIdx].lineWidth, 0.15 * tilePx);
  assert.equal(ctx.ops[okFillIdx].alpha, 1);
  assert.equal(ctx.ops[okFillIdx].textBaseline, 'alphabetic');

  // 4. Text with background -> middle baseline + background fillRect with 0.3 * tilePx padding (6px)
  const bgFillText = ctx.ops.find(o => o.op === 'fillText' && o.text === 'BG');
  assert.equal(bgFillText.textBaseline, 'middle');
  const bgRect = ctx.ops.find(o => o.op === 'fillRect' && o.fillStyle === '#111827');
  assert.ok(bgRect);
  // Font size 0.7 * 20 = 14px, tw = 2 * 14 * 0.6 = 16.8, pad = 0.3 * 20 = 6
  assert.ok(Math.abs(bgRect.args[2] - (16.8 + 12)) < 1e-6);

  // 5. Tiny text skipped
  assert.equal(ctx.ops.some(o => o.text === 'TINY'), false);
});
