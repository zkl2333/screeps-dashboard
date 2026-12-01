import {useEffect, useState} from 'react';
import {AlertCircle} from 'lucide-react';
import {AppSidebar} from '../components/app-sidebar.jsx';
import {Header} from '../components/header.jsx';
import {HeartbeatBar} from '../components/heartbeat-bar.jsx';
import {OverviewCards} from '../components/overview-cards.jsx';
import {CpuChart} from '../components/cpu-chart.jsx';
import {RoomsPanel} from '../components/rooms-panel.jsx';
import {RoomDetail} from '../components/room-detail.jsx';
import {AlertsPanel} from '../components/alerts-panel.jsx';
import {ConsolePanel} from '../components/console-panel.jsx';
import {SystemPanel} from '../components/system-panel.jsx';
import {useDashboard} from '../hooks/use-dashboard.js';
import {useAlerts, useHeartbeats} from '../hooks/use-hub.js';

function readInitialRoute() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  const validView = ['overview', 'alerts', 'console', 'system'].includes(view) ? view : 'overview';
  const shard = params.get('shard') || 'all';
  const room = params.get('room') || '';
  const level = params.get('level') || 'all';
  return {validView, shard, room, level};
}

export function DashboardPage() {
  const initial = readInitialRoute();
  const [activeView, setActiveView] = useState(initial.validView);
  const {overview, config, loading, error, refresh} = useDashboard();
  const [selection, setSelection] = useState(null);
  const [roomName, setRoomName] = useState('');
  const [shard, setShard] = useState('shard0');
  const [alertFilters, setAlertFilters] = useState({
    shard: initial.shard,
    level: initial.level,
    acked: 'all',
    room: initial.room,
    q: '',
    limit: 100,
  });

  const shards = overview?.shards || [config?.defaultShard || 'shard0'];
  const heartbeats = useHeartbeats();
  const alertsState = useAlerts(alertFilters);

  useEffect(() => {
    if (overview?.defaultShard) setShard(overview.defaultShard);
  }, [overview?.defaultShard]);

  function search(event) {
    event.preventDefault();
    if (/^[EW]\d+[NS]\d+$/.test(roomName)) {
      setSelection({name: roomName, shard});
    }
  }

  return (
    <div className="flex min-h-screen bg-muted/25">
      <AppSidebar
        activeView={activeView}
        onSelectView={setActiveView}
        unackedCritical={alertsState.summary?.unackedByLevel?.critical || 0}
        unackedWarning={alertsState.summary?.unackedByLevel?.warning || 0}
      />

      <div className="min-w-0 flex-1">
        <Header
          activeView={activeView}
          onSelectView={setActiveView}
          loading={loading}
          error={error}
          onRefresh={refresh}
          roomName={roomName}
          setRoomName={setRoomName}
          shard={shard}
          setShard={setShard}
          shards={shards}
          onSearch={search}
        />

        <main className="space-y-6 p-4 md:p-6">
          {activeView === 'overview' && (
            <>
              <div>
                <h2 className="text-2xl font-semibold tracking-tight">总览</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {overview
                    ? `${overview.account.username} · Tick ${overview.gameTime.toLocaleString('zh-CN')}`
                    : '正在加载 Screeps API 数据'}
                </p>
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                  <AlertCircle className="size-4" />
                  {error}
                </div>
              )}

              <HeartbeatBar
                shards={heartbeats.shards}
                ws={heartbeats.ws}
                summary={alertsState.summary}
                onOpenAlerts={() => setActiveView('alerts')}
                onAckAlert={id => alertsState.ackAlert(id)}
              />

              <OverviewCards overview={overview} />
              <CpuChart shards={overview?.shards || []} />
              <RoomsPanel overview={overview} onSelect={(name, nextShard) => setSelection({name, shard: nextShard})} />
            </>
          )}

          {activeView === 'alerts' && (
            <AlertsPanel
              shards={shards}
              alertsState={alertsState}
              filters={alertFilters}
              setFilters={setAlertFilters}
              onSelectRoom={(name, nextShard) => setSelection({name, shard: nextShard})}
            />
          )}

          {activeView === 'console' && <ConsolePanel shards={shards} />}
          {activeView === 'system' && <SystemPanel />}
        </main>
      </div>

      <RoomDetail selection={selection} onOpenChange={open => !open && setSelection(null)} />
    </div>
  );
}
