import {useMemo, useState} from 'react';
import {
  ChevronRightIcon,
  ExclamationTriangleIcon,
  ListBulletIcon,
  MagnifyingGlassIcon,
  Squares2X2Icon,
} from '@heroicons/react/16/solid';
import {Badge} from './catalyst/badge.jsx';
import {Button} from './catalyst/button.jsx';
import {Divider} from './catalyst/divider.jsx';
import {Heading, Subheading} from './catalyst/heading.jsx';
import {Input, InputGroup} from './catalyst/input.jsx';
import {Progress} from './catalyst/progress.jsx';
import {Stat} from './catalyst/stat.jsx';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from './catalyst/table.jsx';
import {RoomTacticalMap} from './room-tactical-map.jsx';
import {
  energyRatio,
  formatHits,
  formatNumber,
  formatPercent,
  formatTicks,
  formatUpdated,
  getResourceStyle,
} from '../lib/format.js';
import {computeEmpireKpis, evaluateRoomAlertState, filterRooms} from '../lib/selectors.js';
import {cn} from '../lib/utils.js';

function RoomSpawnBadge({spawns = []}) {
  const active = spawns.find(s => s.spawning);
  if (!spawns.length) return <span className="text-zinc-500 dark:text-zinc-400">无母巢</span>;
  if (!active) return <span className="text-emerald-600 dark:text-emerald-400">母巢空闲 ({spawns.length})</span>;
  return (
    <span className="truncate font-mono text-sky-600 tabular-nums dark:text-sky-400" title={`${active.name}: ${active.spawning}`}>
      孵化 {active.spawning} ({active.remainingTicks}t)
    </span>
  );
}

