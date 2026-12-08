import {useEffect, useRef, useState} from 'react';
import {applyClientRoomDelta} from '@/lib/live-room-helpers';
import {defaultLiveRoomStreamCache} from '@/lib/live-room-stream-cache';
import {getCachedRoomTerrain, isValidTerrainString, seedRoomTerrainCache} from '@/lib/terrain-cache';

export function useLiveRoomStream({
  shard,
  roomName,
  paused = false,
  onSnapshot,
  onDelta,
}) {
  const [roomState, setRoomState] = useState(null);
  const [terrain, setTerrain] = useState(null);
  const [selfUserId, setSelfUserId] = useState(null);
  const [connStatus, setConnStatus] = useState('connecting');
  const [streamError, setStreamError] = useState(null);

  const roomStateRef = useRef(null);
  const terrainRef = useRef(null);
  const selfUserIdRef = useRef(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const onSnapshotRef = useRef(onSnapshot);
  onSnapshotRef.current = onSnapshot;
  const onDeltaRef = useRef(onDelta);
  onDeltaRef.current = onDelta;
  const esRef = useRef(null);

  useEffect(() => {
    if (!shard || !roomName) {
      roomStateRef.current = null;
      terrainRef.current = null;
      setRoomState(null);
      setTerrain(null);
      setConnStatus('idle');
      setStreamError(null);
      return undefined;
    }

    const cached = defaultLiveRoomStreamCache.get(shard, roomName);
    const cachedTerrain = isValidTerrainString(cached?.terrain)
      ? cached.terrain
      : getCachedRoomTerrain(roomName, shard);

    if (cached?.roomState) {
      roomStateRef.current = cached.roomState;
      setRoomState(cached.roomState);
      if (cached.selfUserId) {
        selfUserIdRef.current = cached.selfUserId;
        setSelfUserId(cached.selfUserId);
      }
    } else {
      roomStateRef.current = null;
      setRoomState(null);
    }

    if (isValidTerrainString(cachedTerrain)) {
      terrainRef.current = cachedTerrain;
      setTerrain(cachedTerrain);
    } else {
      terrainRef.current = null;
      setTerrain(null);
    }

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
        defaultLiveRoomStreamCache.set(shard, roomName, {
          roomState: nextState,
          terrain: terrainRef.current,
          selfUserId: selfUserIdRef.current,
        });
        setRoomState(nextState);
        setConnStatus('active');
        setStreamError(null);
        onSnapshotRef.current?.(nextState, terrainRef.current, selfUserIdRef.current);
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
        defaultLiveRoomStreamCache.set(shard, roomName, {
          roomState: nextState,
          terrain: terrainRef.current,
          selfUserId: selfUserIdRef.current,
        });
        setRoomState(nextState);
        setConnStatus('active');
        onDeltaRef.current?.(nextState, terrainRef.current, selfUserIdRef.current);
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
  }, [shard, roomName, paused]);

  return {
    roomState,
    terrain,
    selfUserId,
    connStatus,
    streamError,
    roomStateRef,
    terrainRef,
    selfUserIdRef,
  };
}
