import test from 'node:test';
import assert from 'node:assert/strict';
import {
  drawMapVisualLayer,
  parseMapVisualLines,
} from '../frontend/lib/map-visual-renderer.js';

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
    beginPath() { ops.push({op: 'beginPath'}); },
    arc(...args) { ops.push({op: 'arc', args}); },
    moveTo(...args) { ops.push({op: 'moveTo', args}); },
    lineTo(...args) { ops.push({op: 'lineTo', args}); },
    setLineDash(dash) { state.lineDash = [...dash]; },
    fill() { ops.push({op: 'fill', alpha: state.globalAlpha, fillStyle: state.fillStyle}); },
    stroke() { ops.push({op: 'stroke', alpha: state.globalAlpha, strokeStyle: state.strokeStyle, lineWidth: state.lineWidth}); },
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
      ops.push({op: 'strokeText', text, x, y, font: state.font, textBaseline: state.textBaseline, lineWidth: state.lineWidth});
    },
    fillText(text, x, y) {
      ops.push({op: 'fillText', text, x, y, font: state.font, textAlign: state.textAlign, textBaseline: state.textBaseline, alpha: state.globalAlpha, fillStyle: state.fillStyle});
    },
  };
}

test('parseMapVisualLines parses JSONL, ignores null/malformed lines, converts world coords, and precomputes AABB', () => {
  assert.deepEqual(parseMapVisualLines(null), []);
  assert.deepEqual(parseMapVisualLines(''), []);

  const raw = [
    'not-json',
    JSON.stringify({t: 't', text: '母巢压力58%', x: 2, y: 45, n: 'E43N28', s: {fontSize: 5, align: 'left', color: '#80ff80'}}),
    JSON.stringify({t: 'c', x: 24, y: 24, n: 'W0N0', s: {fill: '#facc15'}}),
    JSON.stringify({t: 'l', x1: 10, y1: 10, n1: 'E0S0', x2: 20, y2: 30, n2: 'E1S0', s: {color: '#38bdf8'}}),
    JSON.stringify({t: 'p', points: [{x: 0, y: 0, n: 'E0S0'}, [49, 49, 'E0S0']], s: {stroke: '#ffffff'}}),
    JSON.stringify({t: 'r', x: 5, y: 5, w: 10, h: 20, n: 'E0S0'}),
  ].join('\n');

  const parsed = parseMapVisualLines(raw);
  assert.equal(parsed.length, 5);

  // E43N28 -> wx = 43, wy = -29; worldX = 43 + 2.5/50 = 43.05, worldY = -29 + 45.5/50 = -28.09
  assert.ok(Math.abs(parsed[0].worldX - 43.05) < 1e-6);
  assert.ok(Math.abs(parsed[0].worldY - (-28.09)) < 1e-6);
  assert.ok(parsed[0].minWx <= parsed[0].maxWx);
  assert.ok(parsed[0].minWy <= parsed[0].maxWy);

  // W0N0 -> wx = -1, wy = -1; worldX = -1 + 24.5/50 = -0.51, radius 2/50 = 0.04
  assert.ok(Math.abs(parsed[1].worldX - (-0.51)) < 1e-6);
  assert.ok(Math.abs(parsed[1].minWx - (-0.55)) < 1e-6);
  assert.ok(Math.abs(parsed[1].maxWx - (-0.47)) < 1e-6);

  // Line E0S0 -> E1S0
  assert.ok(Math.abs(parsed[2].wx1 - (0 + 10.5 / 50)) < 1e-6);
  assert.ok(Math.abs(parsed[2].wx2 - (1 + 20.5 / 50)) < 1e-6);

  // Poly mixed {x,y,n} and [x,y,n]
  assert.equal(parsed[3].points.length, 2);
  assert.ok(Math.abs(parsed[3].points[0].wx - 0.5 / 50) < 1e-6);
  assert.ok(Math.abs(parsed[3].points[1].wx - 49.5 / 50) < 1e-6);
});

test('drawMapVisualLayer performs viewport culling and applies MapVisual defaults', () => {
  const raw = [
    JSON.stringify({t: 't', text: 'Visible', x: 25, y: 25, n: 'E0S0', s: {color: '#80ff80'}}),
    JSON.stringify({t: 't', text: 'Offscreen', x: 25, y: 25, n: 'E50S50', s: {color: '#ff0000'}}),
    JSON.stringify({t: 'c', x: 10, y: 10, n: 'E0S0'}),
  ].join('\n');

  const primitives = parseMapVisualLines(raw);
  const ctx = createMockCtx();
  const drawn = drawMapVisualLayer(ctx, {
    primitives,
    view: {offsetX: 0, offsetY: 0, cellPx: 50},
    minVisWx: -1,
    maxVisWx: 2,
    minVisWy: -1,
    maxVisWy: 2,
  });

  assert.equal(drawn, 2);
  assert.equal(ctx.ops.some(o => o.text === 'Visible'), true);
  assert.equal(ctx.ops.some(o => o.text === 'Offscreen'), false);

  const visText = ctx.ops.find(o => o.op === 'fillText' && o.text === 'Visible');
  // At cellPx=50, tilePx=1, default MapVisual text fontSize=10 -> 10px Roboto, sans-serif
  assert.equal(visText.font, '10px Roboto, sans-serif');
  assert.equal(visText.textBaseline, 'alphabetic');

  const arcOp = ctx.ops.find(o => o.op === 'arc');
  // Default MapVisual circle radius=2 tiles -> 2 * (50/50) = 2px
  assert.equal(arcOp.args[2], 2);
  const fillOp = ctx.ops.find(o => o.op === 'fill');
  assert.equal(fillOp.alpha, 0.5);
});
