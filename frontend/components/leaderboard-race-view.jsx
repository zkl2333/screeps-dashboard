import {useEffect, useMemo, useState} from 'react';
import {
  ArrowUpDown,
  Info,
  Plus,
  RefreshCw,
  Search,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {CartesianGrid, Line, LineChart, XAxis, YAxis} from 'recharts';
import {Alert, AlertDescription} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {ChartContainer, ChartTooltip} from '@/components/ui/chart';
import {Checkbox} from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {ScrollArea} from '@/components/ui/scroll-area';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {useLeaderboardRace} from '@/hooks/use-leaderboard';
import {formatDateTime, formatNumber} from '@/lib/format';
import {
  assignPlayerColors,
  buildChartRows,
  formatChartAxisValue,
  formatDeltaScore,
  formatRaceScore,
  formatRaceValue,
  getLeaderboardStorageKey,
  getPlayerAvgValue,
  getPlayerLatestValue,
  getServerBadgeMeta,
  mergeSelectedPlayers,
  RACE_TIME_WINDOWS,
  RACE_UNIT_OPTIONS,
  resolveServerKind,
  sortLeaderboardPlayers,
} from '@/lib/leaderboard-helpers';
import {cn} from '@/lib/utils';

const MODE_LABELS = {
  world: 'GCL 榜',
  power: 'Power 月榜',
};

function readSavedPlayers(storageKey) {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeSavedPlayers(storageKey, players) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(players));
  } catch {
    // ignore storage quota errors
  }
}

