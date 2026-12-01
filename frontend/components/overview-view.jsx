import {useMemo, useState} from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Bell,
  ChevronRight,
  Cpu,
  Crown,
  LayoutGrid,
  List,
  Radiation,
  Search,
  ShieldAlert,
  Sparkles,
  Swords,
} from 'lucide-react';
import {Badge} from './ui/badge.jsx';
import {Button} from './ui/button.jsx';
import {Card, CardContent} from './ui/card.jsx';
import {Input} from './ui/input.jsx';
import {Progress} from './ui/progress.jsx';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from './ui/table.jsx';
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
  if (!spawns.length) return <span className="text-muted-foreground">无母巢</span>;
  if (!active) return <span className="text-emerald-400">母巢空闲 ({spawns.length})</span>;
  return (
    <span className="truncate font-mono text-sky-400" title={`${active.name}: ${active.spawning}`}>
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
    () => (overview?.rooms || []).filter(r => {
      if (selectedShard && selectedShard !== 'all' && r.shard !== selectedShard) return false;
      return (r.hostileCreeps || 0) > 0 || (r.incomingNukes?.count || 0) > 0;
    }),
    [overview?.rooms, selectedShard],
  );

  const topCritical = alertsSummary?.recentCritical?.[0] || null;
  const showUrgentBanner = urgentRooms.length > 0 || Boolean(topCritical);

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/12 px-4 py-3 text-xs text-rose-300">
          <AlertTriangle className="size-4 shrink-0" />
          <span>数据采样异常：{error}</span>
        </div>
      )}

      {/* Urgent War / Critical Alert Banner */}
      {showUrgentBanner && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-gradient-to-r from-rose-500/15 to-amber-500/10 px-4 py-2.5 text-xs">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
              战时预警
            </span>
            {urgentRooms.length > 0 && (
              <span className="text-foreground">
                检测到 <strong>{urgentRooms.length}</strong> 个房间存在敌情或核弹威胁：
                {urgentRooms.slice(0, 3).map(r => (
                  <button
                    key={`${r.shard}:${r.name}`}
                    type="button"
                    onClick={() => onSelectRoom(r.name, r.shard)}
                    className="mx-1 font-mono font-semibold text-rose-300 underline-offset-2 hover:underline"
                  >
                    {r.shard}/{r.name}
                  </button>
                ))}
              </span>
            )}
            {topCritical && (
              <span className="truncate text-muted-foreground">
                [{topCritical.shard}]{topCritical.room ? `[${topCritical.room}]` : ''} {topCritical.message}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {urgentRooms[0] && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onSelectRoom(urgentRooms[0].name, urgentRooms[0].shard)}
              >
                查看 {urgentRooms[0].name}
              </Button>
            )}
            <Button type="button" size="sm" variant="destructive" onClick={onOpenAlerts}>
              处理告警
            </Button>
          </div>
        </div>
      )}

      {/* 4 Core KPI Cards */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Empire Scale & Assets */}
        <Card className="p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Crown className="size-3.5 text-sky-400" />
              帝国规模与资产
            </span>
            <Badge variant="info">GCL Lv.{kpis.gcl.level}</Badge>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <div className="font-mono text-2xl font-bold">{kpis.roomCount} 房</div>
            <div className="font-mono text-xs text-emerald-400">
              {formatNumber(kpis.credits)} Credits
            </div>
          </div>
          <div className="mt-2 space-y-1">
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>GCL 进度 {formatPercent(kpis.gcl.progressPercent)}</span>
              <span className="font-mono">{kpis.totalCreeps} creep</span>
            </div>
            <Progress value={kpis.gcl.progressPercent} barClassName="bg-sky-400" />
          </div>
        </Card>

        {/* Card 2: CPU & Bucket */}
        <Card className="p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Cpu className="size-3.5 text-violet-400" />
              分片 CPU 与桶负载
            </span>
            <Badge variant={kpis.downShards > 0 ? 'destructive' : 'success'}>
              {kpis.downShards > 0 ? `${kpis.downShards} 分片异常` : `${kpis.shardCount} 镜面`}
            </Badge>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <div className="font-mono text-2xl font-bold">
              {kpis.cpuLimitTotal ? kpis.cpuUsedTotal.toFixed(1) : '—'}
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                / {kpis.cpuLimitTotal || '—'}
              </span>
            </div>
            <div className="font-mono text-xs text-muted-foreground">
              最低桶 {kpis.minBucket != null ? kpis.minBucket.toLocaleString('zh-CN') : '—'}
            </div>
          </div>
          <div className="mt-2 space-y-1">
            <div className="flex justify-between text-[11px] text-muted-foreground">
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
        </Card>

        {/* Card 3: Unacked Alerts (Clickable -> Alerts View) */}
        <Card
          onClick={onOpenAlerts}
          role="button"
          tabIndex={0}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenAlerts();
            }
          }}
          className={cn(
            'cursor-pointer p-3.5 transition-all hover:border-border-strong hover:bg-accent',
            kpis.unackedByLevel.critical > 0 && 'border-rose-500/40',
          )}
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Bell className="size-3.5 text-rose-400" />
              未确认告警
            </span>
            <span className="text-[11px] text-sky-400">点击进入处理 →</span>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <div className="font-mono text-2xl font-bold">{kpis.unackedTotal}</div>
            <div className="flex items-center gap-1.5 font-mono text-[11px]">
              <Badge variant={kpis.unackedByLevel.critical > 0 ? 'destructive' : 'secondary'}>
                P0 {kpis.unackedByLevel.critical}
              </Badge>
              <Badge variant={kpis.unackedByLevel.warning > 0 ? 'warning' : 'secondary'}>
                P1 {kpis.unackedByLevel.warning}
              </Badge>
              <Badge variant="info">P2 {kpis.unackedByLevel.info}</Badge>
            </div>
          </div>
          <div className="mt-2.5 text-[11px] text-muted-foreground">
            {kpis.unackedTotal === 0 ? '当前所有分片告警已清零' : '含未确认紧急与警告事件，点击跳转告警中心'}
          </div>
        </Card>

        {/* Card 4: Stored Energy & Readiness */}
        <Card className="p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <BatteryCharging className="size-3.5 text-amber-400" />
              储备能量与战备
            </span>
            {kpis.incomingNukeCount > 0 ? (
              <Badge variant="destructive">
                <Radiation className="size-3" /> {kpis.incomingNukeCount} 在途核弹
              </Badge>
            ) : kpis.hostileRooms > 0 ? (
              <Badge variant="warning">
                <Swords className="size-3" /> {kpis.hostileRooms} 房受袭
              </Badge>
            ) : (
              <Badge variant="success">防线平稳</Badge>
            )}
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <div className="font-mono text-2xl font-bold">
              {formatNumber(kpis.totalStorageTerminalEnergy)}
            </div>
            <div className="font-mono text-xs text-muted-foreground">
              全容器 {formatNumber(kpis.totalStoredEnergy)}
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>仓库 + 终端总储能</span>
            <span className="font-mono">
              {kpis.hostileRooms === 0 && kpis.incomingNukeCount === 0
                ? '0 敌情 · 0 核弹'
                : `受袭 ${kpis.hostileRooms} 房 · 核弹 ${kpis.incomingNukeCount}`}
            </span>
          </div>
        </Card>
      </section>

      {/* Shard Heartbeat Strip */}
      <section className="rounded-xl border border-border bg-card p-3">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-semibold text-foreground">分片心跳与资源脉搏</span>
          <span className="text-[11px] text-muted-foreground">
            点击分片卡片可快速筛选总览视角
          </span>
        </div>

        {!visibleHeartbeats.length ? (
          <div className="rounded-lg border border-dashed py-4 text-center text-xs text-muted-foreground">
            正在等待分片心跳采样（WebSocket 或定时采样写入）…
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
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
                    'flex flex-col gap-2 rounded-lg border p-3 text-left transition-colors',
                    active
                      ? 'border-sky-500/45 bg-sky-500/10'
                      : 'border-border bg-secondary hover:border-border-strong',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={cn('size-2 rounded-full', stateColor, hb.state === 'healthy' && 'animate-tactical-pulse')} />
                      <span className="font-mono text-xs font-bold">{hb.shard}</span>
                      <Badge variant={hb.state === 'down' ? 'destructive' : hb.state === 'suspect' ? 'warning' : 'success'}>
                        {hb.state === 'down' ? '中断' : hb.state === 'suspect' ? '延迟' : '健康'}
                      </Badge>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      #{hb.lastGameTick != null ? hb.lastGameTick.toLocaleString('zh-CN') : '—'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <div className="text-muted-foreground">CPU</div>
                      <div className="font-mono font-medium">
                        {hb.lastCpuUsed != null ? `${hb.lastCpuUsed.toFixed(1)}/${hb.lastCpuLimit || '?'}` : '—'}
                      </div>
                      <Progress value={cpuPct} className="mt-1 h-1" barClassName="bg-sky-400" />
                    </div>
                    <div>
                      <div className="text-muted-foreground">Bucket</div>
                      <div className="font-mono font-medium">
                        {hb.lastCpuBucket != null ? hb.lastCpuBucket.toLocaleString('zh-CN') : '—'}
                      </div>
                      <Progress
                        value={bucketPct}
                        className="mt-1 h-1"
                        barClassName={hb.lastCpuBucket < 3000 ? 'bg-rose-500' : hb.lastCpuBucket < 5000 ? 'bg-amber-400' : 'bg-emerald-400'}
                      />
                    </div>
                    <div>
                      <div className="text-muted-foreground">内存</div>
                      <div className="font-mono font-medium">
                        {memPct != null ? `${memPct.toFixed(0)}%` : '—'}
                      </div>
                      <div className="mt-1 truncate text-[10px] text-muted-foreground">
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
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold">房间态势矩阵</h2>
            <Badge variant="secondary">{filteredRooms.length} 座房间</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-44 sm:w-52">
              <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="筛选房名 / 矿物…"
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="inline-flex rounded-lg border border-border bg-popover p-0.5">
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
                      ? 'bg-sky-500/15 text-sky-400'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg border border-border bg-popover p-0.5">
              <button
                type="button"
                onClick={() => setLayoutMode('cards')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  layoutMode === 'cards' ? 'bg-sky-500/15 text-sky-400' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <LayoutGrid className="size-3.5" />
                卡片网格
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('table')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  layoutMode === 'table' ? 'bg-sky-500/15 text-sky-400' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <List className="size-3.5" />
                紧凑表格
              </button>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {!filteredRooms.length ? (
          <Card className="border-dashed p-10 text-center text-xs text-muted-foreground">
            {overview?.rooms?.length ? '当前筛选条件下没有匹配的房间' : '尚未发现自有房间或正在采样…'}
          </Card>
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
                    'group grid cursor-pointer grid-cols-[84px_1fr] gap-3 rounded-xl border bg-card p-3 text-left transition-all hover:-translate-y-0.5 hover:border-border-strong hover:bg-accent',
                    state.hasNuke || state.hasHostiles
                      ? 'border-rose-500/50 shadow-sm shadow-rose-500/10'
                      : state.lowEnergy || state.lowTower
                        ? 'border-amber-500/40'
                        : 'border-border',
                  )}
                >
                  <RoomTacticalMap room={room} size={84} />

                  <div className="flex min-w-0 flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="font-mono text-sm font-bold text-foreground">{room.name}</span>
                        <span className="font-mono text-[11px] text-muted-foreground">{room.shard}</span>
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
                        {state.hasNuke && <Badge variant="destructive">核弹 {room.incomingNukes.count}</Badge>}
                        {state.hasHostiles && <Badge variant="destructive">敌 {room.hostileCreeps}</Badge>}
                        {!state.hasNuke && !state.hasHostiles && (
                          <Badge variant={state.lowEnergy || state.lowTower ? 'warning' : 'success'}>
                            {state.lowEnergy ? '低储能' : state.lowTower ? '塔低能' : '稳健'}
                          </Badge>
                        )}
                      </div>
                    </div>

                    {/* RCL & Energy Availability Bars */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="w-10 shrink-0 text-muted-foreground">升级</span>
                        <Progress
                          value={room.rcl >= 8 ? 100 : room.progressPercent}
                          className="h-1.5 flex-1"
                          barClassName={room.rcl >= 8 ? 'bg-emerald-400' : 'bg-sky-400'}
                        />
                        <span className="w-12 shrink-0 text-right font-mono text-muted-foreground">
                          {room.rcl >= 8 ? '满级' : formatPercent(room.progressPercent)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="w-10 shrink-0 text-muted-foreground">可用</span>
                        <Progress
                          value={energyRatio(room)}
                          className="h-1.5 flex-1"
                          barClassName="bg-amber-400"
                        />
                        <span className="w-20 shrink-0 text-right font-mono text-foreground">
                          {room.energyAvailable}/{room.energyCapacity}
                        </span>
                      </div>
                    </div>

                    {/* Tactical Stats Row */}
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono text-[11px] text-muted-foreground">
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
                        <span className="font-mono text-amber-400">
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
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>房间 / 镜面</TableHead>
                  <TableHead>RCL 与升级</TableHead>
                  <TableHead>可用能量</TableHead>
                  <TableHead>仓库+终端储能</TableHead>
                  <TableHead>塔最低能量</TableHead>
                  <TableHead>城墙最低血量</TableHead>
                  <TableHead>母巢孵化</TableHead>
                  <TableHead>战备状态</TableHead>
                  <TableHead className="w-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRooms.map(room => {
                  const state = evaluateRoomAlertState(room);
                  const storageTotal = (room.storageEnergy || 0) + (room.terminalEnergy || 0);
                  const displayStored = storageTotal > 0 ? storageTotal : (room.storedEnergy || 0);
                  return (
                    <TableRow
                      key={`${room.shard}:${room.name}`}
                      data-room-row={`${room.shard}:${room.name}`}
                      className="cursor-pointer"
                      onClick={() => onSelectRoom(room.name, room.shard)}
                    >
                      <TableCell>
                        <div className="font-mono font-bold text-foreground">{room.name}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">{room.shard}</div>
                      </TableCell>
                      <TableCell className="min-w-32">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <Badge variant="info">RCL {room.rcl}</Badge>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {room.rcl >= 8 ? '满级' : formatPercent(room.progressPercent)}
                          </span>
                        </div>
                        <Progress value={room.rcl >= 8 ? 100 : room.progressPercent} />
                      </TableCell>
                      <TableCell className="font-mono">
                        {room.energyAvailable} / {room.energyCapacity}
                      </TableCell>
                      <TableCell className="font-mono font-semibold text-amber-300">
                        {formatNumber(displayStored, 'full')}
                      </TableCell>
                      <TableCell className="font-mono">
                        {room.towerCount > 0 ? `${room.towerCount} 塔 · ${room.towerMinEnergy ?? '—'}` : '—'}
                      </TableCell>
                      <TableCell className="font-mono">{formatHits(room.minRampartHits)}</TableCell>
                      <TableCell className="text-xs">
                        <RoomSpawnBadge spawns={room.spawns} />
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1">
                          {state.hasNuke && <Badge variant="destructive">核弹 {room.incomingNukes.count}</Badge>}
                          {state.hasHostiles && <Badge variant="destructive">敌 {room.hostileCreeps}</Badge>}
                          {room.safeMode > 0 && <Badge variant="violet">安全模式</Badge>}
                          {!state.hasNuke && !state.hasHostiles && (
                            <Badge variant={state.lowEnergy || state.lowTower ? 'warning' : 'success'}>
                              {state.lowEnergy ? '低储能' : state.lowTower ? '塔低能' : '正常'}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <ChevronRight className="size-4 text-muted-foreground" />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        )}
      </section>
    </div>
  );
}
