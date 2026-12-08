import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Layers,
  Map as MapIcon,
  Play,
  RefreshCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {Alert, AlertDescription} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Checkbox} from '@/components/ui/checkbox';
import {Input} from '@/components/ui/input';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {api} from '../lib/api.js';
import {mergeEmpireShards, resolveInitialEmpireShard} from '../lib/empire-map-helpers.js';
import {resolveServerKind} from '../lib/leaderboard-helpers.js';
import {
  buildTileTagIndex,
  classifyPlanTagTone,
  createDefaultLayerState,
  getLayerPreset,
  isValidRoomInput,
  PLANNER_LAYER_DEFS,
} from '../lib/plan-sim-helpers.js';
import {decodeTerrainMask, getTerrainLabel, isValidTerrainString} from '../lib/terrain-cache.js';
import {cn} from '../lib/utils.js';

const AXIS_PAD = 22;
const DEFAULT_CELL_SIZE = 12;
const SCORE_KEYS = [
  ['total', '总分'],
  ['structures', '结构'],
  ['maintenance', '维护'],
  ['towers', '塔位'],
  ['defense', '防线'],
  ['distance', '距离'],
  ['refill', '填充'],
];

function drawPlanSimCanvas(canvas, {simResult, variation, cellSize, layers, hoverTile, pinnedTile}) {
  if (!canvas || !simResult) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cell = cellSize;
  const pad = AXIS_PAD;
  const cssW = pad + 50 * cell + 4;
  const cssH = pad + 50 * cell + 4;
  const dpr = window.devicePixelRatio || 1;

  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  // 坐标轴底色与刻度
  ctx.fillStyle = '#080b11';
  ctx.fillRect(0, 0, cssW, cssH);
  ctx.fillStyle = '#93a1b8';
  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 50; i += 5) {
    ctx.fillText(String(i), pad + i * cell + cell / 2, pad / 2);
    ctx.fillText(String(i), pad / 2, pad + i * cell + cell / 2);
  }

  // 1. 50×50 真实地形层
  const terrain = simResult.terrain;
  const hasTerrain = isValidTerrainString(terrain);
  for (let y = 0; y < 50; y++) {
    const rowOff = y * 50;
    for (let x = 0; x < 50; x++) {
      const mask = hasTerrain ? decodeTerrainMask(terrain.charCodeAt(rowOff + x)) : 0;
      const px = pad + x * cell;
      const py = pad + y * cell;
      if (mask === 1) ctx.fillStyle = '#11151e';
      else if (mask === 2) ctx.fillStyle = '#1d2d1c';
      else ctx.fillStyle = '#1f2530';
      ctx.fillRect(px, py, cell, cell);
      if (mask !== 1 && (x === 0 || x === 49 || y === 0 || y === 49)) {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
        ctx.fillRect(px, py, cell, cell);
      }
    }
  }

  const posMap = variation?.positionsByType || {};

  // 2. 安全区 safe
  if (layers.safe && posMap.safe) {
    ctx.fillStyle = 'rgba(56, 139, 253, 0.18)';
    for (const [x, y] of posMap.safe) {
      ctx.fillRect(pad + x * cell, pad + y * cell, cell, cell);
    }
  }

  // 3. 道路
  if (layers.roads) {
    const drawDots = (coords, color, r) => {
      if (!coords) return;
      ctx.fillStyle = color;
      for (const [x, y] of coords) {
        ctx.beginPath();
        ctx.arc(pad + x * cell + cell / 2, pad + y * cell + cell / 2, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawDots(posMap['road.toRampart'], 'rgba(170, 180, 192, 0.55)', Math.max(1.5, cell * 0.16));
    drawDots(posMap['road.backline'], 'rgba(57, 197, 207, 0.55)', Math.max(1.5, cell * 0.16));
    drawDots(posMap.road, 'rgba(186, 196, 208, 0.72)', Math.max(1.8, cell * 0.2));
  }

  // 4. 网格线
  if (layers.grid) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 50; i++) {
      const gx = pad + i * cell + 0.5;
      const gy = pad + i * cell + 0.5;
      ctx.moveTo(gx, pad);
      ctx.lineTo(gx, pad + 50 * cell);
      ctx.moveTo(pad, gy);
      ctx.lineTo(pad + 50 * cell, gy);
    }
    ctx.stroke();
  }

  // 5. 建筑墙壁（deco / quad / blocker）
  const drawWallLayer = (coords, fill, stroke, glyph) => {
    if (!coords?.length) return;
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    for (const [x, y] of coords) {
      const px = pad + x * cell;
      const py = pad + y * cell;
      ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
      ctx.strokeRect(px + 1.5, py + 1.5, cell - 3, cell - 3);
    }
    if (cell >= 11 && glyph) {
      ctx.fillStyle = '#080b11';
      ctx.font = `bold ${Math.max(8, Math.floor(cell * 0.6))}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const [x, y] of coords) {
        ctx.fillText(glyph, pad + x * cell + cell / 2, pad + y * cell + cell / 2 + 0.5);
      }
    }
  };
  if (layers.wallDeco) drawWallLayer(posMap['wall.deco'], 'rgba(125, 133, 144, 0.68)', '#9da7b3', 'D');
  if (layers.wallQuad) drawWallLayer(posMap['wall.quad'], 'rgba(163, 113, 247, 0.72)', '#d2a8ff', 'Q');
  if (layers.wallBlocker) drawWallLayer(posMap['wall.blocker'], 'rgba(240, 136, 62, 0.88)', '#ffc680', 'B');

  // 6. 房间固有对象
  if (layers.objects) {
    for (const s of simResult.sources || []) {
      const cx = pad + s.x * cell + cell / 2;
      const cy = pad + s.y * cell + cell / 2;
      ctx.fillStyle = '#ffdf5d';
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9a6700';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    for (const m of simResult.minerals || []) {
      const cx = pad + m.x * cell + cell / 2;
      const cy = pad + m.y * cell + cell / 2;
      ctx.fillStyle = '#bc8cff';
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
      if (cell >= 10 && m.type) {
        ctx.fillStyle = '#080b11';
        ctx.font = `bold ${Math.max(7, Math.floor(cell * 0.55))}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.type, cx, cy + 0.5);
      }
    }
    if (simResult.controller) {
      const c = simResult.controller;
      const cx = pad + c.x * cell + cell / 2;
      const cy = pad + c.y * cell + cell / 2;
      ctx.fillStyle = '#58a6ff';
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#dbeafe';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (cell >= 10) {
        ctx.fillStyle = '#080b11';
        ctx.font = `bold ${Math.max(7, Math.floor(cell * 0.56))}px ui-monospace, monospace`;
        ctx.fillText('C', cx, cy + 0.5);
      }
    }
  }

  // 7. 核心建筑图层
  if (layers.core) {
    const drawCircleStruct = (coords, fill, stroke, radiusRatio, glyph) => {
      if (!coords) return;
      for (const [x, y] of coords) {
        const cx = pad + x * cell + cell / 2;
        const cy = pad + y * cell + cell / 2;
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * radiusRatio, 0, Math.PI * 2);
        ctx.fill();
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        if (glyph && cell >= 10) {
          ctx.fillStyle = '#080b11';
          ctx.font = `bold ${Math.max(7, Math.floor(cell * 0.55))}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(glyph, cx, cy + 0.5);
        }
      }
    };
    const drawBoxStruct = (coords, fill, stroke, glyph) => {
      if (!coords) return;
      for (const [x, y] of coords) {
        const px = pad + x * cell;
        const py = pad + y * cell;
        ctx.fillStyle = fill;
        ctx.fillRect(px + 1.5, py + 1.5, cell - 3, cell - 3);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(px + 1.5, py + 1.5, cell - 3, cell - 3);
        if (glyph && cell >= 10) {
          ctx.fillStyle = '#080b11';
          ctx.font = `bold ${Math.max(7, Math.floor(cell * 0.55))}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(glyph, px + cell / 2, py + cell / 2 + 0.5);
        }
      }
    };

    if (posMap['fastfiller.seat']) {
      ctx.strokeStyle = 'rgba(118, 227, 234, 0.65)';
      ctx.lineWidth = 1;
      for (const [x, y] of posMap['fastfiller.seat']) {
        ctx.strokeRect(pad + x * cell + 2.5, pad + y * cell + 2.5, cell - 5, cell - 5);
      }
    }
    drawCircleStruct(posMap.extension, '#f2cc60', '#7d5a00', 0.27);
    drawBoxStruct(posMap.container, '#a17a4d', '#e8c499', 'U');
    drawCircleStruct(posMap.link, '#56d4dd', '#0f5c63', 0.3, 'k');
    drawCircleStruct(posMap.extractor, 'rgba(188, 140, 255, 0.35)', '#d2a8ff', 0.42);
    drawCircleStruct(posMap.lab, '#79c0ff', '#1f6feb', 0.36, 'L');
    drawCircleStruct(posMap.observer, '#8b949e', '#e6edf3', 0.36, 'O');
    drawBoxStruct(posMap.factory, '#c9d1d9', '#6e7681', 'F');
    drawBoxStruct(posMap.terminal, '#e6edf3', '#58a6ff', 'X');
    drawBoxStruct(posMap.storage, '#f2cc60', '#fff2b2', 'S');
    drawCircleStruct(posMap.powerSpawn, '#ff7b72', '#ffdce0', 0.4, 'P');
    drawCircleStruct(posMap.nuker, '#f85149', '#ffdf5d', 0.4, 'N');
    drawCircleStruct(posMap.tower, '#ffa657', '#fff1e5', 0.4, 'T');
    drawCircleStruct(posMap.spawn, '#ffdf5d', '#3fb950', 0.44, '★');
  }

  // 8. 后排城墙
  if (layers.rampartBackline && posMap['rampart.backline']) {
    ctx.fillStyle = 'rgba(57, 197, 207, 0.20)';
    ctx.strokeStyle = 'rgba(57, 197, 207, 0.88)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 2]);
    for (const [x, y] of posMap['rampart.backline']) {
      const px = pad + x * cell;
      const py = pad + y * cell;
      ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
      ctx.strokeRect(px + 1.5, py + 1.5, cell - 3, cell - 3);
    }
    ctx.setLineDash([]);
  }

  // 9. 主城墙
  if (layers.rampart && posMap.rampart) {
    const rampSet = new Set((posMap['rampart.ramp'] || []).map(([x, y]) => y * 50 + x));
    for (const [x, y] of posMap.rampart) {
      const px = pad + x * cell;
      const py = pad + y * cell;
      const isOnRamp = rampSet.has(y * 50 + x);
      ctx.fillStyle = isOnRamp ? 'rgba(126, 231, 135, 0.22)' : 'rgba(63, 185, 80, 0.28)';
      ctx.strokeStyle = isOnRamp ? '#a7f3d0' : '#3fb950';
      ctx.lineWidth = isOnRamp ? 1.2 : 1.6;
      ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
      ctx.strokeRect(px + 1, py + 1, cell - 2, cell - 2);
    }
  }

  // 10. 罩顶城墙
  if (layers.rampartCover && posMap['rampart.cover']) {
    ctx.strokeStyle = '#e3b341';
    ctx.lineWidth = 1.5;
    for (const [x, y] of posMap['rampart.cover']) {
      const px = pad + x * cell;
      const py = pad + y * cell;
      ctx.strokeRect(px + 0.75, py + 0.75, cell - 1.5, cell - 1.5);
    }
  }

  // 11. 悬停/锁定高亮
  const highlight = pinnedTile || hoverTile;
  if (highlight) {
    const px = pad + highlight.x * cell;
    const py = pad + highlight.y * cell;
    ctx.strokeStyle = pinnedTile ? '#facc15' : '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
  }
}

