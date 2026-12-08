import {useEffect, useMemo, useState} from 'react';
import {
  ArrowPathIcon,
  ArrowsUpDownIcon,
  CheckIcon,
  InformationCircleIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  TrophyIcon,
  UsersIcon,
  XMarkIcon,
} from '@heroicons/react/16/solid';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {Badge} from './catalyst/badge.jsx';
import {Button} from './catalyst/button.jsx';
import {Dialog, DialogActions, DialogBody, DialogDescription, DialogTitle} from './catalyst/dialog.jsx';
import {Divider} from './catalyst/divider.jsx';
import {Heading, Subheading} from './catalyst/heading.jsx';
import {Input, InputGroup} from './catalyst/input.jsx';
import {Select} from './catalyst/select.jsx';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from './catalyst/table.jsx';
import {Text} from './catalyst/text.jsx';
import {useLeaderboardRace} from '../hooks/use-leaderboard.js';
import {formatDateTime, formatNumber} from '../lib/format.js';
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
} from '../lib/leaderboard-helpers.js';
import {cn} from '../lib/utils.js';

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
    <div className="min-w-52 rounded-lg border border-zinc-950/10 bg-white/95 p-3 text-xs shadow-lg backdrop-blur dark:border-white/15 dark:bg-zinc-900/95">
      <div className="mb-2 flex items-center justify-between gap-3 border-b border-zinc-950/10 pb-1.5 font-mono text-[11px] text-zinc-500 dark:border-white/10 dark:text-zinc-400">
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
                <span className="truncate font-mono text-zinc-700 dark:text-zinc-200">
                  {info ? `#${info.rank} ` : ''}{item.name}
                </span>
              </span>
              <span className="shrink-0 font-mono font-semibold text-zinc-950 tabular-nums dark:text-white">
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
    <Dialog open={open} onClose={onClose} size="lg">
      <DialogTitle>管理对比玩家</DialogTitle>
      <DialogDescription>
        从已采集的全服玩家中勾选需要同屏对比的账号；选择会按服务器与榜单模式自动保存。
      </DialogDescription>
      <DialogBody className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <InputGroup>
              <MagnifyingGlassIcon data-slot="icon" />
              <Input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="输入玩家名筛选…"
                aria-label="筛选对比玩家"
              />
            </InputGroup>
          </div>
          <Button type="button" outline onClick={onResetDefault}>
            恢复默认
          </Button>
        </div>

        <div className="max-h-80 divide-y divide-zinc-950/5 overflow-y-auto rounded-lg border border-zinc-950/10 dark:divide-white/5 dark:border-white/10">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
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
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors hover:bg-zinc-950/[0.03] dark:hover:bg-white/[0.04]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        'grid size-4 shrink-0 place-items-center rounded border',
                        checked
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-zinc-950/20 dark:border-white/20',
                      )}
                    >
                      {checked && <CheckIcon className="size-3" />}
                    </span>
                    <span className="font-mono text-zinc-500 tabular-nums dark:text-zinc-400">
                      #{player.rank}
                    </span>
                    <span className="truncate font-mono font-medium text-zinc-950 dark:text-white">
                      {player.username}
                    </span>
                    {(player.isMe || player.username === meUsername) && (
                      <Badge color="amber">我</Badge>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-zinc-500 tabular-nums dark:text-zinc-400">
                    {formatRaceScore(player.score)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </DialogBody>
      <DialogActions>
        <Button type="button" onClick={onClose}>
          完成
        </Button>
      </DialogActions>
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

  // Reset per-mode overrides when serverKind/mode changes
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

  // Keep focusedPlayer valid when player list changes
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
      if (selectedPlayers.length <= 1) return; // keep at least 1 line visible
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
          <div className="flex flex-wrap items-center gap-2.5">
            <Heading className="flex items-center gap-2">
              <TrophyIcon className="size-5 text-amber-400" />
              <span>竞速排行</span>
            </Heading>
            <Badge color={serverBadge.color} data-server-kind-badge={serverKind}>
              {serverBadge.label}
            </Badge>
            {data?.season && (
              <Badge color="zinc" className="font-mono">
                {data.season}
              </Badge>
            )}
          </div>
          <Text className="mt-1">
            {serverKind === 'season'
              ? '赛季服全服 GCL 增量与 /tick 实时速率竞速跟踪'
              : '正式服月榜 Top 20 与关注玩家 /小时增速对照'}
          </Text>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mode Switcher */}
          {availableModes.length > 1 ? (
            <div className="inline-flex rounded-lg bg-zinc-950/5 p-0.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10">
              {availableModes.map(m => (
                <button
                  key={m}
                  type="button"
                  data-leaderboard-mode={m}
                  onClick={() => setMode(m)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    mode === m
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
                  )}
                >
                  {MODE_LABELS[m] || m}
                </button>
              ))}
            </div>
          ) : (
            <Badge color="zinc">{MODE_LABELS[mode] || 'GCL 榜'}</Badge>
          )}

          {/* Time Window Switcher */}
          <div className="inline-flex rounded-lg bg-zinc-950/5 p-0.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10">
            {RACE_TIME_WINDOWS.map(win => (
              <button
                key={win.id}
                type="button"
                data-race-window={win.id}
                onClick={() => setWindowId(win.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  windowId === win.id
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
                )}
              >
                {win.label}
              </button>
            ))}
          </div>

          {/* Unit / Metric Switcher */}
          <div className="inline-flex rounded-lg bg-zinc-950/5 p-0.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10">
            {unitOptions.map(opt => (
              <button
                key={opt.id}
                type="button"
                data-race-unit={opt.id}
                onClick={() => setUnitOverride(opt.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  activeUnit === opt.id
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Season Selector (when > 1 season stored) */}
          {(data?.seasons?.length || 0) > 1 && (
            <div className="w-28">
              <Select
                aria-label="选择赛季"
                value={data?.season || ''}
                onChange={e => setSeason(e.target.value)}
                className="font-mono text-xs"
              >
                {data.seasons.map(s => (
                  <option key={s.season} value={s.season}>{s.season}</option>
                ))}
              </Select>
            </div>
          )}

          {/* Refresh */}
          <Button
            type="button"
            outline
            data-race-refresh="true"
            disabled={refreshing}
            onClick={() => void refresh(true)}
            title="立即采集最新榜单截面（60 秒冷却）"
          >
            <ArrowPathIcon data-slot="icon" className={cn(refreshing && 'animate-spin')} />
            <span>{data?.refreshThrottled ? '已限频(60s)' : '刷新'}</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-500/10 px-4 py-3 text-xs text-rose-600 ring-1 ring-rose-500/25 dark:text-rose-300">
          获取竞速榜数据失败：{error}
        </div>
      )}

      {samplerError && (
        <div className="rounded-lg bg-amber-500/10 px-4 py-2.5 text-xs text-amber-700 ring-1 ring-amber-500/25 dark:text-amber-300">
          最近一次后台采样遇到异常（历史缓存仍可正常浏览）：{samplerError}
        </div>
      )}

      {/* Player Pill Selector Bar */}
      <div
        data-leaderboard-pills="true"
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-zinc-950/[0.02] px-3 py-2.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10"
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          {selectedSummaries.length === 0 ? (
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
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
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition-all',
                    player.isMe
                      ? 'bg-amber-500/10 text-amber-700 ring-amber-500/40 dark:text-amber-300 dark:ring-amber-500/45'
                      : 'bg-white text-zinc-800 ring-zinc-950/10 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-white/15',
                    isFocused && 'ring-2 ring-offset-1 ring-offset-zinc-950 shadow-xs dark:ring-white',
                    dimmed && 'opacity-45 hover:opacity-80',
                  )}
                >
                  <span className="size-2 shrink-0 rounded-full" style={{backgroundColor: color}} />
                  <span className="font-mono text-zinc-500 tabular-nums dark:text-zinc-400">#{player.rank}</span>
                  <span className="font-mono font-semibold">{player.username}</span>
                  {player.isMe && (
                    <span className="rounded bg-amber-500/20 px-1 py-0.2 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                      我
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {focusedPlayer && (
            <Button type="button" plain onClick={() => setFocusedPlayer(null)}>
              <XMarkIcon data-slot="icon" />
              <span>取消聚焦</span>
            </Button>
          )}
          <Button type="button" outline data-manage-players="true" onClick={() => setManageOpen(true)}>
            <UsersIcon data-slot="icon" />
            <span>对比管理 ({selectedSummaries.length})</span>
          </Button>
        </div>
      </div>

      {/* Latest Snapshot Section */}
      <div className="rounded-lg bg-zinc-950/[0.02] p-4 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-mono font-semibold text-zinc-950 tabular-nums dark:text-white">
              {formatDateTime(latest.collectedAt)}
            </span>
            {latest.gameTime != null && (
              <span className="rounded bg-zinc-950/5 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-700 tabular-nums dark:bg-white/10 dark:text-zinc-300">
                tick {formatNumber(latest.gameTime, 'full')}
              </span>
            )}
            <span className="text-zinc-500 dark:text-zinc-400">
              最新截面 · {modeDisplayName}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Badge color="zinc" className="font-mono tabular-nums">
              已采 {sampleCount} 帧
            </Badge>
            <Badge color="zinc" className="font-mono tabular-nums">
              全榜 {latest.totalPlayers || 0} 人
            </Badge>
          </div>
        </div>

        {sampleCount > 0 && sampleCount < 2 && (
          <div className="mb-3 flex items-center gap-2 rounded-lg bg-sky-500/10 px-3 py-2 text-xs text-sky-700 ring-1 ring-sky-500/25 dark:text-sky-300">
            <InformationCircleIcon className="size-4 shrink-0" />
            <span>已记录首帧总量，下个采样点到达后自动生成速率曲线。</span>
          </div>
        )}

        {selectedSummaries.length === 0 ? (
          <div className="grid h-24 place-items-center rounded-lg border border-dashed border-zinc-950/15 text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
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
                      ? 'border-amber-500/45 bg-amber-500/[0.06]'
                      : 'border-zinc-950/10 bg-white/70 dark:border-white/10 dark:bg-zinc-900/60',
                    isFocused && 'ring-2 ring-zinc-950 dark:ring-white',
                    dimmed && 'opacity-50 hover:opacity-85',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="size-2 shrink-0 rounded-full" style={{backgroundColor: color}} />
                      <span className="truncate font-mono text-xs font-medium text-zinc-700 dark:text-zinc-200">
                        {player.username}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                      #{player.rank}
                    </span>
                  </div>

                  <div
                    className="mt-2 truncate font-mono text-base font-bold tracking-tight tabular-nums"
                    style={{color: mainVal !== null ? color : undefined}}
                  >
                    {formatRaceValue(mainVal, activeUnit)}
                  </div>

                  <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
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
      </div>

      {/* Main Trend Chart */}
      <div className="rounded-lg bg-zinc-950/[0.02] p-5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <Subheading>{chartTitle}</Subheading>
            <Text className="mt-0.5 text-xs">
              直接对比各玩家速度走势、加速段与停滞段；点击上方玩家胶囊可单线聚焦高亮
            </Text>
          </div>
          <Badge color="zinc" className="font-mono tabular-nums">
            {chartRows.length} 点
          </Badge>
        </div>

        <Divider className="my-4" />

        {chartRows.length === 0 ? (
          <div className="grid h-72 place-items-center rounded-lg border border-dashed border-zinc-950/15 text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
            当前时间窗内暂无折线数据点
          </div>
        ) : (
          <div className="h-80 w-full" data-leaderboard-chart="true">
            <ResponsiveContainer width="100%" height={320} minWidth={240}>
              <LineChart data={chartRows} margin={{top: 10, right: 16, left: 4, bottom: 4}}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(161,161,170,0.14)" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  minTickGap={36}
                  fontSize={11}
                  stroke="#71717a"
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  fontSize={11}
                  stroke="#71717a"
                  tickFormatter={val => formatChartAxisValue(val, activeUnit)}
                />
                <Tooltip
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
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Full Leaderboard Comparison Table */}
      <div className="rounded-lg bg-zinc-950/[0.02] p-5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Subheading>全服速率对照表</Subheading>
            <Text className="mt-0.5 text-xs">
              支持按排名、总量及多时间窗均速排序，一键增删曲线对比玩家
            </Text>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-56">
              <InputGroup>
                <MagnifyingGlassIcon data-slot="icon" />
                <Input
                  type="search"
                  value={tableQuery}
                  onChange={e => setTableQuery(e.target.value)}
                  placeholder="搜索玩家名…"
                  aria-label="搜索排行榜玩家"
                  data-leaderboard-search="true"
                />
              </InputGroup>
            </div>
            <Badge color="zinc" className="font-mono tabular-nums">
              {filteredSortedTablePlayers.length} / {allPlayers.length}
            </Badge>
          </div>
        </div>

        {filteredSortedTablePlayers.length === 0 ? (
          <div className="grid h-32 place-items-center rounded-lg border border-dashed border-zinc-950/15 text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
            暂无可展示的排行榜玩家记录
          </div>
        ) : (
          <Table dense>
            <TableHead>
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
                  <TableHeader key={col.key}>
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className="inline-flex items-center gap-1 font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <span>{col.label}</span>
                      <ArrowsUpDownIcon className={cn('size-3', sortKey === col.key ? 'text-amber-400' : 'opacity-40')} />
                    </button>
                  </TableHeader>
                ))}
                <TableHeader className="text-right">对比操作</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredSortedTablePlayers.map(player => {
                const compared = selectedSet.has(player.username);
                const rateUnit = activeUnit === 'score' ? defaultUnit : activeUnit;
                return (
                  <TableRow
                    key={player.userId}
                    data-leaderboard-row={player.username}
                    className={cn(
                      player.isMe && 'bg-amber-500/[0.08]',
                      !player.isMe && compared && 'bg-zinc-950/[0.02] dark:bg-white/[0.025]',
                    )}
                  >
                    <TableCell className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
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
                        <span className="font-mono text-xs font-semibold text-zinc-950 dark:text-white">
                          {player.username}
                        </span>
                        {player.isMe && <Badge color="amber">我</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      {formatRaceScore(player.score)}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium tabular-nums">
                      {formatRaceValue(getPlayerLatestValue(player, rateUnit), rateUnit)}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-zinc-600 tabular-nums dark:text-zinc-300">
                      {formatRaceValue(getPlayerAvgValue(player, 'h1', rateUnit), rateUnit)}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-zinc-600 tabular-nums dark:text-zinc-300">
                      {formatRaceValue(getPlayerAvgValue(player, 'h6', rateUnit), rateUnit)}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-zinc-600 tabular-nums dark:text-zinc-300">
                      {formatRaceValue(getPlayerAvgValue(player, 'h24', rateUnit), rateUnit)}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-zinc-600 tabular-nums dark:text-zinc-300">
                      {player.gain24h !== null && player.gain24h !== undefined ? formatDeltaScore(player.gain24h) : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        outline={!compared}
                        plain={compared}
                        data-toggle-player={player.username}
                        onClick={() => handleTogglePlayer(player.username)}
                      >
                        {compared ? (
                          <>
                            <XMarkIcon data-slot="icon" />
                            <span>移出对比</span>
                          </>
                        ) : (
                          <>
                            <PlusIcon data-slot="icon" />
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
      </div>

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
