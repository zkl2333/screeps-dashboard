import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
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
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {Alert, AlertDescription} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Separator} from '@/components/ui/separator';
import {LiveRoomInspector} from '@/components/live-room-inspector';
import {useLiveRoomStream} from '@/hooks/use-live-room-stream';
import {computeNeighborRoomName, screenToRoomTile} from '@/lib/live-room-helpers';
import {drawRoomVisualOverlay} from '@/lib/live-room-visual-renderer';
import {createOfficialGameRenderer, SCREEPS_CELL_SIZE} from '@/lib/official-renderer-loader';
import {buildRendererTerrainObjects, prepareRendererState} from '@/lib/screeps-renderer-assets';
import {isValidTerrainString} from '@/lib/terrain-cache';
import {cn} from '@/lib/utils';

const MIN_TILE_PX = 6;
const MAX_TILE_PX = 80;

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
  const [renderMode, setRenderMode] = useState('loading');
  const [renderError, setRenderError] = useState(null);
  const [rendererEpoch, setRendererEpoch] = useState(0);
  const [paused, setPaused] = useState(false);
  const [showVisual, setShowVisual] = useState(true);
  const [selectedTile, setSelectedTile] = useState(null);
  const [hoveredTile, setHoveredTile] = useState(null);
  const [zoomPercent, setZoomPercent] = useState(100);

  const viewportRef = useRef(null);
  const stageHostRef = useRef(null);
  const overlayCanvasRef = useRef(null);

  const rendererRef = useRef(null);
  const rendererReadyRef = useRef(false);
  const isReleasingRef = useRef(false);
  const listenersRef = useRef(null);
  const renderModeRef = useRef('loading');
  const terrainAppliedRef = useRef(false);
  const showVisualRef = useRef(showVisual);
  showVisualRef.current = showVisual;
  const selectedTileRef = useRef(selectedTile);
  selectedTileRef.current = selectedTile;
  const hoveredTileRef = useRef(hoveredTile);
  hoveredTileRef.current = hoveredTile;
  const lastTickAtRef = useRef(0);
  const prevGameTimeRef = useRef(null);

  const cameraRef = useRef(computeFitCamera(800, 600));
  const fitTilePxRef = useRef(cameraRef.current.tilePx);
  const dragRef = useRef({active: false, moved: false, startX: 0, startY: 0, originX: 0, originY: 0});

  const syncRendererCamera = useCallback(() => {
    const cam = cameraRef.current;
    const renderer = rendererRef.current;
    if (rendererReadyRef.current && renderer?.app?.stage) {
      const scale = cam.tilePx / SCREEPS_CELL_SIZE;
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

  const roomStateRef = useRef(null);
  const terrainRef = useRef(null);
  const selfUserIdRef = useRef(null);

  const releaseCurrentRenderer = useCallback(() => {
    isReleasingRef.current = true;
    const listeners = listenersRef.current;
    listenersRef.current = null;
    if (listeners?.canvas) {
      listeners.canvas.removeEventListener('webglcontextlost', listeners.onLost);
      listeners.canvas.removeEventListener('webglcontextrestored', listeners.onRestored);
    }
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
    if (stageHostRef.current) {
      stageHostRef.current.innerHTML = '';
    }
    isReleasingRef.current = false;
  }, []);

  const drawOverlay = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const width = vp.clientWidth;
    const height = vp.clientHeight;
    if (width <= 0 || height <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);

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
      console.error('[LiveRoomView] applyState failed:', err);
      setRenderError(`applyState: ${err?.message || String(err)}`);
      renderModeRef.current = 'error';
      setRenderMode('error');
      releaseCurrentRenderer();
      drawOverlay();
    }
  }, [roomName, releaseCurrentRenderer, drawOverlay]);

  const {
    roomState,
    terrain,
    selfUserId,
    connStatus,
    streamError,
    roomStateRef: streamStateRef,
    terrainRef: streamTerrainRef,
    selfUserIdRef: streamUserRef,
  } = useLiveRoomStream({
    shard,
    roomName,
    paused,
    onSnapshot: (nextState, nextTerrain, nextUserId) => {
      roomStateRef.current = nextState;
      terrainRef.current = nextTerrain;
      selfUserIdRef.current = nextUserId;
      pushStateToRenderer(nextState, nextTerrain, nextUserId, true);
      drawOverlay();
    },
    onDelta: (nextState, nextTerrain, nextUserId) => {
      roomStateRef.current = nextState;
      terrainRef.current = nextTerrain;
      selfUserIdRef.current = nextUserId;
      pushStateToRenderer(nextState, nextTerrain, nextUserId, false);
      drawOverlay();
    },
  });

  roomStateRef.current = streamStateRef.current;
  terrainRef.current = streamTerrainRef.current;
  selfUserIdRef.current = streamUserRef.current;

  useEffect(() => {
    setSelectedTile(null);
    terrainAppliedRef.current = false;
  }, [shard, roomName]);

  const fitCameraToViewport = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const fit = computeFitCamera(vp.clientWidth, vp.clientHeight);
    fitTilePxRef.current = fit.tilePx;
    cameraRef.current = fit;
    syncRendererCamera();
    drawOverlay();
  }, [syncRendererCamera, drawOverlay]);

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
    drawOverlay();
  }, [syncRendererCamera, drawOverlay]);

  useEffect(() => {
    let cancelled = false;
    const host = stageHostRef.current;
    const vp = viewportRef.current;
    if (!host || !vp) return undefined;

    releaseCurrentRenderer();
    terrainAppliedRef.current = false;
    prevGameTimeRef.current = null;
    lastTickAtRef.current = 0;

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
        const renderer = await createOfficialGameRenderer({
          width: initWidth,
          height: initHeight,
          selfUserId: selfUserIdRef.current,
        });
        if (cancelled) {
          renderer.release();
          return;
        }

        rendererRef.current = renderer;
        await renderer.init(host);
        if (cancelled) {
          releaseCurrentRenderer();
          return;
        }

        const canvas = renderer.app?.view;
        if (canvas) {
          canvas.style.display = 'block';
          const onLost = evt => {
            evt.preventDefault();
            if (cancelled || isReleasingRef.current) return;
            rendererReadyRef.current = false;
            setRenderError('WebGL 上下文丢失，等待恢复…');
            renderModeRef.current = 'error';
            setRenderMode('error');
          };
          const onRestored = () => {
            if (cancelled || isReleasingRef.current) return;
            releaseCurrentRenderer();
            setRendererEpoch(n => n + 1);
          };
          canvas.addEventListener('webglcontextlost', onLost);
          canvas.addEventListener('webglcontextrestored', onRestored);
          listenersRef.current = {canvas, onLost, onRestored};
        }

        rendererReadyRef.current = true;
        renderModeRef.current = 'webgl';
        setRenderMode('webgl');
        syncRendererCamera();
        pushStateToRenderer(roomStateRef.current, terrainRef.current, selfUserIdRef.current, true);
        drawOverlay();
      } catch (err) {
        if (cancelled) return;
        console.error('[LiveRoomView] WebGL init failed:', err);
        releaseCurrentRenderer();
        setRenderError(err?.message || String(err));
        renderModeRef.current = 'error';
        setRenderMode('error');
        syncRendererCamera();
        drawOverlay();
      }
    })();

    return () => {
      cancelled = true;
      releaseCurrentRenderer();
    };
  }, [shard, roomName, rendererEpoch, releaseCurrentRenderer, syncRendererCamera, pushStateToRenderer, drawOverlay]);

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
      drawOverlay();
    });
    ro.observe(vp);
    return () => ro.disconnect();
  }, [drawOverlay]);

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

  useEffect(() => {
    drawOverlay();
  }, [showVisual, selectedTile, hoveredTile, drawOverlay]);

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

  const neighbors = useMemo(() => ({
    N: computeNeighborRoomName(roomName, 0, -1),
    S: computeNeighborRoomName(roomName, 0, 1),
    W: computeNeighborRoomName(roomName, -1, 0),
    E: computeNeighborRoomName(roomName, 1, 0),
  }), [roomName]);

  const statusBadge = CONNECTION_BADGE[connStatus] || CONNECTION_BADGE.connecting;

  return (
    <div className="flex h-full min-h-[620px] flex-col gap-3 lg:min-h-0" data-view="live-room" data-live-room={roomName}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" data-live-back="true" onClick={() => onBack?.()}>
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
            variant={renderMode === 'error' ? 'destructive' : 'outline'}
            data-live-render-mode={renderMode}
            data-live-render-error={renderError || ''}
            title={renderError || undefined}
          >
            {renderMode === 'error'
              ? 'WebGL 异常'
              : renderMode === 'webgl'
                ? 'WebGL 1:1'
                : '加载中…'}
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
            <Button type="button" variant="outline" size="sm" data-live-open-plansim="true" onClick={() => onOpenPlanSim(roomName, shard)}>
              <MapIcon className="size-3.5" />
              <span className="hidden md:inline">规划模拟</span>
            </Button>
          )}
          {onOpenRoomDrawer && (
            <Button type="button" variant="outline" size="sm" data-live-open-drawer="true" onClick={() => onOpenRoomDrawer(roomName, shard)}>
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
              drawOverlay();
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
            if (tile) setSelectedTile(tile);
          }}
          onMouseLeave={() => {
            dragRef.current.active = false;
            setHoveredTile(null);
          }}
        >
          <div ref={stageHostRef} className="absolute inset-0" data-live-webgl-host="true" />
          <canvas
            ref={overlayCanvasRef}
            data-live-overlay-canvas="true"
            className="pointer-events-none absolute inset-0"
          />
          {renderMode === 'error' && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4">
              <div
                data-live-error-card="true"
                onMouseDown={e => e.stopPropagation()}
                className="pointer-events-auto flex max-w-md flex-col items-center gap-2.5 rounded-xl border border-rose-500/40 bg-zinc-950/92 px-5 py-4 text-center text-xs text-zinc-100 shadow-xl backdrop-blur"
              >
                <div className="flex items-center gap-1.5 font-semibold text-rose-400">
                  <AlertTriangle className="size-4" />
                  <span>WebGL 1:1 渲染异常</span>
                </div>
                <p className="max-h-24 w-full overflow-y-auto break-words font-mono text-[11px] text-zinc-300">
                  {renderError || 'WebGL 初始化或渲染失败'}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  data-live-retry-webgl="true"
                  onClick={() => setRendererEpoch(n => n + 1)}
                >
                  <RotateCcw className="size-3.5" />
                  <span>重试 WebGL</span>
                </Button>
              </div>
            </div>
          )}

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

          <div className="pointer-events-none absolute bottom-2 left-3 z-10 flex items-center gap-2 rounded-md bg-zinc-950/85 px-2 py-0.5 font-mono text-[10px] text-zinc-300 ring-1 ring-white/10">
            <span>{hoveredTile ? `(${hoveredTile.x}, ${hoveredTile.y})` : '拖拽平移 · 滚轮缩放 · 点击瓦片检视'}</span>
          </div>
        </div>

        <LiveRoomInspector
          roomName={roomName}
          roomState={roomState}
          terrain={terrain}
          selfUserId={selfUserId}
          selectedTile={selectedTile}
        />
      </div>
    </div>
  );
}

export default LiveRoomView;
