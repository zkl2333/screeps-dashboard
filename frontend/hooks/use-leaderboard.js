import {useCallback, useEffect, useState} from 'react';
import {api} from '../lib/api.js';

export function useLeaderboardRace({mode = 'world', season = '', windowId = '24h'} = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchRace = useCallback(async ({forceRefresh = false} = {}) => {
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoading(prev => prev && !data);
    }
    try {
      const params = new URLSearchParams({
        mode: mode || 'world',
        window: windowId || '24h',
      });
      if (season) params.set('season', season);
      if (forceRefresh) params.set('refresh', '1');
      const next = await api(`/api/leaderboard/race?${params.toString()}`);
      setData(next);
      setError(null);
      return next;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [mode, season, windowId]);

  useEffect(() => {
    void fetchRace();
    const timer = setInterval(() => {
      void fetchRace();
    }, 60_000);
    return () => clearInterval(timer);
  }, [fetchRace]);

  return {
    data,
    loading,
    refreshing,
    error,
    refresh: (forceRefresh = false) => fetchRace({forceRefresh}),
  };
}
