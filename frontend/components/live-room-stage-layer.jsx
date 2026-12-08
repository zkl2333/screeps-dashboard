import {useCallback, useEffect, useRef, useState} from 'react';
import {computeRoomScreenRect} from '@/lib/empire-map-helpers';
import {drawFallbackRoomCanvas, drawRoomVisualOverlay} from '@/lib/live-room-visual-renderer';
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

  const layerRef = useRef(null);
  const clipHostRef = useRef(null);
  const stageHostRef = useRef(null);
  const fallbackCanvasRef = useRef(null);
  const overlayCanvasRef = useRef(null);

  const rendererRef = useRef(null);
  const rendererReadyRef = useRef(false);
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
    onRenderModeChangeRef.current?.(mode, errorMsg);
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

  const drawFallbackAndOverlay = useCallback((overrideView = null) => {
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
            camera: cam,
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

    drawFallbackAndOverlay(overrideView);
  }, [getHostCamera, drawFallbackAndOverlay]);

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
      updateRenderMode('fallback', `applyState: ${err?.message || String(err)}`);
      try {
        renderer.release();
      } catch {
        // ignore
      }
      rendererRef.current = null;
      rendererReadyRef.current = false;
      if (stageHostRef.current) stageHostRef.current.innerHTML = '';
      drawFallbackAndOverlay();
    }
  }, [updateRenderMode, drawFallbackAndOverlay]);

  // Expose imperative controller so parent pan/zoom stays 100% frame-locked without React render lag
  useEffect(() => {
    if (!controllerRef) return undefined;
    controllerRef.current = {
      syncCamera,
      pushState: pushStateToRenderer,
      redrawOverlay: drawFallbackAndOverlay,
      setHoveredTile(tile) {
        hoveredTileRef.current = tile || null;
        drawFallbackAndOverlay();
      },
    };
    return () => {
      if (controllerRef.current) controllerRef.current = null;
    };
  }, [controllerRef, syncCamera, pushStateToRenderer, drawFallbackAndOverlay]);

  // Persistent WebGL GameRenderer instance reused across 1:1 focus entries until parent unmount
  useEffect(() => {
    let cancelled = false;
    const host = stageHostRef.current;
    const layer = layerRef.current;
    if (!host || !layer) return undefined;

    rendererReadyRef.current = false;
    terrainAppliedRef.current = false;
    prevGameTimeRef.current = null;
    lastTickAtRef.current = 0;
    host.innerHTML = '';
    updateRenderMode('loading', null);

    const initWidth = Math.max(100, layer.clientWidth || 800);
    const initHeight = Math.max(100, layer.clientHeight || 600);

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
          renderer.release();
          return;
        }

        const canvas = renderer.app?.view;
        if (canvas) {
          canvas.style.display = 'block';
          canvas.addEventListener('webglcontextlost', evt => {
            evt.preventDefault();
            if (cancelled) return;
            updateRenderMode('fallback', 'webglcontextlost');
            try {
              renderer.release();
            } catch {
              // ignore
            }
            rendererRef.current = null;
            rendererReadyRef.current = false;
            host.innerHTML = '';
            drawFallbackAndOverlay();
          });
        }

        rendererReadyRef.current = true;
        updateRenderMode('webgl', null);
        if (activeRef.current) {
          syncCamera();
          pushStateToRenderer(roomStateRef.current, terrainRef.current, selfUserIdRef.current, true);
          drawFallbackAndOverlay();
        } else {
          pauseOfficialRenderer(renderer);
        }
      } catch (err) {
        if (cancelled) return;
        updateRenderMode('fallback', err?.message || String(err));
        rendererRef.current = null;
        rendererReadyRef.current = false;
        host.innerHTML = '';
        if (activeRef.current) {
          syncCamera();
          drawFallbackAndOverlay();
        }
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
  }, [updateRenderMode, syncCamera, pushStateToRenderer, drawFallbackAndOverlay]);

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
      clearCanvasSurface(fallbackCanvasRef.current);
      clearCanvasSurface(overlayCanvasRef.current);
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
    } else if (renderModeRef.current === 'fallback') {
      onRenderModeChangeRef.current?.('fallback', null);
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
    drawFallbackAndOverlay();
  }, [active, showVisual, selectedTile, hoveredTile, drawFallbackAndOverlay]);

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

  const showStageSurface = active && renderMode !== 'loading' && Boolean(
    roomState || isValidTerrainString(terrain) || renderMode === 'fallback',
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
          'pointer-events-none absolute inset-0 transition-opacity duration-150',
          showStageSurface ? 'opacity-100' : 'opacity-0',
        )}
      >
        <div ref={stageHostRef} className="absolute inset-0" data-live-webgl-host="true" />
        <canvas
          ref={fallbackCanvasRef}
          data-live-fallback-canvas="true"
          className={cn('pointer-events-none absolute inset-0', renderMode !== 'fallback' && 'hidden')}
        />
      </div>

      <canvas
        ref={overlayCanvasRef}
        data-live-overlay-canvas="true"
        className="pointer-events-none absolute inset-0"
      />
    </div>
  );
}

export default LiveRoomStageLayer;
