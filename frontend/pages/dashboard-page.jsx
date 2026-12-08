import {lazy, Suspense, useCallback, useEffect, useMemo, useState} from 'react';
import {SidebarInset, SidebarProvider} from '@/components/ui/sidebar';
import {AppSidebar, MobileBottomNav, NAV_ITEMS} from '@/components/app-sidebar';
import {Topbar} from '@/components/topbar';
import {OverviewView} from '@/components/overview-view';
import {AlertsView} from '@/components/alerts-view';
import {StrategyView} from '@/components/strategy-view';
import {EmpireMapView} from '@/components/empire-map-view';
import {PlanSimView} from '@/components/plan-sim-view';
import {ConsoleView} from '@/components/console-view';
import {TrendsView} from '@/components/trends-view';
import {LeaderboardRaceView} from '@/components/leaderboard-race-view';
import {RoomDetailDrawer} from '@/components/room-detail-drawer';
import {CommandPalette} from '@/components/command-palette';

const LiveRoomView = lazy(() => import('@/components/live-room-view'));
import {useDashboard} from '@/hooks/use-dashboard';
import {useAlerts, useConsoleLogs, useHeartbeats, useHubStream, useSystemStatus} from '@/hooks/use-hub';
import {getActiveShards} from '@/lib/selectors';
import {resolveServerKind} from '@/lib/leaderboard-helpers';
import {cn} from '@/lib/utils';

function readInitialRoute() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  const validView = NAV_ITEMS.some(n => n.id === view) ? view : 'overview';
  const shard = params.get('shard') || 'all';
  const room = params.get('room') || '';
  const liveRoom = (params.get('liveRoom') || '').trim().toUpperCase();
  const level = params.get('level') || 'all';
  return {validView, shard, room, liveRoom, level};
}

