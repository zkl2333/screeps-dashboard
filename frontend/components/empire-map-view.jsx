import {lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  ExternalLink,
  Eye,
  EyeOff,
  Layers,
  Map as MapIcon,
  Maximize2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {Alert, AlertDescription} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Checkbox} from '@/components/ui/checkbox';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
} from '@/components/ui/select';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {EmpireMapHoverCard} from '@/components/empire-map-hover-card';
import {LiveRoomInspector} from '@/components/live-room-inspector';
import {useLiveRoomStream} from '@/hooks/use-live-room-stream';
import {api} from '../lib/api.js';
import {
  classifyRoomKindByName,
  computeBadgeFallbackColor,
  computeEffectiveEmpireLayers,
  computeFitRoomInViewportCamera,
  computeOfficialBadgeRadius,
  computeParallelLinkOffsets,
  computeRoomBounds,
  computeRoomScreenRect,
  DEFAULT_EMPIRE_LAYERS,
  DEFAULT_OFFICIAL_DISPLAY_MODE,
  EMPIRE_MAX_CELL_PX,
  EMPIRE_MIN_CELL_PX,
  enumerateVisibleWorldRooms,
  formatHoverRoomTooltipData,
  formatRoomName,
  formatRoomStoreEnergy,
  formatWorldX,
  formatWorldY,
  getDefaultWorldBounds,
  KIND_LABELS,
  LIVE_MAP_MIN_CELL_PX,
  mergeEmpireShards,
  MINERAL_BADGE_META,
  OFFICIAL_DISPLAY_MODE_MAP,
  OFFICIAL_DISPLAY_MODES,
  resolveInitialEmpireShard,
  resolveSeamlessZoomFocus,
  ROLE_META,
  shouldDrawPanelRoomLabels,
  shouldSkipEmpireRoom,
  STATUS_LABELS,
} from '../lib/empire-map-helpers.js';
import {resolveServerKind} from '../lib/leaderboard-helpers.js';
import {computeNeighborRoomName, parseRoomNameCoords, screenToRoomTile} from '../lib/live-room-helpers.js';
import {drawMapVisualLayer, parseMapVisualLines} from '../lib/map-visual-renderer.js';
import {prewarmOfficialRenderer} from '../lib/official-renderer-loader.js';
import {decodeTerrainMask, isValidTerrainString, seedRoomTerrainCache} from '../lib/terrain-cache.js';
import {cn} from '../lib/utils.js';

const LiveRoomStageLayer = lazy(() => import('@/components/live-room-stage-layer'));

const RULER_LEFT = 42;
const RULER_TOP = 26;
const TERRAIN_MAX_CONCURRENCY = 6;
const VIEWPORT_STATS_DEBOUNCE_MS = 150;
const LIVE_MAP_MAX_ROOMS = 48;
const DEFAULT_CELL_PX = 42;
const MIN_CELL_PX = EMPIRE_MIN_CELL_PX;
const MAX_CELL_PX = EMPIRE_MAX_CELL_PX;

const BASE_LAYER_CONFIG = [
  {id: 'terrain', label: '地形瓦片', color: '#475569'},
  {id: 'liveUnits', label: '原生实时单位', color: '#22d3ee'},
];

const PANEL_LAYER_CONFIG = [
  {id: 'owned', label: '我方主房', color: '#34d399'},
  {id: 'remotes', label: '外矿', color: '#38bdf8'},
  {id: 'combat', label: '战况与驻防', color: '#fb7185'},
  {id: 'hostileNeutral', label: '敌方与中立', color: '#f472b6'},
  {id: 'expand', label: '扩张评分', color: '#4ade80'},
  {id: 'resources', label: '公路资源', color: '#fb923c'},
  {id: 'orders', label: '调拨与订单', color: '#a855f7'},
  {id: 'roomLabels', label: '房间文字标签', color: '#e2e8f0'},
];

const LINK_LEGEND_ITEMS = [
  {kind: 'remote-active', label: '活跃外矿', color: '#38bdf8', dashed: false},
  {kind: 'remote-draining', label: '排空外矿', color: '#facc15', dashed: true},
  {kind: 'remote-retired', label: '退役外矿', color: '#d97706', dashed: false},
  {kind: 'remote-attacked', label: '受袭外矿', color: '#f43f5e', dashed: false},
  {kind: 'garrison', label: '驻防援助', color: '#fbbf24', dashed: false},
  {kind: 'combat-mission', label: '进攻/战区', color: '#f87171', dashed: false},
  {kind: 'expand-primary', label: '主扩房', color: '#4ade80', dashed: false},
  {kind: 'expand-support', label: '援建扩张', color: '#4ade80', dashed: true},
  {kind: 'shipment', label: '资源调拨', color: '#2dd4bf', dashed: true},
  {kind: 'orders', label: '任务订单', color: '#38bdf8', dashed: true},
  {kind: 'portal', label: '传送门', color: '#a855f7', dashed: true},
];

const LIVE_CONNECTION_BADGE = {
  idle: {label: '待命', variant: 'outline'},
  connecting: {label: '连接中', variant: 'outline'},
  active: {label: '实时同步', variant: 'success'},
  reconnecting: {label: '重连中', variant: 'warning'},
  paused: {label: '已暂停', variant: 'secondary'},
  limit: {label: '并发上限 429', variant: 'destructive'},
};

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

function drawLiveRoomMap2Overlay(ctx, liveMap, selfUserId, rx, ry, rw, rh) {
  if (!liveMap) return;
  const scaleX = rw / 50;
  const scaleY = rh / 50;
  const tileW = Math.max(1, scaleX);
  const tileH = Math.max(1, scaleY);

  const drawPixels = (points, fillStyle, minSize = 1, sizeFactor = 1) => {
    if (!Array.isArray(points) || points.length === 0) return;
    ctx.fillStyle = fillStyle;
    const pw = Math.max(minSize, scaleX * sizeFactor);
    const ph = Math.max(minSize, scaleY * sizeFactor);
    const offsetX = (scaleX - pw) / 2;
    const offsetY = (scaleY - ph) / 2;
    for (const pt of points) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      ctx.fillRect(rx + pt[0] * scaleX + offsetX, ry + pt[1] * scaleY + offsetY, pw, ph);
    }
  };

  drawPixels(liveMap.r, 'rgba(118, 120, 124, 0.65)', 1, 0.92);
  drawPixels(liveMap.w, '#050505', 1, 1);
  drawPixels(liveMap.s, '#ffeb3b', 1.4, 1.18);
  drawPixels(liveMap.m, '#d4d4d8', 1.25, 1.05);
  drawPixels(liveMap.k, '#991b1b', 1.25, 1.1);
  drawPixels(liveMap.p, '#38bdf8', 1.4, 1.15);
  drawPixels(liveMap.pb, '#f97316', 1.35, 1.1);

  if (Array.isArray(liveMap.c) && liveMap.c.length > 0) {
    const cw = Math.max(1.5, scaleX * 1.15);
    const ch = Math.max(1.5, scaleY * 1.15);
    const offX = (scaleX - cw) / 2;
    const offY = (scaleY - ch) / 2;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = Math.max(1, Math.min(1.6, scaleX * 0.45));
    for (const pt of liveMap.c) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      ctx.strokeRect(rx + pt[0] * scaleX + offX, ry + pt[1] * scaleY + offY, cw, ch);
    }
  }

  const users = liveMap.users;
  if (users && typeof users === 'object') {
    for (const [uid, points] of Object.entries(users)) {
      if (!Array.isArray(points) || points.length === 0) continue;
      const isSelf = Boolean(selfUserId && uid === selfUserId);
      const isNpc = uid === '2' || uid === '3';
      const fill = isSelf ? '#22ff44' : isNpc ? '#f59e0b' : '#ff3b3b';
      drawPixels(points, fill, 1.25, 1.02);
    }
  }
}

function drawCircularPlayerBadge(ctx, cx, cy, radius, username, badgeEntry, {alpha = 1, haloColor = null} = {}) {
  if (!Number.isFinite(radius) || radius <= 0.5) return;
  ctx.save();
  ctx.globalAlpha = alpha;

  const ringWidth = Math.max(1.4, Math.min(3, radius * 0.16));
  ctx.beginPath();
  ctx.arc(cx, cy, radius + ringWidth * 0.5, 0, Math.PI * 2);
  ctx.fillStyle = haloColor || 'rgba(0, 0, 0, 0.88)';
  ctx.fill();

  if (badgeEntry?.status === 'ready' && badgeEntry.img) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#09090b';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.drawImage(badgeEntry.img, cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = computeBadgeFallbackColor(username);
    ctx.fill();
    if (radius >= 6 && username) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.max(8, Math.round(radius * 0.95))}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(username).slice(0, 1).toUpperCase(), cx, cy + 0.5);
    }
  }

  if (haloColor) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius + ringWidth * 0.35, 0, Math.PI * 2);
    ctx.strokeStyle = haloColor;
    ctx.lineWidth = Math.max(1.4, ringWidth * 0.85);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOfficialDisplayLayer(ctx, {
  roomName,
  rx,
  ry,
  rw,
  rh,
  cell,
  vpStat,
  snapRoom,
  displayMode,
  statsMax,
  usersMap,
  getBadge,
}) {
  if (displayMode === 'none') return;
  const status = vpStat?.status || snapRoom?.mapStatus || 'normal';
  if (status === 'closed' || status === 'out of borders') return;

  const cx = rx + rw / 2;
  const cy = ry + rh / 2;
  const modeMeta = OFFICIAL_DISPLAY_MODE_MAP[displayMode];

  const ownerUid = vpStat?.own?.user || null;
  const ownerUserRecord = ownerUid ? usersMap?.get?.(ownerUid) : null;
  const ownerUsername = vpStat?.own?.username || ownerUserRecord?.username || (!vpStat?.own ? (snapRoom?.owner || snapRoom?.reservedBy || null) : null);
  const ownerLevel = vpStat?.own
    ? Number(vpStat.own.level) || 0
    : (snapRoom?.rcl > 0 ? snapRoom.rcl : 0);
  const isReserved = Boolean((vpStat?.own && ownerLevel === 0) || (!vpStat?.own && snapRoom?.reservedBy));
  const isClaimed = Boolean((vpStat?.own && ownerLevel > 0) || (!vpStat?.own && snapRoom?.owner && ownerLevel > 0));

  if (displayMode === 'owner0') {
    if (isClaimed && ownerUsername) {
      const radius = computeOfficialBadgeRadius({cellPx: cell, level: ownerLevel, isReserved: false});
      drawCircularPlayerBadge(ctx, cx, cy, radius, ownerUsername, getBadge(ownerUsername), {alpha: 1});
    } else if (isReserved && ownerUsername) {
      const radius = computeOfficialBadgeRadius({cellPx: cell, level: 0, isReserved: true});
      drawCircularPlayerBadge(ctx, cx, cy, radius, ownerUsername, getBadge(ownerUsername), {alpha: 0.86});
    }
    return;
  }

  if (displayMode === 'claim0') {
    const kind = classifyRoomKindByName(roomName);
    const claimable = vpStat?.stat?.claimable ?? (!isClaimed && !isReserved && kind === 'normal');
    if (claimable) {
      ctx.fillStyle = 'rgba(34, 197, 94, 0.22)';
      ctx.fillRect(rx, ry, rw, rh);
      if (cell >= 24) {
        const r = Math.max(3.5, Math.min(9, cell * 0.14));
        ctx.save();
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.88)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(74, 222, 128, 0.35)';
        ctx.fill();
        ctx.restore();
      }
    } else if (isClaimed || isReserved) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
      ctx.fillRect(rx, ry, rw, rh);
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(rx, ry, rw, rh);
    }
    return;
  }

  if (displayMode === 'minerals0') {
    const mineralType = vpStat?.mineral?.type || snapRoom?.mineral?.type || null;
    if (!mineralType) return;
    const meta = MINERAL_BADGE_META[mineralType] || {type: mineralType, color: '#e2e8f0', bg: 'rgba(15,23,42,0.9)', border: '#94a3b8'};
    const radius = Math.max(4.5, Math.min(15, cell * 0.21));
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = meta.bg;
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, radius * 0.18);
    ctx.strokeStyle = meta.border;
    ctx.stroke();
    if (cell >= 16) {
      ctx.fillStyle = meta.color;
      ctx.font = `700 ${Math.max(8, Math.round(radius * 1.15))}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.type, cx, cy + 0.5);
    }
    ctx.restore();
    return;
  }

  if (displayMode === 'power0') {
    if (!vpStat?.isPowerEnabled) return;
    const radius = Math.max(5, Math.min(16, cell * 0.22));
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, radius * 0.2);
    ctx.strokeStyle = '#ef4444';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = '#fca5a5';
    ctx.fill();
    ctx.restore();
    return;
  }

  if (modeMeta?.kind === 'stat') {
    const val = vpStat?.statValue;
    if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return;
    const denom = statsMax > 0 ? statsMax : val;
    const ratio = Math.min(1, Math.max(0.18, Math.sqrt(val / Math.max(1, denom))));
    const radius = Math.max(4, Math.min(cell * 0.28, cell * (0.11 + 0.16 * ratio)));
    const accent = modeMeta.color || '#facc15';

    const topStatUser = Array.isArray(vpStat.statUsers) && vpStat.statUsers.length > 0
      ? vpStat.statUsers.slice().sort((a, b) => (b.value || 0) - (a.value || 0))[0]
      : null;
    const statUsername = topStatUser?.username || (topStatUser?.user ? usersMap?.get?.(topStatUser.user)?.username : null) || ownerUsername;

    if (statUsername) {
      drawCircularPlayerBadge(ctx, cx, cy - (cell >= 34 ? 3 : 0), radius, statUsername, getBadge(statUsername), {
        alpha: 0.96,
        haloColor: accent,
      });
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy - (cell >= 34 ? 3 : 0), radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = accent;
      ctx.stroke();
      ctx.restore();
    }

    if (cell >= 30) {
      const label = formatRoomStoreEnergy(val);
      ctx.save();
      ctx.font = `700 ${Math.max(8, Math.min(11, Math.round(cell * 0.19)))}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labelY = Math.min(ry + rh - 6, cy + radius + 6);
      drawOutlinedText(ctx, label, cx, labelY, accent, rw - 4);
      ctx.restore();
    }
  }
}

