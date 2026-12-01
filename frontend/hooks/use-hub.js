import {useCallback, useEffect, useRef, useState} from 'react';
import {api} from '../lib/api.js';

export function useHubStream({onAlert, onLog} = {}) {
  const [connected, setConnected] = useState(false);
  const onAlertRef = useRef(onAlert);
  const onLogRef = useRef(onLog);
  onAlertRef.current = onAlert;
  onLogRef.current = onLog;

  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const source = new EventSource('/api/console/stream?shard=all');

    const handleConnected = () => setConnected(true);
    const handleAlert = event => {
      try {
        const payload = JSON.parse(event.data);
        onAlertRef.current?.(payload);
      } catch {
        // ignore invalid payload
      }
    };
    const handleLog = event => {
      try {
        const payload = JSON.parse(event.data);
        onLogRef.current?.(payload);
      } catch {
        // ignore invalid payload
      }
    };

    source.addEventListener('connected', handleConnected);
    source.addEventListener('alert', handleAlert);
    source.addEventListener('log', handleLog);
    source.onopen = handleConnected;
    source.onerror = () => setConnected(false);

    return () => {
      setConnected(false);
      source.removeEventListener('connected', handleConnected);
      source.removeEventListener('alert', handleAlert);
      source.removeEventListener('log', handleLog);
      source.close();
    };
  }, []);

  return {sseConnected: connected};
}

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

function matchesAlertFilters(item, filters) {
  if (!item || !filters) return true;
  if (filters.shard && filters.shard !== 'all' && item.shard !== filters.shard) return false;
  if (filters.level && filters.level !== 'all' && item.level !== filters.level) return false;
  if (filters.source && filters.source !== 'all' && item.source !== filters.source) return false;
  if (filters.acked === 'unacked' && item.ackedAt) return false;
  if (filters.acked === 'acked' && !item.ackedAt) return false;
  if (filters.room && item.room !== filters.room) return false;
  if (filters.q) {
    const q = filters.q.toLowerCase();
    const hay = `${item.message || ''} ${item.category || ''} ${item.dedupeKey || ''} ${item.room || ''}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export function useAlerts(filters) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const refresh = useCallback(async () => {
    const params = new URLSearchParams();
    if (filters?.shard && filters.shard !== 'all') params.set('shard', filters.shard);
    if (filters?.level && filters.level !== 'all') params.set('level', filters.level);
    if (filters?.source && filters.source !== 'all') params.set('source', filters.source);
    if (filters?.acked && filters.acked !== 'all') params.set('acked', filters.acked);
    if (filters?.room) params.set('room', filters.room);
    if (filters?.q) params.set('q', filters.q);
    params.set('limit', String(filters?.limit || 150));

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
  }, [filters?.shard, filters?.level, filters?.source, filters?.acked, filters?.room, filters?.q, filters?.limit]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 15_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const pushLiveAlert = useCallback(alert => {
    if (!alert || !alert.id) return;
    let isNewItem = false;
    setItems(prev => {
      if (prev.some(x => x.id === alert.id)) return prev;
      isNewItem = true;
      if (!matchesAlertFilters(alert, filtersRef.current)) return prev;
      return [alert, ...prev].slice(0, filtersRef.current?.limit || 150);
    });
    setTotal(prev => (matchesAlertFilters(alert, filtersRef.current) ? prev + 1 : prev));
    setSummary(prev => {
      if (!prev) return prev;
      const lv = alert.level || 'info';
      const nextCounts = {...prev.countsByLevel, [lv]: (prev.countsByLevel?.[lv] || 0) + 1};
      const nextUnacked = alert.ackedAt
        ? prev.unackedByLevel
        : {...prev.unackedByLevel, [lv]: (prev.unackedByLevel?.[lv] || 0) + 1};
      const nextCritical = lv === 'critical' && !alert.ackedAt
        ? [alert, ...(prev.recentCritical || []).filter(x => x.id !== alert.id)].slice(0, 10)
        : prev.recentCritical;
      return {
        ...prev,
        countsByLevel: nextCounts,
        unackedByLevel: nextUnacked,
        total: (prev.total || 0) + (isNewItem ? 1 : 1),
        unackedTotal: alert.ackedAt ? prev.unackedTotal : (prev.unackedTotal || 0) + 1,
        recentCritical: nextCritical,
      };
    });
  }, []);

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

  return {items, total, summary, loading, error, refresh, pushLiveAlert, ackAlert, ackAll};
}

export function useDeliveries() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const next = await api('/api/deliveries?limit=100');
      setItems(next.items || []);
    } catch {
      // ignore optional refresh error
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
    } catch {
      // ignore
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

export function useConsoleLogs({shard = 'all', isErrorOnly = false, query = ''} = {}) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (shard && shard !== 'all') params.set('shard', shard);
      if (isErrorOnly) params.set('isError', 'true');
      if (query) params.set('q', query);
      params.set('limit', '300');
      const next = await api(`/api/logs?${params.toString()}`);
      setLogs(next.items || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [shard, isErrorOnly, query]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const appendLiveLog = useCallback(entry => {
    if (!entry) return;
    if (shard && shard !== 'all' && entry.shard !== shard) return;
    if (isErrorOnly && !entry.isError) return;
    if (query && !String(entry.message || '').toLowerCase().includes(query.toLowerCase())) return;
    setLogs(prev => {
      if (entry.id != null && prev.some(item => item.id === entry.id)) return prev;
      return [...prev.slice(-499), entry];
    });
  }, [shard, isErrorOnly, query]);

  const clearScreen = useCallback(() => setLogs([]), []);

  return {logs, loading, refresh, appendLiveLog, clearScreen};
}

export function useMetrics({scope = 'cpu', target = '', shard = 'all', hours = 24, limit = 480} = {}) {
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (scope === 'room' && !target) {
      setPoints([]);
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams({
        scope,
        hours: String(hours),
        limit: String(limit),
      });
      if (target) params.set('target', target);
      if (shard && shard !== 'all') params.set('shard', shard);
      const next = await api(`/api/metrics?${params.toString()}`);
      setPoints(next.items || []);
    } catch {
      setPoints([]);
    } finally {
      setLoading(false);
    }
  }, [scope, target, shard, hours, limit]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 30_000);
    return () => clearInterval(timer);
  }, [refresh]);

  return {points, loading, refresh};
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

  const sendTestNotification = useCallback(async (payload = {}) => {
    const res = await api('/api/notifications/test', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    await refresh();
    return res.delivery;
  }, [refresh]);

  return {status, loading, error, refresh, sendTestNotification};
}