export function OverviewView({
  overview,
  heartbeats = [],
  alertsSummary = null,
  selectedShard = 'all',
  onSelectShard,
  onSelectRoom,
  onOpenAlerts,
  error = null,
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [layoutMode, setLayoutMode] = useState('cards');

  const kpis = useMemo(
    () => computeEmpireKpis(overview, heartbeats, alertsSummary, selectedShard),
    [overview, heartbeats, alertsSummary, selectedShard],
  );

  const visibleHeartbeats = useMemo(() => {
    if (selectedShard && selectedShard !== 'all') {
      return heartbeats.filter(h => h.shard === selectedShard);
    }
    return heartbeats;
  }, [heartbeats, selectedShard]);

  const filteredRooms = useMemo(
    () => filterRooms(overview?.rooms || [], {shard: selectedShard, status: statusFilter, query: searchQuery}),
    [overview?.rooms, selectedShard, statusFilter, searchQuery],
  );

  const urgentRooms = useMemo(
    () =>
      (overview?.rooms || []).filter(r => {
        if (selectedShard && selectedShard !== 'all' && r.shard !== selectedShard) return false;
        return (r.hostileCreeps || 0) > 0 || (r.incomingNukes?.count || 0) > 0;
      }),
    [overview?.rooms, selectedShard],
  );

  const topCritical = alertsSummary?.recentCritical?.[0] || null;
  const showUrgentBanner = urgentRooms.length > 0 || Boolean(topCritical);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Heading>指挥总览</Heading>
          <p className="mt-1 text-sm/6 text-zinc-500 dark:text-zinc-400">
            全镜面实时态势、分片资源脉搏与 50×50 真实房间战术矩阵
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-rose-500/10 px-4 py-3 text-xs text-rose-600 ring-1 ring-rose-500/25 dark:text-rose-300">
          <ExclamationTriangleIcon className="size-4 shrink-0" />
          <span>数据采样异常：{error}</span>
        </div>
      )}

      {/* Urgent War / Critical Alert Banner */}
      {showUrgentBanner && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-rose-500/10 px-4 py-3 text-xs ring-1 ring-inset ring-rose-500/25">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <Badge color="rose">战时预警</Badge>
            {urgentRooms.length > 0 && (
              <span className="text-zinc-900 dark:text-zinc-100">
                检测到 <strong className="font-semibold tabular-nums">{urgentRooms.length}</strong> 个房间存在敌情或核弹威胁：
                {urgentRooms.slice(0, 3).map(r => (
                  <button
                    key={`${r.shard}:${r.name}`}
                    type="button"
                    onClick={() => onSelectRoom(r.name, r.shard)}
                    className="mx-1 font-mono font-semibold text-rose-600 underline-offset-2 hover:underline dark:text-rose-300"
                  >
                    {r.shard}/{r.name}
                  </button>
                ))}
              </span>
            )}
            {topCritical && (
              <span className="truncate text-zinc-600 dark:text-zinc-300">
                [{topCritical.shard}]{topCritical.room ? `[${topCritical.room}]` : ''} {topCritical.message}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {urgentRooms[0] && (
              <Button
                type="button"
                outline
                onClick={() => onSelectRoom(urgentRooms[0].name, urgentRooms[0].shard)}
              >
                查看 {urgentRooms[0].name}
              </Button>
            )}
            <Button type="button" color="rose" onClick={onOpenAlerts}>
              处理告警
            </Button>
          </div>
        </div>
      )}

      {/* 4 Core KPI Stats (Catalyst stat.jsx style) */}
      <section className="grid gap-8 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          title="帝国规模与资产"
          badge={`GCL Lv.${kpis.gcl.level}`}
          badgeColor="sky"
          value={`${kpis.roomCount} 房`}
          meta={`${formatNumber(kpis.credits)} Credits`}
          footer={
            <div className="space-y-1.5">
              <div className="flex justify-between tabular-nums">
                <span>GCL 进度 {formatPercent(kpis.gcl.progressPercent)}</span>
                <span className="font-mono">{kpis.totalCreeps} creep</span>
              </div>
              <Progress value={kpis.gcl.progressPercent} barClassName="bg-sky-400" />
            </div>
          }
        />

        <Stat
          title="分片 CPU 与桶负载"
          badge={kpis.downShards > 0 ? `${kpis.downShards} 分片异常` : `${kpis.shardCount} 镜面`}
          badgeColor={kpis.downShards > 0 ? 'rose' : 'emerald'}
          value={
            <>
              {kpis.cpuLimitTotal ? kpis.cpuUsedTotal.toFixed(1) : '—'}
              <span className="ml-1.5 text-sm font-normal text-zinc-500 dark:text-zinc-400">
                / {kpis.cpuLimitTotal || '—'}
              </span>
            </>
          }
          meta={`最低桶 ${kpis.minBucket != null ? kpis.minBucket.toLocaleString('zh-CN') : '—'}`}
          footer={
            <div className="space-y-1.5">
              <div className="flex justify-between tabular-nums">
                <span>CPU 利用率</span>
                <span className="font-mono">
                  {kpis.cpuLimitTotal ? `${Math.min(100, Math.round((kpis.cpuUsedTotal / kpis.cpuLimitTotal) * 100))}%` : '等待 WS'}
                </span>
              </div>
              <Progress
                value={kpis.cpuLimitTotal ? (kpis.cpuUsedTotal / kpis.cpuLimitTotal) * 100 : 0}
                barClassName="bg-violet-400"
              />
            </div>
          }
        />

        <Stat
          title="未确认告警"
          badge="进入处理 →"
          badgeColor={kpis.unackedByLevel.critical > 0 ? 'rose' : 'zinc'}
          value={kpis.unackedTotal}
          onClick={onOpenAlerts}
          meta={
            <span className="inline-flex items-center gap-1">
              <Badge color={kpis.unackedByLevel.critical > 0 ? 'rose' : 'zinc'}>P0 {kpis.unackedByLevel.critical}</Badge>
              <Badge color={kpis.unackedByLevel.warning > 0 ? 'amber' : 'zinc'}>P1 {kpis.unackedByLevel.warning}</Badge>
              <Badge color="sky">P2 {kpis.unackedByLevel.info}</Badge>
            </span>
          }
          footer={
            <span>
              {kpis.unackedTotal === 0 ? '当前所有分片告警已清零' : '含未确认紧急与警告事件，点击跳转告警中心'}
            </span>
          }
        />

        <Stat
          title="储备能量与战备"
          badge={
            kpis.incomingNukeCount > 0
              ? `${kpis.incomingNukeCount} 在途核弹`
              : kpis.hostileRooms > 0
                ? `${kpis.hostileRooms} 房受袭`
                : '防线平稳'
          }
          badgeColor={kpis.incomingNukeCount > 0 ? 'rose' : kpis.hostileRooms > 0 ? 'amber' : 'emerald'}
          value={formatNumber(kpis.totalStorageTerminalEnergy)}
          meta={`全容器 ${formatNumber(kpis.totalStoredEnergy)}`}
          footer={
            <div className="flex items-center justify-between tabular-nums">
              <span>仓库 + 终端总储能</span>
              <span className="font-mono">
                {kpis.hostileRooms === 0 && kpis.incomingNukeCount === 0
                  ? '0 敌情 · 0 核弹'
                  : `受袭 ${kpis.hostileRooms} 房 · 核弹 ${kpis.incomingNukeCount}`}
              </span>
            </div>
          }
        />
      </section>

      {/* Shard Heartbeat Strip */}
      <section>
        <div className="flex items-baseline justify-between gap-2">
          <Subheading>分片心跳与资源脉搏</Subheading>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            点击分片卡片快速筛选总览视角
          </span>
        </div>
        <Divider className="mt-2 mb-4" />

        {!visibleHeartbeats.length ? (
          <div className="rounded-lg border border-dashed border-zinc-950/15 py-6 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
            正在等待分片心跳采样（WebSocket 或定时采样写入）…
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleHeartbeats.map(hb => {
              const cpuPct = hb.lastCpuLimit ? Math.min(100, (hb.lastCpuUsed / hb.lastCpuLimit) * 100) : 0;
              const bucketPct = hb.lastCpuBucket != null ? Math.min(100, (hb.lastCpuBucket / 10_000) * 100) : 0;
              const memPct = hb.lastMemLimit ? Math.min(100, (hb.lastMemUsed / hb.lastMemLimit) * 100) : null;
              const stateColor = hb.state === 'down'
                ? 'bg-rose-500'
                : hb.state === 'suspect'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
              const active = selectedShard === hb.shard;
              return (
                <button
                  key={hb.shard}
                  type="button"
                  onClick={() => onSelectShard?.(active ? 'all' : hb.shard)}
                  className={cn(
                    'flex flex-col gap-3 rounded-lg p-3.5 text-left ring-1 ring-inset transition-colors',
                    active
                      ? 'bg-zinc-950/[0.04] ring-zinc-950/25 dark:bg-white/[0.06] dark:ring-white/30'
                      : 'bg-zinc-950/[0.02] ring-zinc-950/10 hover:bg-zinc-950/[0.04] dark:bg-white/[0.025] dark:ring-white/10 dark:hover:bg-white/[0.05]',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={cn('size-2 rounded-full', stateColor, hb.state === 'healthy' && 'animate-tactical-pulse')} />
                      <span className="font-mono text-xs font-semibold text-zinc-950 dark:text-white">{hb.shard}</span>
                      <Badge color={hb.state === 'down' ? 'rose' : hb.state === 'suspect' ? 'amber' : 'emerald'}>
                        {hb.state === 'down' ? '中断' : hb.state === 'suspect' ? '延迟' : '健康'}
                      </Badge>
                    </div>
                    <span className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                      #{hb.lastGameTick != null ? hb.lastGameTick.toLocaleString('zh-CN') : '—'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">CPU</div>
                      <div className="mt-0.5 font-mono font-medium text-zinc-950 tabular-nums dark:text-white">
                        {hb.lastCpuUsed != null ? `${hb.lastCpuUsed.toFixed(1)}/${hb.lastCpuLimit || '?'}` : '—'}
                      </div>
                      <Progress value={cpuPct} className="mt-1.5" barClassName="bg-sky-400" />
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Bucket</div>
                      <div className="mt-0.5 font-mono font-medium text-zinc-950 tabular-nums dark:text-white">
                        {hb.lastCpuBucket != null ? hb.lastCpuBucket.toLocaleString('zh-CN') : '—'}
                      </div>
                      <Progress
                        value={bucketPct}
                        className="mt-1.5"
                        barClassName={hb.lastCpuBucket < 3000 ? 'bg-rose-500' : hb.lastCpuBucket < 5000 ? 'bg-amber-400' : 'bg-emerald-400'}
                      />
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">内存</div>
                      <div className="mt-0.5 font-mono font-medium text-zinc-950 tabular-nums dark:text-white">
                        {memPct != null ? `${memPct.toFixed(0)}%` : '—'}
                      </div>
                      <div className="mt-1 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {formatUpdated(hb.lastWsAt || hb.updatedAt)}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Room Tactical Matrix Header & Controls */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Subheading>房间态势矩阵</Subheading>
            <Badge color="zinc">{filteredRooms.length} 座房间</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-48 sm:w-56">
              <InputGroup>
                <MagnifyingGlassIcon data-slot="icon" />
                <Input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="筛选房名 / 矿物…"
                />
              </InputGroup>
            </div>

            <div className="inline-flex rounded-lg bg-zinc-950/5 p-0.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10">
              {[
                ['all', '全部'],
                ['alert', '警报'],
                ['low_energy', '低能量'],
                ['upgrading', '升级中'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    statusFilter === key
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg bg-zinc-950/5 p-0.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10">
              <button
                type="button"
                onClick={() => setLayoutMode('cards')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  layoutMode === 'cards'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
                )}
              >
                <Squares2X2Icon className="size-3.5" />
                卡片网格
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('table')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  layoutMode === 'table'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
                )}
              >
                <ListBulletIcon className="size-3.5" />
                紧凑表格
              </button>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {!filteredRooms.length ? (
          <div className="rounded-lg border border-dashed border-zinc-950/15 p-10 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
            {overview?.rooms?.length ? '当前筛选条件下没有匹配的房间' : '尚未发现自有房间或正在采样…'}
          </div>
        ) : layoutMode === 'cards' ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredRooms.map(room => {
              const state = evaluateRoomAlertState(room);
              const storageTotal = (room.storageEnergy || 0) + (room.terminalEnergy || 0);
              const displayStored = storageTotal > 0 ? storageTotal : (room.storedEnergy || 0);
              const mineralType = room.mineral?.type;
              const mineralStyle = mineralType ? getResourceStyle(mineralType) : null;

              return (
                <div
                  key={`${room.shard}:${room.name}`}
                  data-room-card={`${room.shard}:${room.name}`}
                  onClick={() => onSelectRoom(room.name, room.shard)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectRoom(room.name, room.shard);
                    }
                  }}
                  className={cn(
                    'group grid cursor-pointer grid-cols-[88px_1fr] gap-3.5 rounded-lg bg-zinc-950/[0.02] p-3 text-left ring-1 ring-inset transition-colors hover:bg-zinc-950/[0.04] dark:bg-white/[0.025] dark:hover:bg-white/[0.05]',
                    state.hasNuke || state.hasHostiles
                      ? 'ring-rose-500/45'
                      : state.lowEnergy || state.lowTower
                        ? 'ring-amber-500/35'
                        : 'ring-zinc-950/10 dark:ring-white/10',
                  )}
                >
                  <RoomTacticalMap room={room} size={88} />

                  <div className="flex min-w-0 flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="font-mono text-sm font-semibold text-zinc-950 dark:text-white">{room.name}</span>
                        <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">{room.shard}</span>
                        {mineralType && (
                          <span
                            className={cn(
                              'rounded border px-1 py-0 font-mono text-[10px] font-semibold',
                              mineralStyle.bg,
                              mineralStyle.text,
                              mineralStyle.border,
                            )}
                          >
                            {mineralType}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {state.hasNuke && <Badge color="rose">核弹 {room.incomingNukes.count}</Badge>}
                        {state.hasHostiles && <Badge color="rose">敌 {room.hostileCreeps}</Badge>}
                        {!state.hasNuke && !state.hasHostiles && (
                          <Badge color={state.lowEnergy || state.lowTower ? 'amber' : 'emerald'}>
                            {state.lowEnergy ? '低储能' : state.lowTower ? '塔低能' : '稳健'}
                          </Badge>
                        )}
                      </div>
                    </div>

                    {/* RCL & Energy Availability Bars */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="w-8 shrink-0 text-zinc-500 dark:text-zinc-400">升级</span>
                        <Progress
                          value={room.rcl >= 8 ? 100 : room.progressPercent}
                          className="flex-1"
                          barClassName={room.rcl >= 8 ? 'bg-emerald-400' : 'bg-sky-400'}
                        />
                        <span className="w-12 shrink-0 text-right font-mono text-zinc-500 tabular-nums dark:text-zinc-400">
                          {room.rcl >= 8 ? '满级' : formatPercent(room.progressPercent)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="w-8 shrink-0 text-zinc-500 dark:text-zinc-400">可用</span>
                        <Progress
                          value={energyRatio(room)}
                          className="flex-1"
                          barClassName="bg-amber-400"
                        />
                        <span className="w-20 shrink-0 text-right font-mono text-zinc-900 tabular-nums dark:text-zinc-200">
                          {room.energyAvailable}/{room.energyCapacity}
                        </span>
                      </div>
                    </div>

                    {/* Tactical Stats Row */}
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                      <span>储 {formatNumber(displayStored)}</span>
                      <span>
                        塔 {room.towerCount ?? 0}
                        {room.towerMinEnergy != null ? `(${room.towerMinEnergy})` : ''}
                      </span>
                      <span>墙 {formatHits(room.minRampartHits)}</span>
                    </div>

                    {/* Spawn & Downgrade Footer */}
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <RoomSpawnBadge spawns={room.spawns} />
                      {room.ticksToDowngrade != null && room.ticksToDowngrade < 10_000 && (
                        <span className="font-mono text-amber-500 tabular-nums dark:text-amber-400">
                          降级 {formatTicks(room.ticksToDowngrade)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <Table dense className="[--gutter:--spacing(4)]">
            <TableHead>
              <TableRow>
                <TableHeader>房间 / 镜面</TableHeader>
                <TableHeader>RCL 与升级</TableHeader>
                <TableHeader>可用能量</TableHeader>
                <TableHeader>仓库+终端储能</TableHeader>
                <TableHeader>塔最低能量</TableHeader>
                <TableHeader>城墙最低血量</TableHeader>
                <TableHeader>母巢孵化</TableHeader>
                <TableHeader>战备状态</TableHeader>
                <TableHeader className="w-8" />
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredRooms.map(room => {
                const state = evaluateRoomAlertState(room);
                const storageTotal = (room.storageEnergy || 0) + (room.terminalEnergy || 0);
                const displayStored = storageTotal > 0 ? storageTotal : (room.storedEnergy || 0);
                return (
                  <TableRow
                    key={`${room.shard}:${room.name}`}
                    data-room-row={`${room.shard}:${room.name}`}
                    className="cursor-pointer hover:bg-zinc-950/2.5 dark:hover:bg-white/2.5"
                    onClick={() => onSelectRoom(room.name, room.shard)}
                  >
                    <TableCell>
                      <div className="font-mono font-semibold text-zinc-950 dark:text-white">{room.name}</div>
                      <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{room.shard}</div>
                    </TableCell>
                    <TableCell className="min-w-32">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <Badge color="sky">RCL {room.rcl}</Badge>
                        <span className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                          {room.rcl >= 8 ? '满级' : formatPercent(room.progressPercent)}
                        </span>
                      </div>
                      <Progress value={room.rcl >= 8 ? 100 : room.progressPercent} />
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">
                      {room.energyAvailable} / {room.energyCapacity}
                    </TableCell>
                    <TableCell className="font-mono font-semibold text-amber-600 tabular-nums dark:text-amber-300">
                      {formatNumber(displayStored, 'full')}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">
                      {room.towerCount > 0 ? `${room.towerCount} 塔 · ${room.towerMinEnergy ?? '—'}` : '—'}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">{formatHits(room.minRampartHits)}</TableCell>
                    <TableCell className="text-xs">
                      <RoomSpawnBadge spawns={room.spawns} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1">
                        {state.hasNuke && <Badge color="rose">核弹 {room.incomingNukes.count}</Badge>}
                        {state.hasHostiles && <Badge color="rose">敌 {room.hostileCreeps}</Badge>}
                        {room.safeMode > 0 && <Badge color="violet">安全模式</Badge>}
                        {!state.hasNuke && !state.hasHostiles && (
                          <Badge color={state.lowEnergy || state.lowTower ? 'amber' : 'emerald'}>
                            {state.lowEnergy ? '低储能' : state.lowTower ? '塔低能' : '正常'}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <ChevronRightIcon className="size-4 text-zinc-400" />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