function formatCanvasFooterText({focusRoom, hoveredTile, hoveredRoom, roomObj}) {
  if (focusRoom) {
    if (hoveredTile) return `${focusRoom} (${hoveredTile.x}, ${hoveredTile.y})`;
    return '拖拽跨房 · 滚轮缩放 · 点击瓦片检视 · Esc 退回大地图';
  }
  if (hoveredRoom) {
    if (!roomObj) return hoveredRoom;
    const roleLabel = (ROLE_META[roomObj.role] || ROLE_META.neutral).label;
    const parts = [roomObj.roomName, roleLabel];
    if (roomObj.rcl > 0) parts.push(`RCL ${roomObj.rcl}`);
    if (roomObj.mineral?.type) parts.push(roomObj.mineral.type);
    if (roomObj.remoteNetValue != null) parts.push(`${roomObj.remoteNetValue >= 0 ? '+' : ''}${roomObj.remoteNetValue.toFixed(1)}/t`);
    if (roomObj.expansionScore > 0) parts.push(`扩 ${roomObj.expansionScore.toFixed(1)}`);
    if (roomObj.remoteUnderAttack) parts.push('敌情告警');
    return parts.join(' · ');
  }
  return '拖拽平移 · 滚轮放大无缝进入 1:1 房间 · 点击选中 · 双击聚焦';
}

