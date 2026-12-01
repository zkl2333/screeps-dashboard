import {useCallback, useEffect, useState} from 'react';
import {api} from '../lib/api.js';

export function useDashboard() {
  const [overview, setOverview] = useState(null);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastFetchedAt, setLastFetchedAt] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [nextConfig, nextOverview] = await Promise.all([
        api('/api/config'),
        api('/api/overview'),
      ]);
      setConfig(nextConfig);
      setOverview(nextOverview);
      setError(null);
      setLastFetchedAt(new Date().toISOString());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 30_000);
    return () => clearInterval(timer);
  }, [refresh]);

  return {overview, config, loading, error, lastFetchedAt, refresh};
}

export function useRoomDetail(room, shard, open) {
  const [data, setData] = useState(null);
  const [history, setHistory] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!open || !room) return;
    setLoading(true);
    setError(null);
    try {
      const encodedRoom = encodeURIComponent(room);
      const shardParam = shard ? `shard=${encodeURIComponent(shard)}` : '';
      const [detailRes, historyRes, alertsRes] = await Promise.all([
        api(`/api/rooms/${encodedRoom}${shardParam ? `?${shardParam}` : ''}`),
        api(`/api/rooms/${encodedRoom}/history${shardParam ? `?${shardParam}&limit=288` : '?limit=288'}`).catch(() => []),
        api(`/api/alerts?room=${encodedRoom}${shard ? `&shard=${encodeURIComponent(shard)}` : ''}&limit=50`).catch(() => ({items: []})),
      ]);
      setData(detailRes);
      setHistory(Array.isArray(historyRes) ? historyRes : []);
      setAlerts(alertsRes?.items || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [room, shard, open]);

  useEffect(() => {
    if (!open || !room) {
      return undefined;
    }
    load();
    return undefined;
  }, [open, room, load]);

  return {data, history, alerts, loading, error, refresh: load};
}
