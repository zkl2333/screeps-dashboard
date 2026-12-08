import {useCallback, useEffect, useRef, useState} from 'react';
import {AlertTriangle, RotateCcw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {computeRoomScreenRect} from '@/lib/empire-map-helpers';
import {drawRoomVisualOverlay} from '@/lib/live-room-visual-renderer';
import {
  clearOfficialRendererTerrainArtifacts,
  createOfficialGameRenderer,
  SCREEPS_CELL_SIZE,
} from '@/lib/official-renderer-loader';
import {buildRendererTerrainObjects, prepareRendererState} from '@/lib/screeps-renderer-assets';
import {isValidTerrainString} from '@/lib/terrain-cache';
import {cn} from '@/lib/utils';

function clearCanvasSurface(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
}

function pauseOfficialRenderer(renderer) {
  if (!renderer) return;
  if (renderer.animateCheckerTimer) {
    clearTimeout(renderer.animateCheckerTimer);
    renderer.animateCheckerTimer = null;
  }
  renderer.app?.ticker?.stop?.();
  try {
    renderer.world?.removeAllObjects?.();
    clearOfficialRendererTerrainArtifacts(renderer);
  } catch {
    // ignore cleanup errors
  }
}

function resumeOfficialRenderer(renderer, layer) {
  if (!renderer) return;
  const width = layer?.clientWidth || 0;
  const height = layer?.clientHeight || 0;
  if (width > 0 && height > 0) {
    renderer.resize?.({width, height});
  }
  renderer.app?.ticker?.start?.();
  if (!renderer.animateCheckerTimer && typeof renderer.animateChecker === 'function') {
    renderer.animateChecker();
  }
}

export function LiveRoomStageLayer({
  active = true,
  shard,
  roomName,
  viewRef,
  rulerLeft = 42,
  rulerTop = 26,
  roomState,
  terrain,
  selfUserId,
  showVisual = true,
  selectedTile = null,
  hoveredTile = null,
  controllerRef = null,
  onRenderModeChange,
}) {
  const [renderMode, setRenderMode] = useState('loading');
  const [renderError, setRenderError] = useState(null);
  const [rendererEpoch, setRendererEpoch] = useState(0);

  const layerRef = useRef(null);
  const clipHostRef = useRef(null);
  const stageHostRef = useRef(null);
  const overlayCanvasRef = useRef(null);

  const rendererRef = useRef(null);
  const rendererReadyRef = useRef(false);
  const initializingRef = useRef(false);
  const isReleasingRef = useRef(false);
  const listenersRef = useRef(null);
  const renderModeRef = useRef('loading');
  const terrainAppliedRef = useRef(false);
  const lastTickAtRef = useRef(0);
  const prevGameTimeRef = useRef(null);

  const activeRef = useRef(active);
  activeRef.current = active;
  const activeRoomRef = useRef(roomName);
  activeRoomRef.current = roomName;
  const roomStateRef = useRef(roomState);
  roomStateRef.current = roomState;
  const terrainRef = useRef(terrain);
  terrainRef.current = terrain;
  const selfUserIdRef = useRef(selfUserId);
  selfUserIdRef.current = selfUserId;
  const showVisualRef = useRef(showVisual);
  showVisualRef.current = showVisual;
  const selectedTileRef = useRef(selectedTile);
  selectedTileRef.current = selectedTile;
  const hoveredTileRef = useRef(hoveredTile);
  hoveredTileRef.current = hoveredTile;
  const onRenderModeChangeRef = useRef(onRenderModeChange);
  onRenderModeChangeRef.current = onRenderModeChange;

  const updateRenderMode = useCallback((mode, errorMsg = null) => {
    renderModeRef.current = mode;
    setRenderMode(mode);
    setRenderError(errorMsg);
    onRenderModeChangeRef.current?.(mode, errorMsg);
  }, []);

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
        // ignore release errors
      }
    }
    if (stageHostRef.current) {
      stageHostRef.current.innerHTML = '';
    }
    isReleasingRef.current = false;
  }, []);

  const getHostCamera = useCallback((overrideView = null) => {
    const view = overrideView || viewRef?.current;
    if (!view || !activeRoomRef.current) return null;
    const rect = computeRoomScreenRect({
      roomName: activeRoomRef.current,
      pan: view,
      cellPx: view.cellPx,
    });
    if (!rect) return null;
    return {
      offsetX: rect.x - rulerLeft,
      offsetY: rect.y - rulerTop,
      tilePx: rect.tilePx,
      cellPx: rect.width,
    };
  }, [viewRef, rulerLeft, rulerTop]);

  const drawOverlay = useCallback((overrideView = null) => {
    if (!activeRef.current) return;
    const layer = layerRef.current;
    if (!layer) return;
    const width = layer.clientWidth;
    const height = layer.clientHeight;
    if (width <= 0 || height <= 0) return;

    const cam = getHostCamera(overrideView);
    if (!cam) return;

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
          camera: cam,
          selectedTile: selectedTileRef.current,
          hoveredTile: hoveredTileRef.current,
          width,
          height,
        });
      }
    }
  }, [getHostCamera]);

  const syncCamera = useCallback((overrideView = null) => {
    if (!activeRef.current) return;
    const layer = layerRef.current;
    const cam = getHostCamera(overrideView);
    if (!layer || !cam) return;

    const hostW = layer.clientWidth;
    const hostH = layer.clientHeight;
    if (clipHostRef.current && hostW > 0 && hostH > 0) {
      const leftInset = Math.max(0, cam.offsetX);
      const topInset = Math.max(0, cam.offsetY);
      const rightInset = Math.max(0, hostW - (cam.offsetX + cam.cellPx));
      const bottomInset = Math.max(0, hostH - (cam.offsetY + cam.cellPx));
      if (leftInset + rightInset >= hostW || topInset + bottomInset >= hostH) {
        clipHostRef.current.style.clipPath = 'inset(50%)';
      } else {
        clipHostRef.current.style.clipPath = `inset(${topInset.toFixed(2)}px ${rightInset.toFixed(2)}px ${bottomInset.toFixed(2)}px ${leftInset.toFixed(2)}px)`;
      }
    }

    const renderer = rendererRef.current;
    if (rendererReadyRef.current && renderer?.app?.stage) {
      const scale = cam.tilePx / SCREEPS_CELL_SIZE;
      renderer.zoomLevel = scale;
      renderer.app.stage.position.x = cam.offsetX;
      renderer.app.stage.position.y = cam.offsetY;
      if (typeof renderer.app.render === 'function') {
        renderer.app.render();
      }
    }

    drawOverlay(overrideView);
  }, [getHostCamera, drawOverlay]);

  const pushStateToRenderer = useCallback((nextState, nextTerrain, nextSelfId, isSnapshot = false) => {
    if (!activeRef.current) return;
    const renderer = rendererRef.current;
    const targetRoom = activeRoomRef.current;
    if (!rendererReadyRef.current || !renderer || renderModeRef.current !== 'webgl' || !targetRoom) {
      return;
    }

    if (nextSelfId && renderer.world?.options?.gameData) {
      renderer.world.options.gameData.player = nextSelfId;
    }

    if (isValidTerrainString(nextTerrain) && !terrainAppliedRef.current) {
      terrainAppliedRef.current = true;
      renderer.setTerrain(buildRendererTerrainObjects(nextTerrain, targetRoom));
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
        roomName: targetRoom,
      });
      renderer.applyState(prepared, tickDuration);
    } catch (err) {
      console.error('[LiveRoomStageLayer] applyState failed:', err);
      const errMsg = `applyState: ${err?.message || String(err)}`;
      updateRenderMode('error', errMsg);
      releaseCurrentRenderer();
      drawOverlay();
    }
  }, [updateRenderMode, releaseCurrentRenderer, drawOverlay]);

  // Expose imperative controller so parent pan/zoom stays 100% frame-locked without React render lag
  useEffect(() => {
    if (!controllerRef) return undefined;
    controllerRef.current = {
      syncCamera,
      pushState: pushStateToRenderer,
      redrawOverlay: drawOverlay,
      setHoveredTile(tile) {
        hoveredTileRef.current = tile || null;
        drawOverlay();
      },
    };
    return () => {
      if (controllerRef.current) controllerRef.current = null;
    };
  }, [controllerRef, syncCamera, pushStateToRenderer, drawOverlay]);

  // Persistent WebGL GameRenderer instance reused across 1:1 focus entries; rebuilds on retry or context restore
  useEffect(() => {
    let cancelled = false;
    const host = stageHostRef.current;
    const layer = layerRef.current;
    if (!host || !layer) return undefined;

    initializingRef.current = true;
    releaseCurrentRenderer();
    terrainAppliedRef.current = false;
    prevGameTimeRef.current = null;
    lastTickAtRef.current = 0;
    updateRenderMode('loading', null);

    const initWidth = Math.max(100, layer.clientWidth || 800);
    const initHeight = Math.max(100, layer.clientHeight || 600);

    (async () => {
      let localRenderer = null;
      try {
        localRenderer = await createOfficialGameRenderer({
          width: initWidth,
          height: initHeight,
          selfUserId: selfUserIdRef.current,
        });
        if (cancelled) {
          localRenderer.release();
          return;
        }

        rendererRef.current = localRenderer;
        await localRenderer.init(host);
        if (cancelled) {
          releaseCurrentRenderer();
          return;
        }

        const canvas = localRenderer.app?.view;
        if (canvas) {
          canvas.style.display = 'block';
          const onLost = evt => {
            evt.preventDefault();
            if (cancelled || isReleasingRef.current) return;
            rendererReadyRef.current = false;
            updateRenderMode('error', 'WebGL 上下文丢失，等待恢复…');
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

        initializingRef.current = false;
        rendererReadyRef.current = true;
        updateRenderMode('webgl', null);
        if (activeRef.current) {
          syncCamera();
          pushStateToRenderer(roomStateRef.current, terrainRef.current, selfUserIdRef.current, true);
          drawOverlay();
        } else {
          pauseOfficialRenderer(localRenderer);
        }
      } catch (err) {
        initializingRef.current = false;
        if (cancelled) return;
        console.error('[LiveRoomStageLayer] WebGL init failed:', err);
        releaseCurrentRenderer();
        updateRenderMode('error', err?.message || String(err));
        if (activeRef.current) {
          syncCamera();
          drawOverlay();
        }
      }
    })();

    return () => {
      cancelled = true;
      initializingRef.current = false;
      releaseCurrentRenderer();
    };
  }, [rendererEpoch, updateRenderMode, releaseCurrentRenderer, syncCamera, pushStateToRenderer, drawOverlay]);

  // Pause/resume WebGL ticker on focus exit/re-entry and reset room objects on cross-room switch
  useEffect(() => {
    terrainAppliedRef.current = false;
    prevGameTimeRef.current = null;
    lastTickAtRef.current = 0;

    const renderer = rendererRef.current;
    if (!active) {
      if (rendererReadyRef.current && renderer && renderModeRef.current === 'webgl') {
        pauseOfficialRenderer(renderer);
      }
      clearCanvasSurface(overlayCanvasRef.current);
      return;
    }

    if (renderModeRef.current === 'error' && !initializingRef.current) {
      setRendererEpoch(n => n + 1);
      syncCamera();
      return;
    }

    if (rendererReadyRef.current && renderer && renderModeRef.current === 'webgl') {
      try {
        renderer.world?.removeAllObjects?.();
        clearOfficialRendererTerrainArtifacts(renderer);
      } catch {
        // ignore reset errors
      }
      resumeOfficialRenderer(renderer, layerRef.current);
      onRenderModeChangeRef.current?.('webgl', null);
      pushStateToRenderer(roomStateRef.current, terrainRef.current, selfUserIdRef.current, true);
    }
    syncCamera();
  }, [active, shard, roomName, pushStateToRenderer, syncCamera]);

  // Apply latest terrain/state updates while active
  useEffect(() => {
    if (!active) return;
    pushStateToRenderer(roomState, terrain, selfUserId, !prevGameTimeRef.current);
    syncCamera();
  }, [active, roomState, terrain, selfUserId, pushStateToRenderer, syncCamera]);

  // Redraw overlay on visual toggle or selection/hover change
  useEffect(() => {
    if (!active) return;
    drawOverlay();
  }, [active, showVisual, selectedTile, hoveredTile, drawOverlay]);

  // ResizeObserver
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      if (!activeRef.current) return;
      const width = layer.clientWidth;
      const height = layer.clientHeight;
      if (width <= 0 || height <= 0) return;
      if (rendererReadyRef.current && rendererRef.current) {
        rendererRef.current.resize({width, height});
      }
      syncCamera();
    });
    ro.observe(layer);
    return () => ro.disconnect();
  }, [syncCamera]);

  const showStageSurface = active && renderMode === 'webgl' && Boolean(
    roomState || isValidTerrainString(terrain),
  );

  return (
    <div
      ref={layerRef}
      data-live-stage-layer="true"
      data-live-stage-active={active ? 'true' : 'false'}
      data-live-viewport="true"
      aria-hidden={!active}
      className={cn(
        'pointer-events-none absolute z-[5] overflow-hidden',
        !active && 'invisible opacity-0',
      )}
      style={{
        left: rulerLeft,
        top: rulerTop,
        right: 0,
        bottom: 0,
        visibility: active ? 'visible' : 'hidden',
      }}
    >
      <div
        ref={clipHostRef}
        className={cn(
          'pointer-events-none absolute inset-0',
          renderMode === 'webgl' ? 'transition-opacity duration-150' : 'invisible',
          showStageSurface ? 'opacity-100' : 'opacity-0',
        )}
      >
        <div ref={stageHostRef} className="absolute inset-0" data-live-webgl-host="true" />
      </div>

      <canvas
        ref={overlayCanvasRef}
        data-live-overlay-canvas="true"
        className="pointer-events-none absolute inset-0"
      />

      {active && renderMode === 'error' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4">
          <div
            data-live-error-card="true"
            onMouseDown={e => e.stopPropagation()}
            onDoubleClick={e => e.stopPropagation()}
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
    </div>
  );
}

export default LiveRoomStageLayer;