export function EmpireMapView({
  initialShard = 'shard2',
  availableShards = [],
  serverConfig = null,
  configReady = true,
  paused = false,
  pendingLiveRoom = null,
  onClearPendingLiveRoom,
  onLiveRoomChange,
  onOpenPlanSim,
  onOpenRoom,
}) {
  const serverKind = useMemo(
    () => (serverConfig ? resolveServerKind(serverConfig) : null),
    [serverConfig],
  );
  const [activeShard, setActiveShard] = useState(() =>
    resolveInitialEmpireShard({
      selectedShard: pendingLiveRoom?.shard || initialShard,
      defaultShard: serverConfig?.defaultShard,
      availableShards,
      serverKind,
    }),
  );
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshNote, setRefreshNote] = useState('');
  const [error, setError] = useState(null);

  const [selectedRoom, setSelectedRoom] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [quickTab, setQuickTab] = useState('owned');

  const [roomDetailsMap, setRoomDetailsMap] = useState(() => new Map());
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  const [panelOverlaysEnabled, setPanelOverlaysEnabled] = useState(true);
  const [layers, setLayers] = useState(() => ({...DEFAULT_EMPIRE_LAYERS}));
  const [displayMode, setDisplayMode] = useState(DEFAULT_OFFICIAL_DISPLAY_MODE);
  const [hoverState, setHoverState] = useState(null);
  const [viewportStatsVersion, setViewportStatsVersion] = useState(0);

  const [cellPxDisplay, setCellPxDisplay] = useState(DEFAULT_CELL_PX);
  const [liveStreamStatus, setLiveStreamStatus] = useState({
    mode: 'idle',
    connected: false,
    roomCount: 0,
    wsAuthenticated: false,
  });
  const [mapVisualStatus, setMapVisualStatus] = useState({
    connected: false,
    count: 0,
    hasData: false,
  });

  // Same-canvas single-focus 1:1 room state
  const [liveFocusRoom, setLiveFocusRoom] = useState(null);
  const [liveStageMounted, setLiveStageMounted] = useState(false);
  const [livePaused, setLivePaused] = useState(false);
  const [showRoomVisual, setShowRoomVisual] = useState(true);
  const [selectedTile, setSelectedTile] = useState(null);
  const [liveRenderMode, setLiveRenderMode] = useState('loading');
  const [liveRenderError, setLiveRenderError] = useState(null);
  const [rightPanelMode, setRightPanelMode] = useState('inspector');

  const viewportRef = useRef(null);
  const canvasRef = useRef(null);
  const hoverStatusElRef = useRef(null);
  const stageControllerRef = useRef(null);
  const viewRef = useRef({offsetX: 300, offsetY: 200, cellPx: DEFAULT_CELL_PX});
  const dragRef = useRef({active: false, moved: false, startX: 0, startY: 0, originX: 0, originY: 0});

  const terrainTilesRef = useRef(new Map());
  const terrainQueueRef = useRef([]);
  const terrainQueuedRef = useRef(new Set());
  const terrainActiveRef = useRef(0);
  const offscreenTerrainRef = useRef(new Map());
  const activeShardRef = useRef(activeShard);
  activeShardRef.current = activeShard;
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const roomDetailsRef = useRef(roomDetailsMap);
  roomDetailsRef.current = roomDetailsMap;
  const layersRef = useRef(layers);
  layersRef.current = layers;
  const displayModeRef = useRef(displayMode);
  displayModeRef.current = displayMode;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const liveFocusRoomRef = useRef(liveFocusRoom);
  liveFocusRoomRef.current = liveFocusRoom;
  const liveRenderModeRef = useRef(liveRenderMode);
  liveRenderModeRef.current = liveRenderMode;
  const hoveredRoomRef = useRef(null);
  const hoveredTileRef = useRef(null);
  const pendingLiveRoomRef = useRef(pendingLiveRoom);
  pendingLiveRoomRef.current = pendingLiveRoom;
  const onLiveRoomChangeRef = useRef(onLiveRoomChange);
  onLiveRoomChangeRef.current = onLiveRoomChange;

  const liveMapDataRef = useRef(new Map());
  const mapVisualPrimitivesRef = useRef([]);
  const selfUserIdRef = useRef(null);
  const liveEventSourceRef = useRef(null);
  const mapVisualEventSourceRef = useRef(null);
  const liveSubKeyRef = useRef('');
  const liveDebounceTimerRef = useRef(null);
  const focusSwitchTimerRef = useRef(null);
  const savedPreLiveViewRef = useRef(null);
  const liveRafRef = useRef(0);
  const zoomDisplayRafRef = useRef(0);
  const prewarmTriggeredRef = useRef(false);
  const snapshotReqIdRef = useRef(0);
  const detailReqIdRef = useRef(0);
  const fittedShardRef = useRef(null);
  const lastSnapshotShardRef = useRef(null);

  const viewportStatsCacheRef = useRef(new Map());
  const viewportStatsMaxRef = useRef(new Map());
  const viewportUsersRef = useRef(new Map());
  const viewportStatsInflightRef = useRef(new Set());
  const viewportStatsDebounceRef = useRef(null);
  const badgeCacheRef = useRef(new Map());
  const visibleWindowRef = useRef(null);

  const drawRef = useRef(null);

  const updateFooterStatus = useCallback(() => {
    const el = hoverStatusElRef.current;
    if (!el) return;
    const focus = liveFocusRoomRef.current;
    const hRoom = hoveredRoomRef.current;
    el.textContent = formatCanvasFooterText({
      focusRoom: focus,
      hoveredTile: hoveredTileRef.current,
      hoveredRoom: hRoom,
      roomObj: hRoom ? snapshotRef.current?.rooms?.[hRoom] || null : null,
    });
  }, []);

  const {
    roomState: liveRoomState,
    terrain: liveRoomTerrain,
    selfUserId: liveSelfUserId,
    connStatus: liveConnStatus,
    streamError: liveStreamError,
  } = useLiveRoomStream({
    shard: activeShard,
    roomName: liveFocusRoom,
    paused: paused || livePaused,
  });

  // Idle prewarm for @screeps/renderer chunks, metadata & texture cache once map snapshot is ready
  useEffect(() => {
    if (!snapshot || prewarmTriggeredRef.current) return undefined;
    prewarmTriggeredRef.current = true;
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(() => {
        void prewarmOfficialRenderer();
      }, {timeout: 1500});
      return () => window.cancelIdleCallback?.(idleId);
    }
    const timer = setTimeout(() => {
      void prewarmOfficialRenderer();
    }, 1200);
    return () => clearTimeout(timer);
  }, [snapshot]);

  const syncDatasetCamera = useCallback((view = viewRef.current, focusRoom = liveFocusRoomRef.current) => {
    const vp = viewportRef.current;
    if (!vp) return;
    vp.dataset.liveFocusRoom = focusRoom || '';
    if (focusRoom) {
      const rect = computeRoomScreenRect({roomName: focusRoom, pan: view, cellPx: view.cellPx});
      if (rect) {
        vp.dataset.cameraOffsetX = String(rect.x);
        vp.dataset.cameraOffsetY = String(rect.y);
        vp.dataset.cameraTilePx = String(rect.tilePx);
        return;
      }
    }
    vp.dataset.cameraOffsetX = String(view.offsetX);
    vp.dataset.cameraOffsetY = String(view.offsetY);
    vp.dataset.cameraTilePx = String(view.cellPx / 50);
  }, []);

  const applyFocusRoomTransition = useCallback((nextRoom, {debounceSwitch = false} = {}) => {
    if (focusSwitchTimerRef.current) {
      clearTimeout(focusSwitchTimerRef.current);
      focusSwitchTimerRef.current = null;
    }

    const prev = liveFocusRoomRef.current;
    if (nextRoom === prev) return;

    const commit = targetRoom => {
      if (targetRoom === liveFocusRoomRef.current) return;
      liveFocusRoomRef.current = targetRoom;
      hoveredTileRef.current = null;
      stageControllerRef.current?.setHoveredTile(null);
      setLiveFocusRoom(targetRoom);
      setSelectedTile(null);
      if (targetRoom) {
        setLiveStageMounted(true);
        setSelectedRoom(targetRoom);
        setRightPanelMode('inspector');
      } else {
        setLiveRenderError(null);
      }
      syncDatasetCamera(viewRef.current, targetRoom);
      onLiveRoomChangeRef.current?.(targetRoom, activeShardRef.current);
      updateFooterStatus();
      drawRef.current?.();
    };

    if (!prev || !nextRoom || !debounceSwitch) {
      commit(nextRoom);
      return;
    }

    focusSwitchTimerRef.current = setTimeout(() => {
      focusSwitchTimerRef.current = null;
      const vp = viewportRef.current;
      if (!vp) return;
      const latest = resolveSeamlessZoomFocus({
        currentFocusRoom: liveFocusRoomRef.current,
        pan: viewRef.current,
        cellPx: viewRef.current.cellPx,
        canvasWidth: vp.clientWidth,
        canvasHeight: vp.clientHeight,
        rulerLeft: RULER_LEFT,
        rulerTop: RULER_TOP,
      });
      commit(latest);
    }, 120);
  }, [syncDatasetCamera]);

  const evaluateSeamlessFocus = useCallback((nextView, {debounceSwitch = true} = {}) => {
    const vp = viewportRef.current;
    if (!vp || vp.clientWidth <= RULER_LEFT || vp.clientHeight <= RULER_TOP) return;
    const nextFocus = resolveSeamlessZoomFocus({
      currentFocusRoom: liveFocusRoomRef.current,
      pan: nextView,
      cellPx: nextView.cellPx,
      canvasWidth: vp.clientWidth,
      canvasHeight: vp.clientHeight,
      rulerLeft: RULER_LEFT,
      rulerTop: RULER_TOP,
    });
    applyFocusRoomTransition(nextFocus, {debounceSwitch});
  }, [applyFocusRoomTransition]);

  const shardOptions = useMemo(
    () => mergeEmpireShards(snapshot?.meta?.availableShards, availableShards, {serverKind}),
    [snapshot?.meta?.availableShards, availableShards, serverKind],
  );

  useEffect(() => {
    if (!configReady) return;
    const preferred = resolveInitialEmpireShard({
      selectedShard: activeShard,
      defaultShard: serverConfig?.defaultShard || initialShard,
      availableShards: shardOptions,
      serverKind,
    });
    if (!shardOptions.includes(activeShard) || (serverKind === 'season' && activeShard !== 'shardSeason')) {
      setActiveShard(preferred);
    }
  }, [configReady, serverKind, serverConfig?.defaultShard, initialShard, shardOptions, activeShard]);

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

  const scheduleLiveCanvasDraw = useCallback(() => {
    if (liveRafRef.current) return;
    liveRafRef.current = requestAnimationFrame(() => {
      liveRafRef.current = 0;
      drawRef.current?.();
    });
  }, []);

  const getOrLoadBadge = useCallback((username) => {
    if (!username || typeof Image === 'undefined') return null;
    const hit = badgeCacheRef.current.get(username);
    if (hit) return hit;

    const entry = {status: 'loading', img: null};
    badgeCacheRef.current.set(username, entry);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      badgeCacheRef.current.set(username, {status: 'ready', img});
      scheduleLiveCanvasDraw();
    };
    img.onerror = () => {
      badgeCacheRef.current.set(username, {status: 'error', img: null});
    };
    img.src = `/api/live/badge?username=${encodeURIComponent(username)}`;
    return entry;
  }, [scheduleLiveCanvasDraw]);

  const syncViewportStats = useCallback(({immediate = false} = {}) => {
    if (viewportStatsDebounceRef.current) {
      clearTimeout(viewportStatsDebounceRef.current);
      viewportStatsDebounceRef.current = null;
    }

    const shard = activeShardRef.current;
    const vp = viewportRef.current;
    if (pausedRef.current || !shard || !vp || vp.clientWidth <= RULER_LEFT || vp.clientHeight <= RULER_TOP) {
      return;
    }

    const mode = displayModeRef.current;
    const statName = mode === 'none' ? 'owner0' : mode;

    const run = async () => {
      viewportStatsDebounceRef.current = null;
      if (pausedRef.current || activeShardRef.current !== shard) return;
      const curVp = viewportRef.current;
      if (!curVp || curVp.clientWidth <= RULER_LEFT || curVp.clientHeight <= RULER_TOP) return;

      const view = viewRef.current;
      const worldBounds = getDefaultWorldBounds(shard, snapshotRef.current?.meta?.bounds);
      const visibleList = enumerateVisibleWorldRooms({
        pan: view,
        cellPx: view.cellPx,
        canvasWidth: curVp.clientWidth,
        canvasHeight: curVp.clientHeight,
        rulerLeft: RULER_LEFT,
        rulerTop: RULER_TOP,
        worldBounds,
        maxRooms: view.cellPx < 16 ? 120 : 200,
      });
      if (visibleList.length === 0) return;

      const bucketKey = `${shard}:${statName}`;
      let bucket = viewportStatsCacheRef.current.get(bucketKey);
      if (!bucket) {
        bucket = new Map();
        viewportStatsCacheRef.current.set(bucketKey, bucket);
      }

      const missingRooms = [];
      for (const item of visibleList) {
        if (bucket.has(item.roomName)) continue;
        const inflightKey = `${bucketKey}:${item.roomName}`;
        if (viewportStatsInflightRef.current.has(inflightKey)) continue;
        missingRooms.push(item.roomName);
      }
      if (missingRooms.length === 0) return;

      const batch = missingRooms.slice(0, 200);
      for (const r of batch) {
        viewportStatsInflightRef.current.add(`${bucketKey}:${r}`);
      }

      try {
        const res = await api('/api/empire-map/viewport-stats', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({shard, rooms: batch, statName}),
        });
        if (!res?.ok) return;

        let usersMap = viewportUsersRef.current.get(shard);
        if (!usersMap) {
          usersMap = new Map();
          viewportUsersRef.current.set(shard, usersMap);
        }
        if (res.users && typeof res.users === 'object') {
          for (const [uid, info] of Object.entries(res.users)) {
            if (!info || typeof info !== 'object') continue;
            usersMap.set(uid, info);
          }
        }

        if (typeof res.statsMax === 'number' && Number.isFinite(res.statsMax) && res.statsMax > 0) {
          const prevMax = viewportStatsMaxRef.current.get(bucketKey) || 0;
          viewportStatsMaxRef.current.set(bucketKey, Math.max(prevMax, res.statsMax));
        }

        const ownerKey = `${shard}:owner0`;
        let ownerBucket = viewportStatsCacheRef.current.get(ownerKey);
        if (!ownerBucket) {
          ownerBucket = new Map();
          viewportStatsCacheRef.current.set(ownerKey, ownerBucket);
        }

        if (res.rooms && typeof res.rooms === 'object') {
          for (const [roomName, entry] of Object.entries(res.rooms)) {
            bucket.set(roomName, entry);
            if (statName !== 'owner0' && !ownerBucket.has(roomName)) {
              ownerBucket.set(roomName, entry);
            }
          }
        }

        setViewportStatsVersion(v => v + 1);
        scheduleLiveCanvasDraw();
      } catch {
        // 静默忽略单次视口统计拉取异常，避免干扰平移缩放。
      } finally {
        for (const r of batch) {
          viewportStatsInflightRef.current.delete(`${bucketKey}:${r}`);
        }
      }
    };

    if (immediate) {
      void run();
    } else {
      viewportStatsDebounceRef.current = setTimeout(() => {
        void run();
      }, VIEWPORT_STATS_DEBOUNCE_MS);
    }
  }, [scheduleLiveCanvasDraw]);

  const closeLiveStream = useCallback((nextMode = 'idle') => {
    if (liveDebounceTimerRef.current) {
      clearTimeout(liveDebounceTimerRef.current);
      liveDebounceTimerRef.current = null;
    }
    if (liveEventSourceRef.current) {
      liveEventSourceRef.current.close();
      liveEventSourceRef.current = null;
    }
    liveSubKeyRef.current = '';
    setLiveStreamStatus(prev => (
      prev.mode === nextMode && !prev.connected && prev.roomCount === 0
        ? prev
        : {mode: nextMode, connected: false, roomCount: 0, wsAuthenticated: false}
    ));
  }, []);

  const syncLiveSubscription = useCallback(() => {
    if (liveDebounceTimerRef.current) {
      clearTimeout(liveDebounceTimerRef.current);
      liveDebounceTimerRef.current = null;
    }

    if (pausedRef.current || !layersRef.current.liveUnits) {
      closeLiveStream('paused');
      return;
    }

    const view = viewRef.current;
    if (view.cellPx < LIVE_MAP_MIN_CELL_PX) {
      closeLiveStream('zoom_out');
      return;
    }

    const shard = activeShardRef.current;
    const snap = snapshotRef.current;
    const vp = viewportRef.current;
    if (!shard || !vp || vp.clientWidth <= RULER_LEFT || vp.clientHeight <= RULER_TOP) {
      closeLiveStream('idle');
      return;
    }

    const worldBounds = getDefaultWorldBounds(shard, snap?.meta?.bounds);
    const ownerBucket = viewportStatsCacheRef.current.get(`${shard}:owner0`);
    const excludedRooms = new Set();
    if (ownerBucket) {
      for (const [rName, statEntry] of ownerBucket.entries()) {
        if (statEntry?.status === 'closed' || statEntry?.status === 'out of borders') {
          excludedRooms.add(rName);
        }
      }
    }

    const rooms = enumerateVisibleWorldRooms({
      pan: view,
      cellPx: view.cellPx,
      canvasWidth: vp.clientWidth,
      canvasHeight: vp.clientHeight,
      rulerLeft: RULER_LEFT,
      rulerTop: RULER_TOP,
      worldBounds,
      excludedRooms,
      maxRooms: LIVE_MAP_MAX_ROOMS,
    }).map(item => item.roomName);
    if (rooms.length === 0) {
      closeLiveStream('idle');
      return;
    }

    const nextKey = `${shard}|${[...rooms].sort().join(',')}`;
    if (nextKey === liveSubKeyRef.current && liveEventSourceRef.current) {
      return;
    }

    liveDebounceTimerRef.current = setTimeout(() => {
      liveDebounceTimerRef.current = null;
      if (!layersRef.current.liveUnits || viewRef.current.cellPx < LIVE_MAP_MIN_CELL_PX) return;
      if (activeShardRef.current !== shard) return;
      if (typeof EventSource === 'undefined') return;

      if (liveEventSourceRef.current) {
        liveEventSourceRef.current.close();
        liveEventSourceRef.current = null;
      }

      liveSubKeyRef.current = nextKey;
      setLiveStreamStatus({
        mode: 'connecting',
        connected: false,
        roomCount: rooms.length,
        wsAuthenticated: false,
      });

      const streamUrl = `/api/live/map-stream?shard=${encodeURIComponent(shard)}&rooms=${encodeURIComponent(rooms.join(','))}`;
      const es = new EventSource(streamUrl);
      liveEventSourceRef.current = es;

      const handleConnected = evt => {
        if (liveEventSourceRef.current !== es) return;
        try {
          const payload = JSON.parse(evt.data);
          if (payload?.selfUserId) selfUserIdRef.current = payload.selfUserId;
          setLiveStreamStatus({
            mode: 'active',
            connected: true,
            roomCount: Array.isArray(payload?.rooms) ? payload.rooms.length : rooms.length,
            wsAuthenticated: Boolean(payload?.ws?.authenticated),
          });
        } catch {
          // ignore invalid payload
        }
      };

      const handleMapPayload = evt => {
        if (liveEventSourceRef.current !== es) return;
        try {
          const payload = JSON.parse(evt.data);
          if (!payload?.room || !payload?.map) return;
          if (payload.selfUserId) selfUserIdRef.current = payload.selfUserId;
          const evtShard = payload.shard || shard;
          liveMapDataRef.current.set(`${evtShard}/${payload.room}`, payload.map);
          if (evtShard === activeShardRef.current) {
            scheduleLiveCanvasDraw();
          }
        } catch {
          // ignore invalid payload
        }
      };

      es.addEventListener('connected', handleConnected);
      es.addEventListener('map_snapshot', handleMapPayload);
      es.addEventListener('map_update', handleMapPayload);
      es.onerror = () => {
        if (liveEventSourceRef.current !== es) return;
        setLiveStreamStatus(prev => (
          prev.mode === 'paused' || prev.mode === 'zoom_out'
            ? prev
            : {...prev, connected: false, mode: 'reconnecting'}
        ));
      };
    }, 350);
  }, [closeLiveStream, scheduleLiveCanvasDraw]);

  // Persistent MapVisual SSE stream per shard (active even at far zoom < 36px)
  useEffect(() => {
    if (mapVisualEventSourceRef.current) {
      mapVisualEventSourceRef.current.close();
      mapVisualEventSourceRef.current = null;
    }

    if (!configReady || paused || !layers.mapVisual || !activeShard || typeof EventSource === 'undefined') {
      if (!layers.mapVisual) {
        mapVisualPrimitivesRef.current = [];
        setMapVisualStatus({connected: false, count: 0, hasData: false});
        drawRef.current?.();
      } else {
        setMapVisualStatus(prev => ({...prev, connected: false}));
      }
      return undefined;
    }

    mapVisualPrimitivesRef.current = [];
    setMapVisualStatus({connected: false, count: 0, hasData: false});

    const url = `/api/live/map-visual/stream?shard=${encodeURIComponent(activeShard)}`;
    const es = new EventSource(url);
    mapVisualEventSourceRef.current = es;

    es.addEventListener('connected', evt => {
      if (mapVisualEventSourceRef.current !== es) return;
      try {
        const payload = JSON.parse(evt.data);
        if (payload?.selfUserId) selfUserIdRef.current = payload.selfUserId;
        setMapVisualStatus(prev => ({...prev, connected: true}));
      } catch {
        setMapVisualStatus(prev => ({...prev, connected: true}));
      }
    });

    es.addEventListener('map_visual', evt => {
      if (mapVisualEventSourceRef.current !== es) return;
      try {
        const payload = JSON.parse(evt.data);
        if (payload?.selfUserId) selfUserIdRef.current = payload.selfUserId;
        const rawVisual = typeof payload?.visual === 'string' ? payload.visual : '';
        const primitives = parseMapVisualLines(rawVisual);
        mapVisualPrimitivesRef.current = primitives;
        setMapVisualStatus({
          connected: true,
          count: primitives.length,
          hasData: Boolean(rawVisual.trim()),
        });
        scheduleLiveCanvasDraw();
      } catch {
        // ignore invalid payload
      }
    });

    es.onerror = () => {
      if (mapVisualEventSourceRef.current !== es) return;
      setMapVisualStatus(prev => ({...prev, connected: false}));
    };

    return () => {
      if (mapVisualEventSourceRef.current === es) {
        mapVisualEventSourceRef.current = null;
      }
      es.close();
    };
  }, [configReady, paused, layers.mapVisual, activeShard, scheduleLiveCanvasDraw]);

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
    savedPreLiveViewRef.current = null;
    viewRef.current = {
      cellPx: nextCell,
      offsetX: RULER_LEFT + (width - RULER_LEFT) / 2 - centerWx * nextCell,
      offsetY: RULER_TOP + (height - RULER_TOP) / 2 - centerWy * nextCell,
    };
    setCellPxDisplay(nextCell);
    applyFocusRoomTransition(null, {debounceSwitch: false});
    syncDatasetCamera(viewRef.current, null);
    drawRef.current?.();
    syncLiveSubscription();
    syncViewportStats({immediate: true});
  }, [applyFocusRoomTransition, syncDatasetCamera, syncLiveSubscription, syncViewportStats]);

  const fitToOwnedCluster = useCallback((snap) => {
    const targetSnap = snap ?? snapshotRef.current;
    const rooms = Object.values(targetSnap?.rooms || {});
    const owned = rooms.filter(r => r.role === 'owned');
    if (owned.length === 0) {
      fitToBounds(targetSnap?.meta?.bounds || computeRoomBounds(rooms));
      return;
    }
    const ownedNames = new Set(owned.map(r => r.roomName));
    const cluster = rooms.filter(
      r => r.role === 'owned' || (r.origin && ownedNames.has(r.origin)) || r.isExpansionTarget,
    );
    fitToBounds(computeRoomBounds(cluster.length ? cluster : owned), 1.6);
  }, [fitToBounds]);

  const fitToAllRooms = useCallback((snap) => {
    const targetSnap = snap ?? snapshotRef.current;
    const rooms = Object.values(targetSnap?.rooms || {});
    fitToBounds(targetSnap?.meta?.bounds || computeRoomBounds(rooms), 1.2);
  }, [fitToBounds]);

  const enterLiveFocusRoom = useCallback((roomName, {saveCurrentView = true} = {}) => {
    const normalized = String(roomName || '').trim().toUpperCase();
    if (!parseRoomNameCoords(normalized)) return;
    const vp = viewportRef.current;
    if (saveCurrentView && !liveFocusRoomRef.current) {
      savedPreLiveViewRef.current = {...viewRef.current};
    }
    const fit = computeFitRoomInViewportCamera({
      roomName: normalized,
      canvasWidth: vp?.clientWidth || 1000,
      canvasHeight: vp?.clientHeight || 640,
      rulerLeft: RULER_LEFT,
      rulerTop: RULER_TOP,
    });
    if (!fit) return;
    viewRef.current = fit;
    setCellPxDisplay(Math.round(fit.cellPx));
    applyFocusRoomTransition(normalized, {debounceSwitch: false});
    syncDatasetCamera(fit, normalized);
    drawRef.current?.();
    stageControllerRef.current?.syncCamera(fit);
    syncLiveSubscription();
    setHoverState(null);
  }, [applyFocusRoomTransition, syncDatasetCamera, syncLiveSubscription]);

  const exitLiveFocusRoom = useCallback(() => {
    if (focusSwitchTimerRef.current) {
      clearTimeout(focusSwitchTimerRef.current);
      focusSwitchTimerRef.current = null;
    }
    const prevRoom = liveFocusRoomRef.current;
    if (!prevRoom) return;

    if (savedPreLiveViewRef.current) {
      viewRef.current = {...savedPreLiveViewRef.current};
      savedPreLiveViewRef.current = null;
    } else {
      const vp = viewportRef.current;
      const coords = parseRoomNameCoords(prevRoom);
      const nextCell = 64;
      if (coords) {
        viewRef.current = {
          cellPx: nextCell,
          offsetX: RULER_LEFT + ((vp?.clientWidth || 800) - RULER_LEFT) / 2 - (coords.wx + 0.5) * nextCell,
          offsetY: RULER_TOP + ((vp?.clientHeight || 600) - RULER_TOP) / 2 - (coords.wy + 0.5) * nextCell,
        };
      }
    }
    setCellPxDisplay(Math.round(viewRef.current.cellPx));
    applyFocusRoomTransition(null, {debounceSwitch: false});
    syncDatasetCamera(viewRef.current, null);
    drawRef.current?.();
    syncLiveSubscription();
    syncViewportStats();
  }, [applyFocusRoomTransition, syncDatasetCamera, syncLiveSubscription, syncViewportStats]);

  const loadSnapshot = useCallback(async (shardName, forceRefresh = false) => {
    if (!shardName) return;
    const reqId = ++snapshotReqIdRef.current;
    if (fittedShardRef.current !== shardName) {
      terrainQueueRef.current = [];
      terrainQueuedRef.current.clear();
    }
    setLoading(true);
    setError(null);
    setRefreshNote('');
    try {
      const url = `/api/empire-map/snapshot?shard=${encodeURIComponent(shardName)}${forceRefresh ? '&refresh=1' : ''}`;
      const res = await api(url);
      if (reqId !== snapshotReqIdRef.current) return;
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

      const isSameShardRefresh = lastSnapshotShardRef.current === shardName;
      lastSnapshotShardRef.current = shardName;
      const firstOwned = Object.values(nextSnap.rooms || {}).find(r => r.role === 'owned');
      setSelectedRoom(prev => {
        if (liveFocusRoomRef.current) return liveFocusRoomRef.current;
        if (prev && (nextSnap.rooms?.[prev] || (isSameShardRefresh && parseRoomNameCoords(prev)))) {
          return prev;
        }
        return firstOwned?.roomName || Object.keys(nextSnap.rooms || {})[0] || null;
      });

      const shouldAutoFit = fittedShardRef.current !== shardName;
      if (shouldAutoFit) {
        fittedShardRef.current = shardName;
        requestAnimationFrame(() => {
          if (
            activeShardRef.current === shardName
            && !liveFocusRoomRef.current
            && !pendingLiveRoomRef.current?.room
          ) {
            fitToOwnedCluster(nextSnap);
          }
        });
      }
    } catch (e) {
      if (reqId !== snapshotReqIdRef.current) return;
      setError(e.message);
    } finally {
      if (reqId === snapshotReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [fitToOwnedCluster]);

  useEffect(() => {
    if (!configReady) return;
    if (serverKind === 'season' && activeShard !== 'shardSeason') return;
    void loadSnapshot(activeShard, false);
  }, [configReady, serverKind, activeShard, loadSnapshot]);

  // Handle direct deep-link / drawer jump into same-canvas 1:1 live room mode
  useEffect(() => {
    if (!pendingLiveRoom?.room || !configReady) return undefined;
    if (pendingLiveRoom.shard && pendingLiveRoom.shard !== activeShard && shardOptions.includes(pendingLiveRoom.shard)) {
      setActiveShard(pendingLiveRoom.shard);
      return undefined;
    }

    let rafId = 0;
    const tryEnter = () => {
      const vp = viewportRef.current;
      if (!vp || vp.clientWidth <= RULER_LEFT || vp.clientHeight <= RULER_TOP) {
        rafId = requestAnimationFrame(tryEnter);
        return;
      }
      fittedShardRef.current = activeShard;
      enterLiveFocusRoom(pendingLiveRoom.room, {saveCurrentView: false});
      onClearPendingLiveRoom?.();
    };
    rafId = requestAnimationFrame(tryEnter);
    return () => cancelAnimationFrame(rafId);
  }, [pendingLiveRoom, configReady, activeShard, shardOptions, enterLiveFocusRoom, onClearPendingLiveRoom]);

  // Esc key exits 1:1 focus mode back to empire map (unless dialog/input is open)
  useEffect(() => {
    const handleKeyDown = e => {
      if (e.key !== 'Escape' || !liveFocusRoomRef.current) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      exitLiveFocusRoom();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [exitLiveFocusRoom]);

  const pumpTerrainQueue = useCallback(() => {
    const win = visibleWindowRef.current;
    while (terrainActiveRef.current < TERRAIN_MAX_CONCURRENCY && terrainQueueRef.current.length > 0) {
      const job = terrainQueueRef.current.shift();
      terrainQueuedRef.current.delete(job.key);
      if (job.shard !== activeShardRef.current) continue;
      if (terrainTilesRef.current.has(job.key)) continue;
      if (
        win
        && win.shard === job.shard
        && (job.wx < win.minVisWx || job.wx > win.maxVisWx || job.wy < win.minVisWy || job.wy > win.maxVisWy)
      ) {
        continue;
      }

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
        terrainTilesRef.current.set(job.key, {status: 'empty', img: null});
        terrainActiveRef.current = Math.max(0, terrainActiveRef.current - 1);
        pumpTerrainQueue();
      };
      img.src = `/api/empire-map/terrain-tile?shard=${encodeURIComponent(job.shard)}&room=${encodeURIComponent(job.roomName)}`;
    }
  }, []);

  const ensureRoomDetail = useCallback(async (roomName, forceRefresh = false) => {
    if (!roomName) return;
    const key = `${activeShard}/${roomName}`;
    if (!forceRefresh && roomDetailsRef.current.has(key)) return;
    const reqId = ++detailReqIdRef.current;
    setDetailLoading(true);
    setDetailError(null);
    try {
      const url = `/api/empire-map/room-detail?shard=${encodeURIComponent(activeShard)}&room=${encodeURIComponent(roomName)}${forceRefresh ? '&refresh=1' : ''}`;
      const res = await api(url);
      if (reqId !== detailReqIdRef.current) return;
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
      if (reqId !== detailReqIdRef.current) return;
      setDetailError(e.message);
    } finally {
      if (reqId === detailReqIdRef.current) {
        setDetailLoading(false);
      }
    }
  }, [activeShard]);

  useEffect(() => {
    if (selectedRoom) {
      void ensureRoomDetail(selectedRoom, false);
    }
  }, [selectedRoom, ensureRoomDetail]);

  const selectedDetail = selectedRoom ? roomDetailsMap.get(`${activeShard}/${selectedRoom}`) || null : null;
  const selectedRoomObj = selectedRoom ? snapshot?.rooms?.[selectedRoom] || null : null;

  const scheduleCellPxDisplay = useCallback(() => {
    if (zoomDisplayRafRef.current) return;
    zoomDisplayRafRef.current = requestAnimationFrame(() => {
      zoomDisplayRafRef.current = 0;
      setCellPxDisplay(Math.round(viewRef.current.cellPx));
    });
  }, []);

  const focusRoom = useCallback((roomName) => {
    const normalized = String(roomName || '').trim().toUpperCase();
    const r = snapshot?.rooms?.[normalized];
    const coords = r ? {wx: r.wx, wy: r.wy} : parseRoomNameCoords(normalized);
    if (!coords) return;
    setSelectedRoom(normalized);
    const vp = viewportRef.current;
    if (vp) {
      const width = vp.clientWidth || 800;
      const height = vp.clientHeight || 560;
      const cell = Math.max(viewRef.current.cellPx, 48);
      const nextView = {
        cellPx: cell,
        offsetX: RULER_LEFT + (width - RULER_LEFT) / 2 - (coords.wx + 0.5) * cell,
        offsetY: RULER_TOP + (height - RULER_TOP) / 2 - (coords.wy + 0.5) * cell,
      };
      viewRef.current = nextView;
      setCellPxDisplay(Math.round(cell));
      evaluateSeamlessFocus(nextView, {debounceSwitch: false});
      syncDatasetCamera(nextView, liveFocusRoomRef.current);
      stageControllerRef.current?.syncCamera(nextView);
    }
    drawRef.current?.();
    syncLiveSubscription();
    syncViewportStats({immediate: true});
  }, [snapshot, evaluateSeamlessFocus, syncDatasetCamera, syncLiveSubscription, syncViewportStats]);

  const zoomAt = useCallback((factor, pivotX, pivotY, {throttleDisplay = false} = {}) => {
    const vp = viewportRef.current;
    const view = viewRef.current;
    const oldCell = view.cellPx;
    const nextCell = Math.max(MIN_CELL_PX, Math.min(MAX_CELL_PX, oldCell * factor));
    if (Math.abs(nextCell - oldCell) < 1e-4) return;

    const px = pivotX ?? (vp ? (vp.clientWidth + RULER_LEFT) / 2 : 400);
    const py = pivotY ?? (vp ? (vp.clientHeight + RULER_TOP) / 2 : 300);
    const wx = (px - view.offsetX) / oldCell;
    const wy = (py - view.offsetY) / oldCell;

    const nextView = {
      cellPx: nextCell,
      offsetX: px - wx * nextCell,
      offsetY: py - wy * nextCell,
    };
    viewRef.current = nextView;
    if (nextCell >= 90 && !prewarmTriggeredRef.current) {
      prewarmTriggeredRef.current = true;
      void prewarmOfficialRenderer();
    }
    if (throttleDisplay) {
      scheduleCellPxDisplay();
    } else {
      if (zoomDisplayRafRef.current) {
        cancelAnimationFrame(zoomDisplayRafRef.current);
        zoomDisplayRafRef.current = 0;
      }
      setCellPxDisplay(Math.round(nextCell));
    }
    evaluateSeamlessFocus(nextView, {debounceSwitch: false});
    syncDatasetCamera(nextView, liveFocusRoomRef.current);
    drawRef.current?.();
    stageControllerRef.current?.syncCamera(nextView);
    syncLiveSubscription();
    syncViewportStats();
  }, [evaluateSeamlessFocus, scheduleCellPxDisplay, syncDatasetCamera, syncLiveSubscription, syncViewportStats]);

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

    ctx.fillStyle = '#07080a';
    ctx.fillRect(0, 0, width, height);

    const view = viewRef.current;
    const cell = view.cellPx;
    const minVisWx = Math.floor((RULER_LEFT - view.offsetX) / cell) - 1;
    const maxVisWx = Math.ceil((width - view.offsetX) / cell) + 1;
    const minVisWy = Math.floor((RULER_TOP - view.offsetY) / cell) - 1;
    const maxVisWy = Math.ceil((height - view.offsetY) / cell) + 1;
    const focusRoom = liveFocusRoomRef.current;
    visibleWindowRef.current = {shard: activeShard, minVisWx, maxVisWx, minVisWy, maxVisWy};

    ctx.save();
    ctx.beginPath();
    ctx.rect(RULER_LEFT, RULER_TOP, Math.max(0, width - RULER_LEFT), Math.max(0, height - RULER_TOP));
    ctx.clip();

    // 1. Subtle Grid lines (seamless continent)
    if (cell >= 18) {
      ctx.strokeStyle = 'rgba(255,255,255,0.03)';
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
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1.2;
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

    const effectiveLayers = computeEffectiveEmpireLayers({layers, panelOverlaysEnabled});
    const showPanel = effectiveLayers.panelOverlaysEnabled;
    const rooms = snapshot?.rooms || {};
    const maxExpandScore = Math.max(
      1,
      ...Object.values(rooms)
        .filter(r => r.role !== 'owned' && typeof r.expansionScore === 'number' && r.expansionScore > 0)
        .map(r => r.expansionScore),
    );
    const pad = 0;

    const currentDisplayMode = displayModeRef.current;
    const statBucketKey = `${activeShard}:${currentDisplayMode === 'none' ? 'owner0' : currentDisplayMode}`;
    const currentStatBucket = viewportStatsCacheRef.current.get(statBucketKey) || null;
    const ownerBucket = viewportStatsCacheRef.current.get(`${activeShard}:owner0`) || null;
    const statsMax = viewportStatsMaxRef.current.get(statBucketKey) || 0;
    const usersMap = viewportUsersRef.current.get(activeShard) || null;

    const worldBounds = getDefaultWorldBounds(activeShard, snapshot?.meta?.bounds);
    const clampMinWx = Math.max(minVisWx, worldBounds.minX);
    const clampMaxWx = Math.min(maxVisWx, worldBounds.maxX);
    const clampMinWy = Math.max(minVisWy, worldBounds.minY);
    const clampMaxWy = Math.min(maxVisWy, worldBounds.maxY);

    const centerWx = (RULER_LEFT + (width - RULER_LEFT) / 2 - view.offsetX) / cell;
    const centerWy = (RULER_TOP + (height - RULER_TOP) / 2 - view.offsetY) / cell;
    const missingTerrainJobs = [];
    const nowTime = Date.now();

    // 2. All visible world rooms rendered seamlessly (0px gap)
    for (let wx = clampMinWx; wx <= clampMaxWx; wx++) {
      for (let wy = clampMinWy; wy <= clampMaxWy; wy++) {
        const room = roomByCoord.get(`${wx},${wy}`) || null;
        const roomName = room?.roomName || formatRoomName(wx, wy);
        const skipPanel = room ? shouldSkipEmpireRoom({room, layers, panelOverlaysEnabled}) : true;

        const sx = view.offsetX + wx * cell;
        const sy = view.offsetY + wy * cell;
        const rx = sx + pad;
        const ry = sy + pad;
        const rw = Math.max(1, cell - pad * 2);
        const rh = Math.max(1, cell - pad * 2);

        let roleStyle = room ? (ROLE_META[room.role] || ROLE_META.neutral) : ROLE_META.neutral;
        if (room && !effectiveLayers.owned && room.role === 'owned') {
          roleStyle = ROLE_META.neutral;
        }
        if (room && !effectiveLayers.remotes && (room.role === 'remote-active' || room.role === 'remote-draining' || room.role === 'remote-retired')) {
          roleStyle = ROLE_META.neutral;
        }

        const tileKey = `${activeShard}/${roomName}`;
        const detail = roomDetailsMap.get(tileKey) || null;
        const vpStat = currentStatBucket?.get(roomName) || ownerBucket?.get(roomName) || null;
        const isClosedRoom = vpStat?.status === 'closed' || vpStat?.status === 'out of borders';
        let terrainDrawn = false;

        if (effectiveLayers.terrain) {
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
                  imgData.data[p] = 0x00; imgData.data[p + 1] = 0x00; imgData.data[p + 2] = 0x00;
                } else if (mask === 2) {
                  imgData.data[p] = 0x23; imgData.data[p + 1] = 0x29; imgData.data[p + 2] = 0x17;
                } else {
                  imgData.data[p] = 0x2b; imgData.data[p + 1] = 0x2b; imgData.data[p + 2] = 0x2b;
                }
                imgData.data[p + 3] = 255;
              }
              octx.putImageData(imgData, 0, 0);
              offscreenTerrainRef.current.set(tileKey, off);
            }
            drawable = off;
          }

          if (!tileEntry && !terrainQueuedRef.current.has(tileKey)) {
            const dx = wx + 0.5 - centerWx;
            const dy = wy + 0.5 - centerWy;
            missingTerrainJobs.push({
              shard: activeShard,
              roomName,
              wx,
              wy,
              key: tileKey,
              distSq: dx * dx + dy * dy,
            });
          }

          if (drawable) {
            ctx.save();
            ctx.imageSmoothingEnabled = cell < 50;
            ctx.drawImage(drawable, rx, ry, rw, rh);
            ctx.restore();
            terrainDrawn = true;
          }
        }

        if (!terrainDrawn) {
          ctx.fillStyle = showPanel && room && !skipPanel ? roleStyle.fill : '#111317';
          ctx.fillRect(rx, ry, rw, rh);
        }

        if (isClosedRoom) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
          ctx.fillRect(rx, ry, rw, rh);
        } else if (
          (vpStat?.novice && Number(vpStat.novice) > nowTime)
          || (vpStat?.respawnArea && Number(vpStat.respawnArea) > nowTime)
        ) {
          ctx.save();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));
          ctx.restore();
        }

        if (showPanel && room && !skipPanel) {
          if (terrainDrawn) {
            ctx.fillStyle = roleStyle.tint;
            ctx.fillRect(rx, ry, rw, rh);
          }
          if (effectiveLayers.expand && room.role !== 'owned' && typeof room.expansionScore === 'number' && room.expansionScore > 0) {
            const maxAlpha = terrainDrawn ? 0.28 : 0.45;
            const intensity = Math.max(0.1, Math.min(maxAlpha, (room.expansionScore / maxExpandScore) * maxAlpha));
            ctx.fillStyle = `rgba(74, 222, 128, ${intensity.toFixed(2)})`;
            ctx.fillRect(rx, ry, rw, rh);
          }
        }

        const isFocusRoom = focusRoom === roomName;
        const skipFocusStaticOverlay = isFocusRoom && liveRenderModeRef.current === 'webgl';

        if (!skipFocusStaticOverlay) {
          const liveMap = !isClosedRoom && effectiveLayers.liveUnits && cell >= LIVE_MAP_MIN_CELL_PX
            ? liveMapDataRef.current.get(tileKey)
            : null;
          if (liveMap) {
            drawLiveRoomMap2Overlay(ctx, liveMap, selfUserIdRef.current, rx, ry, rw, rh);
          } else if (showPanel && room && !skipPanel && cell >= 24 && detail?.objects?.length) {
            drawMicroBuildings(ctx, detail, rx, ry, rw, rh);
          }

          drawOfficialDisplayLayer(ctx, {
            roomName,
            rx,
            ry,
            rw,
            rh,
            cell,
            vpStat,
            snapRoom: room,
            displayMode: currentDisplayMode,
            statsMax,
            usersMap,
            getBadge: getOrLoadBadge,
          });

          if (showPanel && room && !skipPanel) {
            ctx.strokeStyle = roleStyle.stroke;
            ctx.lineWidth = room.role === 'owned' && effectiveLayers.owned ? 2 : 1;
            ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));

            if (effectiveLayers.expand && room.isExpansionTarget) {
              ctx.strokeStyle = '#4ade80';
              ctx.lineWidth = 2.2;
              ctx.strokeRect(rx + 1.5, ry + 1.5, Math.max(1, rw - 3), Math.max(1, rh - 3));
            }

            if (effectiveLayers.combat && (room.remoteUnderAttack || (room.enemySquads?.length > 0) || room.hasInvaderCore || room.isRouteGarrison)) {
              const isDanger = Boolean(room.remoteUnderAttack || room.enemySquads?.length || room.hasInvaderCore);
              const dotX = sx + cell - 6;
              const dotY = sy + 6;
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

            if (effectiveLayers.resources && (room.powerBank || room.deposit)) {
              const r = Math.max(3, Math.min(5.5, cell * 0.12));
              ctx.fillStyle = '#fb923c';
              ctx.beginPath();
              ctx.arc(sx + r + 2, sy + cell - r - 2, r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
    }

    if (layers.terrain) {
      if (terrainQueueRef.current.length > 0) {
        const kept = [];
        const keptKeys = new Set();
        for (const item of terrainQueueRef.current) {
          if (
            item.shard === activeShard
            && item.wx >= clampMinWx
            && item.wx <= clampMaxWx
            && item.wy >= clampMinWy
            && item.wy <= clampMaxWy
          ) {
            kept.push(item);
            keptKeys.add(item.key);
          }
        }
        terrainQueueRef.current = kept;
        terrainQueuedRef.current = keptKeys;
      }
      if (missingTerrainJobs.length > 0) {
        missingTerrainJobs.sort((a, b) => a.distSq - b.distSq);
        const cap = Math.max(0, 240 - terrainQueueRef.current.length);
        for (const job of missingTerrainJobs.slice(0, cap)) {
          if (!terrainQueuedRef.current.has(job.key)) {
            terrainQueuedRef.current.add(job.key);
            terrainQueueRef.current.push(job);
          }
        }
      }
      pumpTerrainQueue();
    }

    // 3. Links (with parallel offset for multi-link room pairs)
    const laidOutLinks = computeParallelLinkOffsets({
      links: snapshot?.links,
      rooms,
      layers: effectiveLayers,
      panelOverlaysEnabled: showPanel,
      view,
    });
    for (const {link, x1, y1, x2, y2} of laidOutLinks) {
      if (link.kind === 'remote-active' || link.kind === 'remote-draining' || link.kind === 'remote-attacked' || link.kind === 'remote-retired') {
        const color = link.kind === 'remote-attacked'
          ? 'rgba(244, 63, 94, 0.9)'
          : link.kind === 'remote-active'
            ? 'rgba(56, 189, 248, 0.78)'
            : link.kind === 'remote-draining'
              ? 'rgba(250, 204, 21, 0.78)'
              : 'rgba(217, 119, 6, 0.6)';
        drawArrowLine(ctx, x1, y1, x2, y2, color, link.kind === 'remote-attacked' ? 2.4 : 1.8, link.kind === 'remote-draining' ? [6, 4] : null);
      } else if (link.kind === 'expand-primary' || link.kind === 'expand-support') {
        drawArrowLine(ctx, x1, y1, x2, y2, link.kind === 'expand-primary' ? 'rgba(74, 222, 128, 0.92)' : 'rgba(74, 222, 128, 0.55)', 2.2, link.kind === 'expand-support' ? [6, 4] : null);
      } else if (link.kind === 'garrison' || link.kind === 'combat-mission') {
        drawArrowLine(ctx, x1, y1, x2, y2, link.kind === 'garrison' ? 'rgba(251, 191, 36, 0.85)' : 'rgba(248, 113, 113, 0.85)', 2, null);
      } else {
        const color = link.kind === 'shipment' ? 'rgba(45, 212, 191, 0.85)' : link.kind === 'portal' ? 'rgba(168, 85, 247, 0.75)' : 'rgba(56, 189, 248, 0.75)';
        drawArrowLine(ctx, x1, y1, x2, y2, color, 1.8, [6, 4]);
      }
    }

    // 4. Room labels (offset to top/bottom edges when center displays an official badge)
    if (shouldDrawPanelRoomLabels({layers, panelOverlaysEnabled: showPanel})) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const room of Object.values(rooms)) {
        if (room.roomName === focusRoom) continue;
        if (room.wx < minVisWx || room.wx > maxVisWx || room.wy < minVisWy || room.wy > maxVisWy) continue;
        const sx = view.offsetX + room.wx * cell;
        const sy = view.offsetY + room.wy * cell;
        const cx = sx + cell / 2;
        const cy = sy + cell / 2;
        const vpStat = currentStatBucket?.get(room.roomName) || ownerBucket?.get(room.roomName) || null;
        const hasCenterBadge = currentDisplayMode === 'owner0' && Boolean(vpStat?.own || room.owner || room.reservedBy);

        if (cell < 36) {
          if ((room.role === 'owned' && effectiveLayers.owned) || (room.isExpansionTarget && effectiveLayers.expand)) {
            ctx.font = '700 11px ui-monospace, monospace';
            const tw = ctx.measureText(room.roomName).width + 8;
            const labelY = hasCenterBadge ? sy + 9 : cy;
            ctx.fillStyle = 'rgba(8, 11, 17, 0.88)';
            ctx.fillRect(cx - tw / 2, labelY - 8, tw, 16);
            ctx.strokeStyle = room.role === 'owned' ? 'rgba(52, 211, 153, 0.75)' : 'rgba(250, 204, 21, 0.75)';
            ctx.lineWidth = 1;
            ctx.strokeRect(cx - tw / 2 + 0.5, labelY - 7.5, tw - 1, 15);
            ctx.fillStyle = room.role === 'owned' ? '#34d399' : '#facc15';
            ctx.fillText(room.roomName, cx, labelY);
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
          } else if (effectiveLayers.expand && room.expansionScore > 0) {
            sub = `扩 ${room.expansionScore.toFixed(1)}`;
            subColor = '#86efac';
          } else if (effectiveLayers.remotes && room.remoteNetValue != null) {
            sub = `${room.remoteNetValue >= 0 ? '+' : ''}${room.remoteNetValue.toFixed(1)}`;
            subColor = '#38bdf8';
          } else if (effectiveLayers.resources && room.mineral) {
            sub = room.mineral.type;
            subColor = '#fb923c';
          }

          if (hasCenterBadge) {
            const topY = sy + Math.max(8, fontSize * 0.75 + 2);
            drawOutlinedText(ctx, room.roomName, cx, topY, '#f8fafc', maxW);
            if (sub && cell >= 42) {
              const botY = sy + cell - Math.max(7, fontSize * 0.7 + 2);
              ctx.font = `600 ${Math.max(8, fontSize - 1)}px ui-monospace, monospace`;
              drawOutlinedText(ctx, sub, cx, botY, subColor, maxW);
            }
          } else if (sub && cell >= 42) {
            drawOutlinedText(ctx, room.roomName, cx, cy - fontSize * 0.55, '#f8fafc', maxW);
            ctx.font = `600 ${Math.max(8, fontSize - 1)}px ui-monospace, monospace`;
            drawOutlinedText(ctx, sub, cx, cy + fontSize * 0.62, subColor, maxW);
          } else {
            drawOutlinedText(ctx, room.roomName, cx, cy, '#f8fafc', maxW);
          }
        }
      }
    }

    // 5. Real-time MapVisual layer (viewport-culled)
    if (layers.mapVisual && mapVisualPrimitivesRef.current.length > 0) {
      drawMapVisualLayer(ctx, {
        primitives: mapVisualPrimitivesRef.current,
        view,
        minVisWx,
        maxVisWx,
        minVisWy,
        maxVisWy,
      });
    }

    // 6. Vignette dimming around active 1:1 focus room + Hover & Selected room highlight
    if (focusRoom) {
      const focusRect = computeRoomScreenRect({roomName: focusRoom, pan: view, cellPx: cell});
      if (focusRect) {
        ctx.save();
        ctx.fillStyle = 'rgba(8, 11, 17, 0.55)';
        ctx.beginPath();
        ctx.rect(RULER_LEFT, RULER_TOP, Math.max(0, width - RULER_LEFT), Math.max(0, height - RULER_TOP));
        ctx.rect(focusRect.x, focusRect.y, focusRect.width, focusRect.height);
        ctx.fill('evenodd');
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(focusRect.x + 0.5, focusRect.y + 0.5, Math.max(1, focusRect.width - 1), Math.max(1, focusRect.height - 1));
        ctx.restore();
      }
    }

    const hoveredName = hoveredRoomRef.current;
    if (hoveredName && hoveredName !== focusRoom) {
      const hr = rooms[hoveredName] || parseRoomNameCoords(hoveredName);
      if (hr) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(view.offsetX + hr.wx * cell + 1, view.offsetY + hr.wy * cell + 1, Math.max(1, cell - 2), Math.max(1, cell - 2));
      }
    }
    if (selectedRoom && selectedRoom !== focusRoom) {
      const sr = rooms[selectedRoom] || parseRoomNameCoords(selectedRoom);
      if (sr) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.6;
        ctx.strokeRect(view.offsetX + sr.wx * cell + 0.5, view.offsetY + sr.wy * cell + 0.5, Math.max(1, cell - 1), Math.max(1, cell - 1));
      }
    }

    ctx.restore();

    // 7. Rulers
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
  }, [snapshot, layers, panelOverlaysEnabled, displayMode, activeShard, roomDetailsMap, selectedRoom, roomByCoord, pumpTerrainQueue, getOrLoadBadge]);

  drawRef.current = drawCanvas;

  useEffect(() => {
    drawCanvas(0);
    syncDatasetCamera(viewRef.current, liveFocusRoomRef.current);
  }, [drawCanvas, syncDatasetCamera]);

  useEffect(() => {
    if (!configReady || paused) return;
    syncViewportStats({immediate: true});
    drawRef.current?.();
  }, [configReady, paused, activeShard, displayMode, syncViewportStats]);

  // Pulse animation when combat layer is enabled and attacked rooms exist
  useEffect(() => {
    if (!panelOverlaysEnabled || !layers.combat || alertRooms.length === 0) return undefined;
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
  }, [panelOverlaysEnabled, layers.combat, alertRooms.length]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      drawRef.current?.();
      stageControllerRef.current?.syncCamera(viewRef.current);
      syncLiveSubscription();
      syncViewportStats();
    });
    ro.observe(vp);
    return () => ro.disconnect();
  }, [syncLiveSubscription, syncViewportStats]);

  useEffect(() => {
    if (paused) {
      closeLiveStream('paused');
      return undefined;
    }
    if (layers.liveUnits) {
      requestAnimationFrame(() => {
        drawRef.current?.();
      });
      syncLiveSubscription();
    }
    return () => {
      closeLiveStream('idle');
    };
  }, [activeShard, snapshot, layers.liveUnits, paused, syncLiveSubscription, closeLiveStream]);

  useEffect(() => () => {
    if (liveRafRef.current) {
      cancelAnimationFrame(liveRafRef.current);
      liveRafRef.current = 0;
    }
    if (zoomDisplayRafRef.current) {
      cancelAnimationFrame(zoomDisplayRafRef.current);
      zoomDisplayRafRef.current = 0;
    }
    if (focusSwitchTimerRef.current) {
      clearTimeout(focusSwitchTimerRef.current);
      focusSwitchTimerRef.current = null;
    }
    if (viewportStatsDebounceRef.current) {
      clearTimeout(viewportStatsDebounceRef.current);
      viewportStatsDebounceRef.current = null;
    }
    closeLiveStream('idle');
  }, [closeLiveStream]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return undefined;
    const handleWheel = e => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top, {throttleDisplay: true});
    };
    vp.addEventListener('wheel', handleWheel, {passive: false});
    return () => vp.removeEventListener('wheel', handleWheel);
  }, [zoomAt]);

  function getRoomAtPointer(clientX, clientY) {
    const vp = viewportRef.current;
    if (!vp) return null;
    const rect = vp.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    if (sx < RULER_LEFT || sy < RULER_TOP) return null;
    const wx = Math.floor((sx - viewRef.current.offsetX) / viewRef.current.cellPx);
    const wy = Math.floor((sy - viewRef.current.offsetY) / viewRef.current.cellPx);
    const existing = roomByCoord.get(`${wx},${wy}`);
    if (existing) return existing;
    const xName = formatWorldX(wx);
    const yName = formatWorldY(wy);
    const rName = `${xName}${yName}`;
    return parseRoomNameCoords(rName) ? {roomName: rName, wx, wy} : null;
  }

  function getFocusTileAtPointer(clientX, clientY) {
    const focus = liveFocusRoomRef.current;
    const vp = viewportRef.current;
    if (!focus || !vp) return null;
    const vpRect = vp.getBoundingClientRect();
    const sx = clientX - vpRect.left;
    const sy = clientY - vpRect.top;
    if (sx < RULER_LEFT || sy < RULER_TOP) return null;
    const roomRect = computeRoomScreenRect({
      roomName: focus,
      pan: viewRef.current,
      cellPx: viewRef.current.cellPx,
    });
    if (!roomRect) return null;
    return screenToRoomTile(clientX, clientY, vpRect, {
      offsetX: roomRect.x,
      offsetY: roomRect.y,
      tilePx: roomRect.tilePx,
    });
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    const q = searchText.trim().toUpperCase();
    if (!q) return;
    if (snapshot?.rooms?.[q] || parseRoomNameCoords(q)) {
      focusRoom(q);
    }
  }

  const focusNeighbors = useMemo(() => {
    if (!liveFocusRoom) return {N: null, S: null, W: null, E: null};
    return {
      N: computeNeighborRoomName(liveFocusRoom, 0, -1),
      S: computeNeighborRoomName(liveFocusRoom, 0, 1),
      W: computeNeighborRoomName(liveFocusRoom, -1, 0),
      E: computeNeighborRoomName(liveFocusRoom, 1, 0),
    };
  }, [liveFocusRoom]);

  const zoomPercent = Math.round((cellPxDisplay / DEFAULT_CELL_PX) * 100);
  const summary = snapshot?.summary || {};
  const liveConnBadge = LIVE_CONNECTION_BADGE[liveConnStatus] || LIVE_CONNECTION_BADGE.connecting;
  const activeDisplayModeMeta = OFFICIAL_DISPLAY_MODE_MAP[displayMode] || OFFICIAL_DISPLAY_MODE_MAP.owner0;
  const basicDisplayModes = useMemo(() => OFFICIAL_DISPLAY_MODES.filter(m => m.group === 'basic'), []);
  const statDisplayModes = useMemo(() => OFFICIAL_DISPLAY_MODES.filter(m => m.group === 'stats'), []);

  const selectedViewportStat = useMemo(() => {
    if (!selectedRoom) return null;
    const bucketKey = `${activeShard}:${displayMode === 'none' ? 'owner0' : displayMode}`;
    return (
      viewportStatsCacheRef.current.get(bucketKey)?.get(selectedRoom)
      || viewportStatsCacheRef.current.get(`${activeShard}:owner0`)?.get(selectedRoom)
      || null
    );
  }, [selectedRoom, activeShard, displayMode, viewportStatsVersion]);

  const hoverTooltipData = useMemo(() => {
    if (liveFocusRoom || !hoverState?.roomName) return null;
    const rName = hoverState.roomName;
    const bucketKey = `${activeShard}:${displayMode === 'none' ? 'owner0' : displayMode}`;
    const vpStat = viewportStatsCacheRef.current.get(bucketKey)?.get(rName)
      || viewportStatsCacheRef.current.get(`${activeShard}:owner0`)?.get(rName)
      || null;
    const snapRoom = snapshot?.rooms?.[rName] || null;
    const detail = roomDetailsMap.get(`${activeShard}/${rName}`) || null;
    const usersMap = viewportUsersRef.current.get(activeShard) || null;
    return formatHoverRoomTooltipData({
      roomName: rName,
      viewportStat: vpStat,
      snapshotRoom: snapRoom,
      roomDetail: detail,
      displayMode,
      usersMap,
    });
  }, [liveFocusRoom, hoverState?.roomName, activeShard, displayMode, snapshot, roomDetailsMap, viewportStatsVersion]);

  return (
    <div
      className="flex h-full min-h-[620px] flex-col gap-2.5 lg:min-h-0"
      data-view="empire-map"
      data-live-room={liveFocusRoom || ''}
    >
      {/* Unified Single Top Control Bar (smoothly switches between Empire Map & 1:1 Focus Room) */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 rounded-xl border border-border bg-card px-2.5 py-1.5 shadow-xs">
        {!liveFocusRoom ? (
          <>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              {shardOptions.length > 1 ? (
                <Tabs
                  value={activeShard}
                  onValueChange={nextShard => {
                    if (liveFocusRoomRef.current) exitLiveFocusRoom();
                    setActiveShard(nextShard);
                  }}
                >
                  <TabsList className="h-7">
                    {shardOptions.map(s => (
                      <TabsTrigger key={s} value={s} data-empire-shard={s} className="h-6 px-2 font-mono text-[11px]">
                        {s}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              ) : (
                <Badge
                  variant="secondary"
                  data-empire-shard={shardOptions[0] || activeShard}
                  className="h-7 px-2 font-mono text-[11px]"
                >
                  {shardOptions[0] || activeShard}
                </Badge>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                disabled={loading}
                data-empire-refresh="true"
                onClick={() => loadSnapshot(activeShard, true)}
              >
                <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
                <span>刷新</span>
              </Button>

              <div className="hidden items-center gap-1.5 border-l border-border pl-2 text-[11px] xl:flex">
                <span className="text-muted-foreground">
                  主房 <strong className="font-mono text-emerald-600 tabular-nums dark:text-emerald-400">{summary.ownedRooms ?? 0}</strong>
                </span>
                <span className="text-muted-foreground/40">·</span>
                <span className="text-muted-foreground">
                  外矿 <strong className="font-mono text-sky-600 tabular-nums dark:text-sky-400">{summary.activeRemotes ?? 0}</strong>
                </span>
                <span className="text-muted-foreground/40">·</span>
                <span className="text-muted-foreground">
                  告警 <strong className={cn('font-mono tabular-nums', (summary.attackedRooms ?? 0) > 0 ? 'text-rose-500' : 'text-foreground')}>{summary.attackedRooms ?? 0}</strong>
                </span>
                <span className="text-muted-foreground/40">·</span>
                <span className="text-muted-foreground">
                  已知 <strong className="font-mono text-foreground tabular-nums">{summary.knownRooms ?? 0}</strong>
                </span>
              </div>

              {!layers.liveUnits ? (
                <Badge variant="secondary" className="h-6 px-1.5 text-[11px]" data-empire-live-status="paused">
                  实时暂停
                </Badge>
              ) : cellPxDisplay < LIVE_MAP_MIN_CELL_PX ? (
                <Badge variant="outline" className="h-6 px-1.5 text-[11px]" data-empire-live-status="zoom_out">
                  {LIVE_MAP_MIN_CELL_PX}px+ 实时
                </Badge>
              ) : liveStreamStatus.connected ? (
                <Badge
                  variant={liveStreamStatus.wsAuthenticated ? 'success' : 'info'}
                  className="h-6 px-1.5 text-[11px]"
                  data-empire-live-status="active"
                >
                  {liveStreamStatus.wsAuthenticated ? 'WS' : '实时'} · {liveStreamStatus.roomCount}
                </Badge>
              ) : liveStreamStatus.mode === 'reconnecting' ? (
                <Badge variant="warning" className="h-6 px-1.5 text-[11px]" data-empire-live-status="reconnecting">
                  重连 · {liveStreamStatus.roomCount}
                </Badge>
              ) : (
                <Badge variant="outline" className="h-6 px-1.5 text-[11px]" data-empire-live-status={liveStreamStatus.mode}>
                  待命
                </Badge>
              )}

              {layers.mapVisual && (
                <Badge
                  variant={mapVisualStatus.count > 0 ? 'warning' : 'outline'}
                  data-empire-map-visual-status={mapVisualStatus.count > 0 ? 'active' : mapVisualStatus.connected ? 'empty' : 'connecting'}
                  className="h-6 px-1.5 font-mono text-[11px]"
                >
                  {mapVisualStatus.count > 0
                    ? `MV·${mapVisualStatus.count}`
                    : mapVisualStatus.connected
                      ? 'MV·空'
                      : 'MV…'}
                </Badge>
              )}

              {refreshNote && (
                <span className="hidden text-[11px] text-muted-foreground 2xl:inline">{refreshNote}</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <Select
                value={displayMode}
                onValueChange={nextMode => {
                  setDisplayMode(nextMode);
                  scheduleLiveCanvasDraw();
                }}
              >
                <SelectTrigger
                  size="sm"
                  data-empire-display-mode={displayMode}
                  className="h-7 max-w-[235px] gap-1.5 bg-background/80 px-2 text-xs"
                >
                  <span className="text-muted-foreground">显示:</span>
                  <span className="truncate font-medium text-foreground">{activeDisplayModeMeta.label}</span>
                </SelectTrigger>
                <SelectContent className="max-h-80 w-64">
                  <SelectGroup>
                    <SelectLabel>官方基础视图</SelectLabel>
                    {basicDisplayModes.map(mode => (
                      <SelectItem key={mode.id} value={mode.id} data-display-mode-option={mode.id}>
                        {mode.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                  <SelectSeparator />
                  <SelectGroup>
                    <SelectLabel>周期统计热力</SelectLabel>
                    {statDisplayModes.map(mode => (
                      <SelectItem key={mode.id} value={mode.id} data-display-mode-option={mode.id}>
                        {mode.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>

              <Button
                type="button"
                variant={layers.mapVisual ? 'secondary' : 'outline'}
                size="sm"
                className="h-7 px-2 text-xs"
                data-toggle-game-overlay="map"
                aria-pressed={layers.mapVisual}
                onClick={() => {
                  setLayers(prev => ({...prev, mapVisual: !prev.mapVisual}));
                  scheduleLiveCanvasDraw();
                }}
              >
                {layers.mapVisual ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                <span>游戏: MapVisual</span>
                {layers.mapVisual && mapVisualStatus.count > 0 && (
                  <Badge variant="warning" className="ml-0.5 h-4 px-1 font-mono text-[10px]">
                    MV·{mapVisualStatus.count}
                  </Badge>
                )}
              </Button>

              <Button
                type="button"
                variant={panelOverlaysEnabled ? 'secondary' : 'outline'}
                size="sm"
                className="h-7 px-2 text-xs"
                data-toggle-panel-overlay="true"
                aria-pressed={panelOverlaysEnabled}
                onClick={() => {
                  setPanelOverlaysEnabled(v => !v);
                  scheduleLiveCanvasDraw();
                }}
              >
                {panelOverlaysEnabled ? <Layers className="size-3.5" /> : <EyeOff className="size-3.5" />}
                <span>面板覆盖层</span>
              </Button>

              <form onSubmit={handleSearchSubmit} className="relative w-28 sm:w-32">
                <Search className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchText}
                  onChange={e => setSearchText(e.target.value)}
                  placeholder="定位 E43N29"
                  className="h-7 pl-7 font-mono text-xs"
                />
              </form>

              <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => fitToOwnedCluster()} title="居中己方主房">
                <Crosshair className="size-3.5" />
                <span className="hidden sm:inline">居中主房</span>
              </Button>
              <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => fitToAllRooms()} title="适应全图">
                <Maximize2 className="size-3.5" />
                <span className="hidden sm:inline">适应全图</span>
              </Button>

              <div className="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5">
                <button
                  type="button"
                  data-empire-zoom="out"
                  onClick={() => zoomAt(0.8)}
                  className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-background hover:text-foreground"
                  title="缩小"
                >
                  <ZoomOut className="size-3.5" />
                </button>
                <span
                  data-empire-zoom-label="true"
                  className="min-w-12 px-1.5 text-center font-mono text-[11px] text-foreground tabular-nums"
                >
                  {zoomPercent}%
                </span>
                <button
                  type="button"
                  data-empire-zoom="in"
                  onClick={() => zoomAt(1.25)}
                  className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-background hover:text-foreground"
                  title="放大"
                >
                  <ZoomIn className="size-3.5" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-live-back="true"
                onClick={exitLiveFocusRoom}
              >
                <ArrowLeft className="size-3.5" />
                <span>返回大地图</span>
              </Button>

              <Badge variant="secondary" className="font-mono text-[11px]" data-empire-shard={activeShard}>
                {activeShard}
              </Badge>

              <span className="font-mono text-sm font-semibold text-foreground" data-empire-focus-badge={liveFocusRoom}>
                {liveFocusRoom}
              </span>

              <Badge variant="secondary" className="font-mono text-[11px] tabular-nums" data-live-tick="true">
                {liveRoomState?.gameTime != null ? `#${liveRoomState.gameTime.toLocaleString('zh-CN')}` : '首帧同步'}
              </Badge>

              <Badge variant={liveConnBadge.variant} data-live-connection={liveConnStatus}>
                {liveConnBadge.label}
              </Badge>

              <Badge
                variant={liveRenderMode === 'error' ? 'destructive' : 'outline'}
                data-live-render-mode={liveRenderMode}
                data-live-render-error={liveRenderError || ''}
                title={liveRenderError || undefined}
              >
                {liveRenderMode === 'error'
                  ? 'WebGL 异常'
                  : liveRenderMode === 'webgl'
                    ? 'WebGL 1:1'
                    : '加载中…'}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => enterLiveFocusRoom(liveFocusRoom, {saveCurrentView: false})}
                title="适应此房"
              >
                <Maximize2 className="size-3.5" />
                <span className="hidden sm:inline">适应此房</span>
              </Button>

              <Button
                type="button"
                variant={showRoomVisual ? 'secondary' : 'outline'}
                size="sm"
                data-toggle-game-overlay="room"
                data-live-toggle-visual="true"
                aria-pressed={showRoomVisual}
                onClick={() => setShowRoomVisual(v => !v)}
              >
                {showRoomVisual ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                <span>游戏: RoomVisual</span>
              </Button>

              <Button
                type="button"
                variant={panelOverlaysEnabled ? 'secondary' : 'outline'}
                size="sm"
                data-toggle-panel-overlay="true"
                aria-pressed={panelOverlaysEnabled}
                onClick={() => {
                  setPanelOverlaysEnabled(v => !v);
                  scheduleLiveCanvasDraw();
                }}
              >
                {panelOverlaysEnabled ? <Layers className="size-3.5" /> : <EyeOff className="size-3.5" />}
                <span>面板覆盖层</span>
              </Button>

              <Button
                type="button"
                variant={livePaused ? 'secondary' : 'outline'}
                size="sm"
                data-live-toggle-pause="true"
                onClick={() => setLivePaused(p => !p)}
              >
                {livePaused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
                <span>{livePaused ? '恢复' : '暂停'}</span>
              </Button>

              <div className="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5">
                <button
                  type="button"
                  data-empire-zoom="out"
                  onClick={() => zoomAt(0.8)}
                  className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-background hover:text-foreground"
                  title="缩小"
                >
                  <ZoomOut className="size-3.5" />
                </button>
                <span
                  data-empire-zoom-label="true"
                  className="min-w-12 px-1.5 text-center font-mono text-[11px] text-foreground tabular-nums"
                >
                  {zoomPercent}%
                </span>
                <button
                  type="button"
                  data-empire-zoom="in"
                  onClick={() => zoomAt(1.25)}
                  className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-background hover:text-foreground"
                  title="放大"
                >
                  <ZoomIn className="size-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {error && (
        <Alert variant="destructive" className="shrink-0">
          <AlertTriangle />
          <AlertDescription>大地图快照加载失败：{error}</AlertDescription>
        </Alert>
      )}

      {liveFocusRoom && liveStreamError && (
        <Alert variant="destructive" className="shrink-0">
          <AlertTriangle />
          <AlertDescription>{liveStreamError}</AlertDescription>
        </Alert>
      )}

      {/* Main Split: Unified Seamless Canvas + Compact Tool/Inspector Panel */}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div
          ref={viewportRef}
          className="relative min-h-[380px] select-none overflow-hidden rounded-xl border border-border bg-[#07080a] lg:min-h-0"
          onMouseDown={e => {
            if (e.button !== 0) return;
            setHoverState(null);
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
              const nextView = {
                ...viewRef.current,
                offsetX: dragRef.current.originX + dx,
                offsetY: dragRef.current.originY + dy,
              };
              viewRef.current = nextView;
              syncDatasetCamera(nextView, liveFocusRoomRef.current);
              drawRef.current?.();
              stageControllerRef.current?.syncCamera(nextView);
              evaluateSeamlessFocus(nextView, {debounceSwitch: true});
              syncLiveSubscription();
              return;
            }
            if (liveFocusRoomRef.current) {
              const tile = getFocusTileAtPointer(e.clientX, e.clientY);
              const prev = hoveredTileRef.current;
              if ((tile?.x ?? -1) !== (prev?.x ?? -1) || (tile?.y ?? -1) !== (prev?.y ?? -1)) {
                hoveredTileRef.current = tile;
                stageControllerRef.current?.setHoveredTile(tile);
                updateFooterStatus();
              }
              if (tile) {
                if (hoveredRoomRef.current) {
                  hoveredRoomRef.current = null;
                  scheduleLiveCanvasDraw();
                }
                setHoverState(null);
                return;
              }
            } else if (hoveredTileRef.current) {
              hoveredTileRef.current = null;
              stageControllerRef.current?.setHoveredTile(null);
            }
            const vp = viewportRef.current;
            const vpRect = vp ? vp.getBoundingClientRect() : null;
            const r = getRoomAtPointer(e.clientX, e.clientY);
            const nextName = r?.roomName || null;
            if (nextName !== hoveredRoomRef.current) {
              hoveredRoomRef.current = nextName;
              updateFooterStatus();
              scheduleLiveCanvasDraw();
            }
            if (nextName && vpRect && !liveFocusRoomRef.current) {
              setHoverState({
                roomName: nextName,
                x: e.clientX - vpRect.left,
                y: e.clientY - vpRect.top,
                width: vpRect.width,
                height: vpRect.height,
              });
            } else {
              setHoverState(prev => (prev ? null : prev));
            }
          }}
          onMouseUp={e => {
            const wasDrag = dragRef.current.moved;
            dragRef.current.active = false;
            if (wasDrag) {
              evaluateSeamlessFocus(viewRef.current, {debounceSwitch: false});
              syncLiveSubscription();
              syncViewportStats();
              return;
            }
            if (liveFocusRoomRef.current) {
              const tile = getFocusTileAtPointer(e.clientX, e.clientY);
              if (tile) {
                setSelectedTile(tile);
                setRightPanelMode('inspector');
                return;
              }
            }
            const r = getRoomAtPointer(e.clientX, e.clientY);
            if (r?.roomName) {
              setSelectedRoom(r.roomName);
            }
          }}
          onMouseLeave={() => {
            dragRef.current.active = false;
            setHoverState(null);
            let needDraw = false;
            if (hoveredRoomRef.current) {
              hoveredRoomRef.current = null;
              needDraw = true;
            }
            if (hoveredTileRef.current) {
              hoveredTileRef.current = null;
              stageControllerRef.current?.setHoveredTile(null);
            }
            updateFooterStatus();
            if (needDraw) scheduleLiveCanvasDraw();
          }}
          onDoubleClick={e => {
            if (liveFocusRoomRef.current) {
              const tile = getFocusTileAtPointer(e.clientX, e.clientY);
              if (tile) return;
            }
            const r = getRoomAtPointer(e.clientX, e.clientY);
            if (r) {
              enterLiveFocusRoom(r.roomName, {saveCurrentView: true});
            }
          }}
        >
          <canvas
            ref={canvasRef}
            data-empire-canvas="true"
            className="block size-full cursor-grab active:cursor-grabbing"
          />

          {/* Persistent 1:1 Official @screeps/renderer Focus Overlay (kept alive across exits for 0ms re-entry) */}
          {liveStageMounted && (
            <Suspense fallback={null}>
              <LiveRoomStageLayer
                active={Boolean(liveFocusRoom)}
                shard={activeShard}
                roomName={liveFocusRoom}
                viewRef={viewRef}
                rulerLeft={RULER_LEFT}
                rulerTop={RULER_TOP}
                roomState={liveRoomState}
                terrain={liveRoomTerrain}
                selfUserId={liveSelfUserId}
                showVisual={showRoomVisual}
                selectedTile={selectedTile}
                controllerRef={stageControllerRef}
                onRenderModeChange={(mode, err) => {
                  liveRenderModeRef.current = mode;
                  setLiveRenderMode(mode);
                  setLiveRenderError(err || null);
                  drawRef.current?.();
                }}
              />
            </Suspense>
          )}

          {/* Minimal Edge-Hugging N / S / W / E Neighbor Triggers (low-intrusion, hover-brightened) */}
          {liveFocusRoom && (
            <>
              {focusNeighbors.N && (
                <button
                  type="button"
                  data-live-neighbor="N"
                  onMouseDown={e => e.stopPropagation()}
                  onDoubleClick={e => e.stopPropagation()}
                  onClick={e => { e.stopPropagation(); enterLiveFocusRoom(focusNeighbors.N, {saveCurrentView: false}); }}
                  style={{left: `calc(50% + ${RULER_LEFT / 2}px)`, top: RULER_TOP + 6}}
                  className="absolute z-10 inline-flex -translate-x-1/2 items-center gap-0.5 rounded border border-white/10 bg-zinc-950/60 px-2 py-0.5 font-mono text-[10px] text-zinc-300 opacity-45 transition hover:border-sky-400/60 hover:bg-zinc-900/90 hover:text-white hover:opacity-100"
                >
                  <ArrowUp className="size-2.5" />
                  <span>{focusNeighbors.N}</span>
                </button>
              )}
              {focusNeighbors.S && (
                <button
                  type="button"
                  data-live-neighbor="S"
                  onMouseDown={e => e.stopPropagation()}
                  onDoubleClick={e => e.stopPropagation()}
                  onClick={e => { e.stopPropagation(); enterLiveFocusRoom(focusNeighbors.S, {saveCurrentView: false}); }}
                  style={{left: `calc(50% + ${RULER_LEFT / 2}px)`}}
                  className="absolute bottom-7 z-10 inline-flex -translate-x-1/2 items-center gap-0.5 rounded border border-white/10 bg-zinc-950/60 px-2 py-0.5 font-mono text-[10px] text-zinc-300 opacity-45 transition hover:border-sky-400/60 hover:bg-zinc-900/90 hover:text-white hover:opacity-100"
                >
                  <ArrowDown className="size-2.5" />
                  <span>{focusNeighbors.S}</span>
                </button>
              )}
              {focusNeighbors.W && (
                <button
                  type="button"
                  data-live-neighbor="W"
                  onMouseDown={e => e.stopPropagation()}
                  onDoubleClick={e => e.stopPropagation()}
                  onClick={e => { e.stopPropagation(); enterLiveFocusRoom(focusNeighbors.W, {saveCurrentView: false}); }}
                  style={{left: RULER_LEFT + 6, top: `calc(50% + ${RULER_TOP / 2}px)`}}
                  className="absolute z-10 inline-flex -translate-y-1/2 items-center gap-0.5 rounded border border-white/10 bg-zinc-950/60 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300 opacity-45 transition hover:border-sky-400/60 hover:bg-zinc-900/90 hover:text-white hover:opacity-100"
                >
                  <ArrowLeft className="size-2.5" />
                  <span>{focusNeighbors.W}</span>
                </button>
              )}
              {focusNeighbors.E && (
                <button
                  type="button"
                  data-live-neighbor="E"
                  onMouseDown={e => e.stopPropagation()}
                  onDoubleClick={e => e.stopPropagation()}
                  onClick={e => { e.stopPropagation(); enterLiveFocusRoom(focusNeighbors.E, {saveCurrentView: false}); }}
                  style={{top: `calc(50% + ${RULER_TOP / 2}px)`}}
                  className="absolute right-1.5 z-10 inline-flex -translate-y-1/2 items-center gap-0.5 rounded border border-white/10 bg-zinc-950/60 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300 opacity-45 transition hover:border-sky-400/60 hover:bg-zinc-900/90 hover:text-white hover:opacity-100"
                >
                  <span>{focusNeighbors.E}</span>
                  <ArrowRight className="size-2.5" />
                </button>
              )}
            </>
          )}

          <div
            ref={hoverStatusElRef}
            data-empire-footer-status="true"
            className="pointer-events-none absolute bottom-2 left-12 z-10 rounded-md bg-zinc-950/80 px-2 py-0.5 font-mono text-[10px] text-zinc-300 ring-1 ring-white/10"
          >
            {formatCanvasFooterText({focusRoom: liveFocusRoom, hoveredTile: null, hoveredRoom: null, roomObj: null})}
          </div>

          {!liveFocusRoom && hoverState && hoverTooltipData && (
            <EmpireMapHoverCard
              data={hoverTooltipData}
              pointer={{x: hoverState.x, y: hoverState.y}}
              viewportSize={{width: hoverState.width, height: hoverState.height}}
            />
          )}
        </div>

        {/* Compact Right Tool & Detail / Live Inspector Panel */}
        <div className="flex min-h-0 flex-col gap-2.5 overflow-y-auto pr-0.5">
          {liveFocusRoom && (
            <div className="flex shrink-0 items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px]">
              <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
                <button
                  type="button"
                  onClick={() => setRightPanelMode('inspector')}
                  className={cn(
                    'rounded px-2 py-1 font-medium transition-colors',
                    rightPanelMode === 'inspector' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  1:1 实体检视
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelMode('map')}
                  className={cn(
                    'rounded px-2 py-1 font-medium transition-colors',
                    rightPanelMode === 'map' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  图层与跳转
                </button>
              </div>
              <div className="flex items-center gap-1">
                {onOpenPlanSim && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-[11px]"
                    data-live-open-plansim="true"
                    onClick={() => onOpenPlanSim(liveFocusRoom, activeShard)}
                  >
                    <MapIcon className="size-3" />
                    <span>规划</span>
                  </Button>
                )}
                {onOpenRoom && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-[11px]"
                    data-live-open-drawer="true"
                    onClick={() => onOpenRoom(liveFocusRoom, activeShard)}
                  >
                    <ExternalLink className="size-3" />
                    <span>抽屉</span>
                  </Button>
                )}
              </div>
            </div>
          )}

          {liveFocusRoom && rightPanelMode === 'inspector' ? (
            <LiveRoomInspector
              roomName={liveFocusRoom}
              roomState={liveRoomState}
              terrain={liveRoomTerrain}
              selfUserId={liveSelfUserId}
              selectedTile={selectedTile}
              className="flex-1"
            />
          ) : (
            <>
              {/* Selected Room Detail */}
              <Card className="gap-3 py-3.5 text-xs" data-empire-room-detail={selectedRoom || ''}>
                <CardHeader className="px-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <CardTitle className="font-mono text-sm font-semibold">
                        {selectedRoom || '未选中房间'}
                      </CardTitle>
                      {selectedRoom && selectedRoomObj ? (
                        <Badge
                          variant={
                            selectedRoomObj.role === 'owned'
                              ? 'success'
                              : selectedRoomObj.role === 'hostile'
                                ? 'destructive'
                                : 'secondary'
                          }
                        >
                          {(ROLE_META[selectedRoomObj.role] || ROLE_META.neutral).label}
                        </Badge>
                      ) : selectedRoom ? (() => {
                        const kind = classifyRoomKindByName(selectedRoom);
                        const label = kind === 'highway'
                          ? '过道房间'
                          : kind === 'center'
                            ? '中心房'
                            : kind === 'sk'
                              ? '守卫巢穴'
                              : '未侦察';
                        return <Badge variant="outline">{label}</Badge>;
                      })() : null}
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
                </CardHeader>

                <CardContent className="px-3.5">
                  {selectedRoom ? (
                    <div className="space-y-2.5">
                      {selectedRoomObj ? (
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg border border-border bg-muted/25 p-2.5 text-[11px]">
                          <div className="flex justify-between gap-1">
                            <span className="text-muted-foreground">房主</span>
                            <span className="truncate font-mono text-foreground">{selectedRoomObj.owner || selectedRoomObj.reservedBy || '无主'}</span>
                          </div>
                          <div className="flex justify-between gap-1">
                            <span className="text-muted-foreground">等级/类型</span>
                            <span className="font-mono text-foreground tabular-nums">
                              {selectedRoomObj.rcl > 0 ? `RCL ${selectedRoomObj.rcl}` : (KIND_LABELS[selectedRoomObj.kind] || selectedRoomObj.kind)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-1">
                            <span className="text-muted-foreground">矿物</span>
                            <span className="font-mono text-foreground">{selectedRoomObj.mineral ? selectedRoomObj.mineral.type : '—'}</span>
                          </div>
                          <div className="flex justify-between gap-1">
                            <span className="text-muted-foreground">状态</span>
                            <span className="font-mono text-foreground">{STATUS_LABELS[selectedRoomObj.mapStatus] || selectedRoomObj.mapStatus}</span>
                          </div>
                          {selectedRoomObj.expansionScore > 0 && (
                            <div className="flex justify-between gap-1">
                              <span className="text-muted-foreground">扩房评分</span>
                              <span className="font-mono font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                                {selectedRoomObj.expansionScore.toFixed(2)}
                              </span>
                            </div>
                          )}
                          {selectedRoomObj.remoteNetValue != null && (
                            <div className="flex justify-between gap-1">
                              <span className="text-muted-foreground">外矿净收益</span>
                              <span className="font-mono text-sky-600 tabular-nums dark:text-sky-400">
                                {selectedRoomObj.remoteNetValue.toFixed(2)}/t
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg border border-border bg-muted/25 p-2.5 text-[11px]">
                          <div className="flex justify-between gap-1">
                            <span className="text-muted-foreground">所有者</span>
                            <span className="truncate font-mono text-foreground">
                              {selectedViewportStat?.own?.username || (selectedViewportStat?.own ? selectedViewportStat.own.user : '无主')}
                            </span>
                          </div>
                          <div className="flex justify-between gap-1">
                            <span className="text-muted-foreground">等级/类型</span>
                            <span className="font-mono text-foreground tabular-nums">
                              {selectedViewportStat?.own?.level > 0
                                ? `RCL ${selectedViewportStat.own.level}`
                                : selectedViewportStat?.own
                                  ? '已预订'
                                  : (KIND_LABELS[classifyRoomKindByName(selectedRoom)] || '常规房')}
                            </span>
                          </div>
                          <div className="flex justify-between gap-1">
                            <span className="text-muted-foreground">矿物</span>
                            <span className="font-mono text-foreground">
                              {selectedViewportStat?.mineral?.type || selectedDetail?.stats?.mineralType || '—'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-1">
                            <span className="text-muted-foreground">状态</span>
                            <span className="font-mono text-foreground">
                              {selectedViewportStat?.status
                                ? (STATUS_LABELS[selectedViewportStat.status] || selectedViewportStat.status)
                                : detailLoading
                                  ? '读取中…'
                                  : selectedDetail
                                    ? '已同步'
                                    : '正常'}
                            </span>
                          </div>
                        </div>
                      )}

                      {detailError && (
                        <Alert variant="destructive">
                          <AlertDescription>详情加载异常：{detailError}</AlertDescription>
                        </Alert>
                      )}

                      {selectedDetail?.stats && (
                        <div
                          data-empire-room-stats="true"
                          className="grid grid-cols-3 gap-1.5 rounded-lg border border-border bg-muted/35 p-2 font-mono text-[10px] text-foreground tabular-nums"
                        >
                          <div>母巢 {selectedDetail.stats.spawns ?? 0}</div>
                          <div>塔 {selectedDetail.stats.towers ?? 0}</div>
                          <div>能量源 {selectedDetail.stats.sources ?? 0}</div>
                          <div>城墙 {selectedDetail.stats.ramparts ?? 0}</div>
                          <div>建筑墙 {selectedDetail.stats.walls ?? 0}</div>
                          <div>扩展 {selectedDetail.stats.extensions ?? 0}</div>
                          <div>仓库 {formatRoomStoreEnergy(selectedDetail.stats.storageEnergy, selectedDetail.stats.hasStorage)}</div>
                          <div>终端 {formatRoomStoreEnergy(selectedDetail.stats.terminalEnergy)}</div>
                          <div>实验室 {selectedDetail.stats.labs ?? 0}</div>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          className="w-full"
                          data-empire-live-room={selectedRoom}
                          onClick={() => enterLiveFocusRoom(selectedRoom, {saveCurrentView: true})}
                        >
                          <Radio className="size-3.5" />
                          <span>进入 1:1 实时房间</span>
                        </Button>
                        {onOpenPlanSim && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            data-empire-sim-room={selectedRoom}
                            onClick={() => onOpenPlanSim(selectedRoom, activeShard)}
                          >
                            <MapIcon className="size-3.5" />
                            <span>在规划器中模拟此房</span>
                          </Button>
                        )}
                        {onOpenRoom && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-empire-drawer-room={selectedRoom}
                            onClick={() => onOpenRoom(selectedRoom, activeShard)}
                          >
                            <ExternalLink className="size-3.5" />
                            <span>详情抽屉</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="py-4 text-center text-muted-foreground">
                      点击左侧大地图任意房间查看详情
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Layer Toggles & Legend */}
              <Card className="gap-2.5 py-3.5 text-xs">
                <CardHeader className="px-3.5">
                  <CardTitle className="flex items-center gap-1.5 text-xs font-semibold">
                    <Layers className="size-3.5 text-muted-foreground" />
                    <span>图层显示与图例</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 px-3.5">
                  {/* Group 0: Official Display Mode */}
                  <div className="space-y-1.5" data-layer-group="official-display">
                    <div className="text-[11px] font-medium text-muted-foreground">官方显示模式</div>
                    <Select
                      value={displayMode}
                      onValueChange={nextMode => {
                        setDisplayMode(nextMode);
                        scheduleLiveCanvasDraw();
                      }}
                    >
                      <SelectTrigger
                        size="sm"
                        data-empire-panel-display-mode={displayMode}
                        className="h-7 w-full justify-between px-2.5 text-[11px]"
                      >
                        <span className="truncate font-medium text-foreground">{activeDisplayModeMeta.label}</span>
                      </SelectTrigger>
                      <SelectContent className="max-h-80 w-64">
                        <SelectGroup>
                          <SelectLabel>官方基础视图</SelectLabel>
                          {basicDisplayModes.map(mode => (
                            <SelectItem key={mode.id} value={mode.id}>
                              {mode.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                        <SelectSeparator />
                        <SelectGroup>
                          <SelectLabel>周期统计热力</SelectLabel>
                          {statDisplayModes.map(mode => (
                            <SelectItem key={mode.id} value={mode.id}>
                              {mode.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Group 1: Base Map */}
                  <div className="space-y-1.5" data-layer-group="base">
                    <div className="text-[11px] font-medium text-muted-foreground">基础底图</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {BASE_LAYER_CONFIG.map(layer => (
                        <label
                          key={layer.id}
                          className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-muted/25 px-2 py-1.5 text-[11px] hover:bg-accent/40"
                        >
                          <Checkbox
                            data-empire-layer={layer.id}
                            checked={Boolean(layers[layer.id])}
                            onCheckedChange={checked => setLayers(prev => ({...prev, [layer.id]: Boolean(checked)}))}
                          />
                          <span className="size-2 shrink-0 rounded-xs" style={{backgroundColor: layer.color}} />
                          <span className="truncate text-foreground">{layer.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Group 2: Game Overlays */}
                  <div className="space-y-1.5 border-t border-border pt-2.5" data-layer-group="game">
                    <div className="text-[11px] font-medium text-muted-foreground">游戏覆盖层（官方 / Bot 绘制）</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-muted/25 px-2 py-1.5 text-[11px] hover:bg-accent/40">
                        <Checkbox
                          data-empire-layer="mapVisual"
                          checked={Boolean(layers.mapVisual)}
                          onCheckedChange={checked => setLayers(prev => ({...prev, mapVisual: Boolean(checked)}))}
                        />
                        <span className="size-2 shrink-0 rounded-xs" style={{backgroundColor: '#facc15'}} />
                        <span className="truncate text-foreground">大地图 MapVisual</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-muted/25 px-2 py-1.5 text-[11px] hover:bg-accent/40">
                        <Checkbox
                          data-empire-layer="roomVisual"
                          checked={Boolean(showRoomVisual)}
                          onCheckedChange={checked => setShowRoomVisual(Boolean(checked))}
                        />
                        <span className="size-2 shrink-0 rounded-xs" style={{backgroundColor: '#38bdf8'}} />
                        <span className="truncate text-foreground">1:1 房间 RoomVisual</span>
                      </label>
                    </div>
                  </div>

                  {/* Group 3: Panel Overlays (with master switch) */}
                  <div className="space-y-1.5 border-t border-border pt-2.5" data-layer-group="panel">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-foreground">
                        <Checkbox
                          data-empire-layer="panelOverlaysEnabled"
                          checked={panelOverlaysEnabled}
                          onCheckedChange={checked => {
                            setPanelOverlaysEnabled(Boolean(checked));
                            scheduleLiveCanvasDraw();
                          }}
                        />
                        <span>面板覆盖层（策略分析自绘）</span>
                      </label>
                      {!panelOverlaysEnabled && (
                        <Badge variant="outline" className="h-4 px-1.5 text-[10px] text-muted-foreground">
                          总开关已关闭
                        </Badge>
                      )}
                    </div>

                    <div
                      className={cn(
                        'grid grid-cols-2 gap-1.5 transition-opacity',
                        !panelOverlaysEnabled && 'pointer-events-none opacity-45',
                      )}
                    >
                      {PANEL_LAYER_CONFIG.map(layer => (
                        <label
                          key={layer.id}
                          className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-muted/25 px-2 py-1.5 text-[11px] hover:bg-accent/40"
                        >
                          <Checkbox
                            data-empire-layer={layer.id}
                            disabled={!panelOverlaysEnabled}
                            checked={Boolean(layers[layer.id])}
                            onCheckedChange={checked => setLayers(prev => ({...prev, [layer.id]: Boolean(checked)}))}
                          />
                          <span className="size-2 shrink-0 rounded-xs" style={{backgroundColor: layer.color}} />
                          <span className="truncate text-foreground">{layer.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div
                    className={cn(
                      'border-t border-border pt-2.5 transition-opacity',
                      !panelOverlaysEnabled && 'opacity-45',
                    )}
                    data-empire-link-legend="true"
                  >
                    <div className="mb-1.5 text-[11px] font-medium text-muted-foreground">连线图例</div>
                    <div className="grid grid-cols-2 gap-x-2.5 gap-y-1">
                      {LINK_LEGEND_ITEMS.map(item => (
                        <div key={item.kind} className="flex items-center gap-1.5 text-[11px] text-foreground">
                          <svg width="22" height="8" viewBox="0 0 22 8" className="shrink-0" aria-hidden="true">
                            <line
                              x1="1"
                              y1="4"
                              x2="21"
                              y2="4"
                              stroke={item.color}
                              strokeWidth="2.2"
                              strokeDasharray={item.dashed ? '4 2.5' : undefined}
                              strokeLinecap="round"
                            />
                          </svg>
                          <span className="truncate">{item.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Quick Jump Lists */}
              <Card className="gap-2.5 py-3.5 text-xs">
                <CardContent className="space-y-2.5 px-3.5">
                  <Tabs value={quickTab} onValueChange={setQuickTab}>
                    <TabsList className="w-full">
                      <TabsTrigger value="owned" className="text-[11px]">主房({ownedRooms.length})</TabsTrigger>
                      <TabsTrigger value="alerts" className="text-[11px]">战情({alertRooms.length})</TabsTrigger>
                      <TabsTrigger value="expand" className="text-[11px]">扩房({expandCandidates.length})</TabsTrigger>
                    </TabsList>
                  </Tabs>

                  <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
                    {quickTab === 'owned' && (
                      ownedRooms.length ? ownedRooms.map(r => (
                        <button
                          key={r.roomName}
                          type="button"
                          onClick={() => focusRoom(r.roomName)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left transition-colors',
                            selectedRoom === r.roomName
                              ? 'border-emerald-500/40 bg-emerald-500/10'
                              : 'border-border bg-muted/25 hover:bg-accent/50',
                          )}
                        >
                          <span className="font-mono font-semibold text-foreground">{r.roomName}</span>
                          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            RCL{r.rcl}{r.mineral ? ` · ${r.mineral.type}` : ''}
                          </span>
                        </button>
                      )) : <div className="py-3 text-center text-muted-foreground">暂无己方主房</div>
                    )}

                    {quickTab === 'alerts' && (
                      alertRooms.length ? alertRooms.map(r => (
                        <button
                          key={r.roomName}
                          type="button"
                          onClick={() => focusRoom(r.roomName)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left transition-colors',
                            selectedRoom === r.roomName
                              ? 'border-rose-500/40 bg-rose-500/10'
                              : 'border-border bg-muted/25 hover:bg-accent/50',
                          )}
                        >
                          <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">{r.roomName}</span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {r.hasInvaderCore ? '入侵核心' : r.enemySquads?.length ? `${r.enemySquads.length} 敌队` : '受袭'}
                          </span>
                        </button>
                      )) : <div className="py-3 text-center text-muted-foreground">当前无战情告警</div>
                    )}

                    {quickTab === 'expand' && (
                      expandCandidates.length ? expandCandidates.map(item => (
                        <button
                          key={item.roomName}
                          type="button"
                          onClick={() => focusRoom(item.roomName)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left transition-colors',
                            selectedRoom === item.roomName
                              ? 'border-emerald-500/40 bg-emerald-500/10'
                              : 'border-border bg-muted/25 hover:bg-accent/50',
                          )}
                        >
                          <span className="font-mono font-semibold text-foreground">{item.roomName}</span>
                          <span className="font-mono text-[11px] text-emerald-600 tabular-nums dark:text-emerald-400">
                            {item.score.toFixed(2)}{item.mineral ? ` · ${item.mineral}` : ''}
                          </span>
                        </button>
                      )) : <div className="py-3 text-center text-muted-foreground">暂无扩房候选</div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