export function DashboardPage() {
  const initial = readInitialRoute();
  const [activeView, setActiveView] = useState(initial.validView);
  const [selectedShard, setSelectedShard] = useState(initial.shard);
  const [theme, setTheme] = useState('dark');
  const [cmdOpen, setCmdOpen] = useState(false);

  const hasInitialValidRoom = Boolean(initial.room && /^[EW]\d+[NS]\d+$/.test(initial.room));
  const hasInitialLiveRoom = Boolean(initial.liveRoom && /^[EW]\d+[NS]\d+$/.test(initial.liveRoom));
  const [liveRoomTarget, setLiveRoomTarget] = useState(
    hasInitialLiveRoom
      ? {room: initial.liveRoom, shard: initial.shard !== 'all' ? initial.shard : null}
      : null,
  );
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

  const serverKind = useMemo(
    () => (config ? resolveServerKind(config) : null),
    [config],
  );

  const shards = useMemo(() => {
    const list = getActiveShards(overview, heartbeats.shards);
    if (serverKind === 'season') {
      return ['shardSeason'];
    }
    if (serverKind === 'main') {
      return list.filter(s => s !== 'shardSeason');
    }
    return list;
  }, [overview, heartbeats.shards, serverKind]);

  useEffect(() => {
    if (serverKind === 'season' && selectedShard !== 'all' && selectedShard !== 'shardSeason') {
      setSelectedShard('shardSeason');
    }
  }, [serverKind, selectedShard]);

  useEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = theme;
    html.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    document.querySelector('[data-main-scroll="true"]')?.scrollTo(0, 0);
  }, [activeView]);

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

  const handleSelectView = useCallback(nextView => {
    if (nextView === 'empire-map') {
      setLiveRoomTarget(null);
    }
    setActiveView(nextView);
  }, []);

  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen(prev => !prev);
        return;
      }
      const tag = document.activeElement?.tagName;
      const editable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        document.activeElement?.isContentEditable;
      if (editable || cmdOpen) return;

      if (['1', '2', '3', '4', '5', '6', '7', '8'].includes(e.key)) {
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

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (activeView === 'empire-map' && liveRoomTarget?.room) {
      const resolvedShard = liveRoomTarget.shard
        || (selectedShard !== 'all' ? selectedShard : config?.defaultShard)
        || 'shard2';
      params.set('view', 'empire-map');
      params.set('shard', resolvedShard);
      params.set('liveRoom', liveRoomTarget.room);
      window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
    } else if (params.has('liveRoom')) {
      params.delete('liveRoom');
      const nextQuery = params.toString();
      window.history.replaceState(null, '', nextQuery ? `${window.location.pathname}?${nextQuery}` : window.location.pathname);
    }
  }, [activeView, liveRoomTarget, selectedShard, config?.defaultShard]);

  const handleOpenRoom = useCallback((name, shard) => {
    setDrawerSelection({
      name,
      shard: shard || (selectedShard !== 'all' ? selectedShard : config?.defaultShard),
    });
  }, [selectedShard, config?.defaultShard]);

  const handleOpenLiveRoom = useCallback((name, shard) => {
    const normalizedRoom = String(name || '').trim().toUpperCase();
    if (!/^[EW]\d+[NS]\d+$/.test(normalizedRoom)) return;
    const resolvedShard = shard
      || (selectedShard !== 'all' ? selectedShard : config?.defaultShard)
      || (serverKind === 'season' ? 'shardSeason' : 'shard2');
    setDrawerSelection(null);
    setLiveRoomTarget({room: normalizedRoom, shard: resolvedShard});
    setActiveView('empire-map');
  }, [selectedShard, config?.defaultShard, serverKind]);

  const handleExitLiveRoom = useCallback(() => {
    setLiveRoomTarget(null);
  }, []);

  const handleOpenPlanSim = useCallback((name, shard) => {
    const resolvedShard = shard || (selectedShard !== 'all' ? selectedShard : config?.defaultShard) || 'shard2';
    setPendingPlanTarget({
      room: String(name || '').trim().toUpperCase(),
      shard: resolvedShard,
      nonce: Date.now() + Math.random(),
    });
    setLiveRoomTarget(null);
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

  const fullCanvas = activeView === 'empire-map';

  return (
    <>
      <SidebarProvider>
        <AppSidebar
          activeView={activeView}
          onSelectView={handleSelectView}
          serverConfig={config}
          unackedTotal={alertsState.summary?.unackedTotal || 0}
          unackedCritical={alertsState.summary?.unackedByLevel?.critical || 0}
          heartbeats={heartbeats.shards}
          wsStatus={heartbeats.ws}
          storageStats={systemStatus.status?.storage}
        />

        <SidebarInset>
          <Topbar
            activeView={activeView}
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
            serverConfig={config}
          />

          <main
            data-main-scroll="true"
            className={cn(
              'min-h-0 flex-1',
              fullCanvas
                ? 'overflow-y-auto p-3 pb-20 lg:overflow-hidden lg:p-4 lg:pb-4'
                : 'overflow-y-auto px-4 py-5 pb-20 lg:px-6 lg:py-6 lg:pb-6',
            )}
          >
            <div className={cn(fullCanvas ? 'h-full' : 'mx-auto max-w-[1520px]')}>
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
                <>
                  <div className={cn('h-full', liveRoomTarget && 'hidden')}>
                    <EmpireMapView
                      initialShard={selectedShard !== 'all' ? selectedShard : (config?.defaultShard || 'shard2')}
                      availableShards={shards}
                      serverConfig={config}
                      configReady={Boolean(config)}
                      paused={Boolean(liveRoomTarget)}
                      onOpenPlanSim={handleOpenPlanSim}
                      onOpenRoom={handleOpenRoom}
                      onEnterLiveRoom={handleOpenLiveRoom}
                    />
                  </div>
                  {liveRoomTarget && (
                    <Suspense
                      fallback={(
                        <div className="grid h-full min-h-[420px] place-items-center rounded-xl border border-border bg-card text-xs text-muted-foreground">
                          正在加载 1:1 实时房间渲染器…
                        </div>
                      )}
                    >
                      <LiveRoomView
                        shard={
                          liveRoomTarget.shard
                          || (selectedShard !== 'all' ? selectedShard : config?.defaultShard)
                          || (serverKind === 'season' ? 'shardSeason' : 'shard2')
                        }
                        roomName={liveRoomTarget.room}
                        onSelectRoom={nextRoom => handleOpenLiveRoom(
                          nextRoom,
                          liveRoomTarget.shard
                          || (selectedShard !== 'all' ? selectedShard : config?.defaultShard)
                          || (serverKind === 'season' ? 'shardSeason' : 'shard2'),
                        )}
                        onBack={handleExitLiveRoom}
                        onOpenPlanSim={handleOpenPlanSim}
                        onOpenRoomDrawer={handleOpenRoom}
                      />
                    </Suspense>
                  )}
                </>
              )}

              {activeView === 'plan-sim' && (
                <PlanSimView
                  rooms={overview?.rooms || []}
                  shards={shards}
                  defaultShard={selectedShard !== 'all' ? selectedShard : (config?.defaultShard || 'shard2')}
                  serverConfig={config}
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

              {activeView === 'leaderboard' && (
                <LeaderboardRaceView
                  meHint={overview?.account?.username || null}
                  serverConfig={config}
                />
              )}
            </div>
          </main>
        </SidebarInset>
      </SidebarProvider>

      <MobileBottomNav
        activeView={activeView}
        onSelectView={handleSelectView}
        unackedTotal={alertsState.summary?.unackedTotal || 0}
      />

      <RoomDetailDrawer
        selection={drawerSelection}
        onClose={() => setDrawerSelection(null)}
        onAckAlert={() => alertsState.refresh()}
        onOpenPlanSim={handleOpenPlanSim}
        onOpenLiveRoom={handleOpenLiveRoom}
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
    </>
  );
}
