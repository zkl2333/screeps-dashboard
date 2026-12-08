import {
  ArrowPathIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  SignalIcon,
  SignalSlashIcon,
  SunIcon,
} from '@heroicons/react/16/solid';
import {Badge} from './catalyst/badge.jsx';
import {Button} from './catalyst/button.jsx';
import {Navbar, NavbarDivider, NavbarItem, NavbarSection, NavbarSpacer} from './catalyst/navbar.jsx';
import {formatTimeShort, formatUpdated} from '../lib/format.js';
import {getServerBadgeMeta, resolveServerKind} from '../lib/leaderboard-helpers.js';
import {cn} from '../lib/utils.js';

export function MobileNavbar({
  loading = false,
  onRefresh,
  onOpenCommandPalette,
  theme = 'dark',
  onToggleTheme,
  serverConfig = null,
}) {
  const serverBadge = getServerBadgeMeta(resolveServerKind(serverConfig));
  return (
    <Navbar>
      <div className="flex min-w-0 items-center gap-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-zinc-950 text-[10px] font-semibold text-white dark:bg-white/10">
          SC
        </span>
        <span className="truncate text-sm font-semibold text-zinc-950 dark:text-white">
          帝国指挥台
        </span>
        <Badge color={serverBadge.color} className="shrink-0 text-[10px]/4">
          {serverBadge.label}
        </Badge>
      </div>
      <NavbarSpacer />
      <NavbarSection className="gap-1">
        <NavbarItem onClick={onOpenCommandPalette} aria-label="打开命令面板">
          <MagnifyingGlassIcon />
        </NavbarItem>
        <NavbarItem onClick={onRefresh} disabled={loading} aria-label="刷新数据">
          <ArrowPathIcon className={cn(loading && 'animate-spin')} />
        </NavbarItem>
        <NavbarItem onClick={onToggleTheme} aria-label="切换主题">
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </NavbarItem>
      </NavbarSection>
    </Navbar>
  );
}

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
  serverConfig = null,
}) {
  const hbMap = new Map(heartbeats.map(h => [h.shard, h]));
  const wsAuthenticated = Boolean(wsStatus?.authenticated);
  const serverBadge = getServerBadgeMeta(resolveServerKind(serverConfig));

  return (
    <header className="sticky top-0 z-20 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-950/5 bg-white/95 px-4 py-2.5 backdrop-blur lg:px-6 dark:border-white/10 dark:bg-zinc-900/95">
      {/* Dynamic Shard Switcher */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
        <Badge color={serverBadge.color} className="mr-1 shrink-0" data-topbar-server-badge="true">
          {serverBadge.label}
        </Badge>
        <button
          type="button"
          onClick={() => onSelectShard('all')}
          className={cn(
            'shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition-colors',
            selectedShard === 'all'
              ? 'bg-zinc-950 text-white ring-zinc-950 dark:bg-white/10 dark:text-white dark:ring-white/20'
              : 'bg-transparent text-zinc-600 ring-zinc-950/10 hover:bg-zinc-950/5 hover:text-zinc-950 dark:text-zinc-400 dark:ring-white/10 dark:hover:bg-white/5 dark:hover:text-white',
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
                'flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs ring-1 ring-inset transition-colors',
                active
                  ? 'bg-zinc-950 text-white ring-zinc-950 dark:bg-white/10 dark:text-white dark:ring-white/20'
                  : 'bg-transparent text-zinc-600 ring-zinc-950/10 hover:bg-zinc-950/5 hover:text-zinc-950 dark:text-zinc-400 dark:ring-white/10 dark:hover:bg-white/5 dark:hover:text-white',
              )}
            >
              <span className={cn('size-1.5 rounded-full', dotColor)} />
              <span className="font-mono font-semibold">{shard}</span>
              {hb?.lastGameTick != null && (
                <span className="hidden font-mono text-[11px] opacity-70 tabular-nums lg:inline">
                  #{hb.lastGameTick.toLocaleString('zh-CN')}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Right Status & Actions (Desktop focused, mobile uses MobileNavbar for icon actions) */}
      <div className="hidden shrink-0 items-center gap-2 lg:flex">
        {/* SSE + Upstream WS Indicator */}
        <div
          className="flex items-center gap-2 rounded-lg bg-zinc-950/[0.03] px-2.5 py-1 text-xs ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10"
          title={`实时推送流: ${sseConnected ? '已连接' : '连接中'} · 上游 WebSocket: ${wsAuthenticated ? '已认证' : wsStatus?.enabled === false ? '已禁用' : '重连中'}`}
        >
          <span className="flex items-center gap-1.5">
            <span
              className={cn(
                'size-1.5 rounded-full',
                sseConnected ? 'bg-emerald-500 animate-tactical-pulse' : 'bg-amber-500',
              )}
            />
            <span className="text-zinc-600 dark:text-zinc-300">SSE</span>
          </span>
          <NavbarDivider className="h-3.5" />
          <span className="flex items-center gap-1">
            {wsAuthenticated ? (
              <SignalIcon className="size-3.5 text-emerald-500" />
            ) : (
              <SignalSlashIcon className="size-3.5 text-amber-500" />
            )}
            <span className="text-zinc-600 dark:text-zinc-300">
              {wsStatus?.enabled === false ? 'WS 关' : wsAuthenticated ? 'WS 在线' : 'WS 待连'}
            </span>
          </span>
        </div>

        {/* Last sampling time */}
        <span
          className="hidden font-mono text-xs text-zinc-500 tabular-nums xl:inline dark:text-zinc-400"
          title={lastUpdatedAt ? `最近采样：${formatTimeShort(lastUpdatedAt)}` : ''}
        >
          {error ? '采样异常' : formatUpdated(lastUpdatedAt)}
        </span>

        {/* Cmd+K Palette Trigger */}
        <Button
          type="button"
          outline
          onClick={onOpenCommandPalette}
          data-cmdk-trigger="true"
          title="全局命令面板 (⌘K / Ctrl+K)"
        >
          <MagnifyingGlassIcon data-slot="icon" />
          <span>搜索 / 跳转…</span>
          <kbd className="ml-1 rounded bg-zinc-950/5 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
            ⌘K
          </kbd>
        </Button>

        {/* Manual Refresh */}
        <Button
          type="button"
          outline
          onClick={onRefresh}
          disabled={loading}
          title="手动刷新数据"
        >
          <ArrowPathIcon data-slot="icon" className={cn(loading && 'animate-spin')} />
          <span>刷新</span>
        </Button>

        {/* Theme Toggle */}
        <Button
          type="button"
          outline
          onClick={onToggleTheme}
          title={theme === 'dark' ? '切换浅色主题' : '切换深色主题'}
          aria-label="切换主题"
        >
          {theme === 'dark' ? <SunIcon data-slot="icon" /> : <MoonIcon data-slot="icon" />}
        </Button>
      </div>
    </header>
  );
}
