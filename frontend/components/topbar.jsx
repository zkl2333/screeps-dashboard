import {
  ChevronRight,
  Moon,
  Radio,
  RefreshCw,
  Search,
  Sun,
} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {Separator} from '@/components/ui/separator';
import {SidebarTrigger} from '@/components/ui/sidebar';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {NAV_ITEMS} from '@/components/app-sidebar';
import {formatTimeShort, formatUpdated} from '@/lib/format';
import {getServerBadgeMeta, resolveServerKind} from '@/lib/leaderboard-helpers';
import {cn} from '@/lib/utils';

export function Topbar({
  activeView = 'overview',
  shards = [],
  selectedShard = 'all',
  onSelectShard,
  heartbeats = [],
  sseConnected = false,
  wsStatus = null,
  loading = false,
  error = null,
  lastUpdatedAt = null,
  onRefresh,
  onOpenCommandPalette,
  theme = 'dark',
  onToggleTheme,
  serverConfig = null,
}) {
  const hbMap = new Map(heartbeats.map(h => [h.shard, h]));
  const wsAuthenticated = Boolean(wsStatus?.authenticated);
  const serverKind = resolveServerKind(serverConfig);
  const serverBadge = getServerBadgeMeta(serverKind);
  const currentNav = NAV_ITEMS.find(n => n.id === activeView);

  return (
    <header className="sticky top-0 z-20 flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border bg-background/95 px-3 backdrop-blur lg:px-6">
      {/* Left: Mobile trigger + Breadcrumb + Shard Switcher */}
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
        <SidebarTrigger />

        <div className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap text-xs sm:flex">
          <span className="font-medium text-muted-foreground">Screeps</span>
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
          <span className="font-semibold text-foreground">{currentNav?.label || '指挥总览'}</span>
        </div>

        <Badge
          variant={serverBadge.color === 'amber' ? 'warning' : 'info'}
          className="shrink-0"
          data-topbar-server-badge="true"
        >
          {serverBadge.label}
        </Badge>

        <Separator orientation="vertical" className="mx-1 hidden h-4 sm:block" />

        {shards.length === 1 ? (
          (() => {
            const onlyShard = shards[0];
            const hb = hbMap.get(onlyShard);
            const dotColor = hb?.state === 'down'
              ? 'bg-rose-500'
              : hb?.state === 'suspect'
                ? 'bg-amber-500'
                : 'bg-emerald-500';
            return (
              <div
                className="flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs"
                data-topbar-single-shard={onlyShard}
              >
                <span className={cn('size-1.5 rounded-full', dotColor)} />
                <span className="font-mono font-medium text-foreground">{onlyShard}</span>
                {hb?.lastGameTick != null && (
                  <span className="hidden font-mono text-[11px] text-muted-foreground tabular-nums sm:inline">
                    #{hb.lastGameTick.toLocaleString('zh-CN')}
                  </span>
                )}
              </div>
            );
          })()
        ) : (
          <>
            {/* Mobile shard select */}
            <div className="sm:hidden">
              <Select value={selectedShard} onValueChange={onSelectShard}>
                <SelectTrigger className="h-7 w-28 font-mono text-xs" aria-label="选择镜面">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部镜面</SelectItem>
                  {shards.map(shard => (
                    <SelectItem key={shard} value={shard}>{shard}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Desktop/Tablet shard switcher pills */}
            <div className="hidden items-center gap-1 rounded-lg bg-muted/60 p-0.5 sm:flex">
              <button
                type="button"
                onClick={() => onSelectShard('all')}
                className={cn(
                  'shrink-0 rounded-md px-2 py-1 text-xs font-medium transition-colors',
                  selectedShard === 'all'
                    ? 'bg-background text-foreground shadow-xs dark:bg-card'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                全部镜面
              </button>

              {shards.map(shard => {
                const hb = hbMap.get(shard);
                const active = selectedShard === shard;
                const dotColor = hb?.state === 'down'
                  ? 'bg-rose-500'
                  : hb?.state === 'suspect'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500';
                return (
                  <button
                    key={shard}
                    type="button"
                    onClick={() => onSelectShard(active ? 'all' : shard)}
                    className={cn(
                      'flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs transition-colors',
                      active
                        ? 'bg-background text-foreground shadow-xs dark:bg-card'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span className={cn('size-1.5 rounded-full', dotColor)} />
                    <span className="font-mono font-medium">{shard}</span>
                    {hb?.lastGameTick != null && (
                      <span className="hidden font-mono text-[11px] text-muted-foreground tabular-nums xl:inline">
                        #{hb.lastGameTick.toLocaleString('zh-CN')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Right: Link Status + Cmd+K + Refresh + Theme */}
      <div className="flex shrink-0 items-center gap-1.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="hidden items-center gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs lg:flex">
              <span className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    sseConnected ? 'bg-emerald-500 animate-tactical-pulse' : 'bg-amber-500',
                  )}
                />
                <span className="text-muted-foreground">SSE</span>
              </span>
              <Separator orientation="vertical" className="h-3" />
              <span className="flex items-center gap-1">
                <Radio className={cn('size-3', wsAuthenticated ? 'text-emerald-500' : 'text-amber-500')} />
                <span className="text-muted-foreground">
                  {wsStatus?.enabled === false ? 'WS 关' : wsAuthenticated ? 'WS 在线' : 'WS 待连'}
                </span>
              </span>
            </div>
          </TooltipTrigger>
          <TooltipContent>
            {`实时推送流: ${sseConnected ? '已连接' : '连接中'} · 上游 WebSocket: ${wsAuthenticated ? '已认证' : wsStatus?.enabled === false ? '已禁用' : '重连中'}`}
          </TooltipContent>
        </Tooltip>

        <span
          className="hidden px-1 font-mono text-[11px] text-muted-foreground tabular-nums xl:inline"
          title={lastUpdatedAt ? `最近采样：${formatTimeShort(lastUpdatedAt)}` : ''}
        >
          {error ? '采样异常' : formatUpdated(lastUpdatedAt)}
        </span>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenCommandPalette}
          data-cmdk-trigger="true"
          title="全局命令面板 (⌘K / Ctrl+K)"
          className="text-muted-foreground"
        >
          <Search className="size-3.5" />
          <span className="hidden md:inline">搜索 / 跳转…</span>
          <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground sm:inline-block">
            ⌘K
          </kbd>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={loading}
          title="手动刷新数据"
          aria-label="刷新数据"
        >
          <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
          <span className="hidden lg:inline">刷新</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={onToggleTheme}
          title={theme === 'dark' ? '切换浅色主题' : '切换深色主题'}
          aria-label="切换主题"
        >
          {theme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
        </Button>
      </div>
    </header>
  );
}
