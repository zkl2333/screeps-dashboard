import {
  Bell,
  Compass,
  Crosshair,
  Database,
  Globe2,
  Shield,
  Swords,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import {cn} from '../lib/utils.js';
import {formatBytes} from '../lib/format.js';

export const NAV_ITEMS = [
  {id: 'overview', label: '指挥总览', shortLabel: '总览', kbd: '1', icon: Crosshair},
  {id: 'alerts', label: '告警中心', shortLabel: '告警', kbd: '2', icon: Bell},
  {id: 'strategy', label: '战略透视', shortLabel: '战略', kbd: '3', icon: Swords},
  {id: 'empire-map', label: '帝国大地图', shortLabel: '地图', kbd: '4', icon: Globe2},
  {id: 'plan-sim', label: '房间规划', shortLabel: '规划', kbd: '5', icon: Compass},
  {id: 'console', label: '实时终端', shortLabel: '终端', kbd: '6', icon: Terminal},
  {id: 'trends', label: '趋势与系统', shortLabel: '趋势', kbd: '7', icon: TrendingUp},
];

export function AppSidebar({
  activeView,
  onSelectView,
  unackedTotal = 0,
  unackedCritical = 0,
  heartbeats = [],
  wsStatus = null,
  storageStats = null,
}) {
  const healthyShards = heartbeats.filter(h => h.state === 'healthy').length;
  const totalShards = heartbeats.length;
  const wsOnline = Boolean(wsStatus?.authenticated);

  return (
    <>
      {/* Desktop Left Sidebar (224px, locked to viewport height) */}
      <aside className="hidden md:flex md:h-screen md:overflow-hidden w-56 shrink-0 flex-col border-r bg-sidebar px-2.5 py-3 select-none">
        <div className="mb-2.5 flex shrink-0 items-center gap-2.5 border-b px-2 pb-3">
          <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-sky-500 to-emerald-500 text-xs font-extrabold text-white shadow-sm shadow-sky-500/25">
            SC
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold tracking-tight">帝国指挥台</div>
            <div className="truncate text-[11px] text-muted-foreground">Screeps Command</div>
          </div>
        </div>

        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto" aria-label="主导航">
          {NAV_ITEMS.map(({id, label, kbd, icon: Icon}) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                data-nav={id}
                onClick={() => onSelectView(id)}
                className={cn(
                  'flex w-full shrink-0 items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium transition-all',
                  active
                    ? 'border-sky-500/25 bg-sky-500/12 text-sky-400'
                    : 'border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground',
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="size-4 shrink-0" />
                  <span>{label}</span>
                </span>
                {id === 'alerts' && unackedTotal > 0 ? (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold',
                      unackedCritical > 0
                        ? 'bg-rose-500 text-white'
                        : 'border border-amber-500/30 bg-amber-500/15 text-amber-400',
                    )}
                  >
                    {unackedTotal}
                  </span>
                ) : (
                  <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {kbd}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto shrink-0 space-y-1.5 border-t pt-2.5 text-[11px]">
          <div className="flex items-center justify-between rounded-lg border bg-secondary px-2.5 py-1.5 text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span
                className={cn(
                  'size-2 rounded-full',
                  wsOnline ? 'bg-emerald-500 animate-tactical-pulse' : 'bg-amber-500',
                )}
              />
              <span>分片链路</span>
            </span>
            <span className="font-mono text-foreground">
              {totalShards ? `${healthyShards}/${totalShards}` : wsOnline ? '在线' : '待连接'}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-lg border bg-secondary px-2.5 py-1.5 text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Database className="size-3.5 text-sky-400" />
              <span>SQLite 库</span>
            </span>
            <span className="font-mono text-foreground">
              {storageStats?.dbSizeBytes != null ? formatBytes(storageStats.dbSizeBytes) : 'WAL'}
            </span>
          </div>

          <div className="flex items-center justify-between px-1 text-muted-foreground">
            <span className="flex items-center gap-1">
              <Shield className="size-3 text-emerald-400" />
              上游只读保护
            </span>
            <span className="font-mono text-emerald-400">GET ONLY</span>
          </div>
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between border-t bg-sidebar/95 px-0.5 py-1 backdrop-blur md:hidden"
        aria-label="移动端主导航"
      >
        {NAV_ITEMS.map(({id, shortLabel, icon: Icon}) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              data-mobile-nav={id}
              onClick={() => onSelectView(id)}
              className={cn(
                'relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-md px-0.5 py-1 text-[10px] font-medium transition-colors',
                active ? 'text-sky-400' : 'text-muted-foreground',
              )}
            >
              <Icon className="size-3.5 shrink-0" />
              <span className="max-w-full truncate">{shortLabel}</span>
              {id === 'alerts' && unackedTotal > 0 && (
                <span className="absolute right-1 top-0.5 rounded-full bg-rose-500 px-1 font-mono text-[9px] font-bold leading-tight text-white">
                  {unackedTotal}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
}
