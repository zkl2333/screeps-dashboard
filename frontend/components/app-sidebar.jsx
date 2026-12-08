import {
  BellIcon,
  ChartBarSquareIcon,
  CircleStackIcon,
  CommandLineIcon,
  GlobeAltIcon,
  MapIcon,
  ShieldCheckIcon,
  ShieldExclamationIcon,
  TrophyIcon,
  ViewfinderCircleIcon,
} from '@heroicons/react/20/solid';
import {Badge} from './catalyst/badge.jsx';
import {
  Sidebar,
  SidebarBody,
  SidebarFooter,
  SidebarHeader,
  SidebarHeading,
  SidebarItem,
  SidebarLabel,
  SidebarSection,
} from './catalyst/sidebar.jsx';
import {formatBytes} from '../lib/format.js';
import {getServerBadgeMeta, resolveServerKind} from '../lib/leaderboard-helpers.js';
import {cn} from '../lib/utils.js';

export const NAV_ITEMS = [
  {id: 'overview', label: '指挥总览', shortLabel: '总览', kbd: '1', icon: ViewfinderCircleIcon},
  {id: 'alerts', label: '告警中心', shortLabel: '告警', kbd: '2', icon: BellIcon},
  {id: 'strategy', label: '战略透视', shortLabel: '战略', kbd: '3', icon: ShieldExclamationIcon},
  {id: 'empire-map', label: '帝国大地图', shortLabel: '地图', kbd: '4', icon: GlobeAltIcon},
  {id: 'plan-sim', label: '房间规划', shortLabel: '规划', kbd: '5', icon: MapIcon},
  {id: 'console', label: '实时终端', shortLabel: '终端', kbd: '6', icon: CommandLineIcon},
  {id: 'trends', label: '趋势与系统', shortLabel: '趋势', kbd: '7', icon: ChartBarSquareIcon},
  {id: 'leaderboard', label: '竞速排行', shortLabel: '竞速', kbd: '8', icon: TrophyIcon},
];

export function AppSidebar({
  activeView,
  onSelectView,
  onNavigate,
  serverConfig = null,
  unackedTotal = 0,
  unackedCritical = 0,
  heartbeats = [],
  wsStatus = null,
  storageStats = null,
}) {
  const healthyShards = heartbeats.filter(h => h.state === 'healthy').length;
  const totalShards = heartbeats.length;
  const wsOnline = Boolean(wsStatus?.authenticated);
  const serverKind = resolveServerKind(serverConfig);
  const serverBadge = getServerBadgeMeta(serverKind);

  return (
    <Sidebar className="select-none">
      <SidebarHeader>
        <div className="flex items-center gap-3 px-2 py-1">
          <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-zinc-950 text-xs font-semibold tracking-tight text-white ring-1 ring-zinc-950/10 dark:bg-white/10 dark:ring-white/15">
            SC
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm/5 font-semibold text-zinc-950 dark:text-white">
                帝国指挥台
              </span>
              <Badge color={serverBadge.color} className="shrink-0 text-[10px]/4">
                {serverBadge.label}
              </Badge>
            </div>
            <div className="truncate text-xs/4 text-zinc-500 dark:text-zinc-400">
              Screeps Command
            </div>
          </div>
        </div>
      </SidebarHeader>

      <SidebarBody aria-label="主导航">
        <SidebarSection>
          <SidebarHeading>作战与观测</SidebarHeading>
          {NAV_ITEMS.map(({id, label, kbd, icon: Icon}) => {
            const active = activeView === id;
            return (
              <SidebarItem
                key={id}
                data-nav={id}
                current={active}
                onClick={() => {
                  onSelectView(id);
                  onNavigate?.();
                }}
              >
                <Icon />
                <SidebarLabel>{label}</SidebarLabel>
                {id === 'alerts' && unackedTotal > 0 ? (
                  <Badge
                    color={unackedCritical > 0 ? 'rose' : 'amber'}
                    className="ml-auto tabular-nums"
                  >
                    {unackedTotal}
                  </Badge>
                ) : (
                  <kbd className="ml-auto rounded bg-zinc-950/5 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-500 dark:bg-white/5 dark:text-zinc-400">
                    {kbd}
                  </kbd>
                )}
              </SidebarItem>
            );
          })}
        </SidebarSection>
      </SidebarBody>

      <SidebarFooter data-sidebar-footer="true" className="gap-1.5 text-xs">
        <div className="flex items-center justify-between rounded-lg bg-zinc-950/[0.03] px-2.5 py-1.5 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
          <span className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
            <span
              className={cn(
                'size-2 rounded-full',
                wsOnline ? 'bg-emerald-500 animate-tactical-pulse' : 'bg-amber-500',
              )}
            />
            <span>分片链路</span>
          </span>
          <span className="font-mono font-medium text-zinc-950 tabular-nums dark:text-white">
            {totalShards ? `${healthyShards}/${totalShards}` : wsOnline ? '在线' : '待连接'}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-zinc-950/[0.03] px-2.5 py-1.5 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
          <span className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
            <CircleStackIcon className="size-3.5 text-zinc-500 dark:text-zinc-400" />
            <span>SQLite 库</span>
          </span>
          <span className="font-mono font-medium text-zinc-950 tabular-nums dark:text-white">
            {storageStats?.dbSizeBytes != null ? formatBytes(storageStats.dbSizeBytes) : 'WAL'}
          </span>
        </div>

        <div className="flex items-center justify-between px-1.5 pt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
          <span className="flex items-center gap-1.5">
            <ShieldCheckIcon className="size-3.5 text-emerald-500" />
            <span>上游只读保护</span>
          </span>
          <span className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
            GET ONLY
          </span>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

export function MobileBottomNav({activeView, onSelectView, unackedTotal = 0}) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between border-t border-zinc-950/10 bg-white/95 px-1 py-1 backdrop-blur lg:hidden dark:border-white/10 dark:bg-zinc-950/95"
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
              active
                ? 'text-zinc-950 dark:text-white'
                : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200',
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span className="max-w-full truncate">{shortLabel}</span>
            {id === 'alerts' && unackedTotal > 0 && (
              <span className="absolute right-1 top-0.5 rounded-full bg-rose-500 px-1 font-mono text-[9px] font-bold leading-tight text-white tabular-nums">
                {unackedTotal}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
