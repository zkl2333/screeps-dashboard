import {useCallback, useEffect, useRef, useState} from 'react';
import {api} from '../lib/api.js';

export function useHeartbeats() {
  const [data, setData] = useState({shards: [], ws: null});
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const next = await api('/api/heartbeats');
      setData(next);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 15_000);
    return () => clearInterval(timer);
  }, [refresh]);

  return {shards: data.shards || [], ws: data.ws, error, refresh};
}

export function useAlerts(filters) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    const params = new URLSearchParams();
    if (filters?.shard && filters.shard !== 'all') params.set('shard', filters.shard);
    if (filters?.level && filters.level !== 'all') params.set('level', filters.level);
    if (filters?.acked && filters.acked !== 'all') params.set('acked', filters.acked);
    if (filters?.room) params.set('room', filters.room);
    if (filters?.q) params.set('q', filters.q);
    params.set('limit', String(filters?.limit || 100));

    try {
      const next = await api(`/api/alerts?${params.toString()}`);
      setItems(next.items || []);
      setTotal(next.total || 0);
      setSummary(next.summary || null);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [filters?.shard, filters?.level, filters?.acked, filters?.room, filters?.q, filters?.limit]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 10_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const ackAlert = useCallback(async id => {
    await api(`/api/alerts/${id}/ack`, {method: 'POST'});
    await refresh();
  }, [refresh]);

  const ackAll = useCallback(async (payload = {}) => {
    await api('/api/alerts/ack-all', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    await refresh();
  }, [refresh]);

  return {items, total, summary, loading, error, refresh, ackAlert, ackAll};
}

export function useDeliveries() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const next = await api('/api/deliveries?limit=100');
      setItems(next.items || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 15_000);
    return () => clearInterval(timer);
  }, [refresh]);

  return {items, loading, refresh};
}

export function useMutes() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const next = await api('/api/mutes');
      setItems(next.items || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const createMute = useCallback(async payload => {
    const res = await api('/api/mutes', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    await refresh();
    return res.item;
  }, [refresh]);

  const deleteMute = useCallback(async id => {
    await api(`/api/mutes/${id}`, {method: 'DELETE'});
    await refresh();
  }, [refresh]);

  return {items, loading, refresh, createMute, deleteMute};
}

export function useConsoleLogs({shard = 'all', isErrorOnly = false, query = '', paused = false} = {}) {
  const [logs, setLogs] = useState([]);
  const [connected, setConnected] = useState(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const refresh = useCallback(async () => {
    const params = new URLSearchParams();
    if (shard && shard !== 'all') params.set('shard', shard);
    if (isErrorOnly) params.set('isError', 'true');
    if (query) params.set('q', query);
    params.set('limit', '300');
    const next = await api(`/api/logs?${params.toString()}`);
    setLogs(next.items || []);
  }, [shard, isErrorOnly, query]);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const params = new URLSearchParams();
    if (shard && shard !== 'all') params.set('shard', shard);
    const source = new EventSource(`/api/console/stream?${params.toString()}`);

    source.addEventListener('connected', () => setConnected(true));
    source.addEventListener('log', event => {
      if (pausedRef.current) return;
      try {
        const entry = JSON.parse(event.data);
        if (isErrorOnly && !entry.isError) return;
        if (query && !String(entry.message || '').toLowerCase().includes(query.toLowerCase())) return;
        setLogs(prev => [...prev.slice(-499), entry]);
      } catch {
        // ignore invalid event payload
      }
    });
    source.onerror = () => setConnected(false);

    return () => {
      setConnected(false);
      source.close();
    };
  }, [shard, isErrorOnly, query]);

  return {logs, connected, refresh};
}

export function useCpuMetrics({shard = 'all'} = {}) {
  const [points, setPoints] = useState([]);

  const refresh = useCallback(async () => {
    try {
      const params = new URLSearchParams({scope: 'cpu', hours: '6', limit: '240'});
      if (shard && shard !== 'all') params.set('shard', shard);
      const next = await api(`/api/metrics?${params.toString()}`);
      setPoints(next.items || []);
    } catch {
      // ignore optional metrics failure
    }
  }, [shard]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 30_000);
    return () => clearInterval(timer);
  }, [refresh]);

  return {points, refresh};
}

export function useSystemStatus() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const next = await api('/api/system/status');
      setStatus(next);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 15_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const sendTestNotification = useCallback(async () => {
    const res = await api('/api/notifications/test', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({}),
    });
    await refresh();
    return res.delivery;
  }, [refresh]);

  return {status, loading, error, refresh, sendTestNotification};
}
