import {useCallback, useEffect, useMemo, useState} from 'react';
import {AppSidebar, NAV_ITEMS} from '../components/app-sidebar.jsx';
import {Topbar} from '../components/topbar.jsx';
import {OverviewView} from '../components/overview-view.jsx';
import {AlertsView} from '../components/alerts-view.jsx';
import {StrategyView} from '../components/strategy-view.jsx';
import {EmpireMapView} from '../components/empire-map-view.jsx';
import {PlanSimView} from '../components/plan-sim-view.jsx';
import {ConsoleView} from '../components/console-view.jsx';
import {TrendsView} from '../components/trends-view.jsx';
import {RoomDetailDrawer} from '../components/room-detail-drawer.jsx';
import {CommandPalette} from '../components/command-palette.jsx';
import {useDashboard} from '../hooks/use-dashboard.js';
import {useAlerts, useConsoleLogs, useHeartbeats, useHubStream, useSystemStatus} from '../hooks/use-hub.js';
import {getActiveShards} from '../lib/selectors.js';
import {cn} from '../lib/utils.js';

function readInitialRoute() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  const validView = NAV_ITEMS.some(n => n.id === view) ? view : 'overview';
  const shard = params.get('shard') || 'all';
  const room = params.get('room') || '';
  const level = params.get('level') || 'all';
  return {validView, shard, room, level};
}

