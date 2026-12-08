import {
  Bell,
  Database,
  Globe,
  LineChart,
  Map as MapIcon,
  Radar,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trophy,
} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import {formatBytes} from '@/lib/format';
import {getServerBadgeMeta, resolveServerKind} from '@/lib/leaderboard-helpers';
import {cn} from '@/lib/utils';

export const NAV_ITEMS = [
  {id: 'overview', label: '指挥总览', shortLabel: '总览', kbd: '1', icon: Radar},
  {id: 'alerts', label: '告警中心', shortLabel: '告警', kbd: '2', icon: Bell},
  {id: 'strategy', label: '战略透视', shortLabel: '战略', kbd: '3', icon: ShieldAlert},
  {id: 'empire-map', label: '帝国大地图', shortLabel: '地图', kbd: '4', icon: Globe},
  {id: 'plan-sim', label: '房间规划', shortLabel: '规划', kbd: '5', icon: MapIcon},
  {id: 'console', label: '实时终端', shortLabel: '终端', kbd: '6', icon: Terminal},
  {id: 'trends', label: '趋势与系统', shortLabel: '趋势', kbd: '7', icon: LineChart},
  {id: 'leaderboard', label: '竞速排行', shortLabel: '竞速', kbd: '8', icon: Trophy},
];

function serverBadgeVariant(color) {
  return color === 'amber' ? 'warning' : 'info';
}

export function AppSidebar({
  activeView,
  onSelectView,
  serverConfig = null,
  unackedTotal = 0,
  unackedCritical = 0,
  heartbeats = [],
  wsStatus = null,
  storageStats = null,
}) {
  const {setOpenMobile} = useSidebar();
  const healthyShards = heartbeats.filter(h => h.state === 'healthy').length;
  const totalShards = heartbeats.length;
  const wsOnline = Boolean(wsStatus?.authenticated);
  const serverKind = resolveServerKind(serverConfig);
  const serverBadge = getServerBadgeMeta(serverKind);

  return (
    <Sidebar className="select-none">
      <SidebarHeader>
        <div className="flex items-center gap-2.5 px-1 py-0.5">
          <div className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-primary text-xs font-semibold tracking-tight text-primary-foreground">
            SC
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold tracking-tight text-sidebar-foreground">
                帝国指挥台
              </span>
              <Badge variant={serverBadgeVariant(serverBadge.color)} className="shrink-0 px-1.5 py-0 text-[10px]">
                {serverBadge.label}
              </Badge>
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              Screeps Command
            </div>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent aria-label="主导航">
        <SidebarGroup>
          <SidebarGroupLabel>作战与观测</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV_ITEMS.map(({id, label, kbd, icon: Icon}) => {
                const active = activeView === id;
                return (
                  <SidebarMenuItem key={id}>
                    <SidebarMenuButton
                      type="button"
                      data-nav={id}
                      isActive={active}
                      onClick={() => {
                        onSelectView(id);
                        setOpenMobile(false);
                      }}
                    >
                      <Icon className="size-4" />
                      <span className="truncate">{label}</span>
                      <SidebarMenuBadge>
                        {id === 'alerts' && unackedTotal > 0 ? (
                          <Badge
                            variant={unackedCritical > 0 ? 'destructive' : 'warning'}
                            className="px-1.5 py-0 text-[10px] tabular-nums"
                          >
                            {unackedTotal}
                          </Badge>
                        ) : (
                          <kbd className="rounded border border-border bg-background/60 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                            {kbd}
                          </kbd>
                        )}
                      </SidebarMenuBadge>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter data-sidebar-footer="true" className="gap-1.5 text-xs">
        <div className="flex items-center justify-between rounded-md border border-border/70 bg-muted/40 px-2.5 py-1.5">
          <span className="flex items-center gap-2 text-muted-foreground">
            <span
              className={cn(
                'size-2 rounded-full',
                wsOnline ? 'bg-emerald-500 animate-tactical-pulse' : 'bg-amber-500',
              )}
            />
            <span>分片链路</span>
          </span>
          <span className="font-mono font-medium text-foreground tabular-nums">
            {totalShards ? `${healthyShards}/${totalShards}` : wsOnline ? '在线' : '待连接'}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-md border border-border/70 bg-muted/40 px-2.5 py-1.5">
          <span className="flex items-center gap-2 text-muted-foreground">
            <Database className="size-3.5 text-muted-foreground" />
            <span>SQLite 库</span>
          </span>
          <span className="font-mono font-medium text-foreground tabular-nums">
            {storageStats?.dbSizeBytes != null ? formatBytes(storageStats.dbSizeBytes) : 'WAL'}
          </span>
        </div>

        <div className="flex items-center justify-between px-1 pt-0.5 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-emerald-500" />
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
      className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between border-t border-border bg-background/95 px-1 py-1 backdrop-blur lg:hidden"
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
                ? 'text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span className="max-w-full truncate">{shortLabel}</span>
            {id === 'alerts' && unackedTotal > 0 && (
              <span className="absolute top-0.5 right-1 rounded-full bg-rose-500 px-1 font-mono text-[9px] font-bold leading-tight text-white tabular-nums">
                {unackedTotal}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
