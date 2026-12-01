import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowPathIcon,
  ArrowTopRightOnSquareIcon,
  ArrowsPointingOutIcon,
  ExclamationTriangleIcon,
  MagnifyingGlassIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  MapIcon,
  Square3Stack3DIcon,
  ViewfinderCircleIcon,
} from '@heroicons/react/16/solid';
import {Badge} from './catalyst/badge.jsx';
import {Button} from './catalyst/button.jsx';
import {Checkbox} from './catalyst/checkbox.jsx';
import {Input, InputGroup} from './catalyst/input.jsx';
import {api} from '../lib/api.js';
import {
  computeRoomBounds,
  EMPIRE_SHARDS,
  formatWorldX,
  formatWorldY,
  KIND_LABELS,
  mergeEmpireShards,
  ROLE_META,
  STATUS_LABELS,
} from '../lib/empire-map-helpers.js';
import {decodeTerrainMask, isValidTerrainString, seedRoomTerrainCache} from '../lib/terrain-cache.js';
import {cn} from '../lib/utils.js';

const RULER_LEFT = 42;
const RULER_TOP = 26;
const TERRAIN_MAX_CONCURRENCY = 8;
const DEFAULT_CELL_PX = 42;
const MIN_CELL_PX = 10;
const MAX_CELL_PX = 140;

const LAYER_CONFIG = [
  {id: 'terrain', label: '地形瓦片', color: '#475569'},
  {id: 'owned', label: '己方主房', color: '#34d399'},
  {id: 'remotes', label: '外矿与连线', color: '#38bdf8'},
  {id: 'combat', label: '战情告警', color: '#fb7185'},
  {id: 'hostileNeutral', label: '敌对与中立', color: '#f472b6'},
  {id: 'expand', label: '扩房候选', color: '#4ade80'},
  {id: 'resources', label: '过道资源', color: '#fb923c'},
  {id: 'orders', label: '任务与物流线', color: '#a855f7'},
];

function drawOutlinedText(ctx, text, x, y, fillColor, maxWidth) {
  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(8, 11, 17, 0.9)';
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y, maxWidth);
  ctx.fillStyle = fillColor;
  ctx.fillText(text, x, y, maxWidth);
  ctx.restore();
}

