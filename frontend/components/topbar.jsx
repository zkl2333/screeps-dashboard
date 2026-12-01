import {Moon, RefreshCw, Search, Sun, Wifi, WifiOff} from 'lucide-react';
import {cn} from '../lib/utils.js';
import {formatTimeShort, formatUpdated} from '../lib/format.js';

export function Topbar({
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
}) {
  const hbMap = new Map(heartbeats.map(h => [h.shard, h]));
  const wsAuthenticated = Boolean(wsStatus?.authenticated);

  return (
    <header className="sticky top-0 z-20 flex min-h-13 shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-popover/95 px-3 py-2 backdrop-blur md:px-5">
      {/* Dynamic Shard Switcher */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
        <button
          type="button"
          onClick={() => onSelectShard('all')}
          className={cn(
            'shrink-0 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
            selectedShard === 'all'
              ? 'border-sky-500/40 bg-sky-500/15 text-sky-400'
              : 'border-border bg-secondary text-muted-foreground hover:text-foreground',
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
                'flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors',
                active
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-400'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground',
              )}
            >
              <span className={cn('size-1.5 rounded-full', dotColor)} />
              <span className="font-mono font-semibold">{shard}</span>
              {hb?.lastGameTick != null && (
                <span className="hidden font-mono text-[11px] opacity-75 lg:inline">
                  #{hb.lastGameTick.toLocaleString('zh-CN')}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Right Status & Actions */}
      <div className="flex shrink-0 items-center gap-2">
        {/* SSE + Upstream WS Indicator */}
        <div
          className="hidden items-center gap-2 rounded-lg border bg-secondary px-2.5 py-1 text-[11px] sm:flex"
          title={`实时推送流: ${sseConnected ? '已连接' : '连接中'} · 上游 WebSocket: ${wsAuthenticated ? '已认证' : wsStatus?.enabled === false ? '已禁用' : '重连中'}`}
        >
          <span className="flex items-center gap-1">
            <span
              className={cn(
                'size-1.5 rounded-full',
                sseConnected ? 'bg-emerald-500 animate-tactical-pulse' : 'bg-amber-500',
              )}
            />
            <span className="text-muted-foreground">SSE</span>
          </span>
          <span className="text-border">|</span>
          <span className="flex items-center gap-1">
            {wsAuthenticated ? (
              <Wifi className="size-3 text-emerald-400" />
            ) : (
              <WifiOff className="size-3 text-amber-400" />
            )}
            <span className="text-muted-foreground">
              {wsStatus?.enabled === false ? 'WS 关' : wsAuthenticated ? 'WS 在线' : 'WS 待连'}
            </span>
          </span>
        </div>

        {/* Last sampling time */}
        <span
          className="hidden font-mono text-[11px] text-muted-foreground xl:inline"
          title={lastUpdatedAt ? `最近采样：${formatTimeShort(lastUpdatedAt)}` : ''}
        >
          {error ? '采样异常' : formatUpdated(lastUpdatedAt)}
        </span>

        {/* Cmd+K Palette Trigger */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          data-cmdk-trigger="true"
          className="flex items-center gap-2 rounded-lg border bg-secondary px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
          title="全局命令面板 (⌘K / Ctrl+K)"
        >
          <Search className="size-3.5" />
          <span className="hidden sm:inline">搜索房间 / 跳转…</span>
          <kbd className="hidden rounded bg-background/60 px-1.5 py-0.5 font-mono text-[10px] sm:inline">⌘K</kbd>
        </button>

        {/* Manual Refresh */}
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded-lg border bg-secondary px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
          title="手动刷新数据"
        >
          <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
          <span className="hidden md:inline">刷新</span>
        </button>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center justify-center rounded-lg border bg-secondary p-1.5 text-muted-foreground transition-colors hover:text-foreground"
          title={theme === 'dark' ? '切换浅色主题' : '切换深色主题'}
          aria-label="切换主题"
        >
          {theme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
        </button>
      </div>
    </header>
  );
}
