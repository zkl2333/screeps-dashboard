export const ROOM_NAME_RE = /^[EW]\d+[NS]\d+$/;

export const PLANNER_LAYER_DEFS = [
  {id: 'rampart', label: '主城墙', color: '#3fb950', countFn: c => c.rampart || 0},
  {id: 'rampartCover', label: '罩顶城墙', color: '#e3b341', countFn: c => c['rampart.cover'] || 0},
  {id: 'rampartBackline', label: '后排城墙', color: '#39c5cf', countFn: c => c['rampart.backline'] || 0},
  {id: 'wallBlocker', label: '隔山堵墙', color: '#f0883e', countFn: c => c['wall.blocker'] || 0},
  {id: 'wallQuad', label: '防四连', color: '#a371f7', countFn: c => c['wall.quad'] || 0},
  {id: 'wallDeco', label: '装饰墙', color: '#7d8590', countFn: c => c['wall.deco'] || 0},
  {
    id: 'roads',
    label: '道路',
    color: '#9ea7b3',
    countFn: c => (c.road || 0) + (c['road.toRampart'] || 0) + (c['road.backline'] || 0),
  },
  {id: 'safe', label: '安全区', color: '#388bfd', countFn: c => c.safe || 0},
  {
    id: 'core',
    label: '核心建筑',
    color: '#f2cc60',
    countFn: c => (c.spawn || 0)
      + (c.extension || 0)
      + (c.tower || 0)
      + (c.storage || 0)
      + (c.terminal || 0)
      + (c.factory || 0)
      + (c.lab || 0)
      + (c.link || 0)
      + (c.container || 0)
      + (c.powerSpawn || 0)
      + (c.nuker || 0)
      + (c.observer || 0)
      + (c.extractor || 0),
  },
  {
    id: 'objects',
    label: '固有对象',
    color: '#58a6ff',
    countFn: (_c, sim) => (sim?.controller ? 1 : 0) + (sim?.sources?.length || 0) + (sim?.minerals?.length || 0),
  },
  {id: 'grid', label: '坐标网格', color: '#484f58', countFn: () => 50},
];

export function createDefaultLayerState() {
  return Object.fromEntries(PLANNER_LAYER_DEFS.map(d => [d.id, true]));
}

export function getLayerPreset(preset) {
  if (preset === 'defense') {
    const keep = new Set([
      'rampart',
      'rampartCover',
      'rampartBackline',
      'wallBlocker',
      'wallQuad',
      'wallDeco',
      'safe',
      'objects',
      'grid',
    ]);
    return Object.fromEntries(PLANNER_LAYER_DEFS.map(d => [d.id, keep.has(d.id)]));
  }
  if (preset === 'core') {
    const keep = new Set(['core', 'roads', 'rampart', 'objects', 'grid']);
    return Object.fromEntries(PLANNER_LAYER_DEFS.map(d => [d.id, keep.has(d.id)]));
  }
  return createDefaultLayerState();
}

export function buildTileTagIndex(variation) {
  const map = new Map();
  if (!variation?.positionsByType) return map;
  for (const [type, coords] of Object.entries(variation.positionsByType)) {
    if (!Array.isArray(coords)) continue;
    for (const entry of coords) {
      if (!Array.isArray(entry)) continue;
      const [x, y] = entry;
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 49 || y < 0 || y > 49) continue;
      const idx = y * 50 + x;
      let list = map.get(idx);
      if (!list) {
        list = [];
        map.set(idx, list);
      }
      list.push(type);
    }
  }
  for (const list of map.values()) list.sort();
  return map;
}

export function classifyPlanTagTone(tag) {
  if (tag === 'rampart.backline' || tag === 'road.backline') return 'border-cyan-500/45 bg-cyan-500/15 text-cyan-300';
  if (tag === 'rampart.cover') return 'border-amber-500/45 bg-amber-500/15 text-amber-300';
  if (tag === 'rampart' || tag.startsWith('rampart.')) return 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300';
  if (tag === 'wall.blocker') return 'border-orange-500/45 bg-orange-500/15 text-orange-300';
  if (tag === 'wall.quad') return 'border-purple-500/45 bg-purple-500/15 text-purple-300';
  if (tag === 'wall.deco' || tag === 'wall') return 'border-slate-500/45 bg-slate-500/15 text-slate-300';
  if (tag === 'safe') return 'border-sky-500/45 bg-sky-500/15 text-sky-300';
  if (/^(spawn|storage|terminal|factory|tower|lab|powerSpawn|nuker|observer|link|extension|container|extractor|center|fastfiller|upgrader)/.test(tag)) {
    return 'border-yellow-500/45 bg-yellow-500/15 text-yellow-300';
  }
  return 'border-border bg-secondary text-foreground';
}

export function isValidRoomInput(value) {
  return ROOM_NAME_RE.test(String(value || '').trim().toUpperCase());
}
