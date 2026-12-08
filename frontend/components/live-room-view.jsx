import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ExternalLink,
  Eye,
  EyeOff,
  Map as MapIcon,
  Maximize2,
  Pause,
  Play,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {Alert, AlertDescription} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Progress} from '@/components/ui/progress';
import {ScrollArea} from '@/components/ui/scroll-area';
import {Separator} from '@/components/ui/separator';
import {
  applyClientRoomDelta,
  buildBadgeUrlMap,
  computeNeighborRoomName,
  parseRoomFlags,
  screenToRoomTile,
  selectObjectsAtTile,
  summarizeRoomObject,
} from '@/lib/live-room-helpers';
import {drawFallbackRoomCanvas, drawRoomVisualOverlay} from '@/lib/live-room-visual-renderer';
import {buildRendererTerrainObjects, prepareRendererState, SCREEPS_RESOURCE_MAP} from '@/lib/screeps-renderer-assets';
import {formatHits, formatNumber, getResourceStyle} from '@/lib/format';
import {decodeTerrainMask, getTerrainLabel, isValidTerrainString, seedRoomTerrainCache} from '@/lib/terrain-cache';
import {cn} from '@/lib/utils';

const VIEW_BOX = 5000;
const CELL_SIZE = 100;
const MIN_TILE_PX = 6;
const MAX_TILE_PX = 80;

let rendererBundlePromise = null;
let badgeLoaderRegistered = false;

function ensureBadgeSvgLoader(PIXI) {
  if (badgeLoaderRegistered || !PIXI?.extensions) return;
  badgeLoaderRegistered = true;

  PIXI.extensions.add({
    extension: {
      type: PIXI.ExtensionType.LoadParser,
      name: 'screepsBadgeSvgLoader',
    },
    test(url) {
      return typeof url === 'string' && url.includes('/api/live/badge');
    },
    async load(url) {
      try {
        const res = await fetch(url);
        if (!res.ok) return PIXI.Texture.EMPTY;
        let svgText = await res.text();
        if (!svgText || !svgText.includes('<svg')) return PIXI.Texture.EMPTY;
        if (!/\swidth\s*=/.test(svgText)) {
          svgText = svgText.replace('<svg', '<svg width="128" height="128"');
        }
        const blob = new Blob([svgText], {type: 'image/svg+xml'});
        const objectUrl = URL.createObjectURL(blob);
        try {
          const img = await new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error('Badge SVG decode error'));
            image.src = objectUrl;
          });
          return PIXI.Texture.from(img);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      } catch {
        return PIXI.Texture.EMPTY;
      }
    },
  });
}

async function loadOfficialRendererBundle() {
  if (!rendererBundlePromise) {
    rendererBundlePromise = (async () => {
      const rendererMod = await import('@screeps/renderer');
      const GameRenderer = rendererMod.GameRenderer || rendererMod.default || window.GameRenderer;
      const PIXI = rendererMod.PIXI || window.PIXI;
      if (PIXI && typeof window !== 'undefined') {
        window.PIXI = PIXI;
      }
      const metaMod = await import('@screeps/renderer-metadata');
      const metadata = metaMod.default?.objects ? metaMod.default : window.RENDERER_METADATA;
      ensureBadgeSvgLoader(PIXI);
      if (GameRenderer && metadata) {
        GameRenderer.compileMetadata(metadata);
      }
      return {GameRenderer, PIXI, metadata};
    })().catch(err => {
      rendererBundlePromise = null;
      throw err;
    });
  }
  return await rendererBundlePromise;
}

function computeFitCamera(width, height, padding = 14) {
  const safeW = Math.max(200, width || 800);
  const safeH = Math.max(200, height || 600);
  const availW = Math.max(100, safeW - padding * 2);
  const availH = Math.max(100, safeH - padding * 2);
  const tilePx = Math.max(MIN_TILE_PX, Math.min(MAX_TILE_PX, Math.min(availW / 50, availH / 50)));
  return {
    tilePx,
    offsetX: (safeW - tilePx * 50) / 2,
    offsetY: (safeH - tilePx * 50) / 2,
  };
}

const CONNECTION_BADGE = {
  connecting: {label: '连接中', variant: 'outline'},
  active: {label: '实时同步', variant: 'success'},
  reconnecting: {label: '重连中', variant: 'warning'},
  paused: {label: '已暂停', variant: 'secondary'},
  limit: {label: '并发上限 429', variant: 'destructive'},
};