export function PlanSimView({
  rooms = [],
  shards = [],
  defaultShard = 'shard2',
  serverConfig = null,
  pendingTarget = null,
  onClearPendingTarget,
}) {
  const serverKind = useMemo(
    () => (serverConfig ? resolveServerKind(serverConfig) : null),
    [serverConfig],
  );
  const firstRoom = rooms[0] || null;
  const [shardInput, setShardInput] = useState(() =>
    resolveInitialEmpireShard({
      selectedShard: pendingTarget?.shard || firstRoom?.shard,
      defaultShard: serverConfig?.defaultShard || defaultShard,
      availableShards: shards,
      serverKind,
    }),
  );
  const [roomInput, setRoomInput] = useState(
    pendingTarget?.room || firstRoom?.name || '',
  );
  const [targetProfile, setTargetProfile] = useState(() => {
    if (serverKind === 'season') return 'season11';
    const sh = pendingTarget?.shard || firstRoom?.shard || defaultShard;
    return sh === 'shardSeason' ? 'season11' : 'official';
  });

  const [simResult, setSimResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [variationIndex, setVariationIndex] = useState(0);
  const [cellSize, setCellSize] = useState(DEFAULT_CELL_SIZE);
  const [layers, setLayers] = useState(() => createDefaultLayerState());
  const [hoverTile, setHoverTile] = useState(null);
  const [pinnedTile, setPinnedTile] = useState(null);

  const canvasRef = useRef(null);

  const shardOptions = useMemo(
    () => mergeEmpireShards(shards, [], {serverKind}),
    [shards, serverKind],
  );

  useEffect(() => {
    if (!serverKind) return;
    if (!shardOptions.includes(shardInput) || (serverKind === 'season' && shardInput !== 'shardSeason')) {
      const nextShard = resolveInitialEmpireShard({
        selectedShard: shardInput,
        defaultShard: serverConfig?.defaultShard || defaultShard,
        availableShards: shardOptions,
        serverKind,
      });
      setShardInput(nextShard);
      setTargetProfile(nextShard === 'shardSeason' ? 'season11' : 'official');
    }
  }, [serverKind, serverConfig?.defaultShard, defaultShard, shardOptions, shardInput]);

  const runSimulation = useCallback(async ({shard, room, target, refresh = false}) => {
    const cleanRoom = String(room || '').trim().toUpperCase();
    if (!isValidRoomInput(cleanRoom)) {
      setError(`房间名格式无效：${cleanRoom || '空'}（示例：E43N29 或 W3N16）`);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        shard,
        room: cleanRoom,
        target,
        ...(refresh ? {refresh: '1'} : {}),
      });
      const res = await api(`/api/plan-sim?${qs.toString()}`);
      setSimResult(res);
      setVariationIndex(0);
      setPinnedTile(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-populate default room when overview arrives and nothing entered yet
  useEffect(() => {
    if (!roomInput && rooms.length > 0) {
      setRoomInput(rooms[0].name);
      if (rooms[0].shard) {
        setShardInput(rooms[0].shard);
        setTargetProfile(rooms[0].shard === 'shardSeason' ? 'season11' : 'official');
      }
    }
  }, [rooms, roomInput]);

  // Handle jump-with-params from Empire Map / Room Detail Drawer / Command Palette
  useEffect(() => {
    if (!pendingTarget?.room) return;
    const nextShard = pendingTarget.shard || defaultShard || 'shard2';
    const nextTarget = nextShard === 'shardSeason' ? 'season11' : 'official';
    setShardInput(nextShard);
    setRoomInput(pendingTarget.room);
    setTargetProfile(nextTarget);
    void runSimulation({shard: nextShard, room: pendingTarget.room, target: nextTarget, refresh: false});
    onClearPendingTarget?.();
  }, [pendingTarget, defaultShard, runSimulation, onClearPendingTarget]);

  const variations = simResult?.variations || [];
  const activeVariation = variations[variationIndex] || null;

  const tileTagIndex = useMemo(
    () => buildTileTagIndex(activeVariation),
    [activeVariation],
  );

  const inherentMap = useMemo(() => {
    const map = new Map();
    if (!simResult) return map;
    if (simResult.controller) {
      map.set(simResult.controller.y * 50 + simResult.controller.x, '控制器');
    }
    for (const s of simResult.sources || []) {
      map.set(s.y * 50 + s.x, '能量源');
    }
    for (const m of simResult.minerals || []) {
      map.set(m.y * 50 + m.x, `矿物 (${m.type})`);
    }
    return map;
  }, [simResult]);

  const bestScoreByCol = useMemo(() => {
    const best = {};
    for (const [k] of SCORE_KEYS) {
      let maxVal = -Infinity;
      for (const v of variations) {
        const val = v.scoreBreakdown?.[k];
        if (typeof val === 'number' && val > maxVal) maxVal = val;
      }
      best[k] = maxVal;
    }
    return best;
  }, [variations]);

  useEffect(() => {
    drawPlanSimCanvas(canvasRef.current, {
      simResult,
      variation: activeVariation,
      cellSize,
      layers,
      hoverTile,
      pinnedTile,
    });
  }, [simResult, activeVariation, cellSize, layers, hoverTile, pinnedTile]);

  function getTileFromPointer(e) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left - AXIS_PAD) / cellSize);
    const y = Math.floor((e.clientY - rect.top - AXIS_PAD) / cellSize);
    if (x < 0 || x >= 50 || y < 0 || y >= 50) return null;
    return {x, y};
  }

  const inspectedTile = pinnedTile || hoverTile;
  const inspectedInfo = useMemo(() => {
    if (!inspectedTile || !simResult) return null;
    const idx = inspectedTile.y * 50 + inspectedTile.x;
    const mask = isValidTerrainString(simResult.terrain) ? decodeTerrainMask(simResult.terrain.charCodeAt(idx)) : 0;
    return {
      x: inspectedTile.x,
      y: inspectedTile.y,
      terrainLabel: getTerrainLabel(mask),
      inherent: inherentMap.get(idx) || null,
      tags: tileTagIndex.get(idx) || [],
    };
  }, [inspectedTile, simResult, inherentMap, tileTagIndex]);

  const roomValid = isValidRoomInput(roomInput);
  const zoomPercent = Math.round((cellSize / DEFAULT_CELL_SIZE) * 100);
  const counts = activeVariation?.counts || {};

  return (
    <div className="space-y-4" data-view="plan-sim">
      {/* Top Input & Control Bar */}
      <Card className="gap-2.5 py-3.5">
        <CardContent className="px-4">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={e => {
              e.preventDefault();
              void runSimulation({shard: shardInput, room: roomInput, target: targetProfile, refresh: false});
            }}
          >
            <Select
              value={shardInput}
              onValueChange={next => {
                setShardInput(next);
                setTargetProfile(next === 'shardSeason' ? 'season11' : 'official');
              }}
            >
              <SelectTrigger className="w-32 font-mono" aria-label="选择分片" data-plan-shard="true">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {shardOptions.map(s => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="w-48">
              <Input
                data-plan-room-input="true"
                value={roomInput}
                onChange={e => setRoomInput(e.target.value.toUpperCase())}
                placeholder="房间名，如 E43N29 或 W3N16"
                aria-invalid={Boolean(roomInput && !roomValid)}
                className="font-mono"
              />
            </div>

            <Tabs value={targetProfile} onValueChange={setTargetProfile}>
              <TabsList>
                <TabsTrigger value="official" data-plan-target="official">
                  正式服 official
                </TabsTrigger>
                <TabsTrigger value="season11" data-plan-target="season11">
                  赛季服 season11
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <Button type="submit" size="sm" disabled={loading || !roomValid} data-plan-run="true">
              <Play className="size-3.5" />
              <span>{loading ? '模拟中…' : '开始模拟'}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || !roomValid}
              data-plan-refresh="true"
              onClick={() => void runSimulation({shard: shardInput, room: roomInput, target: targetProfile, refresh: true})}
            >
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              <span>强制重算</span>
            </Button>
          </form>

          {/* Owned Room Quick Chips */}
          {rooms.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-muted-foreground">己方房间快选：</span>
              {rooms.slice(0, 12).map(r => (
                <button
                  key={`${r.shard}:${r.name}`}
                  type="button"
                  data-plan-quick-room={`${r.shard}:${r.name}`}
                  onClick={() => {
                    setShardInput(r.shard || defaultShard);
                    setRoomInput(r.name);
                    const nextTarget = r.shard === 'shardSeason' ? 'season11' : 'official';
                    setTargetProfile(nextTarget);
                    void runSimulation({shard: r.shard || defaultShard, room: r.name, target: nextTarget, refresh: false});
                  }}
                  className={cn(
                    'rounded-md border px-2 py-0.5 font-mono transition-colors',
                    roomInput === r.name && shardInput === r.shard
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-muted/35 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {r.shard}/{r.name}
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertDescription>规划模拟异常：{error}</AlertDescription>
        </Alert>
      )}

      {/* Main Split: Left 50x50 HD Canvas + Right 4 Tool Cards */}
      {!simResult ? (
        <div className="grid min-h-80 place-items-center rounded-xl border border-dashed border-border bg-card p-8 text-center">
          <div className="max-w-md space-y-2">
            <MapIcon className="mx-auto size-8 text-muted-foreground" />
            <div className="text-sm font-semibold text-foreground">沙盒房间基地规划模拟器</div>
            <p className="text-xs text-muted-foreground">
              选择镜面、输入任意房间名（或点击上方己方房间芯片），点击「开始模拟」即可基于真实地形与能量源/矿物/控制器运行全量布局变体评分对比。
            </p>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_460px]">
          {/* Left Stage */}
          <Card className="gap-3 py-3.5">
            <CardContent className="space-y-3 px-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-sm font-semibold text-foreground">
                    {simResult.shard}/{simResult.roomName}
                  </span>
                  {simResult.winnerKey ? (
                    <Badge variant="success" data-plan-winner-badge="true">胜出: {simResult.winnerKey}</Badge>
                  ) : (
                    <Badge variant="destructive">无有效方案</Badge>
                  )}
                  <Badge variant="info">规划器 v{simResult.plannerVersion}</Badge>
                  <Badge variant="secondary">{simResult.durationMs}ms</Badge>
                  <Badge variant="outline">{simResult.cached ? '缓存命中' : '实时计算'}</Badge>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={variations.length === 0}
                    onClick={() => setVariationIndex(i => (i - 1 + variations.length) % variations.length)}
                    title="上一个变体"
                  >
                    <ChevronLeft className="size-3.5" />
                  </Button>

                  <Select
                    value={String(variationIndex)}
                    onValueChange={v => setVariationIndex(Number(v))}
                  >
                    <SelectTrigger className="w-44 font-mono" aria-label="选择候选变体" data-plan-variation-select="true">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {variations.map((v, idx) => (
                        <SelectItem key={v.key} value={String(idx)}>
                          {v.isWinner ? '★ ' : ''}{v.key} ({v.score.toFixed(3)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={variations.length === 0}
                    onClick={() => setVariationIndex(i => (i + 1) % variations.length)}
                    title="下一个变体"
                  >
                    <ChevronRight className="size-3.5" />
                  </Button>

                  <div className="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5">
                    <button
                      type="button"
                      onClick={() => setCellSize(s => Math.max(8, s - 2))}
                      className="rounded px-1.5 py-1 text-muted-foreground hover:bg-background hover:text-foreground"
                      title="缩小"
                    >
                      <ZoomOut className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCellSize(DEFAULT_CELL_SIZE)}
                      className="min-w-11 px-1.5 font-mono text-[11px] text-foreground tabular-nums"
                      title="重置缩放"
                    >
                      {zoomPercent}%
                    </button>
                    <button
                      type="button"
                      onClick={() => setCellSize(s => Math.min(20, s + 2))}
                      className="rounded px-1.5 py-1 text-muted-foreground hover:bg-background hover:text-foreground"
                      title="放大"
                    >
                      <ZoomIn className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-center overflow-auto rounded-lg border border-border bg-[#080b11] p-2">
                <canvas
                  ref={canvasRef}
                  data-plan-canvas="true"
                  className="block cursor-crosshair"
                  onMouseMove={e => {
                    const tile = getTileFromPointer(e);
                    if (!tile && !hoverTile) return;
                    if (tile && hoverTile && tile.x === hoverTile.x && tile.y === hoverTile.y) return;
                    setHoverTile(tile);
                  }}
                  onMouseLeave={() => setHoverTile(null)}
                  onClick={e => {
                    const tile = getTileFromPointer(e);
                    if (!tile) return;
                    setPinnedTile(prev => (prev && prev.x === tile.x && prev.y === tile.y ? null : tile));
                  }}
                />
              </div>

              <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-border pt-2 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-xs bg-[#1f2530]" />平原</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-xs bg-[#1d2d1c]" />沼泽</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-xs border border-border bg-[#11151e]" />自然墙</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-xs bg-[#388bfd]/30" />安全区</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-xs bg-[#3fb950]" />主城墙</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-xs bg-[#39c5cf]" />后排城墙</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-xs bg-[#e3b341]" />罩顶城墙</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-xs bg-[#f0883e]" />隔山堵墙</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-xs bg-[#a371f7]" />防四连</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-xs bg-[#7d8590]" />装饰墙</span>
              </div>
            </CardContent>
          </Card>

          {/* Right 4 Tool Cards */}
          <div className="flex min-w-0 flex-col gap-3">
            {/* Card 1: 格点检查器 */}
            <Card className="gap-2 py-3.5 text-xs" data-plan-inspector="true">
              <CardHeader className="border-b border-border px-3.5 pb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-1.5 text-xs font-semibold">
                    <Bookmark className={cn('size-3.5', pinnedTile ? 'text-amber-500' : 'text-muted-foreground')} />
                    <span>格点检查器</span>
                    <span className="text-[11px] font-normal text-muted-foreground">
                      {pinnedTile ? '（已锁定）' : '（悬停查看，点击锁定）'}
                    </span>
                  </CardTitle>
                  {pinnedTile && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      data-plan-unpin="true"
                      onClick={() => setPinnedTile(null)}
                    >
                      取消锁定
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="px-3.5">
                {inspectedInfo ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                      <span className="text-muted-foreground">
                        坐标: <strong className="text-sky-600 dark:text-sky-400">({inspectedInfo.x}, {inspectedInfo.y})</strong>
                      </span>
                      <span className="text-muted-foreground">
                        地形: <strong className="text-foreground">{inspectedInfo.terrainLabel}</strong>
                      </span>
                      {inspectedInfo.inherent && (
                        <span className="text-muted-foreground">
                          固有: <strong className="text-amber-600 dark:text-amber-400">{inspectedInfo.inherent}</strong>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {inspectedInfo.tags.length ? inspectedInfo.tags.map(tag => (
                        <span
                          key={tag}
                          className={cn('rounded border px-1.5 py-0.5 font-mono text-[11px]', classifyPlanTagTone(tag))}
                        >
                          {tag}
                        </span>
                      )) : <span className="text-muted-foreground">该格无规划标签</span>}
                    </div>
                  </div>
                ) : (
                  <div className="text-muted-foreground">
                    将鼠标移至左侧地图格点，查看坐标、地形与全部规划标签。
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Card 2: 图层过滤 */}
            <Card className="gap-2.5 py-3.5 text-xs">
              <CardHeader className="border-b border-border px-3.5 pb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-1.5 text-xs font-semibold">
                    <Layers className="size-3.5 text-muted-foreground" />
                    <span>图层过滤</span>
                  </CardTitle>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      data-plan-preset="all"
                      onClick={() => setLayers(getLayerPreset('all'))}
                    >
                      全显
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      data-plan-preset="defense"
                      onClick={() => setLayers(getLayerPreset('defense'))}
                    >
                      仅防线
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      data-plan-preset="core"
                      onClick={() => setLayers(getLayerPreset('core'))}
                    >
                      核心结构
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="px-3.5">
                <div className="grid grid-cols-2 gap-1.5">
                  {PLANNER_LAYER_DEFS.map(def => (
                    <label
                      key={def.id}
                      className="flex cursor-pointer items-center justify-between gap-1.5 rounded-md border border-border bg-muted/25 px-2 py-1.5 text-[11px] hover:bg-accent/40"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Checkbox
                          data-plan-layer={def.id}
                          checked={Boolean(layers[def.id])}
                          onCheckedChange={checked => setLayers(prev => ({...prev, [def.id]: Boolean(checked)}))}
                        />
                        <span className="size-2.5 shrink-0 rounded-xs" style={{backgroundColor: def.color}} />
                        <span className="truncate text-foreground">{def.label}</span>
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                        {def.countFn(counts, simResult)}
                      </span>
                    </label>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Card 3: 当前变体统计 */}
            <Card className="gap-2.5 py-3.5 text-xs">
              <CardHeader className="border-b border-border px-3.5 pb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-xs font-semibold">当前变体统计</CardTitle>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {activeVariation ? `${activeVariation.key} · ${activeVariation.fastFiller ? '快填' : '标准'}` : '—'}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="px-3.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    ['母巢 / 塔', `${counts.spawn || 0} / ${counts.tower || 0}`],
                    ['扩展', `${counts.extension || 0}`],
                    ['主城墙', `${counts.rampart || 0}`],
                    ['后排 / 罩顶', `${counts['rampart.backline'] || 0} / ${counts['rampart.cover'] || 0}`],
                    ['隔山 / 防四连', `${counts['wall.blocker'] || 0} / ${counts['wall.quad'] || 0}`],
                    ['道路 / 安全区', `${counts.road || 0} / ${counts.safe || 0}`],
                    ['实验室 / Link', `${counts.lab || 0} / ${counts.link || 0}`],
                    ['仓库 / 终端', `${counts.storage || 0} / ${counts.terminal || 0}`],
                    ['工厂 / 核弹井', `${counts.factory || 0} / ${counts.nuker || 0}`],
                  ].map(([label, val]) => (
                    <div key={label} className="rounded-md border border-border bg-muted/25 px-2 py-1.5">
                      <div className="text-[10px] text-muted-foreground">{label}</div>
                      <div className="font-mono text-xs font-semibold text-foreground tabular-nums">{val}</div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Card 4: 候选变体评分对比表 */}
            <Card className="gap-2.5 py-3.5 text-xs">
              <CardHeader className="border-b border-border px-3.5 pb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-xs font-semibold">候选变体评分对比</CardTitle>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {simResult.succeededCount} 成功 / {simResult.failedCount} 失败
                  </span>
                </div>
              </CardHeader>
              <CardContent className="px-3.5">
                <div className="max-h-72 overflow-auto rounded-lg border border-border">
                  <Table className="text-[11px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="px-2 py-1.5">变体</TableHead>
                        <TableHead className="px-2 py-1.5">状态</TableHead>
                        {SCORE_KEYS.map(([k, label]) => (
                          <TableHead key={k} className="px-1.5 py-1.5 text-right">{label}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {variations.map((v, idx) => (
                        <TableRow
                          key={v.key}
                          data-plan-variation-row={v.key}
                          onClick={() => setVariationIndex(idx)}
                          className={cn(
                            'cursor-pointer font-mono tabular-nums',
                            idx === variationIndex && 'bg-emerald-500/15',
                          )}
                        >
                          <TableCell className="px-2 py-1.5 font-semibold whitespace-nowrap">
                            {v.isWinner ? '★ ' : ''}{v.key}
                          </TableCell>
                          <TableCell className="px-2 py-1.5 whitespace-nowrap">
                            <Badge variant={v.valid ? 'success' : 'destructive'} className="whitespace-nowrap">
                              {v.valid ? '有效' : '无效'}
                            </Badge>
                          </TableCell>
                          {SCORE_KEYS.map(([k]) => {
                            const val = v.scoreBreakdown?.[k];
                            const isBest = typeof val === 'number' && Math.abs(val - bestScoreByCol[k]) < 1e-9 && variations.length > 1;
                            return (
                              <TableCell
                                key={k}
                                className={cn('px-1.5 py-1.5 text-right', isBest && 'font-bold text-emerald-600 dark:text-emerald-400')}
                              >
                                {typeof val === 'number' ? val.toFixed(k === 'refill' ? 2 : 3) : '—'}
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      ))}
                      {(simResult.failedVariations || []).map(fv => (
                        <TableRow key={`fail-${fv.key}`} className="text-muted-foreground opacity-70">
                          <TableCell className="px-2 py-1.5 font-mono">✕ {fv.key}</TableCell>
                          <TableCell colSpan={SCORE_KEYS.length + 1} className="px-2 py-1.5">
                            失败：{fv.failedStep}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