function RaceChartTooltip({active, payload, label, unit, playerByName}) {
  if (!active || !Array.isArray(payload) || payload.length === 0) return null;

  const sorted = [...payload]
    .filter(item => item.value !== null && item.value !== undefined && Number.isFinite(Number(item.value)))
    .sort((a, b) => Number(b.value) - Number(a.value));

  if (sorted.length === 0) return null;
  const rowTick = payload[0]?.payload?.gameTime;

  return (
    <div className="min-w-52 rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-md">
      <div className="mb-2 flex items-center justify-between gap-3 border-b border-border pb-1.5 font-mono text-[11px] text-muted-foreground">
        <span>{label}</span>
        {rowTick != null && <span>tick {formatNumber(rowTick, 'full')}</span>}
      </div>
      <div className="space-y-1">
        {sorted.map(item => {
          const info = playerByName.get(item.name);
          return (
            <div key={item.name} className="flex items-center justify-between gap-4">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="size-2 shrink-0 rounded-full" style={{backgroundColor: item.color}} />
                <span className="truncate font-mono text-foreground">
                  {info ? `#${info.rank} ` : ''}{item.name}
                </span>
              </span>
              <span className="shrink-0 font-mono font-semibold text-foreground tabular-nums">
                {formatRaceValue(item.value, unit)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PlayerManageDialog({
  open,
  onClose,
  allPlayers = [],
  selectedSet,
  onTogglePlayer,
  onResetDefault,
  meUsername,
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allPlayers;
    return allPlayers.filter(p => p.username.toLowerCase().includes(q));
  }, [allPlayers, query]);

  return (
    <Dialog open={open} onOpenChange={nextOpen => { if (!nextOpen) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>管理对比玩家</DialogTitle>
          <DialogDescription>
            从已采集的全服玩家中勾选需要同屏对比的账号；选择会按服务器与榜单模式自动保存。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="输入玩家名筛选…"
                aria-label="筛选对比玩家"
                className="pl-8"
              />
            </div>
            <Button type="button" variant="outline" size="sm" onClick={onResetDefault}>
              恢复默认
            </Button>
          </div>

          <ScrollArea className="h-72 rounded-lg border border-border">
            <div className="divide-y divide-border">
              {filtered.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  未找到匹配玩家
                </div>
              ) : (
                filtered.map(player => {
                  const checked = selectedSet.has(player.username);
                  return (
                    <button
                      key={player.userId}
                      type="button"
                      onClick={() => onTogglePlayer(player.username)}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors hover:bg-accent/50"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Checkbox checked={checked} className="pointer-events-none" />
                        <span className="font-mono text-muted-foreground tabular-nums">
                          #{player.rank}
                        </span>
                        <span className="truncate font-mono font-medium text-foreground">
                          {player.username}
                        </span>
                        {(player.isMe || player.username === meUsername) && (
                          <Badge variant="warning">我</Badge>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                        {formatRaceScore(player.score)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button type="button" size="sm" onClick={onClose}>
            完成
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function LeaderboardRaceView({meHint = null, serverConfig = null}) {
  const initialServerKind = resolveServerKind(serverConfig);
  const [mode, setMode] = useState('world');
  const [windowId, setWindowId] = useState('24h');
  const [season, setSeason] = useState('');
  const [unitOverride, setUnitOverride] = useState(null);
  const [focusedPlayer, setFocusedPlayer] = useState(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [tableQuery, setTableQuery] = useState('');
  const [sortKey, setSortKey] = useState('rank');
  const [sortDir, setSortDir] = useState('asc');
  const [customSelection, setCustomSelection] = useState(null);

  const {data, loading, refreshing, error, refresh} = useLeaderboardRace({
    mode,
    season,
    windowId,
  });

  const serverKind = data?.serverKind || initialServerKind;
  const availableModes = data?.availableModes || (serverKind === 'season' ? ['world'] : ['world', 'power']);
  const unitOptions = RACE_UNIT_OPTIONS[serverKind] || RACE_UNIT_OPTIONS.main;
  const defaultUnit = data?.defaultUnit || (serverKind === 'season' ? 'per_tick' : 'per_hour');
  const activeUnit = unitOptions.some(u => u.id === unitOverride) ? unitOverride : defaultUnit;

  const storageKey = getLeaderboardStorageKey(serverKind, mode);

  useEffect(() => {
    const saved = readSavedPlayers(storageKey);
    setCustomSelection(saved);
    setFocusedPlayer(null);
  }, [storageKey]);

  const allPlayers = data?.allPlayers || [];
  const defaultPlayers = data?.defaultPlayers || [];

  const selectedPlayers = useMemo(
    () => mergeSelectedPlayers({savedList: customSelection, defaultPlayers, allPlayers}),
    [customSelection, defaultPlayers, allPlayers],
  );

  useEffect(() => {
    if (focusedPlayer && !selectedPlayers.includes(focusedPlayer)) {
      setFocusedPlayer(null);
    }
  }, [focusedPlayer, selectedPlayers]);

  const selectedSet = useMemo(() => new Set(selectedPlayers), [selectedPlayers]);
  const playerByName = useMemo(
    () => new Map(allPlayers.map(p => [p.username, p])),
    [allPlayers],
  );
  const playerColors = useMemo(
    () => assignPlayerColors(selectedPlayers, data?.me || meHint),
    [selectedPlayers, data?.me, meHint],
  );

  const selectedSummaries = useMemo(
    () => selectedPlayers
      .map(name => playerByName.get(name))
      .filter(Boolean)
      .sort((a, b) => a.rank - b.rank),
    [selectedPlayers, playerByName],
  );

  const chartRows = useMemo(
    () => buildChartRows(data?.series || [], {unit: activeUnit, windowId}),
    [data?.series, activeUnit, windowId],
  );

  const filteredSortedTablePlayers = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    const list = q
      ? allPlayers.filter(p => p.username.toLowerCase().includes(q))
      : allPlayers;
    return sortLeaderboardPlayers(list, {sortKey, sortDir, unit: activeUnit});
  }, [allPlayers, tableQuery, sortKey, sortDir, activeUnit]);

  function updateSelectedPlayers(nextList) {
    setCustomSelection(nextList);
    writeSavedPlayers(storageKey, nextList);
  }

  function handleTogglePlayer(username) {
    if (selectedSet.has(username)) {
      if (selectedPlayers.length <= 1) return;
      updateSelectedPlayers(selectedPlayers.filter(name => name !== username));
      if (focusedPlayer === username) setFocusedPlayer(null);
    } else {
      updateSelectedPlayers([...selectedPlayers, username]);
    }
  }

  function handleResetDefault() {
    setCustomSelection(null);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
    }
    setFocusedPlayer(null);
  }

  function handleSort(column) {
    if (sortKey === column) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(column);
      setSortDir(column === 'rank' || column === 'username' ? 'asc' : 'desc');
    }
  }

  const serverBadge = getServerBadgeMeta(serverKind);
  const latest = data?.latest || {};
  const sampleCount = Number(latest.sampleCount || 0);
  const modeDisplayName = mode === 'power' ? 'Power' : 'GCL';
  const samplerError = latest.sampler?.lastError;
  const chartTitle = activeUnit === 'score'
    ? `${modeDisplayName} 总量累计趋势`
    : activeUnit === 'per_tick'
      ? `${modeDisplayName} 实时速率趋势 (/tick · 逐点)`
      : activeUnit === 'per_day'
        ? `${modeDisplayName} 日均增速趋势 (/天 · 逐点)`
        : `${modeDisplayName} 实时速率趋势 (/小时 · 逐点)`;

  return (
    <div className="space-y-5" data-view="leaderboard">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-foreground">
              <Trophy className="size-4 text-amber-500" />
              <span>竞速排行</span>
            </h1>
            <Badge
              variant={serverBadge.color === 'amber' ? 'warning' : 'info'}
              data-server-kind-badge={serverKind}
            >
              {serverBadge.label}
            </Badge>
            {data?.season && (
              <Badge variant="secondary" className="font-mono">
                {data.season}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {serverKind === 'season'
              ? '赛季服全服 GCL 增量与 /tick 实时速率竞速跟踪'
              : '正式服月榜 Top 20 与关注玩家 /小时增速对照'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableModes.length > 1 ? (
            <Tabs value={mode} onValueChange={setMode}>
              <TabsList>
                {availableModes.map(m => (
                  <TabsTrigger key={m} value={m} data-leaderboard-mode={m}>
                    {MODE_LABELS[m] || m}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          ) : (
            <Badge variant="secondary">{MODE_LABELS[mode] || 'GCL 榜'}</Badge>
          )}

          <Tabs value={windowId} onValueChange={setWindowId}>
            <TabsList>
              {RACE_TIME_WINDOWS.map(win => (
                <TabsTrigger key={win.id} value={win.id} data-race-window={win.id}>
                  {win.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <Tabs value={activeUnit} onValueChange={setUnitOverride}>
            <TabsList>
              {unitOptions.map(opt => (
                <TabsTrigger key={opt.id} value={opt.id} data-race-unit={opt.id}>
                  {opt.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          {(data?.seasons?.length || 0) > 1 && (
            <Select value={data?.season || ''} onValueChange={setSeason}>
              <SelectTrigger className="w-28 font-mono" aria-label="选择赛季">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {data.seasons.map(s => (
                  <SelectItem key={s.season} value={s.season}>{s.season}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            data-race-refresh="true"
            disabled={refreshing}
            onClick={() => void refresh(true)}
            title="立即采集最新榜单截面（60 秒冷却）"
          >
            <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
            <span>{data?.refreshThrottled ? '已限频(60s)' : '刷新'}</span>
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>获取竞速榜数据失败：{error}</AlertDescription>
        </Alert>
      )}

      {samplerError && (
        <Alert variant="warning">
          <AlertDescription>
            最近一次后台采样遇到异常（历史缓存仍可正常浏览）：{samplerError}
          </AlertDescription>
        </Alert>
      )}

      {/* Player Focus Pill Bar */}
      <Card className="gap-0 py-2.5" data-leaderboard-pills="true">
        <CardContent className="flex flex-wrap items-center justify-between gap-2 px-3.5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {selectedSummaries.length === 0 ? (
              <span className="text-xs text-muted-foreground">
                {loading ? '正在加载排行榜样本…' : '暂无已采集玩家样本'}
              </span>
            ) : (
              selectedSummaries.map(player => {
                const color = playerColors.get(player.username) || '#14b8a6';
                const isFocused = focusedPlayer === player.username;
                const dimmed = focusedPlayer !== null && !isFocused;
                return (
                  <button
                    key={player.userId}
                    type="button"
                    data-player-pill={player.username}
                    data-focused={isFocused ? 'true' : 'false'}
                    onClick={() => setFocusedPlayer(prev => (prev === player.username ? null : player.username))}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all',
                      player.isMe
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        : 'border-border bg-background text-foreground hover:bg-accent/50',
                      isFocused && 'border-foreground ring-1 ring-foreground/40',
                      dimmed && 'opacity-45 hover:opacity-80',
                    )}
                  >
                    <span className="size-2 shrink-0 rounded-full" style={{backgroundColor: color}} />
                    <span className="font-mono text-muted-foreground tabular-nums">#{player.rank}</span>
                    <span className="font-mono font-semibold">{player.username}</span>
                    {player.isMe && (
                      <span className="rounded bg-amber-500/20 px-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                        我
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {focusedPlayer && (
              <Button type="button" variant="ghost" size="xs" onClick={() => setFocusedPlayer(null)}>
                <X className="size-3" />
                <span>取消聚焦</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-manage-players="true"
              onClick={() => setManageOpen(true)}
            >
              <Users className="size-3.5" />
              <span>对比管理 ({selectedSummaries.length})</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Latest Snapshot KPI Overview */}
      <Card>
        <CardHeader className="border-b border-border">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <CardTitle className="font-mono text-sm font-semibold tabular-nums">
              {formatDateTime(latest.collectedAt)}
            </CardTitle>
            {latest.gameTime != null && (
              <Badge variant="secondary" className="font-mono tabular-nums">
                tick {formatNumber(latest.gameTime, 'full')}
              </Badge>
            )}
            <CardDescription>最新截面 · {modeDisplayName}</CardDescription>
          </div>
          <CardAction className="flex items-center gap-1.5">
            <Badge variant="outline" className="font-mono tabular-nums">
              已采 {sampleCount} 帧
            </Badge>
            <Badge variant="outline" className="font-mono tabular-nums">
              全榜 {latest.totalPlayers || 0} 人
            </Badge>
          </CardAction>
        </CardHeader>

        <CardContent className="space-y-3">
          {sampleCount > 0 && sampleCount < 2 && (
            <Alert variant="info">
              <Info />
              <AlertDescription>
                已记录首帧总量，下个采样点到达后自动生成速率曲线。
              </AlertDescription>
            </Alert>
          )}

          {selectedSummaries.length === 0 ? (
            <div className="grid h-24 place-items-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
              {loading ? '正在加载最新截面…' : '暂无截面数据，可点击右上角「刷新」立即采集一帧'}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {selectedSummaries.map(player => {
                const color = playerColors.get(player.username) || '#14b8a6';
                const isFocused = focusedPlayer === player.username;
                const dimmed = focusedPlayer !== null && !isFocused;
                const mainVal = getPlayerLatestValue(player, activeUnit);
                const deltaText = player.isMe ? '' : formatDeltaScore(player.deltaFromMe);

                return (
                  <button
                    key={player.userId}
                    type="button"
                    data-leaderboard-card={player.username}
                    onClick={() => setFocusedPlayer(prev => (prev === player.username ? null : player.username))}
                    className={cn(
                      'flex flex-col justify-between rounded-lg border p-3 text-left transition-all',
                      player.isMe
                        ? 'border-amber-500/45 bg-amber-500/[0.04]'
                        : 'border-border bg-muted/30 hover:bg-muted/55',
                      isFocused && 'border-foreground ring-1 ring-foreground/40',
                      dimmed && 'opacity-45 hover:opacity-85',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="size-2 shrink-0 rounded-full" style={{backgroundColor: color}} />
                        <span className="truncate font-mono text-xs font-medium text-foreground">
                          {player.username}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                        #{player.rank}
                      </span>
                    </div>

                    <div className="mt-2 truncate font-mono text-base font-semibold tracking-tight text-foreground tabular-nums">
                      {formatRaceValue(mainVal, activeUnit)}
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground tabular-nums">
                      <span>总量 {formatRaceScore(player.score)}</span>
                      {deltaText && (
                        <span className={player.deltaFromMe >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'}>
                          {deltaText}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Trend Chart */}
      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle className="text-sm">{chartTitle}</CardTitle>
          <CardDescription>
            直接对比各玩家速度走势、加速段与停滞段；点击上方玩家胶囊可单线聚焦高亮
          </CardDescription>
          <CardAction>
            <Badge variant="secondary" className="font-mono tabular-nums">
              {chartRows.length} 点
            </Badge>
          </CardAction>
        </CardHeader>

        <CardContent>
          {chartRows.length === 0 ? (
            <div className="grid h-72 place-items-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
              当前时间窗内暂无折线数据点
            </div>
          ) : (
            <div className="w-full" data-leaderboard-chart="true">
              <ChartContainer className="h-80 w-full">
                <LineChart data={chartRows} margin={{top: 10, right: 16, left: 4, bottom: 4}}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    minTickGap={36}
                    fontSize={11}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={64}
                    fontSize={11}
                    tickFormatter={val => formatChartAxisValue(val, activeUnit)}
                  />
                  <ChartTooltip
                    content={
                      <RaceChartTooltip
                        unit={activeUnit}
                        playerByName={playerByName}
                      />
                    }
                  />
                  {selectedPlayers.map(username => {
                    const color = playerColors.get(username) || '#14b8a6';
                    const isFocused = focusedPlayer === username;
                    const strokeWidth = focusedPlayer === null ? 1.8 : isFocused ? 2.8 : 1.2;
                    const strokeOpacity = focusedPlayer === null ? 0.9 : isFocused ? 1 : 0.22;
                    return (
                      <Line
                        key={username}
                        type="monotone"
                        name={username}
                        dataKey={row => {
                          const val = row.values?.[username];
                          return val === undefined ? null : val;
                        }}
                        stroke={color}
                        strokeWidth={strokeWidth}
                        strokeOpacity={strokeOpacity}
                        dot={false}
                        activeDot={{r: 4, strokeWidth: 0}}
                        connectNulls
                        isAnimationActive={false}
                      />
                    );
                  })}
                </LineChart>
              </ChartContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Full Leaderboard Comparison Table */}
      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle className="text-sm">全服速率对照表</CardTitle>
          <CardDescription>
            支持按排名、总量及多时间窗均速排序，一键增删曲线对比玩家
          </CardDescription>
          <CardAction className="flex items-center gap-2">
            <div className="relative w-52">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={tableQuery}
                onChange={e => setTableQuery(e.target.value)}
                placeholder="搜索玩家名…"
                aria-label="搜索排行榜玩家"
                data-leaderboard-search="true"
                className="pl-8"
              />
            </div>
            <Badge variant="secondary" className="font-mono tabular-nums">
              {filteredSortedTablePlayers.length} / {allPlayers.length}
            </Badge>
          </CardAction>
        </CardHeader>

        <CardContent className="px-0">
          {filteredSortedTablePlayers.length === 0 ? (
            <div className="mx-5 grid h-32 place-items-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
              暂无可展示的排行榜玩家记录
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {[
                    {key: 'rank', label: '排名'},
                    {key: 'username', label: '玩家'},
                    {key: 'score', label: '总量'},
                    {key: 'latestRate', label: '实时速率'},
                    {key: 'avg1h', label: '1h 均速'},
                    {key: 'avg6h', label: '6h 均速'},
                    {key: 'avg24h', label: '24h 均速'},
                    {key: 'gain24h', label: '24h 增量'},
                  ].map(col => (
                    <TableHead key={col.key}>
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
                      >
                        <span>{col.label}</span>
                        <ArrowUpDown className={cn('size-3', sortKey === col.key ? 'text-foreground' : 'opacity-40')} />
                      </button>
                    </TableHead>
                  ))}
                  <TableHead className="text-right">对比操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSortedTablePlayers.map(player => {
                  const compared = selectedSet.has(player.username);
                  const rateUnit = activeUnit === 'score' ? defaultUnit : activeUnit;
                  return (
                    <TableRow
                      key={player.userId}
                      data-leaderboard-row={player.username}
                      className={cn(
                        player.isMe && 'bg-amber-500/[0.06]',
                        !player.isMe && compared && 'bg-muted/30',
                      )}
                    >
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        #{player.rank}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {compared && (
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{backgroundColor: playerColors.get(player.username) || '#14b8a6'}}
                            />
                          )}
                          <span className="font-mono text-xs font-semibold text-foreground">
                            {player.username}
                          </span>
                          {player.isMe && <Badge variant="warning">我</Badge>}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {formatRaceScore(player.score)}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-medium tabular-nums">
                        {formatRaceValue(getPlayerLatestValue(player, rateUnit), rateUnit)}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        {formatRaceValue(getPlayerAvgValue(player, 'h1', rateUnit), rateUnit)}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        {formatRaceValue(getPlayerAvgValue(player, 'h6', rateUnit), rateUnit)}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        {formatRaceValue(getPlayerAvgValue(player, 'h24', rateUnit), rateUnit)}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        {player.gain24h !== null && player.gain24h !== undefined ? formatDeltaScore(player.gain24h) : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant={compared ? 'ghost' : 'outline'}
                          size="xs"
                          data-toggle-player={player.username}
                          onClick={() => handleTogglePlayer(player.username)}
                        >
                          {compared ? (
                            <>
                              <X className="size-3" />
                              <span>移出对比</span>
                            </>
                          ) : (
                            <>
                              <Plus className="size-3" />
                              <span>加入对比</span>
                            </>
                          )}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <PlayerManageDialog
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        allPlayers={allPlayers}
        selectedSet={selectedSet}
        onTogglePlayer={handleTogglePlayer}
        onResetDefault={handleResetDefault}
        meUsername={data?.me || meHint}
      />
    </div>
  );
}