export function LiveRoomView({
  shard = 'shard2',
  roomName,
  onSelectRoom,
  onBack,
  onOpenPlanSim,
  onOpenRoomDrawer,
}) {
  const [roomState, setRoomState] = useState(null);
  const [terrain, setTerrain] = useState(null);
  const [selfUserId, setSelfUserId] = useState(null);
  const [connStatus, setConnStatus] = useState('connecting');
  const [streamError, setStreamError] = useState(null);
  const [renderMode, setRenderMode] = useState('loading');
  const [renderError, setRenderError] = useState(null);
  const [paused, setPaused] = useState(false);
  const [showVisual, setShowVisual] = useState(true);
  const [selectedTile, setSelectedTile] = useState(null);
  const [hoveredTile, setHoveredTile] = useState(null);
  const [selectedObjectId, setSelectedObjectId] = useState(null);
  const [zoomPercent, setZoomPercent] = useState(100);

  const viewportRef = useRef(null);
  const stageHostRef = useRef(null);
  const fallbackCanvasRef = useRef(null);
  const overlayCanvasRef = useRef(null);

  const rendererRef = useRef(null);
  const rendererReadyRef = useRef(false);
  const renderModeRef = useRef('loading');
  const terrainAppliedRef = useRef(false);
  const terrainRef = useRef(null);
  const roomStateRef = useRef(null);
  const selfUserIdRef = useRef(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const showVisualRef = useRef(showVisual);
  showVisualRef.current = showVisual;
  const selectedTileRef = useRef(selectedTile);
  selectedTileRef.current = selectedTile;
  const hoveredTileRef = useRef(hoveredTile);
  hoveredTileRef.current = hoveredTile;
  const lastTickAtRef = useRef(0);
  const prevGameTimeRef = useRef(null);
  const esRef = useRef(null);

  const cameraRef = useRef(computeFitCamera(800, 600));
  const fitTilePxRef = useRef(cameraRef.current.tilePx);
  const dragRef = useRef({active: false, moved: false, startX: 0, startY: 0, originX: 0, originY: 0});

  const syncRendererCamera = useCallback(() => {
    const cam = cameraRef.current;
    const renderer = rendererRef.current;
    if (rendererReadyRef.current && renderer?.app?.stage) {
      const scale = cam.tilePx / CELL_SIZE;
      renderer.zoomLevel = scale;
      renderer.app.stage.position.x = cam.offsetX;
      renderer.app.stage.position.y = cam.offsetY;
    }
    if (viewportRef.current) {
      viewportRef.current.dataset.cameraOffsetX = String(cam.offsetX);
      viewportRef.current.dataset.cameraOffsetY = String(cam.offsetY);
      viewportRef.current.dataset.cameraTilePx = String(cam.tilePx);
    }
    setZoomPercent(Math.round((cam.tilePx / Math.max(1, fitTilePxRef.current)) * 100));
  }, []);

  const drawOverlaysAndFallback = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const width = vp.clientWidth;
    const height = vp.clientHeight;
    if (width <= 0 || height <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);

    if (renderModeRef.current === 'fallback') {
      const fb = fallbackCanvasRef.current;
      if (fb) {
        if (fb.width !== targetW || fb.height !== targetH) {
          fb.width = targetW;
          fb.height = targetH;
          fb.style.width = `${width}px`;
          fb.style.height = `${height}px`;
        }
        const ctx = fb.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawFallbackRoomCanvas(ctx, {
            terrain: terrainRef.current,
            objects: roomStateRef.current?.objects || {},
            flags: roomStateRef.current?.flags || '',
            selfUserId: selfUserIdRef.current,
            camera: cameraRef.current,
            width,
            height,
          });
        }
      }
    }

    const overlay = overlayCanvasRef.current;
    if (overlay) {
      if (overlay.width !== targetW || overlay.height !== targetH) {
        overlay.width = targetW;
        overlay.height = targetH;
        overlay.style.width = `${width}px`;
        overlay.style.height = `${height}px`;
      }
      const octx = overlay.getContext('2d');
      if (octx) {
        octx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawRoomVisualOverlay(octx, {
          visualStr: roomStateRef.current?.visual || '',
          showVisual: showVisualRef.current,
          camera: cameraRef.current,
          selectedTile: selectedTileRef.current,
          hoveredTile: hoveredTileRef.current,
          width,
          height,
        });
      }
    }
  }, []);

  const fitCameraToViewport = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const fit = computeFitCamera(vp.clientWidth, vp.clientHeight);
    fitTilePxRef.current = fit.tilePx;
    cameraRef.current = fit;
    syncRendererCamera();
    drawOverlaysAndFallback();
  }, [syncRendererCamera, drawOverlaysAndFallback]);

  const zoomAt = useCallback((factor, pivotX, pivotY) => {
    const vp = viewportRef.current;
    const cam = cameraRef.current;
    const oldTile = cam.tilePx;
    const nextTile = Math.max(MIN_TILE_PX, Math.min(MAX_TILE_PX, oldTile * factor));
    if (Math.abs(nextTile - oldTile) < 1e-4) return;
    const px = pivotX ?? (vp ? vp.clientWidth / 2 : 400);
    const py = pivotY ?? (vp ? vp.clientHeight / 2 : 300);
    const tileX = (px - cam.offsetX) / oldTile;
    const tileY = (py - cam.offsetY) / oldTile;
    cameraRef.current = {
      tilePx: nextTile,
      offsetX: px - tileX * nextTile,
      offsetY: py - tileY * nextTile,
    };
    syncRendererCamera();
    drawOverlaysAndFallback();
  }, [syncRendererCamera, drawOverlaysAndFallback]);

  const pushStateToRenderer = useCallback((nextState, nextTerrain, nextSelfId, isSnapshot = false) => {
    const renderer = rendererRef.current;
    if (!rendererReadyRef.current || !renderer || renderModeRef.current !== 'webgl') return;

    if (nextSelfId && renderer.world?.options?.gameData) {
      renderer.world.options.gameData.player = nextSelfId;
    }

    if (isValidTerrainString(nextTerrain) && !terrainAppliedRef.current) {
      terrainAppliedRef.current = true;
      renderer.setTerrain(buildRendererTerrainObjects(nextTerrain, roomName));
    }

    if (!nextState) return;

    const nowMs = performance.now();
    let tickDuration = 0;
    if (!isSnapshot && nextState.gameTime !== null && prevGameTimeRef.current !== null && nextState.gameTime > prevGameTimeRef.current) {
      const elapsed = lastTickAtRef.current > 0 ? (nowMs - lastTickAtRef.current) / 1000 : 1;
      tickDuration = Math.max(0.25, Math.min(4, elapsed));
    }
    if (nextState.gameTime !== null && nextState.gameTime !== prevGameTimeRef.current) {
      lastTickAtRef.current = nowMs;
      prevGameTimeRef.current = nextState.gameTime;
    }

    try {
      const prepared = prepareRendererState({
        objects: nextState.objects,
        users: nextState.users,
        flags: nextState.flags,
        gameTime: nextState.gameTime,
        roomName,
      });
      renderer.applyState(prepared, tickDuration);
    } catch (err) {
      // If official renderer fails on an unexpected object shape, switch cleanly to fallback
      setRenderError(`applyState: ${err?.message || String(err)}`);
      renderModeRef.current = 'fallback';
      setRenderMode('fallback');
      try {
        renderer.release();
      } catch {
        // ignore
      }
      rendererRef.current = null;
      rendererReadyRef.current = false;
      if (stageHostRef.current) stageHostRef.current.innerHTML = '';
      drawOverlaysAndFallback();
    }
  }, [roomName, drawOverlaysAndFallback]);

  // Initialize @screeps/renderer per shard/room lifecycle
  useEffect(() => {
    let cancelled = false;
    const host = stageHostRef.current;
    const vp = viewportRef.current;
    if (!host || !vp) return undefined;

    rendererReadyRef.current = false;
    terrainAppliedRef.current = false;
    prevGameTimeRef.current = null;
    lastTickAtRef.current = 0;
    host.innerHTML = '';

    const initWidth = Math.max(200, vp.clientWidth || 800);
    const initHeight = Math.max(200, vp.clientHeight || 600);
    const fit = computeFitCamera(initWidth, initHeight);
    fitTilePxRef.current = fit.tilePx;
    cameraRef.current = fit;
    syncRendererCamera();
    renderModeRef.current = 'loading';
    setRenderMode('loading');
    setRenderError(null);

    (async () => {
      try {
        const {GameRenderer, metadata} = await loadOfficialRendererBundle();
        if (cancelled) return;
        if (!GameRenderer || !metadata || !GameRenderer.isWebGLSupported()) {
          throw new Error('WebGL 不可用');
        }

        const renderer = new GameRenderer({
          size: {width: initWidth, height: initHeight},
          backgroundColor: 0x0b0e14,
          autoFocus: false,
          autoStart: true,
          resourceMap: SCREEPS_RESOURCE_MAP,
          worldConfigs: {
            ROOM_SIZE: 50,
            CELL_SIZE,
            HALF_CELL_SIZE: CELL_SIZE / 2,
            VIEW_BOX,
            RENDER_SIZE: {width: 2048, height: 2048},
            ATTACK_PENETRATION: 10,
            BADGE_URL: '/api/live/badge?username=%1',
            metadata,
            lighting: 'normal',
            userOwnerColor: true,
            userFlagColor: true,
            gameData: {
              player: selfUserIdRef.current,
              swampTexture: 'animated',
              showFlagsNames: true,
              showCreepSpeech: true,
              showMyNames: {spawns: true, creeps: true},
              showEnemyNames: {spawns: true, creeps: true},
            },
          },
        });

        rendererRef.current = renderer;
        await renderer.init(host);
        if (cancelled) {
          renderer.release();
          return;
        }

        const canvas = renderer.app?.view;
        if (canvas) {
          canvas.style.display = 'block';
          canvas.addEventListener('webglcontextlost', evt => {
            evt.preventDefault();
            if (cancelled) return;
            renderModeRef.current = 'fallback';
            setRenderMode('fallback');
            try {
              renderer.release();
            } catch {
              // ignore
            }
            rendererRef.current = null;
            rendererReadyRef.current = false;
            host.innerHTML = '';
            drawOverlaysAndFallback();
          });
        }

        rendererReadyRef.current = true;
        renderModeRef.current = 'webgl';
        setRenderMode('webgl');
        syncRendererCamera();
        pushStateToRenderer(roomStateRef.current, terrainRef.current, selfUserIdRef.current, true);
        drawOverlaysAndFallback();
      } catch (err) {
        if (cancelled) return;
        setRenderError(err?.message || String(err));
        renderModeRef.current = 'fallback';
        setRenderMode('fallback');
        rendererRef.current = null;
        rendererReadyRef.current = false;
        host.innerHTML = '';
        syncRendererCamera();
        drawOverlaysAndFallback();
      }
    })();

    return () => {
      cancelled = true;
      rendererReadyRef.current = false;
      const r = rendererRef.current;
      rendererRef.current = null;
      if (r) {
        try {
          r.release();
        } catch {
          // ignore
        }
      }
      if (host) host.innerHTML = '';
    };
  }, [shard, roomName, syncRendererCamera, pushStateToRenderer, drawOverlaysAndFallback]);

  // Subscribe to /api/live/room-stream SSE
  useEffect(() => {
    if (!shard || !roomName) return undefined;

    roomStateRef.current = null;
    terrainRef.current = null;
    terrainAppliedRef.current = false;
    setRoomState(null);
    setTerrain(null);
    setSelectedTile(null);
    setSelectedObjectId(null);
    setStreamError(null);

    if (paused) {
      setConnStatus('paused');
      return undefined;
    }

    if (typeof EventSource === 'undefined') {
      setConnStatus('reconnecting');
      return undefined;
    }

    setConnStatus('connecting');
    const url = `/api/live/room-stream?shard=${encodeURIComponent(shard)}&room=${encodeURIComponent(roomName)}`;
    const es = new EventSource(url);
    esRef.current = es;

    es.addEventListener('connected', evt => {
      if (esRef.current !== es) return;
      try {
        const payload = JSON.parse(evt.data);
        if (payload?.selfUserId) {
          selfUserIdRef.current = payload.selfUserId;
          setSelfUserId(payload.selfUserId);
        }
        setConnStatus('active');
        setStreamError(null);
      } catch {
        // ignore
      }
    });

    es.addEventListener('room_snapshot', evt => {
      if (esRef.current !== es) return;
      try {
        const payload = JSON.parse(evt.data);
        if (payload?.selfUserId) {
          selfUserIdRef.current = payload.selfUserId;
          setSelfUserId(payload.selfUserId);
        }
        if (isValidTerrainString(payload?.terrain)) {
          terrainRef.current = payload.terrain;
          setTerrain(payload.terrain);
          seedRoomTerrainCache(roomName, shard, payload.terrain);
        }
        const nextState = applyClientRoomDelta(null, {
          gameTime: payload.gameTime ?? null,
          objects: payload.objects || {},
          users: payload.users || {},
          flags: payload.flags ?? '',
          visual: payload.visual ?? '',
          info: payload.info || {},
        });
        roomStateRef.current = nextState;
        setRoomState(nextState);
        setConnStatus('active');
        setStreamError(null);
        pushStateToRenderer(nextState, terrainRef.current, selfUserIdRef.current, true);
        drawOverlaysAndFallback();
      } catch {
        // ignore
      }
    });

    es.addEventListener('room_delta', evt => {
      if (esRef.current !== es || pausedRef.current) return;
      try {
        const payload = JSON.parse(evt.data);
        const delta = payload?.delta || {};
        if (payload?.gameTime !== undefined && delta.gameTime === undefined) {
          delta.gameTime = payload.gameTime;
        }
        const nextState = applyClientRoomDelta(roomStateRef.current, delta);
        roomStateRef.current = nextState;
        setRoomState(nextState);
        setConnStatus('active');
        pushStateToRenderer(nextState, terrainRef.current, selfUserIdRef.current, false);
        drawOverlaysAndFallback();
      } catch {
        // ignore
      }
    });

    es.onerror = async () => {
      if (esRef.current !== es) return;
      try {
        const statusRes = await fetch('/api/live/status');
        if (statusRes.ok) {
          const st = await statusRes.json();
          if (st?.activeRoomChannels >= 4 && !st?.activeRooms?.includes(`${shard}/${roomName}`)) {
            setConnStatus('limit');
            setStreamError('实时房间订阅数已达服务端上限 (429)，请关闭其他观战标签页后重试');
            es.close();
            if (esRef.current === es) esRef.current = null;
            return;
          }
        }
      } catch {
        // ignore probe error
      }
      if (esRef.current === es) {
        setConnStatus('reconnecting');
      }
    };

    return () => {
      if (esRef.current === es) {
        esRef.current = null;
      }
      es.close();
    };
  }, [shard, roomName, paused, pushStateToRenderer, drawOverlaysAndFallback]);

  // ResizeObserver
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      const width = vp.clientWidth;
      const height = vp.clientHeight;
      if (width <= 0 || height <= 0) return;
      if (rendererReadyRef.current && rendererRef.current) {
        rendererRef.current.resize({width, height});
      }
      drawOverlaysAndFallback();
    });
    ro.observe(vp);
    return () => ro.disconnect();
  }, [drawOverlaysAndFallback]);

  // Native non-passive wheel listener for smooth pointer-anchored zoom
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return undefined;
    const handleWheel = e => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top);
    };
    vp.addEventListener('wheel', handleWheel, {passive: false});
    return () => vp.removeEventListener('wheel', handleWheel);
  }, [zoomAt]);

  // Re-draw overlay on visual toggle or selection change
  useEffect(() => {
    drawOverlaysAndFallback();
  }, [showVisual, selectedTile, hoveredTile, drawOverlaysAndFallback]);

  // Esc key returns to empire map (unless a dialog/sheet is open)
  useEffect(() => {
    const handleKeyDown = e => {
      if (e.key !== 'Escape') return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      onBack?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

  const badgeMap = useMemo(() => buildBadgeUrlMap(roomState?.users), [roomState?.users]);

  const allObjectsWithFlags = useMemo(() => {
    const list = Object.entries(roomState?.objects || {}).map(([id, item]) => (
      item && item._id === undefined ? {_id: id, ...item} : item
    ));
    return [...list, ...parseRoomFlags(roomState?.flags, roomName)];
  }, [roomState?.objects, roomState?.flags, roomName]);

  const tileObjects = useMemo(() => {
    if (!selectedTile) return [];
    return selectObjectsAtTile(allObjectsWithFlags, selectedTile.x, selectedTile.y);
  }, [allObjectsWithFlags, selectedTile]);

  useEffect(() => {
    if (!tileObjects.length) {
      setSelectedObjectId(null);
      return;
    }
    const stillExists = tileObjects.some(o => (o._id || `${o.type}:${o.x}:${o.y}`) === selectedObjectId);
    if (!stillExists) {
      const first = tileObjects[0];
      setSelectedObjectId(first._id || `${first.type}:${first.x}:${first.y}`);
    }
  }, [tileObjects, selectedObjectId]);

  const activeObject = useMemo(() => {
    if (!tileObjects.length) return null;
    return tileObjects.find(o => (o._id || `${o.type}:${o.x}:${o.y}`) === selectedObjectId) || tileObjects[0];
  }, [tileObjects, selectedObjectId]);

  const activeSummary = useMemo(
    () => (activeObject ? summarizeRoomObject(activeObject, roomState?.users, roomState?.gameTime) : null),
    [activeObject, roomState?.users, roomState?.gameTime],
  );

  const selectedTerrainLabel = useMemo(() => {
    if (!selectedTile || !isValidTerrainString(terrain)) return null;
    const mask = decodeTerrainMask(terrain.charCodeAt(selectedTile.y * 50 + selectedTile.x));
    return getTerrainLabel(mask);
  }, [selectedTile, terrain]);

  const roomQuickStats = useMemo(() => {
    const objs = Object.values(roomState?.objects || {});
    let creeps = 0;
    let hostiles = 0;
    let towers = 0;
    let spawns = 0;
    let controller = null;
    let storage = null;
    let terminal = null;
    for (const o of objs) {
      if (!o) continue;
      if (o.type === 'creep' || o.type === 'powerCreep') {
        if (selfUserId && o.user === selfUserId) creeps++;
        else hostiles++;
      } else if (o.type === 'tower') towers++;
      else if (o.type === 'spawn') spawns++;
      else if (o.type === 'controller') controller = o;
      else if (o.type === 'storage') storage = o;
      else if (o.type === 'terminal') terminal = o;
    }
    return {
      total: objs.length,
      creeps,
      hostiles,
      towers,
      spawns,
      rcl: controller?.level ?? null,
      storageEnergy: storage?.store?.energy ?? null,
      terminalEnergy: terminal?.store?.energy ?? null,
    };
  }, [roomState?.objects, selfUserId]);

  const neighbors = useMemo(() => ({
    N: computeNeighborRoomName(roomName, 0, -1),
    S: computeNeighborRoomName(roomName, 0, 1),
    W: computeNeighborRoomName(roomName, -1, 0),
    E: computeNeighborRoomName(roomName, 1, 0),
  }), [roomName]);

  const statusBadge = CONNECTION_BADGE[connStatus] || CONNECTION_BADGE.connecting;

  return (
    <div className="flex h-full min-h-[620px] flex-col gap-3 lg:min-h-0" data-view="live-room" data-live-room={roomName}>
      {/* Top Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-live-back="true"
            onClick={() => onBack?.()}
          >
            <ArrowLeft className="size-3.5" />
            <span>返回大地图</span>
          </Button>

          <Separator orientation="vertical" className="hidden h-5 sm:block" />

          <div className="flex items-center gap-1.5">
            <Badge variant="info" className="font-mono text-xs">{shard}</Badge>
            <span className="font-mono text-sm font-semibold text-foreground">{roomName}</span>
          </div>

          <Badge variant="secondary" className="font-mono text-xs tabular-nums" data-live-tick="true">
            {roomState?.gameTime != null ? `#${roomState.gameTime.toLocaleString('zh-CN')}` : '首帧同步'}
          </Badge>

          <Badge variant={statusBadge.variant} data-live-connection={connStatus}>
            {statusBadge.label}
          </Badge>

          <Badge
            variant={renderMode === 'fallback' ? 'warning' : 'outline'}
            data-live-render-mode={renderMode}
            data-live-render-error={renderError || ''}
            title={renderError || undefined}
          >
            {renderMode === 'fallback'
              ? 'Canvas 2D 回退模式'
              : renderMode === 'webgl'
                ? 'WebGL 1:1'
                : '初始化渲染器…'}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant={showVisual ? 'secondary' : 'outline'}
            size="sm"
            data-live-toggle-visual="true"
            onClick={() => setShowVisual(v => !v)}
          >
            {showVisual ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
            <span>RoomVisual</span>
          </Button>

          <Button
            type="button"
            variant={paused ? 'secondary' : 'outline'}
            size="sm"
            data-live-toggle-pause="true"
            onClick={() => setPaused(p => !p)}
          >
            {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
            <span>{paused ? '恢复画面' : '暂停'}</span>
          </Button>

          <div className="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5">
            <button
              type="button"
              onClick={() => zoomAt(0.8)}
              className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-background hover:text-foreground"
              title="缩小"
            >
              <ZoomOut className="size-3.5" />
            </button>
            <span className="min-w-12 px-1.5 text-center font-mono text-[11px] text-foreground tabular-nums">
              {zoomPercent}%
            </span>
            <button
              type="button"
              onClick={() => zoomAt(1.25)}
              className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-background hover:text-foreground"
              title="放大"
            >
              <ZoomIn className="size-3.5" />
            </button>
          </div>

          <Button type="button" variant="outline" size="sm" onClick={fitCameraToViewport} title="适应窗口">
            <Maximize2 className="size-3.5" />
            <span className="hidden sm:inline">适应</span>
          </Button>

          {onOpenPlanSim && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-live-open-plansim="true"
              onClick={() => onOpenPlanSim(roomName, shard)}
            >
              <MapIcon className="size-3.5" />
              <span className="hidden md:inline">规划模拟</span>
            </Button>
          )}

          {onOpenRoomDrawer && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-live-open-drawer="true"
              onClick={() => onOpenRoomDrawer(roomName, shard)}
            >
              <ExternalLink className="size-3.5" />
              <span className="hidden md:inline">房间详情抽屉</span>
            </Button>
          )}
        </div>
      </div>

      {streamError && (
        <Alert variant="destructive" className="shrink-0">
          <AlertDescription>{streamError}</AlertDescription>
        </Alert>
      )}

      {/* Main Split: 1:1 Stage + Right Object Inspector */}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div
          ref={viewportRef}
          data-live-viewport="true"
          className="relative min-h-[420px] select-none overflow-hidden rounded-xl border border-border bg-[#0b0e14] lg:min-h-0"
          onMouseDown={e => {
            if (e.button !== 0) return;
            dragRef.current = {
              active: true,
              moved: false,
              startX: e.clientX,
              startY: e.clientY,
              originX: cameraRef.current.offsetX,
              originY: cameraRef.current.offsetY,
            };
          }}
          onMouseMove={e => {
            if (dragRef.current.active) {
              const dx = e.clientX - dragRef.current.startX;
              const dy = e.clientY - dragRef.current.startY;
              if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true;
              cameraRef.current = {
                ...cameraRef.current,
                offsetX: dragRef.current.originX + dx,
                offsetY: dragRef.current.originY + dy,
              };
              syncRendererCamera();
              drawOverlaysAndFallback();
              return;
            }
            const rect = viewportRef.current?.getBoundingClientRect();
            const tile = rect ? screenToRoomTile(e.clientX, e.clientY, rect, cameraRef.current) : null;
            const prev = hoveredTileRef.current;
            if ((tile?.x ?? -1) !== (prev?.x ?? -1) || (tile?.y ?? -1) !== (prev?.y ?? -1)) {
              setHoveredTile(tile);
            }
          }}
          onMouseUp={e => {
            const wasDrag = dragRef.current.moved;
            dragRef.current.active = false;
            if (wasDrag) return;
            const rect = viewportRef.current?.getBoundingClientRect();
            const tile = rect ? screenToRoomTile(e.clientX, e.clientY, rect, cameraRef.current) : null;
            if (tile) {
              setSelectedTile(tile);
            }
          }}
          onMouseLeave={() => {
            dragRef.current.active = false;
            setHoveredTile(null);
          }}
        >
          {/* Official WebGL @screeps/renderer canvas host */}
          <div ref={stageHostRef} className="absolute inset-0" data-live-webgl-host="true" />

          {/* Canvas 2D Fallback Layer (visible only when WebGL fails) */}
          <canvas
            ref={fallbackCanvasRef}
            data-live-fallback-canvas="true"
            className={cn('pointer-events-none absolute inset-0', renderMode !== 'fallback' && 'hidden')}
          />

          {/* RoomVisual + Tile Selection Overlay */}
          <canvas
            ref={overlayCanvasRef}
            data-live-overlay-canvas="true"
            className="pointer-events-none absolute inset-0"
          />

          {/* N / S / W / E Neighbor Room Jump Buttons */}
          {neighbors.N && (
            <button
              type="button"
              data-live-neighbor="N"
              onMouseDown={e => e.stopPropagation()}
              onClick={e => { e.stopPropagation(); onSelectRoom?.(neighbors.N); }}
              className="absolute top-2 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-zinc-900/85 px-2.5 py-1 font-mono text-[11px] text-zinc-200 shadow backdrop-blur transition hover:border-sky-400/60 hover:bg-zinc-800 hover:text-white"
            >
              <ArrowUp className="size-3" />
              <span>{neighbors.N}</span>
            </button>
          )}
          {neighbors.S && (
            <button
              type="button"
              data-live-neighbor="S"
              onMouseDown={e => e.stopPropagation()}
              onClick={e => { e.stopPropagation(); onSelectRoom?.(neighbors.S); }}
              className="absolute bottom-2 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-zinc-900/85 px-2.5 py-1 font-mono text-[11px] text-zinc-200 shadow backdrop-blur transition hover:border-sky-400/60 hover:bg-zinc-800 hover:text-white"
            >
              <ArrowDown className="size-3" />
              <span>{neighbors.S}</span>
            </button>
          )}
          {neighbors.W && (
            <button
              type="button"
              data-live-neighbor="W"
              onMouseDown={e => e.stopPropagation()}
              onClick={e => { e.stopPropagation(); onSelectRoom?.(neighbors.W); }}
              className="absolute top-1/2 left-2 z-10 inline-flex -translate-y-1/2 items-center gap-1 rounded-full border border-white/15 bg-zinc-900/85 px-2 py-1 font-mono text-[11px] text-zinc-200 shadow backdrop-blur transition hover:border-sky-400/60 hover:bg-zinc-800 hover:text-white"
            >
              <ArrowLeft className="size-3" />
              <span>{neighbors.W}</span>
            </button>
          )}
          {neighbors.E && (
            <button
              type="button"
              data-live-neighbor="E"
              onMouseDown={e => e.stopPropagation()}
              onClick={e => { e.stopPropagation(); onSelectRoom?.(neighbors.E); }}
              className="absolute top-1/2 right-2 z-10 inline-flex -translate-y-1/2 items-center gap-1 rounded-full border border-white/15 bg-zinc-900/85 px-2 py-1 font-mono text-[11px] text-zinc-200 shadow backdrop-blur transition hover:border-sky-400/60 hover:bg-zinc-800 hover:text-white"
            >
              <span>{neighbors.E}</span>
              <ArrowRight className="size-3" />
            </button>
          )}

          {/* Coordinate & Help HUD */}
          <div className="pointer-events-none absolute bottom-2 left-3 z-10 flex items-center gap-2 rounded-md bg-zinc-950/85 px-2 py-0.5 font-mono text-[10px] text-zinc-300 ring-1 ring-white/10">
            <span>{hoveredTile ? `(${hoveredTile.x}, ${hoveredTile.y})` : '拖拽平移 · 滚轮缩放 · 点击瓦片检视'}</span>
          </div>
        </div>

        {/* Right Object Inspector Panel */}
        <Card className="flex min-h-0 flex-col gap-0 py-0 text-xs" data-live-inspector="true">
          <CardHeader className="border-b border-border px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="font-mono text-sm font-semibold">
                {selectedTile ? `瓦片 (${selectedTile.x}, ${selectedTile.y})` : `${roomName} 实时态势`}
              </CardTitle>
              {selectedTile && selectedTerrainLabel && (
                <Badge variant="outline">{selectedTerrainLabel}</Badge>
              )}
            </div>
          </CardHeader>

          <ScrollArea className="min-h-0 flex-1">
            <CardContent className="space-y-4 p-4">
              {!selectedTile ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                    <div className="rounded-lg border border-border bg-muted/35 p-2.5">
                      <div className="text-muted-foreground">实体总数</div>
                      <div className="mt-1 text-sm font-semibold">{roomQuickStats.total}</div>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/35 p-2.5">
                      <div className="text-muted-foreground">单位 (己/外)</div>
                      <div className="mt-1 text-sm font-semibold">
                        {roomQuickStats.creeps} / {roomQuickStats.hostiles}
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/35 p-2.5">
                      <div className="text-muted-foreground">母巢 / 塔</div>
                      <div className="mt-1 text-sm font-semibold">
                        {roomQuickStats.spawns} / {roomQuickStats.towers}
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/35 p-2.5">
                      <div className="text-muted-foreground">控制器</div>
                      <div className="mt-1 text-sm font-semibold">
                        {roomQuickStats.rcl != null ? `RCL ${roomQuickStats.rcl}` : '无'}
                      </div>
                    </div>
                  </div>

                  {(roomQuickStats.storageEnergy != null || roomQuickStats.terminalEnergy != null) && (
                    <div className="space-y-1.5 rounded-lg border border-border bg-card p-3 font-mono text-[11px] tabular-nums">
                      {roomQuickStats.storageEnergy != null && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">仓库能量</span>
                          <span>{formatNumber(roomQuickStats.storageEnergy, 'full')}</span>
                        </div>
                      )}
                      {roomQuickStats.terminalEnergy != null && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">终端能量</span>
                          <span>{formatNumber(roomQuickStats.terminalEnergy, 'full')}</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="rounded-lg border border-dashed border-border p-4 text-center text-muted-foreground">
                    点击左侧房间任意瓦片查看建筑、creep、资源与倒计时明细；按 Esc 返回大地图。
                  </div>
                </div>
              ) : tileObjects.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">
                  该瓦片暂无游戏对象（{selectedTerrainLabel || '空地'}）
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Multi-object selector */}
                  {tileObjects.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {tileObjects.map(obj => {
                        const oid = obj._id || `${obj.type}:${obj.x}:${obj.y}`;
                        const sum = summarizeRoomObject(obj, roomState?.users, roomState?.gameTime);
                        const isSelected = oid === (activeObject._id || `${activeObject.type}:${activeObject.x}:${activeObject.y}`);
                        return (
                          <button
                            key={oid}
                            type="button"
                            data-live-object-tab={obj.type}
                            onClick={() => setSelectedObjectId(oid)}
                            className={cn(
                              'rounded-md border px-2 py-1 text-[11px] transition-colors',
                              isSelected
                                ? 'border-amber-500/60 bg-amber-500/15 font-semibold text-foreground'
                                : 'border-border bg-muted/30 text-muted-foreground hover:bg-accent/50',
                            )}
                          >
                            {sum?.title}{sum?.subtitle ? ` · ${sum.subtitle}` : ''}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {activeSummary && (
                    <div className="space-y-3" data-live-object-detail={activeSummary.type}>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-foreground">{activeSummary.title}</div>
                          {activeSummary.subtitle && (
                            <div className="mt-0.5 font-mono text-xs text-muted-foreground">{activeSummary.subtitle}</div>
                          )}
                        </div>
                        {activeSummary.owner && (
                          <div className="flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2 py-0.5">
                            {badgeMap[activeSummary.owner] && (
                              <img
                                src={badgeMap[activeSummary.owner]}
                                alt={activeSummary.owner}
                                className="size-4 rounded-full"
                              />
                            )}
                            <span className="font-mono text-[11px]">{activeSummary.owner}</span>
                          </div>
                        )}
                      </div>

                      {activeSummary.hits && (
                        <div className="space-y-1">
                          <div className="flex justify-between font-mono text-[11px] tabular-nums">
                            <span className="text-muted-foreground">耐久 (Hits)</span>
                            <span>
                              {formatHits(activeSummary.hits.current)}
                              {activeSummary.hits.max ? ` / ${formatHits(activeSummary.hits.max)}` : ''}
                            </span>
                          </div>
                          {activeSummary.hits.max > 0 && (
                            <Progress
                              value={Math.min(100, (activeSummary.hits.current / activeSummary.hits.max) * 100)}
                              indicatorClassName="bg-emerald-500"
                            />
                          )}
                        </div>
                      )}

                      {activeSummary.energy && activeSummary.energy.capacity > 0 && (
                        <div className="space-y-1">
                          <div className="flex justify-between font-mono text-[11px] tabular-nums">
                            <span className="text-muted-foreground">能量</span>
                            <span>
                              {formatNumber(activeSummary.energy.current, 'full')} / {formatNumber(activeSummary.energy.capacity, 'full')}
                            </span>
                          </div>
                          <Progress
                            value={Math.min(100, (activeSummary.energy.current / activeSummary.energy.capacity) * 100)}
                            indicatorClassName="bg-amber-500"
                          />
                        </div>
                      )}

                      {activeSummary.body && (
                        <div className="space-y-1.5 rounded-lg border border-border bg-muted/25 p-2.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-foreground">身体部件 ({activeSummary.body.total})</span>
                            {activeSummary.body.damaged > 0 && (
                              <Badge variant="destructive">受损 {activeSummary.body.damaged}</Badge>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {activeSummary.body.summary}
                          </div>
                          {Object.keys(activeSummary.body.boosts).length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              {Object.entries(activeSummary.body.boosts).map(([boost, count]) => {
                                const st = getResourceStyle(boost);
                                return (
                                  <span key={boost} className={cn('rounded border px-1.5 py-0.5 font-mono text-[10px]', st.bg, st.text, st.border)}>
                                    {boost} ×{count}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      {activeSummary.timers.length > 0 && (
                        <div className="space-y-1 rounded-lg border border-border bg-muted/25 p-2.5">
                          {activeSummary.timers.map((t, idx) => (
                            <div key={idx} className="flex justify-between font-mono text-[11px] tabular-nums">
                              <span className="text-muted-foreground">{t.label}</span>
                              <span>{t.value}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {activeSummary.store.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-foreground">库存资源明细</div>
                          <div className="grid grid-cols-2 gap-1.5">
                            {activeSummary.store.map(({resource, amount}) => {
                              const st = getResourceStyle(resource);
                              return (
                                <div key={resource} className="flex items-center justify-between rounded border border-border bg-card px-2 py-1">
                                  <span className={cn('rounded border px-1 font-mono text-[10px]', st.bg, st.text, st.border)}>
                                    {resource}
                                  </span>
                                  <span className="font-mono text-[11px] tabular-nums">{formatNumber(amount, 'full')}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {activeSummary.details.length > 0 && (
                        <div className="divide-y divide-border/60 rounded-lg border border-border px-2.5">
                          {activeSummary.details.map((row, idx) => (
                            <div key={idx} className="flex items-baseline justify-between gap-3 py-1.5 text-[11px]">
                              <span className="shrink-0 text-muted-foreground">{row.label}</span>
                              <span className="truncate font-mono text-right text-foreground">{row.value}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </ScrollArea>
        </Card>
      </div>
    </div>
  );
}

export default LiveRoomView;
