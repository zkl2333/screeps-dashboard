import {useEffect, useMemo, useRef, useState} from 'react';
import {MapIcon} from '@heroicons/react/16/solid';
import {Button} from './catalyst/button.jsx';
import {
  decodeTerrainMask,
  fetchRoomTerrain,
  getCachedRoomTerrain,
  isValidTerrainString,
} from '../lib/terrain-cache.js';
import {buildRoomMapObjectIndex, describeRoomTile, TERRAIN_COLORS} from '../lib/room-map.js';
import {evaluateRoomAlertState} from '../lib/selectors.js';
import {cn} from '../lib/utils.js';

function drawRoomTacticalCanvas(ctx, cssSize, {terrain, room, hoverTile, showGrid}) {
  const cell = cssSize / 50;
  ctx.clearRect(0, 0, cssSize, cssSize);
  ctx.fillStyle = TERRAIN_COLORS.plain;
  ctx.fillRect(0, 0, cssSize, cssSize);

  // 1. 真实 50×50 地形层
  if (isValidTerrainString(terrain)) {
    for (let y = 0; y < 50; y++) {
      const rowOffset = y * 50;
      for (let x = 0; x < 50; x++) {
        const mask = decodeTerrainMask(terrain.charCodeAt(rowOffset + x));
        if (mask === 1) {
          ctx.fillStyle = TERRAIN_COLORS.wall;
          ctx.fillRect(x * cell, y * cell, cell + 0.35, cell + 0.35);
        } else if (mask === 2) {
          ctx.fillStyle = TERRAIN_COLORS.swamp;
          ctx.fillRect(x * cell, y * cell, cell + 0.35, cell + 0.35);
        }
      }
    }
  }

  // 2. 10×10 网格辅助线（大画布显示清晰坐标感，缩略图弱化）
  ctx.strokeStyle = showGrid ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 10; i < 50; i += 10) {
    const pos = Math.round(i * cell) + 0.5;
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, cssSize);
    ctx.moveTo(0, pos);
    ctx.lineTo(cssSize, pos);
  }
  ctx.stroke();

  const objs = room?.mapObjects;
  if (!objs || typeof objs !== 'object') {
    if (hoverTile) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(hoverTile.x * cell + 0.5, hoverTile.y * cell + 0.5, Math.max(1, cell - 1), Math.max(1, cell - 1));
    }
    return;
  }

  const alertState = evaluateRoomAlertState(room);
  const underAttack = alertState.hasHostiles || alertState.hasNuke;
  const cxOf = x => x * cell + cell / 2;
  const cyOf = y => y * cell + cell / 2;

  // 3. 道路（淡灰连点）
  if (Array.isArray(objs.roads) && objs.roads.length > 0) {
    ctx.fillStyle = 'rgba(186, 196, 208, 0.48)';
    const r = Math.max(0.75, cell * 0.19);
    for (const [x, y] of objs.roads) {
      ctx.beginPath();
      ctx.arc(cxOf(x), cyOf(y), r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. 建筑墙壁（亮灰）
  if (Array.isArray(objs.walls) && objs.walls.length > 0) {
    ctx.fillStyle = '#94a3b8';
    const pad = Math.max(0.2, cell * 0.12);
    for (const [x, y] of objs.walls) {
      ctx.fillRect(x * cell + pad, y * cell + pad, Math.max(1, cell - pad * 2), Math.max(1, cell - pad * 2));
    }
  }

  // 5. 城墙（半透明翠绿，受袭高亮红）
  if (Array.isArray(objs.ramparts) && objs.ramparts.length > 0) {
    ctx.fillStyle = underAttack ? 'rgba(244, 63, 94, 0.36)' : 'rgba(16, 185, 129, 0.32)';
    ctx.strokeStyle = underAttack ? 'rgba(244, 63, 94, 0.85)' : 'rgba(16, 185, 129, 0.72)';
    ctx.lineWidth = Math.max(0.75, cell * 0.14);
    for (const [x, y] of objs.ramparts) {
      ctx.fillRect(x * cell, y * cell, cell, cell);
      if (cell >= 4) {
        ctx.strokeRect(x * cell + 0.4, y * cell + 0.4, Math.max(1, cell - 0.8), Math.max(1, cell - 0.8));
      }
    }
  }

  // 6. 基础设施（扩展 / 容器 / Link / 矿机）
  if (Array.isArray(objs.containers) && objs.containers.length > 0) {
    ctx.fillStyle = '#a17a4d';
    const s = Math.max(1.6, cell * 0.65);
    const off = (cell - s) / 2;
    for (const [x, y] of objs.containers) {
      ctx.fillRect(x * cell + off, y * cell + off, s, s);
    }
  }

  if (Array.isArray(objs.extensions) && objs.extensions.length > 0) {
    ctx.fillStyle = '#f59e0b';
    const r = Math.max(0.95, cell * 0.28);
    for (const [x, y] of objs.extensions) {
      ctx.beginPath();
      ctx.arc(cxOf(x), cyOf(y), r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (Array.isArray(objs.links) && objs.links.length > 0) {
    ctx.fillStyle = '#22d3ee';
    const r = Math.max(1.2, cell * 0.34);
    for (const [x, y] of objs.links) {
      ctx.beginPath();
      ctx.arc(cxOf(x), cyOf(y), r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (Array.isArray(objs.extractor)) {
    const [x, y] = objs.extractor;
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = Math.max(1, cell * 0.22);
    ctx.beginPath();
    ctx.arc(cxOf(x), cyOf(y), Math.max(1.8, cell * 0.46), 0, Math.PI * 2);
    ctx.stroke();
  }

  // 7. 固有资源（能量源 / 矿物 / 控制器）
  if (Array.isArray(objs.sources)) {
    const r = Math.max(1.6, cell * 0.4);
    for (const [x, y] of objs.sources) {
      ctx.beginPath();
      ctx.arc(cxOf(x), cyOf(y), r, 0, Math.PI * 2);
      ctx.fillStyle = '#facc15';
      ctx.fill();
    }
  }

  if (Array.isArray(objs.mineral)) {
    const [x, y, mType] = objs.mineral;
    const cx = cxOf(x);
    const cy = cyOf(y);
    const r = Math.max(1.8, cell * 0.42);
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fillStyle = mType === 'O' || mType === 'H' || mType === 'U' ? '#2dd4bf' : '#a855f7';
    ctx.fill();
  }

  if (Array.isArray(objs.controller)) {
    const [x, y] = objs.controller;
    ctx.beginPath();
    ctx.arc(cxOf(x), cyOf(y), Math.max(2, cell * 0.46), 0, Math.PI * 2);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(1.2, cell * 0.24);
    ctx.stroke();
  }

  // 8. 核心大型建筑（实验室 / 工厂 / 观察者 / 核弹井 / 超能母巢 / 仓库 / 终端 / 塔 / 母巢）
  if (Array.isArray(objs.labs)) {
    const r = Math.max(1.3, cell * 0.36);
    ctx.fillStyle = '#c084fc';
    for (const [x, y] of objs.labs) {
      ctx.beginPath();
      ctx.arc(cxOf(x), cyOf(y), r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const drawSquare = (coord, color, ratio = 0.78) => {
    if (!Array.isArray(coord)) return;
    const s = Math.max(2.2, cell * ratio);
    const off = (cell - s) / 2;
    ctx.fillStyle = color;
    ctx.fillRect(coord[0] * cell + off, coord[1] * cell + off, s, s);
  };

  drawSquare(objs.observer, '#94a3b8', 0.7);
  drawSquare(objs.factory, '#cbd5e1', 0.8);
  drawSquare(objs.storage, '#fb923c', 0.85);
  drawSquare(objs.terminal, '#f97316', 0.82);

  if (Array.isArray(objs.powerSpawn)) {
    const [x, y] = objs.powerSpawn;
    ctx.beginPath();
    ctx.arc(cxOf(x), cyOf(y), Math.max(1.8, cell * 0.44), 0, Math.PI * 2);
    ctx.fillStyle = '#fb7185';
    ctx.fill();
  }

  if (Array.isArray(objs.nuker)) {
    const [x, y] = objs.nuker;
    ctx.beginPath();
    ctx.arc(cxOf(x), cyOf(y), Math.max(1.8, cell * 0.44), 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(0.8, cell * 0.14);
    ctx.stroke();
  }

  if (Array.isArray(objs.towers)) {
    const s = Math.max(1.9, cell * 0.74);
    const off = (cell - s) / 2;
    ctx.fillStyle = '#60a5fa';
    for (const [x, y] of objs.towers) {
      ctx.fillRect(x * cell + off, y * cell + off, s, s);
    }
  }

  if (Array.isArray(objs.spawns)) {
    const r = Math.max(2.1, cell * 0.48);
    for (const [x, y] of objs.spawns) {
      ctx.beginPath();
      ctx.arc(cxOf(x), cyOf(y), r, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      if (cell >= 5) {
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  // 9. 单位层（己方 creep / 敌方 creep）
  if (Array.isArray(objs.ownCreeps)) {
    const r = Math.max(1.25, cell * 0.34);
    ctx.fillStyle = '#10b981';
    for (const [x, y] of objs.ownCreeps) {
      ctx.beginPath();
      ctx.arc(cxOf(x), cyOf(y), r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (Array.isArray(objs.hostileCreeps)) {
    const glowR = Math.max(3.2, cell * 0.75);
    const dotR = Math.max(1.6, cell * 0.4);
    for (const [x, y] of objs.hostileCreeps) {
      const cx = cxOf(x);
      const cy = cyOf(y);
      ctx.beginPath();
      ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
      ctx.fillStyle = '#f43f5e';
      ctx.fill();
    }
  }

  // 10. 在途核弹警示靶环
  if (Array.isArray(objs.nukes)) {
    for (const [x, y] of objs.nukes) {
      const cx = cxOf(x);
      const cy = cyOf(y);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = Math.max(1.3, cell * 0.22);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4, cell * 2.2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.8, cell * 0.55), 0, Math.PI * 2);
      ctx.fillStyle = '#f43f5e';
      ctx.fill();
    }
  }

  // 11. 悬停格点高亮
  if (hoverTile) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(hoverTile.x * cell + 0.5, hoverTile.y * cell + 0.5, Math.max(1, cell - 1), Math.max(1, cell - 1));
  }
}

export function RoomTacticalMap({
  room,
  size = 88,
  interactive = false,
  terrain: propTerrain = null,
  onOpenPlanSim,
  className,
}) {
  const canvasRef = useRef(null);
  const roomName = room?.name || '';
  const shard = room?.shard || 'shard2';

  const [terrain, setTerrain] = useState(() => {
    if (isValidTerrainString(propTerrain)) return propTerrain;
    return getCachedRoomTerrain(roomName, shard);
  });
  const [hoverTile, setHoverTile] = useState(null);

  useEffect(() => {
    if (isValidTerrainString(propTerrain)) {
      setTerrain(propTerrain);
      return undefined;
    }
    if (!roomName || !/^[EW]\d+[NS]\d+$/.test(roomName)) {
      setTerrain(null);
      return undefined;
    }
    const cached = getCachedRoomTerrain(roomName, shard);
    if (cached) {
      setTerrain(cached);
      return undefined;
    }

    let cancelled = false;
    fetchRoomTerrain(roomName, shard)
      .then(str => {
        if (!cancelled) setTerrain(str);
      })
      .catch(() => {
        if (!cancelled) setTerrain(null);
      });
    return () => {
      cancelled = true;
    };
  }, [roomName, shard, propTerrain]);

  const objectIndex = useMemo(
    () => (interactive ? buildRoomMapObjectIndex(room?.mapObjects) : null),
    [interactive, room?.mapObjects],
  );

  const hoverInfo = useMemo(() => {
    if (!interactive || !hoverTile) return null;
    return describeRoomTile({
      x: hoverTile.x,
      y: hoverTile.y,
      terrain,
      objectIndex,
    });
  }, [interactive, hoverTile, terrain, objectIndex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !room) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
    const renderScale = interactive ? Math.max(2, dpr) : Math.max(2, dpr);
    const targetW = Math.round(size * renderScale);
    const targetH = Math.round(size * renderScale);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);

    drawRoomTacticalCanvas(ctx, size, {
      terrain,
      room,
      hoverTile: interactive ? hoverTile : null,
      showGrid: interactive,
    });
  }, [room, terrain, size, interactive, hoverTile]);

  if (!interactive) {
    return (
      <div
        className={cn(
          'relative shrink-0 overflow-hidden rounded-lg bg-[#090d14] ring-1 ring-zinc-950/10 dark:ring-white/10',
          className,
        )}
        style={{width: size, height: size}}
        data-room-tactical-map={roomName}
        data-terrain-ready={isValidTerrainString(terrain) ? 'true' : 'false'}
      >
        <canvas ref={canvasRef} className="block size-full" />
        <span className="absolute bottom-1 left-1 rounded bg-zinc-950/85 px-1 py-0.5 font-mono text-[10px] font-semibold text-zinc-100 ring-1 ring-white/15">
          RCL{room?.rcl ?? 0}
        </span>
      </div>
    );
  }

  function handlePointerMove(e) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * 50);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * 50);
    if (x < 0 || x >= 50 || y < 0 || y >= 50) {
      if (hoverTile) setHoverTile(null);
      return;
    }
    if (!hoverTile || hoverTile.x !== x || hoverTile.y !== y) {
      setHoverTile({x, y});
    }
  }

  return (
    <div
      className={cn(
        'rounded-lg bg-zinc-950/[0.02] p-4 ring-1 ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10',
        className,
      )}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-zinc-950 dark:text-white">
            50×50 真实战术地图
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {isValidTerrainString(terrain) ? '真实地形与对象坐标已同步' : '正在加载真实地形…'}
          </div>
        </div>
        {onOpenPlanSim && roomName && (
          <Button
            type="button"
            outline
            data-open-plan-sim={roomName}
            onClick={() => onOpenPlanSim(roomName, shard)}
          >
            <MapIcon data-slot="icon" />
            <span>在规划器中模拟此房</span>
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div
          className="relative shrink-0 overflow-hidden rounded-lg bg-[#090d14] ring-1 ring-zinc-950/10 dark:ring-white/10"
          style={{width: size, height: size, maxWidth: '100%'}}
          data-room-tactical-map={roomName}
          data-interactive-map="true"
          data-terrain-ready={isValidTerrainString(terrain) ? 'true' : 'false'}
        >
          <canvas
            ref={canvasRef}
            onMouseMove={handlePointerMove}
            onMouseLeave={() => setHoverTile(null)}
            className="block size-full cursor-crosshair"
          />
          <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded bg-zinc-950/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-100 ring-1 ring-white/15">
            {roomName} · RCL{room?.rcl ?? 0}
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-2.5 text-xs">
          <div className="rounded-lg bg-zinc-950/[0.02] p-3 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
            <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">格点探测</div>
            {hoverInfo ? (
              <div className="mt-1.5 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                  <span className="font-semibold text-sky-600 dark:text-sky-400">
                    ({hoverInfo.x}, {hoverInfo.y})
                  </span>
                  <span className="rounded bg-zinc-950/5 px-1.5 py-0.5 text-[11px] text-zinc-950 dark:bg-white/10 dark:text-zinc-100">
                    {hoverInfo.terrainLabel}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {hoverInfo.objects.length > 0 ? (
                    hoverInfo.objects.map((obj, idx) => (
                      <span
                        key={`${obj.type}-${idx}`}
                        className="rounded bg-zinc-950/5 px-1.5 py-0.5 text-[11px] text-zinc-900 ring-1 ring-zinc-950/10 dark:bg-white/5 dark:text-zinc-200 dark:ring-white/10"
                      >
                        {obj.label}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">空地 / 无建筑单位</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                将鼠标悬停在左侧地图格点，查看精确坐标、地形与建筑/creep 详情。
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px] text-zinc-500 sm:grid-cols-3 dark:text-zinc-400">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-sky-400" />母巢</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-xs bg-blue-400" />塔</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-xs bg-orange-400" />仓库/终端</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-xs bg-emerald-500/70" />城墙</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-yellow-400" />能量源</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-purple-400" />实验室/矿</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-emerald-500" />己方 creep</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-rose-500" />敌方 creep</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border border-white" />控制器</span>
          </div>
        </div>
      </div>
    </div>
  );
}