function drawArrowLine(ctx, x1, y1, x2, y2, color, width, dashed) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  if (dashed) ctx.setLineDash(dashed);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);

  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = Math.max(5, width * 2.8);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  ctx.beginPath();
  ctx.moveTo(mx + Math.cos(angle) * head * 0.6, my + Math.sin(angle) * head * 0.6);
  ctx.lineTo(mx - Math.cos(angle - 0.55) * head * 0.7, my - Math.sin(angle - 0.55) * head * 0.7);
  ctx.lineTo(mx - Math.cos(angle + 0.55) * head * 0.7, my - Math.sin(angle + 0.55) * head * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMicroBuildings(ctx, detail, rx, ry, rw, rh) {
  const objs = Array.isArray(detail?.objects) ? detail.objects : [];
  if (objs.length === 0) return;
  const scaleX = rw / 50;
  const scaleY = rh / 50;

  for (const obj of objs) {
    const x = rx + (obj.x + 0.5) * scaleX;
    const y = ry + (obj.y + 0.5) * scaleY;
    if (obj.type === 'spawn') {
      ctx.fillStyle = obj.own === false ? '#fb7185' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.6, scaleX * 0.65), 0, Math.PI * 2);
      ctx.fill();
    } else if (obj.type === 'tower') {
      ctx.fillStyle = obj.own === false ? '#f43f5e' : '#60a5fa';
      const s = Math.max(1.5, scaleX * 0.9);
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    } else if (obj.type === 'storage' || obj.type === 'terminal') {
      ctx.fillStyle = '#fb923c';
      const s = Math.max(1.6, scaleX);
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    } else if (obj.type === 'source') {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.2, scaleX * 0.5), 0, Math.PI * 2);
      ctx.fill();
    } else if (obj.type === 'controller') {
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.4, scaleX * 0.55), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawRoomPreviewCanvas(canvas, detail) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = 150;
  const scale = size / 50;
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, size, size);

  if (isValidTerrainString(detail?.terrain)) {
    for (let y = 0; y < 50; y++) {
      const off = y * 50;
      for (let x = 0; x < 50; x++) {
        const mask = decodeTerrainMask(detail.terrain.charCodeAt(off + x));
        if (mask === 1) ctx.fillStyle = '#171c26';
        else if (mask === 2) ctx.fillStyle = '#152920';
        else continue;
        ctx.fillRect(x * scale, y * scale, scale + 0.25, scale + 0.25);
      }
    }
  }

  for (const obj of detail?.objects || []) {
    const cx = obj.x * scale + scale / 2;
    const cy = obj.y * scale + scale / 2;
    if (obj.type === 'rampart') {
      ctx.fillStyle = 'rgba(16, 185, 129, 0.36)';
      ctx.fillRect(obj.x * scale, obj.y * scale, scale, scale);
    } else if (obj.type === 'constructedWall') {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(obj.x * scale, obj.y * scale, scale, scale);
    } else if (obj.type === 'road') {
      ctx.fillStyle = 'rgba(186, 196, 208, 0.45)';
      ctx.fillRect(obj.x * scale + 0.6, obj.y * scale + 0.6, Math.max(1, scale - 1.2), Math.max(1, scale - 1.2));
    } else if (obj.type === 'source') {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (obj.type === 'controller') {
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
      ctx.stroke();
    } else if (obj.type === 'spawn') {
      ctx.fillStyle = obj.own === false ? '#f43f5e' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (obj.type === 'tower') {
      ctx.fillStyle = obj.own === false ? '#f43f5e' : '#60a5fa';
      ctx.fillRect(obj.x * scale, obj.y * scale, scale, scale);
    } else if (obj.type === 'storage' || obj.type === 'terminal') {
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(obj.x * scale, obj.y * scale, scale, scale);
    }
  }
}

export function EmpireMapView({
  initialShard = 'shard2',
  availableShards = [],
  onOpenPlanSim,
  onOpenRoom,
}) {
  const [activeShard, setActiveShard] = useState(
    EMPIRE_SHARDS.includes(initialShard) ? initialShard : 'shard2',
  );
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshNote, setRefreshNote] = useState('');
  const [error, setError] = useState(null);

  const [selectedRoom, setSelectedRoom] = useState(null);
  const [hoveredRoom, setHoveredRoom] = useState(null);
  const [hoverPos, setHoverPos] = useState({x: 0, y: 0});
  const [searchText, setSearchText] = useState('');
  const [quickTab, setQuickTab] = useState('owned');

  const [roomDetailsMap, setRoomDetailsMap] = useState(() => new Map());
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  const [layers, setLayers] = useState({
    terrain: true,
    owned: true,
    remotes: true,
    combat: true,
    hostileNeutral: true,
    expand: true,
    resources: false,
    orders: true,
  });

  const [cellPxDisplay, setCellPxDisplay] = useState(DEFAULT_CELL_PX);

  const viewportRef = useRef(null);
  const canvasRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const viewRef = useRef({offsetX: 300, offsetY: 200, cellPx: DEFAULT_CELL_PX});
  const dragRef = useRef({active: false, moved: false, startX: 0, startY: 0, originX: 0, originY: 0});

  const terrainTilesRef = useRef(new Map());
  const terrainQueueRef = useRef([]);
  const terrainQueuedRef = useRef(new Set());
  const terrainActiveRef = useRef(0);
  const offscreenTerrainRef = useRef(new Map());
  const activeShardRef = useRef(activeShard);
  activeShardRef.current = activeShard;

  const drawRef = useRef(null);

  const shardOptions = useMemo(
    () => mergeEmpireShards(snapshot?.meta?.availableShards, availableShards),
    [snapshot?.meta?.availableShards, availableShards],
  );

  const roomByCoord = useMemo(() => {
    const map = new Map();
    for (const r of Object.values(snapshot?.rooms || {})) {
      map.set(`${r.wx},${r.wy}`, r);
    }
    return map;
  }, [snapshot]);

  const ownedRooms = useMemo(
    () => Object.values(snapshot?.rooms || {}).filter(r => r.role === 'owned').sort((a, b) => a.roomName.localeCompare(b.roomName)),
    [snapshot],
  );

  const alertRooms = useMemo(
    () => Object.values(snapshot?.rooms || {})
      .filter(r => r.remoteUnderAttack || (r.enemySquads?.length > 0) || r.hasInvaderCore)
      .sort((a, b) => Number(b.remoteUnderAttack) - Number(a.remoteUnderAttack) || a.roomName.localeCompare(b.roomName)),
    [snapshot],
  );

  const expandCandidates = useMemo(
    () => snapshot?.summary?.topExpansionCandidates || [],
    [snapshot],
  );

  const fitToBounds = useCallback((bounds, extraPad = 1.4) => {
    const vp = viewportRef.current;
    if (!vp || !bounds) return;
    const width = vp.clientWidth || 800;
    const height = vp.clientHeight || 560;
    const availW = Math.max(200, width - RULER_LEFT - 24);
    const availH = Math.max(200, height - RULER_TOP - 24);
    const spanX = Math.max(1, bounds.maxX - bounds.minX + 1) + extraPad * 2;
    const spanY = Math.max(1, bounds.maxY - bounds.minY + 1) + extraPad * 2;
    const nextCell = Math.max(14, Math.min(72, Math.floor(Math.min(availW / spanX, availH / spanY))));
    const centerWx = (bounds.minX + bounds.maxX + 1) / 2;
    const centerWy = (bounds.minY + bounds.maxY + 1) / 2;
    viewRef.current = {
      cellPx: nextCell,
      offsetX: RULER_LEFT + (width - RULER_LEFT) / 2 - centerWx * nextCell,
      offsetY: RULER_TOP + (height - RULER_TOP) / 2 - centerWy * nextCell,
    };
    setCellPxDisplay(nextCell);
    drawRef.current?.();
  }, []);

  const fitToOwnedCluster = useCallback((snap = snapshot) => {
    const rooms = Object.values(snap?.rooms || {});
    const owned = rooms.filter(r => r.role === 'owned');
    if (owned.length === 0) {
      fitToBounds(snap?.meta?.bounds || computeRoomBounds(rooms));
      return;
    }
    const ownedNames = new Set(owned.map(r => r.roomName));
    const cluster = rooms.filter(
      r => r.role === 'owned' || (r.origin && ownedNames.has(r.origin)) || r.isExpansionTarget,
    );
    fitToBounds(computeRoomBounds(cluster.length ? cluster : owned), 1.6);
  }, [snapshot, fitToBounds]);

  const fitToAllRooms = useCallback((snap = snapshot) => {
    const rooms = Object.values(snap?.rooms || {});
    fitToBounds(snap?.meta?.bounds || computeRoomBounds(rooms), 1.2);
  }, [snapshot, fitToBounds]);

  const loadSnapshot = useCallback(async (shardName, forceRefresh = false) => {
    setLoading(true);
    setError(null);
    setRefreshNote('');
    try {
      const url = `/api/empire-map/snapshot?shard=${encodeURIComponent(shardName)}${forceRefresh ? '&refresh=1' : ''}`;
      const res = await api(url);
      if (!res?.ok || !res?.snapshot) {
        throw new Error(res?.error || '未能获取帝国大地图快照');
      }
      const nextSnap = res.snapshot;
      setSnapshot(nextSnap);
      if (res.throttled) {
        setRefreshNote('15s 刷新冷却中，已返回缓存');
      } else if (res.cached) {
        setRefreshNote('命中 5 分钟缓存');
      } else {
        setRefreshNote('已同步最新快照');
      }

      if (nextSnap.roomDetails && typeof nextSnap.roomDetails === 'object') {
        setRoomDetailsMap(prev => {
          const next = new Map(prev);
          for (const [roomName, detail] of Object.entries(nextSnap.roomDetails)) {
            next.set(`${shardName}/${roomName}`, detail);
            if (isValidTerrainString(detail?.terrain)) {
              seedRoomTerrainCache(roomName, shardName, detail.terrain);
            }
          }
          return next;
        });
      }

      const firstOwned = Object.values(nextSnap.rooms || {}).find(r => r.role === 'owned');
      setSelectedRoom(prev => (prev && nextSnap.rooms?.[prev] ? prev : (firstOwned?.roomName || Object.keys(nextSnap.rooms || {})[0] || null)));
      requestAnimationFrame(() => fitToOwnedCluster(nextSnap));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [fitToOwnedCluster]);

  useEffect(() => {
    void loadSnapshot(activeShard, false);
  }, [activeShard, loadSnapshot]);

  const pumpTerrainQueue = useCallback(() => {
    while (terrainActiveRef.current < TERRAIN_MAX_CONCURRENCY && terrainQueueRef.current.length > 0) {
      const job = terrainQueueRef.current.shift();
      terrainQueuedRef.current.delete(job.key);
      if (job.shard !== activeShardRef.current) continue;
      if (terrainTilesRef.current.has(job.key)) continue;

      terrainTilesRef.current.set(job.key, {status: 'loading', img: null});
      terrainActiveRef.current++;

      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        terrainTilesRef.current.set(job.key, {status: 'ready', img});
        terrainActiveRef.current = Math.max(0, terrainActiveRef.current - 1);
        if (job.shard === activeShardRef.current) drawRef.current?.();
        pumpTerrainQueue();
      };
      img.onerror = () => {
        terrainTilesRef.current.set(job.key, {status: 'error', img: null});
        terrainActiveRef.current = Math.max(0, terrainActiveRef.current - 1);
        pumpTerrainQueue();
      };
      img.src = `/api/empire-map/terrain-tile?shard=${encodeURIComponent(job.shard)}&room=${encodeURIComponent(job.roomName)}`;
    }
  }, []);

  const ensureRoomDetail = useCallback(async (roomName, forceRefresh = false) => {
    if (!roomName) return;
    const key = `${activeShard}/${roomName}`;
    if (!forceRefresh && roomDetailsMap.has(key)) return;
    setDetailLoading(true);
    setDetailError(null);
    try {
      const url = `/api/empire-map/room-detail?shard=${encodeURIComponent(activeShard)}&room=${encodeURIComponent(roomName)}${forceRefresh ? '&refresh=1' : ''}`;
      const res = await api(url);
      if (!res?.ok || !res?.detail) {
        throw new Error(res?.error || '读取房间详情失败');
      }
      if (isValidTerrainString(res.detail.terrain)) {
        seedRoomTerrainCache(roomName, activeShard, res.detail.terrain);
      }
      setRoomDetailsMap(prev => {
        const next = new Map(prev);
        next.set(key, res.detail);
        return next;
      });
    } catch (e) {
      setDetailError(e.message);
    } finally {
      setDetailLoading(false);
    }
  }, [activeShard, roomDetailsMap]);

  useEffect(() => {
    if (selectedRoom) {
      void ensureRoomDetail(selectedRoom, false);
    }
  }, [selectedRoom, ensureRoomDetail]);

  const selectedDetail = selectedRoom ? roomDetailsMap.get(`${activeShard}/${selectedRoom}`) || null : null;
  const selectedRoomObj = selectedRoom ? snapshot?.rooms?.[selectedRoom] || null : null;

  useEffect(() => {
    drawRoomPreviewCanvas(previewCanvasRef.current, selectedDetail);
  }, [selectedDetail, selectedRoom]);

  const focusRoom = useCallback((roomName) => {
    const r = snapshot?.rooms?.[roomName];
    if (!r) return;
    setSelectedRoom(roomName);
    const vp = viewportRef.current;
    if (vp) {
      const width = vp.clientWidth || 800;
      const height = vp.clientHeight || 560;
      const cell = Math.max(viewRef.current.cellPx, 48);
      viewRef.current = {
        cellPx: cell,
        offsetX: RULER_LEFT + (width - RULER_LEFT) / 2 - (r.wx + 0.5) * cell,
        offsetY: RULER_TOP + (height - RULER_TOP) / 2 - (r.wy + 0.5) * cell,
      };
      setCellPxDisplay(cell);
    }
    drawRef.current?.();
  }, [snapshot]);

  const zoomAt = useCallback((factor, pivotX, pivotY) => {
    const vp = viewportRef.current;
    const view = viewRef.current;
    const oldCell = view.cellPx;
    const nextCell = Math.max(MIN_CELL_PX, Math.min(MAX_CELL_PX, Math.round(oldCell * factor)));
    if (nextCell === oldCell) return;

    const px = pivotX ?? (vp ? (vp.clientWidth + RULER_LEFT) / 2 : 400);
    const py = pivotY ?? (vp ? (vp.clientHeight + RULER_TOP) / 2 : 300);
    const wx = (px - view.offsetX) / oldCell;
    const wy = (py - view.offsetY) / oldCell;

    viewRef.current = {
      cellPx: nextCell,
      offsetX: px - wx * nextCell,
      offsetY: py - wy * nextCell,
    };
    setCellPxDisplay(nextCell);
    drawRef.current?.();
  }, []);

  const drawCanvas = useCallback((pulsePhase = 0) => {
    const canvas = canvasRef.current;
    const vp = viewportRef.current;
    if (!canvas || !vp) return;

    const width = vp.clientWidth;
    const height = vp.clientHeight;
    if (width <= 0 || height <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#080b11';
    ctx.fillRect(0, 0, width, height);

    const view = viewRef.current;
    const cell = view.cellPx;
    const minVisWx = Math.floor((RULER_LEFT - view.offsetX) / cell) - 1;
    const maxVisWx = Math.ceil((width - view.offsetX) / cell) + 1;
    const minVisWy = Math.floor((RULER_TOP - view.offsetY) / cell) - 1;
    const maxVisWy = Math.ceil((height - view.offsetY) / cell) + 1;

    ctx.save();
    ctx.beginPath();
    ctx.rect(RULER_LEFT, RULER_TOP, Math.max(0, width - RULER_LEFT), Math.max(0, height - RULER_TOP));
    ctx.clip();

    // 1. Grid lines
    if (cell >= 12) {
      ctx.strokeStyle = 'rgba(255,255,255,0.045)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let wx = minVisWx; wx <= maxVisWx; wx++) {
        const sx = Math.round(view.offsetX + wx * cell) + 0.5;
        ctx.moveTo(sx, RULER_TOP);
        ctx.lineTo(sx, height);
      }
      for (let wy = minVisWy; wy <= maxVisWy; wy++) {
        const sy = Math.round(view.offsetY + wy * cell) + 0.5;
        ctx.moveTo(RULER_LEFT, sy);
        ctx.lineTo(width, sy);
      }
      ctx.stroke();
    }

    // 0-axis divider
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (view.offsetX >= RULER_LEFT && view.offsetX <= width) {
      ctx.moveTo(view.offsetX, RULER_TOP);
      ctx.lineTo(view.offsetX, height);
    }
    if (view.offsetY >= RULER_TOP && view.offsetY <= height) {
      ctx.moveTo(RULER_LEFT, view.offsetY);
      ctx.lineTo(width, view.offsetY);
    }
    ctx.stroke();

    const rooms = snapshot?.rooms || {};
    const maxExpandScore = Math.max(
      1,
      ...Object.values(rooms)
        .filter(r => r.role !== 'owned' && typeof r.expansionScore === 'number' && r.expansionScore > 0)
        .map(r => r.expansionScore),
    );
    const pad = cell >= 24 ? 1.5 : 0.6;

    // 2. Room tiles & overlays
    for (const room of Object.values(rooms)) {
      if (room.wx < minVisWx || room.wx > maxVisWx || room.wy < minVisWy || room.wy > maxVisWy) continue;

      const isHostileOrNeutral = room.role === 'hostile' || room.role === 'reserved-other' || room.role === 'sk' || room.role === 'highway' || room.role === 'neutral' || room.role === 'ally';
      if (!layers.hostileNeutral && isHostileOrNeutral && !room.isExpansionTarget && !room.remoteUnderAttack) continue;

      const sx = view.offsetX + room.wx * cell;
      const sy = view.offsetY + room.wy * cell;
      const rx = sx + pad;
      const ry = sy + pad;
      const rw = Math.max(1, cell - pad * 2);
      const rh = Math.max(1, cell - pad * 2);

      let roleStyle = ROLE_META[room.role] || ROLE_META.neutral;
      if (!layers.owned && room.role === 'owned') {
        roleStyle = ROLE_META.neutral;
      }
      if (!layers.remotes && (room.role === 'remote-active' || room.role === 'remote-draining' || room.role === 'remote-retired')) {
        roleStyle = ROLE_META.neutral;
      }

      const tileKey = `${activeShard}/${room.roomName}`;
      const detail = roomDetailsMap.get(tileKey) || null;
      let terrainDrawn = false;

      if (layers.terrain) {
        let drawable = null;
        const tileEntry = terrainTilesRef.current.get(tileKey);
        if (tileEntry?.status === 'ready' && tileEntry.img) {
          drawable = tileEntry.img;
        } else if (detail && isValidTerrainString(detail.terrain)) {
          let off = offscreenTerrainRef.current.get(tileKey);
          if (!off) {
            off = document.createElement('canvas');
            off.width = 50;
            off.height = 50;
            const octx = off.getContext('2d');
            const imgData = octx.createImageData(50, 50);
            for (let i = 0; i < 2500; i++) {
              const mask = decodeTerrainMask(detail.terrain.charCodeAt(i));
              const p = i * 4;
              if (mask === 1) {
                imgData.data[p] = 0x11; imgData.data[p + 1] = 0x15; imgData.data[p + 2] = 0x1e;
              } else if (mask === 2) {
                imgData.data[p] = 0x15; imgData.data[p + 1] = 0x29; imgData.data[p + 2] = 0x20;
              } else {
                imgData.data[p] = 0x23; imgData.data[p + 1] = 0x29; imgData.data[p + 2] = 0x35;
              }
              imgData.data[p + 3] = 255;
            }
            octx.putImageData(imgData, 0, 0);
            offscreenTerrainRef.current.set(tileKey, off);
          }
          drawable = off;
        }

        if (!tileEntry && !terrainQueuedRef.current.has(tileKey)) {
          terrainQueuedRef.current.add(tileKey);
          terrainQueueRef.current.push({shard: activeShard, roomName: room.roomName, key: tileKey});
        }

        if (drawable) {
          ctx.save();
          ctx.imageSmoothingEnabled = cell < 50;
          ctx.drawImage(drawable, rx, ry, rw, rh);
          ctx.restore();
          ctx.fillStyle = roleStyle.tint;
          ctx.fillRect(rx, ry, rw, rh);
          terrainDrawn = true;
        }
      }

      if (!terrainDrawn) {
        ctx.fillStyle = roleStyle.fill;
        ctx.fillRect(rx, ry, rw, rh);
      }

      // Expansion candidate heatmap
      if (layers.expand && room.role !== 'owned' && typeof room.expansionScore === 'number' && room.expansionScore > 0) {
        const maxAlpha = terrainDrawn ? 0.34 : 0.56;
        const intensity = Math.max(0.12, Math.min(maxAlpha, (room.expansionScore / maxExpandScore) * maxAlpha));
        ctx.fillStyle = `rgba(74, 222, 128, ${intensity.toFixed(2)})`;
        ctx.fillRect(rx, ry, rw, rh);
      }

      // Micro buildings on zoom
      if (cell >= 24 && detail?.objects?.length) {
        drawMicroBuildings(ctx, detail, rx, ry, rw, rh);
      }

      // Border
      ctx.strokeStyle = roleStyle.stroke;
      ctx.lineWidth = room.role === 'owned' && layers.owned ? 2.2 : 1;
      ctx.strokeRect(rx, ry, rw, rh);

      if (layers.expand && room.isExpansionTarget) {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(rx + 1.5, ry + 1.5, Math.max(1, rw - 3), Math.max(1, rh - 3));
      }

      // Combat alert pulse marker
      if (layers.combat && (room.remoteUnderAttack || (room.enemySquads?.length > 0) || room.hasInvaderCore || room.isRouteGarrison)) {
        const isDanger = Boolean(room.remoteUnderAttack || room.enemySquads?.length || room.hasInvaderCore);
        const dotX = sx + cell - pad - 6;
        const dotY = sy + pad + 6;
        const r = Math.max(3, Math.min(6, cell * 0.13));
        if (isDanger) {
          const pulseR = r + 3 + Math.sin(pulsePhase) * 2.5;
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(dotX, dotY, pulseR, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = isDanger ? '#f43f5e' : '#facc15';
        ctx.beginPath();
        ctx.arc(dotX, dotY, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Highway resources badge
      if (layers.resources && (room.powerBank || room.deposit)) {
        const r = Math.max(3, Math.min(5.5, cell * 0.12));
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(sx + pad + r + 2, sy + cell - pad - r - 2, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (layers.terrain) {
      pumpTerrainQueue();
    }

    // 3. Links
    for (const link of snapshot?.links || []) {
      const from = rooms[link.from];
      const to = rooms[link.to];
      if (!from || !to) continue;
      const x1 = view.offsetX + (from.wx + 0.5) * cell;
      const y1 = view.offsetY + (from.wy + 0.5) * cell;
      const x2 = view.offsetX + (to.wx + 0.5) * cell;
      const y2 = view.offsetY + (to.wy + 0.5) * cell;

      if (link.kind === 'remote-active' || link.kind === 'remote-draining' || link.kind === 'remote-attacked' || link.kind === 'remote-retired') {
        if (!layers.remotes) continue;
        const color = link.kind === 'remote-attacked'
          ? 'rgba(244, 63, 94, 0.9)'
          : link.kind === 'remote-active'
            ? 'rgba(56, 189, 248, 0.78)'
            : link.kind === 'remote-draining'
              ? 'rgba(250, 204, 21, 0.78)'
              : 'rgba(217, 119, 6, 0.6)';
        drawArrowLine(ctx, x1, y1, x2, y2, color, link.kind === 'remote-attacked' ? 2.4 : 1.8, link.kind === 'remote-draining' ? [6, 4] : null);
      } else if (link.kind === 'expand-primary' || link.kind === 'expand-support') {
        if (!layers.expand) continue;
        drawArrowLine(ctx, x1, y1, x2, y2, link.kind === 'expand-primary' ? 'rgba(74, 222, 128, 0.92)' : 'rgba(74, 222, 128, 0.55)', 2.2, link.kind === 'expand-support' ? [6, 4] : null);
      } else if (link.kind === 'garrison' || link.kind === 'combat-mission') {
        if (!layers.combat) continue;
        drawArrowLine(ctx, x1, y1, x2, y2, link.kind === 'garrison' ? 'rgba(251, 191, 36, 0.85)' : 'rgba(248, 113, 113, 0.85)', 2, null);
      } else if (layers.orders) {
        const color = link.kind === 'shipment' ? 'rgba(45, 212, 191, 0.85)' : link.kind === 'portal' ? 'rgba(168, 85, 247, 0.75)' : 'rgba(56, 189, 248, 0.75)';
        drawArrowLine(ctx, x1, y1, x2, y2, color, 1.8, [6, 4]);
      }
    }

    // 4. Room labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const room of Object.values(rooms)) {
      if (room.wx < minVisWx || room.wx > maxVisWx || room.wy < minVisWy || room.wy > maxVisWy) continue;
      const sx = view.offsetX + room.wx * cell;
      const sy = view.offsetY + room.wy * cell;
      const cx = sx + cell / 2;
      const cy = sy + cell / 2;

      if (cell < 36) {
        if ((room.role === 'owned' && layers.owned) || (room.isExpansionTarget && layers.expand)) {
          ctx.font = '700 11px ui-monospace, monospace';
          const tw = ctx.measureText(room.roomName).width + 8;
          ctx.fillStyle = 'rgba(8, 11, 17, 0.88)';
          ctx.fillRect(cx - tw / 2, cy - 8, tw, 16);
          ctx.strokeStyle = room.role === 'owned' ? 'rgba(52, 211, 153, 0.75)' : 'rgba(250, 204, 21, 0.75)';
          ctx.lineWidth = 1;
          ctx.strokeRect(cx - tw / 2 + 0.5, cy - 7.5, tw - 1, 15);
          ctx.fillStyle = room.role === 'owned' ? '#34d399' : '#facc15';
          ctx.fillText(room.roomName, cx, cy);
        }
      } else {
        const fontSize = Math.max(9, Math.min(12, Math.floor(cell * 0.21)));
        const maxW = Math.max(18, cell - 6);
        ctx.font = `700 ${fontSize}px ui-monospace, monospace`;
        let sub = '';
        let subColor = '#cbd5e1';
        if (room.rcl > 0) {
          sub = `RCL${room.rcl}`;
          subColor = room.role === 'owned' ? '#34d399' : room.role === 'hostile' ? '#fb7185' : '#2dd4bf';
        } else if (layers.expand && room.expansionScore > 0) {
          sub = `扩 ${room.expansionScore.toFixed(1)}`;
          subColor = '#86efac';
        } else if (layers.remotes && room.remoteNetValue != null) {
          sub = `${room.remoteNetValue >= 0 ? '+' : ''}${room.remoteNetValue.toFixed(1)}`;
          subColor = '#38bdf8';
        } else if (layers.resources && room.mineral) {
          sub = room.mineral.type;
          subColor = '#fb923c';
        }

        if (sub && cell >= 42) {
          drawOutlinedText(ctx, room.roomName, cx, cy - fontSize * 0.55, '#f8fafc', maxW);
          ctx.font = `600 ${Math.max(8, fontSize - 1)}px ui-monospace, monospace`;
          drawOutlinedText(ctx, sub, cx, cy + fontSize * 0.62, subColor, maxW);
        } else {
          drawOutlinedText(ctx, room.roomName, cx, cy, '#f8fafc', maxW);
        }
      }
    }

    // 5. Hover & Selected room highlight
    if (hoveredRoom && rooms[hoveredRoom]) {
      const hr = rooms[hoveredRoom];
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(view.offsetX + hr.wx * cell + 1, view.offsetY + hr.wy * cell + 1, Math.max(1, cell - 2), Math.max(1, cell - 2));
    }
    if (selectedRoom && rooms[selectedRoom]) {
      const sr = rooms[selectedRoom];
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.8;
      ctx.strokeRect(view.offsetX + sr.wx * cell + 0.5, view.offsetY + sr.wy * cell + 0.5, Math.max(1, cell - 1), Math.max(1, cell - 1));
    }

    ctx.restore();

    // 6. Rulers
    ctx.fillStyle = '#0f141e';
    ctx.fillRect(0, 0, width, RULER_TOP);
    ctx.fillRect(0, 0, RULER_LEFT, height);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, RULER_TOP + 0.5);
    ctx.lineTo(width, RULER_TOP + 0.5);
    ctx.moveTo(RULER_LEFT + 0.5, 0);
    ctx.lineTo(RULER_LEFT + 0.5, height);
    ctx.stroke();

    const step = cell < 14 ? 5 : cell < 26 ? 2 : 1;
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.fillStyle = '#93a1b8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let wx = minVisWx; wx <= maxVisWx; wx++) {
      if (step > 1 && Math.abs(wx) % step !== 0) continue;
      const cx = view.offsetX + (wx + 0.5) * cell;
      if (cx < RULER_LEFT + 12 || cx > width - 10) continue;
      ctx.fillText(formatWorldX(wx), cx, RULER_TOP / 2);
    }
    for (let wy = minVisWy; wy <= maxVisWy; wy++) {
      if (step > 1 && Math.abs(wy) % step !== 0) continue;
      const cy = view.offsetY + (wy + 0.5) * cell;
      if (cy < RULER_TOP + 10 || cy > height - 8) continue;
      ctx.fillText(formatWorldY(wy), RULER_LEFT / 2, cy);
    }
    ctx.fillStyle = '#64748b';
    ctx.fillText('坐标', RULER_LEFT / 2, RULER_TOP / 2);
  }, [snapshot, layers, activeShard, roomDetailsMap, hoveredRoom, selectedRoom, pumpTerrainQueue]);

  drawRef.current = drawCanvas;

  useEffect(() => {
    drawCanvas(0);
  }, [drawCanvas]);

  // Pulse animation when combat layer is enabled and attacked rooms exist
  useEffect(() => {
    if (!layers.combat || alertRooms.length === 0) return undefined;
    let frameId = 0;
    let lastDraw = 0;
    const tick = now => {
      if (now - lastDraw >= 90) {
        lastDraw = now;
        drawRef.current?.((now / 260) % (Math.PI * 2));
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [layers.combat, alertRooms.length]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => drawRef.current?.());
    ro.observe(vp);
    return () => ro.disconnect();
  }, []);

  function getRoomAtPointer(clientX, clientY) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    if (sx < RULER_LEFT || sy < RULER_TOP) return null;
    const wx = Math.floor((sx - viewRef.current.offsetX) / viewRef.current.cellPx);
    const wy = Math.floor((sy - viewRef.current.offsetY) / viewRef.current.cellPx);
    return roomByCoord.get(`${wx},${wy}`) || null;
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    const q = searchText.trim().toUpperCase();
    if (!q) return;
    if (snapshot?.rooms?.[q]) {
      focusRoom(q);
    }
  }

  const zoomPercent = Math.round((cellPxDisplay / DEFAULT_CELL_PX) * 100);
  const hoveredObj = hoveredRoom ? snapshot?.rooms?.[hoveredRoom] : null;
  const summary = snapshot?.summary || {};

  return (
    <div className="flex h-full min-h-[620px] flex-col gap-3 lg:min-h-0" data-view="empire-map">
      {/* Top Control Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg bg-zinc-950/[0.02] px-3 py-2 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center rounded-lg bg-zinc-950/5 p-0.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10">
            {shardOptions.map(s => (
              <button
                key={s}
                type="button"
                data-empire-shard={s}
                onClick={() => setActiveShard(s)}
                className={cn(
                  'rounded-md px-2 py-1 font-mono text-xs font-medium transition-colors',
                  activeShard === s
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
                )}
              >
                {s}
              </button>
            ))}
          </div>

          <Button
            type="button"
            outline
            disabled={loading}
            data-empire-refresh="true"
            onClick={() => loadSnapshot(activeShard, true)}
          >
            <ArrowPathIcon data-slot="icon" className={cn(loading && 'animate-spin')} />
            <span>刷新快照</span>
          </Button>

          {refreshNote && (
            <span className="hidden text-xs text-zinc-500 2xl:inline dark:text-zinc-400">{refreshNote}</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <form onSubmit={handleSearchSubmit} className="w-36 sm:w-40">
            <InputGroup>
              <MagnifyingGlassIcon data-slot="icon" />
              <Input
                value={searchText}
                onChange={e => setSearchText(e.target.value)}
                placeholder="定位房间如 E43N29…"
                className="font-mono"
              />
            </InputGroup>
          </form>

          <Button type="button" outline onClick={() => fitToOwnedCluster()} title="居中己方主房">
            <ViewfinderCircleIcon data-slot="icon" />
            <span className="hidden sm:inline">居中主房</span>
          </Button>
          <Button type="button" outline onClick={() => fitToAllRooms()} title="适应全图">
            <ArrowsPointingOutIcon data-slot="icon" />
            <span className="hidden sm:inline">适应全图</span>
          </Button>

          <div className="inline-flex items-center rounded-lg bg-zinc-950/5 p-0.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10">
            <button
              type="button"
              data-empire-zoom="out"
              onClick={() => zoomAt(0.8)}
              className="rounded px-2 py-1 text-xs text-zinc-500 hover:bg-white hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
              title="缩小"
            >
              <MagnifyingGlassMinusIcon className="size-3.5" />
            </button>
            <span
              data-empire-zoom-label="true"
              className="min-w-12 px-1.5 text-center font-mono text-[11px] text-zinc-950 tabular-nums dark:text-white"
            >
              {zoomPercent}%
            </span>
            <button
              type="button"
              data-empire-zoom="in"
              onClick={() => zoomAt(1.25)}
              className="rounded px-2 py-1 text-xs text-zinc-500 hover:bg-white hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
              title="放大"
            >
              <MagnifyingGlassPlusIcon className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs">
        <span className="rounded-lg bg-zinc-950/[0.02] px-2.5 py-1 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
          <span className="text-zinc-500 dark:text-zinc-400">已知房 </span>
          <strong className="font-mono text-zinc-950 tabular-nums dark:text-white">{summary.knownRooms ?? 0}</strong>
        </span>
        <span className="rounded-lg bg-zinc-950/[0.02] px-2.5 py-1 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
          <span className="text-zinc-500 dark:text-zinc-400">己方主房 </span>
          <strong className="font-mono text-emerald-600 tabular-nums dark:text-emerald-400">{summary.ownedRooms ?? 0}</strong>
        </span>
        <span className="rounded-lg bg-zinc-950/[0.02] px-2.5 py-1 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
          <span className="text-zinc-500 dark:text-zinc-400">活跃外矿 </span>
          <strong className="font-mono text-sky-600 tabular-nums dark:text-sky-400">{summary.activeRemotes ?? 0}</strong>
        </span>
        <span className="rounded-lg bg-zinc-950/[0.02] px-2.5 py-1 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
          <span className="text-zinc-500 dark:text-zinc-400">战情告警 </span>
          <strong className={cn('font-mono tabular-nums', (summary.attackedRooms ?? 0) > 0 ? 'text-rose-500 dark:text-rose-400' : 'text-zinc-950 dark:text-white')}>
            {summary.attackedRooms ?? 0}
          </strong>
        </span>
        <span className="rounded-lg bg-zinc-950/[0.02] px-2.5 py-1 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
          <span className="text-zinc-500 dark:text-zinc-400">扩房候选 </span>
          <strong className="font-mono text-emerald-600 tabular-nums dark:text-emerald-300">{expandCandidates.length}</strong>
        </span>
        {snapshot?.meta?.gameTime != null && (
          <span className="ml-auto font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
            {activeShard} · tick #{snapshot.meta.gameTime.toLocaleString('zh-CN')}
          </span>
        )}
      </div>

      {error && (
        <div className="flex shrink-0 items-center gap-2 rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-600 ring-1 ring-rose-500/25 dark:text-rose-300">
          <ExclamationTriangleIcon className="size-4 shrink-0" />
          <span>大地图快照加载失败：{error}</span>
        </div>
      )}

      {/* Main Split: Interactive Canvas + Compact Tool Panel */}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div
          ref={viewportRef}
          className="relative min-h-[380px] overflow-hidden rounded-lg bg-[#080b11] ring-1 ring-inset ring-zinc-950/15 lg:min-h-0 dark:ring-white/10"
        >
          <canvas
            ref={canvasRef}
            data-empire-canvas="true"
            className="block size-full cursor-grab active:cursor-grabbing"
            onMouseDown={e => {
              dragRef.current = {
                active: true,
                moved: false,
                startX: e.clientX,
                startY: e.clientY,
                originX: viewRef.current.offsetX,
                originY: viewRef.current.offsetY,
              };
            }}
            onMouseMove={e => {
              if (dragRef.current.active) {
                const dx = e.clientX - dragRef.current.startX;
                const dy = e.clientY - dragRef.current.startY;
                if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true;
                viewRef.current.offsetX = dragRef.current.originX + dx;
                viewRef.current.offsetY = dragRef.current.originY + dy;
                drawRef.current?.();
                return;
              }
              const r = getRoomAtPointer(e.clientX, e.clientY);
              const nextName = r?.roomName || null;
              if (nextName !== hoveredRoom) setHoveredRoom(nextName);
              const rect = viewportRef.current?.getBoundingClientRect();
              if (rect) {
                setHoverPos({x: e.clientX - rect.left + 12, y: e.clientY - rect.top + 12});
              }
            }}
            onMouseUp={e => {
              const wasDrag = dragRef.current.moved;
              dragRef.current.active = false;
              if (!wasDrag) {
                const r = getRoomAtPointer(e.clientX, e.clientY);
                if (r) setSelectedRoom(r.roomName);
              }
            }}
            onMouseLeave={() => {
              dragRef.current.active = false;
              setHoveredRoom(null);
            }}
            onWheel={e => {
              e.preventDefault();
              const rect = canvasRef.current?.getBoundingClientRect();
              if (!rect) return;
              const factor = e.deltaY < 0 ? 1.15 : 0.87;
              zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top);
            }}
          />

          {hoveredObj && (
            <div
              className="pointer-events-none absolute z-10 max-w-56 rounded-lg bg-zinc-900/95 px-2.5 py-2 text-[11px] text-zinc-200 shadow-lg ring-1 ring-white/15 backdrop-blur"
              style={{left: Math.min(hoverPos.x, 420), top: Math.min(hoverPos.y, 420)}}
            >
              <div className="flex items-center justify-between gap-2 font-mono font-semibold text-white">
                <span>{hoveredObj.roomName}</span>
                <span className="text-sky-400">{(ROLE_META[hoveredObj.role] || ROLE_META.neutral).label}</span>
              </div>
              <div className="mt-1 space-y-0.5 text-zinc-400">
                {hoveredObj.owner && <div>房主：{hoveredObj.owner} (RCL {hoveredObj.rcl})</div>}
                {hoveredObj.mineral && <div>矿物：{hoveredObj.mineral.label} ({hoveredObj.mineral.type})</div>}
                {hoveredObj.remoteNetValue != null && <div>外矿净值：{hoveredObj.remoteNetValue.toFixed(1)}/t</div>}
                {hoveredObj.expansionScore > 0 && <div>扩房评分：{hoveredObj.expansionScore.toFixed(2)}</div>}
                {hoveredObj.remoteUnderAttack && <div className="text-rose-400">存在敌情告警</div>}
              </div>
            </div>
          )}

          <div className="pointer-events-none absolute bottom-2 left-12 rounded-md bg-zinc-950/85 px-2 py-0.5 text-[10px] text-zinc-400 ring-1 ring-white/10">
            拖拽平移 · 滚轮缩放 · 点击房间选中
          </div>
        </div>

        {/* Compact Right Tool & Detail Panel */}
        <div className="flex min-h-0 flex-col gap-2.5 overflow-y-auto pr-0.5">
          {/* Selected Room Detail */}
          <div
            className="rounded-lg bg-zinc-950/[0.02] p-3.5 text-xs ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10"
            data-empire-room-detail={selectedRoom || ''}
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-sm font-semibold text-zinc-950 dark:text-white">
                  {selectedRoom || '未选中房间'}
                </span>
                {selectedRoomObj && (
                  <Badge color={selectedRoomObj.role === 'owned' ? 'emerald' : selectedRoomObj.role === 'hostile' ? 'rose' : 'zinc'}>
                    {(ROLE_META[selectedRoomObj.role] || ROLE_META.neutral).label}
                  </Badge>
                )}
              </div>
              {selectedRoom && (
                <button
                  type="button"
                  onClick={() => ensureRoomDetail(selectedRoom, true)}
                  className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                >
                  {detailLoading ? '读取中…' : '重刷详情'}
                </button>
              )}
            </div>

            {selectedRoomObj ? (
              <div className="space-y-3">
                <div className="flex gap-3">
                  <canvas
                    ref={previewCanvasRef}
                    width={150}
                    height={150}
                    className="size-[92px] shrink-0 rounded-lg bg-[#090d14] ring-1 ring-zinc-950/10 dark:ring-white/10"
                  />
                  <div className="min-w-0 flex-1 space-y-1 text-[11px]">
                    <div className="flex justify-between gap-1">
                      <span className="text-zinc-500 dark:text-zinc-400">房主</span>
                      <span className="truncate font-mono text-zinc-950 dark:text-white">{selectedRoomObj.owner || selectedRoomObj.reservedBy || '无主'}</span>
                    </div>
                    <div className="flex justify-between gap-1">
                      <span className="text-zinc-500 dark:text-zinc-400">RCL / 类型</span>
                      <span className="font-mono text-zinc-950 tabular-nums dark:text-white">
                        {selectedRoomObj.rcl > 0 ? `RCL ${selectedRoomObj.rcl}` : (KIND_LABELS[selectedRoomObj.kind] || selectedRoomObj.kind)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-1">
                      <span className="text-zinc-500 dark:text-zinc-400">矿物 / 状态</span>
                      <span className="font-mono text-zinc-950 dark:text-white">
                        {selectedRoomObj.mineral ? `${selectedRoomObj.mineral.type}` : '—'} · {STATUS_LABELS[selectedRoomObj.mapStatus] || selectedRoomObj.mapStatus}
                      </span>
                    </div>
                    {selectedRoomObj.expansionScore > 0 && (
                      <div className="flex justify-between gap-1">
                        <span className="text-zinc-500 dark:text-zinc-400">扩房评分</span>
                        <span className="font-mono font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                          {selectedRoomObj.expansionScore.toFixed(2)}
                        </span>
                      </div>
                    )}
                    {selectedRoomObj.remoteNetValue != null && (
                      <div className="flex justify-between gap-1">
                        <span className="text-zinc-500 dark:text-zinc-400">外矿净收益</span>
                        <span className="font-mono text-sky-600 tabular-nums dark:text-sky-400">
                          {selectedRoomObj.remoteNetValue.toFixed(2)}/t
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {detailError && (
                  <div className="rounded bg-rose-500/10 px-2 py-1 text-[11px] text-rose-600 dark:text-rose-300">
                    详情加载异常：{detailError}
                  </div>
                )}

                {selectedDetail?.stats && (
                  <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-zinc-950/[0.03] p-2 font-mono text-[10px] text-zinc-700 tabular-nums ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:text-zinc-300 dark:ring-white/10">
                    <div>母巢 {selectedDetail.stats.spawns ?? 0}</div>
                    <div>塔 {selectedDetail.stats.towers ?? 0}</div>
                    <div>能量源 {selectedDetail.stats.sources ?? 0}</div>
                    <div>城墙 {selectedDetail.stats.ramparts ?? 0}</div>
                    <div>建筑墙 {selectedDetail.stats.walls ?? 0}</div>
                    <div>仓库 {selectedDetail.stats.hasStorage ? '有' : '无'}</div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {onOpenPlanSim && (
                    <Button
                      type="button"
                      className="flex-1"
                      data-empire-sim-room={selectedRoomObj.roomName}
                      onClick={() => onOpenPlanSim(selectedRoomObj.roomName, activeShard)}
                    >
                      <MapIcon data-slot="icon" />
                      <span>在规划器中模拟此房</span>
                    </Button>
                  )}
                  {selectedRoomObj.role === 'owned' && onOpenRoom && (
                    <Button
                      type="button"
                      outline
                      data-empire-drawer-room={selectedRoomObj.roomName}
                      onClick={() => onOpenRoom(selectedRoomObj.roomName, activeShard)}
                    >
                      <ArrowTopRightOnSquareIcon data-slot="icon" />
                      <span>详情抽屉</span>
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-4 text-center text-zinc-500 dark:text-zinc-400">
                点击左侧大地图任意房间查看详情
              </div>
            )}
          </div>

          {/* Layer Toggles & Legend */}
          <div className="rounded-lg bg-zinc-950/[0.02] p-3.5 text-xs ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
            <div className="mb-2.5 flex items-center gap-1.5 font-semibold text-zinc-950 dark:text-white">
              <Square3Stack3DIcon className="size-4 text-zinc-500 dark:text-zinc-400" />
              <span>图层开关与图例</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {LAYER_CONFIG.map(layer => (
                <div
                  key={layer.id}
                  className="flex items-center gap-2 rounded-md bg-zinc-950/[0.02] px-2 py-1.5 text-[11px] ring-1 ring-inset ring-zinc-950/5 dark:bg-white/[0.02] dark:ring-white/10"
                >
                  <Checkbox
                    color="sky"
                    data-empire-layer={layer.id}
                    checked={Boolean(layers[layer.id])}
                    onChange={checked => setLayers(prev => ({...prev, [layer.id]: checked}))}
                  />
                  <span className="size-2 shrink-0 rounded-xs" style={{backgroundColor: layer.color}} />
                  <span className="truncate text-zinc-700 dark:text-zinc-300">{layer.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Jump Lists */}
          <div className="rounded-lg bg-zinc-950/[0.02] p-3.5 text-xs ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
            <div className="mb-2.5 flex items-center justify-between gap-1">
              <div className="inline-flex rounded-lg bg-zinc-950/5 p-0.5 text-[11px] ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10">
                {[
                  ['owned', `主房(${ownedRooms.length})`],
                  ['alerts', `战情(${alertRooms.length})`],
                  ['expand', `扩房(${expandCandidates.length})`],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setQuickTab(id)}
                    className={cn(
                      'rounded-md px-2 py-0.5 font-medium transition-colors',
                      quickTab === id
                        ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                        : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
              {quickTab === 'owned' && (
                ownedRooms.length ? ownedRooms.map(r => (
                  <button
                    key={r.roomName}
                    type="button"
                    onClick={() => focusRoom(r.roomName)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left ring-1 ring-inset transition-colors',
                      selectedRoom === r.roomName
                        ? 'bg-emerald-500/10 ring-emerald-500/40'
                        : 'bg-zinc-950/[0.02] ring-zinc-950/5 hover:bg-zinc-950/[0.04] dark:bg-white/[0.02] dark:ring-white/10 dark:hover:bg-white/[0.05]',
                    )}
                  >
                    <span className="font-mono font-semibold text-zinc-950 dark:text-white">{r.roomName}</span>
                    <span className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                      RCL{r.rcl}{r.mineral ? ` · ${r.mineral.type}` : ''}
                    </span>
                  </button>
                )) : <div className="py-3 text-center text-zinc-500 dark:text-zinc-400">暂无己方主房</div>
              )}

              {quickTab === 'alerts' && (
                alertRooms.length ? alertRooms.map(r => (
                  <button
                    key={r.roomName}
                    type="button"
                    onClick={() => focusRoom(r.roomName)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left ring-1 ring-inset transition-colors',
                      selectedRoom === r.roomName
                        ? 'bg-rose-500/10 ring-rose-500/40'
                        : 'bg-zinc-950/[0.02] ring-zinc-950/5 hover:bg-zinc-950/[0.04] dark:bg-white/[0.02] dark:ring-white/10 dark:hover:bg-white/[0.05]',
                    )}
                  >
                    <span className="font-mono font-semibold text-rose-600 dark:text-rose-300">{r.roomName}</span>
                    <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {r.hasInvaderCore ? '入侵核心' : r.enemySquads?.length ? `${r.enemySquads.length} 敌队` : '受袭'}
                    </span>
                  </button>
                )) : <div className="py-3 text-center text-zinc-500 dark:text-zinc-400">当前无战情告警</div>
              )}

              {quickTab === 'expand' && (
                expandCandidates.length ? expandCandidates.map(item => (
                  <button
                    key={item.roomName}
                    type="button"
                    onClick={() => focusRoom(item.roomName)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left ring-1 ring-inset transition-colors',
                      selectedRoom === item.roomName
                        ? 'bg-emerald-500/10 ring-emerald-500/40'
                        : 'bg-zinc-950/[0.02] ring-zinc-950/5 hover:bg-zinc-950/[0.04] dark:bg-white/[0.02] dark:ring-white/10 dark:hover:bg-white/[0.05]',
                    )}
                  >
                    <span className="font-mono font-semibold text-zinc-950 dark:text-white">{item.roomName}</span>
                    <span className="font-mono text-[11px] text-emerald-600 tabular-nums dark:text-emerald-400">
                      {item.score.toFixed(2)}{item.mineral ? ` · ${item.mineral}` : ''}
                    </span>
                  </button>
                )) : <div className="py-3 text-center text-zinc-500 dark:text-zinc-400">暂无扩房候选</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