export function DashboardPage() {
  const initial = readInitialRoute();
  const [activeView, setActiveView] = useState(initial.validView);
  const [selectedShard, setSelectedShard] = useState(initial.shard);
  const [theme, setTheme] = useState('dark');
  const [cmdOpen, setCmdOpen] = useState(false);

  const hasInitialValidRoom = Boolean(initial.room && /^[EW]\d+[NS]\d+$/.test(initial.room));
  const [drawerSelection, setDrawerSelection] = useState(
    hasInitialValidRoom && initial.validView !== 'plan-sim'
      ? {name: initial.room, shard: initial.shard !== 'all' ? initial.shard : undefined}
      : null,
  );
  const [pendingPlanTarget, setPendingPlanTarget] = useState(
    hasInitialValidRoom && initial.validView === 'plan-sim'
      ? {room: initial.room, shard: initial.shard !== 'all' ? initial.shard : 'shard2', nonce: 1}
      : null,
  );

  const [alertFilters, setAlertFilters] = useState({
    shard: initial.shard,
    level: initial.level,
    source: 'all',
    acked: 'all',
    room: initial.room,
    q: '',
    limit: 150,
  });

  const [consoleShard, setConsoleShard] = useState('all');
  const [consoleErrorsOnly, setConsoleErrorsOnly] = useState(false);
  const [consoleQuery, setConsoleQuery] = useState('');
  const [consolePaused, setConsolePaused] = useState(false);

  const {overview, config, loading, error, lastFetchedAt, refresh} = useDashboard();
  const heartbeats = useHeartbeats();
  const alertsState = useAlerts(alertFilters);
  const consoleLogsState = useConsoleLogs({
    shard: consoleShard,
    isErrorOnly: consoleErrorsOnly,
    query: consoleQuery,
  });
  const systemStatus = useSystemStatus();

  const shards = useMemo(
    () => getActiveShards(overview, heartbeats.shards),
    [overview, heartbeats.shards],
  );

  // Sync theme attribute on <html>
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = theme;
    html.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Global SSE stream for live alerts and console logs
  const handleStreamAlert = useCallback(event => {
    alertsState.pushLiveAlert(event);
  }, [alertsState.pushLiveAlert]);

  const handleStreamLog = useCallback(entry => {
    if (!consolePaused) {
      consoleLogsState.appendLiveLog(entry);
    }
  }, [consolePaused, consoleLogsState.appendLiveLog]);

  const {sseConnected} = useHubStream({
    onAlert: handleStreamAlert,
    onLog: handleStreamLog,
  });

  // Global keyboard shortcuts: Cmd/Ctrl+K and 1-7 view switching
  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen(prev => !prev);
        return;
      }
      const tag = document.activeElement?.tagName;
      const editable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable;
      if (editable || cmdOpen) return;

      if (['1', '2', '3', '4', '5', '6', '7'].includes(e.key)) {
        const target = NAV_ITEMS[Number(e.key) - 1];
        if (target) {
          e.preventDefault();
          setActiveView(target.id);
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cmdOpen]);

  const handleOpenRoom = useCallback((name, shard) => {
    setDrawerSelection({
      name,
      shard: shard || (selectedShard !== 'all' ? selectedShard : config?.defaultShard),
    });
  }, [selectedShard, config?.defaultShard]);

  const handleOpenPlanSim = useCallback((name, shard) => {
    const resolvedShard = shard || (selectedShard !== 'all' ? selectedShard : config?.defaultShard) || 'shard2';
    setPendingPlanTarget({
      room: String(name || '').trim().toUpperCase(),
      shard: resolvedShard,
      nonce: Date.now() + Math.random(),
    });
    setActiveView('plan-sim');
  }, [selectedShard, config?.defaultShard]);

  const handleClearPendingPlanTarget = useCallback(() => {
    setPendingPlanTarget(null);
  }, []);

  const handleRefreshAll = useCallback(() => {
    void refresh();
    void heartbeats.refresh();
    void alertsState.refresh();
    void systemStatus.refresh();
  }, [refresh, heartbeats.refresh, alertsState.refresh, systemStatus.refresh]);

  const isFullCanvasView = activeView === 'empire-map';

  return (
    <div className="flex min-h-screen bg-background text-foreground md:h-screen md:overflow-hidden">
      <AppSidebar
        activeView={activeView}
        onSelectView={setActiveView}
        unackedTotal={alertsState.summary?.unackedTotal || 0}
        unackedCritical={alertsState.summary?.unackedByLevel?.critical || 0}
        heartbeats={heartbeats.shards}
        wsStatus={heartbeats.ws}
        storageStats={systemStatus.status?.storage}
      />

      <div className="flex min-w-0 flex-1 flex-col md:h-screen md:overflow-hidden">
        <Topbar
          shards={shards}
          selectedShard={selectedShard}
          onSelectShard={setSelectedShard}
          heartbeats={heartbeats.shards}
          sseConnected={sseConnected}
          wsStatus={heartbeats.ws}
          loading={loading}
          error={error}
          lastUpdatedAt={lastFetchedAt || overview?.collectedAt}
          onRefresh={handleRefreshAll}
          onOpenCommandPalette={() => setCmdOpen(true)}
          theme={theme}
          onToggleTheme={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}
        />

        <main
          className={cn(
            'min-h-0 flex-1',
            isFullCanvasView
              ? 'flex flex-col overflow-hidden p-2.5 pb-16 md:p-3 md:pb-3'
              : 'px-4 py-4 pb-20 md:overflow-y-auto md:px-6 md:pb-8',
          )}
        >
          {activeView === 'overview' && (
            <OverviewView
              overview={overview}
              heartbeats={heartbeats.shards}
              alertsSummary={alertsState.summary}
              selectedShard={selectedShard}
              onSelectShard={setSelectedShard}
              onSelectRoom={handleOpenRoom}
              onOpenAlerts={() => setActiveView('alerts')}
              error={error}
            />
          )}

          {activeView === 'alerts' && (
            <AlertsView
              shards={shards}
              alertsState={alertsState}
              filters={alertFilters}
              setFilters={setAlertFilters}
              onSelectRoom={handleOpenRoom}
            />
          )}

          {activeView === 'strategy' && (
            <StrategyView
              overview={overview}
              heartbeats={heartbeats.shards}
              alerts={alertsState.items}
              selectedShard={selectedShard}
              onSelectRoom={handleOpenRoom}
            />
          )}

          {activeView === 'empire-map' && (
            <EmpireMapView
              initialShard={selectedShard !== 'all' ? selectedShard : (config?.defaultShard || 'shard2')}
              availableShards={shards}
              onOpenPlanSim={handleOpenPlanSim}
              onOpenRoom={handleOpenRoom}
            />
          )}

          {activeView === 'plan-sim' && (
            <PlanSimView
              rooms={overview?.rooms || []}
              shards={shards}
              defaultShard={selectedShard !== 'all' ? selectedShard : (config?.defaultShard || 'shard2')}
              pendingTarget={pendingPlanTarget}
              onClearPendingTarget={handleClearPendingPlanTarget}
            />
          )}

          {activeView === 'console' && (
            <ConsoleView
              shards={shards}
              logsState={consoleLogsState}
              sseConnected={sseConnected}
              shardFilter={consoleShard}
              setShardFilter={setConsoleShard}
              isErrorOnly={consoleErrorsOnly}
              setIsErrorOnly={setConsoleErrorsOnly}
              query={consoleQuery}
              setQuery={setConsoleQuery}
              paused={consolePaused}
              setPaused={setConsolePaused}
            />
          )}

          {activeView === 'trends' && (
            <TrendsView
              shards={shards}
              rooms={overview?.rooms || []}
              selectedShard={selectedShard}
            />
          )}
        </main>
      </div>

      <RoomDetailDrawer
        selection={drawerSelection}
        onClose={() => setDrawerSelection(null)}
        onAckAlert={() => alertsState.refresh()}
        onOpenPlanSim={handleOpenPlanSim}
      />

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        rooms={overview?.rooms || []}
        shards={shards}
        onSelectRoom={handleOpenRoom}
        onOpenPlanSim={handleOpenPlanSim}
        onSelectView={setActiveView}
        onSelectShard={setSelectedShard}
        onRefresh={handleRefreshAll}
        onShowUnackedAlerts={() => {
          setAlertFilters(prev => ({...prev, acked: 'unacked'}));
          setActiveView('alerts');
        }}
        onToggleTheme={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}
      />
    </div>
  );
}
