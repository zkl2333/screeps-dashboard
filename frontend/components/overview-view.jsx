import {useMemo, useState} from 'react';
import {
  AlertTriangle,
  ChevronRight,
  LayoutGrid,
  List,
  Search,
} from 'lucide-react';
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Progress} from '@/components/ui/progress';
import {Separator} from '@/components/ui/separator';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {RoomTacticalMap} from '@/components/room-tactical-map';
import {
  energyRatio,
  formatHits,
  formatNumber,
  formatPercent,
  formatTicks,
  formatUpdated,
  getResourceStyle,
} from '@/lib/format';
import {computeEmpireKpis, evaluateRoomAlertState, filterRooms} from '@/lib/selectors';
import {cn} from '@/lib/utils';

function RoomSpawnBadge({spawns = []}) {
  const active = spawns.find(s => s.spawning);
  if (!spawns.length) return <span className="text-muted-foreground">无母巢</span>;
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
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">指挥总览</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          全镜面实时态势、分片资源脉搏与 50×50 真实房间战术矩阵
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>数据采样异常</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Urgent War / Critical Alert Banner */}
      {showUrgentBanner && (
        <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <Badge variant="destructive">战时预警</Badge>
            {urgentRooms.length > 0 && (
              <span className="text-foreground">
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
              <span className="truncate text-muted-foreground">
                [{topCritical.shard}]{topCritical.room ? `[${topCritical.room}]` : ''} {topCritical.message}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {urgentRooms[0] && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onSelectRoom(urgentRooms[0].name, urgentRooms[0].shard)}
              >
                查看 {urgentRooms[0].name}
              </Button>
            )}
            <Button type="button" variant="destructive" size="sm" onClick={onOpenAlerts}>
              处理告警
            </Button>
          </div>
        </Alert>
      )}

      {/* 4 Core KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="gap-3 py-4">
          <CardHeader className="px-4">
            <CardDescription>帝国规模与资产</CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold tabular-nums">
              {kpis.roomCount} 房
            </CardTitle>
            <CardAction>
              <Badge variant="info">GCL Lv.{kpis.gcl.level}</Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-2 px-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
              <span>{formatNumber(kpis.credits)} Credits</span>
              <span className="font-mono">{kpis.totalCreeps} creep</span>
            </div>
            <Progress value={kpis.gcl.progressPercent} indicatorClassName="bg-sky-500" />
            <div className="text-[11px] text-muted-foreground tabular-nums">
              GCL 进度 {formatPercent(kpis.gcl.progressPercent)}
            </div>
          </CardContent>
        </Card>

        <Card className="gap-3 py-4">
          <CardHeader className="px-4">
            <CardDescription>分片 CPU 与桶负载</CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold tabular-nums">
              {kpis.cpuLimitTotal ? kpis.cpuUsedTotal.toFixed(1) : '—'}
              <span className="ml-1.5 text-sm font-normal text-muted-foreground">
                / {kpis.cpuLimitTotal || '—'}
              </span>
            </CardTitle>
            <CardAction>
              <Badge variant={kpis.downShards > 0 ? 'destructive' : 'success'}>
                {kpis.downShards > 0 ? `${kpis.downShards} 分片异常` : `${kpis.shardCount} 镜面`}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-2 px-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
              <span>最低桶 {kpis.minBucket != null ? kpis.minBucket.toLocaleString('zh-CN') : '—'}</span>
              <span className="font-mono">
                {kpis.cpuLimitTotal ? `${Math.min(100, Math.round((kpis.cpuUsedTotal / kpis.cpuLimitTotal) * 100))}%` : '等待 WS'}
              </span>
            </div>
            <Progress
              value={kpis.cpuLimitTotal ? (kpis.cpuUsedTotal / kpis.cpuLimitTotal) * 100 : 0}
              indicatorClassName="bg-violet-500"
            />
            <div className="text-[11px] text-muted-foreground">CPU 利用率</div>
          </CardContent>
        </Card>

        <Card
          className="cursor-pointer gap-3 py-4 transition-colors hover:bg-accent/30"
          onClick={onOpenAlerts}
          role="button"
          tabIndex={0}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenAlerts?.();
            }
          }}
        >
          <CardHeader className="px-4">
            <CardDescription>未确认告警</CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold tabular-nums">
              {kpis.unackedTotal}
            </CardTitle>
            <CardAction>
              <Badge variant={kpis.unackedByLevel.critical > 0 ? 'destructive' : 'secondary'}>
                进入处理 →
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-2 px-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={kpis.unackedByLevel.critical > 0 ? 'destructive' : 'outline'}>
                P0 {kpis.unackedByLevel.critical}
              </Badge>
              <Badge variant={kpis.unackedByLevel.warning > 0 ? 'warning' : 'outline'}>
                P1 {kpis.unackedByLevel.warning}
              </Badge>
              <Badge variant="info">P2 {kpis.unackedByLevel.info}</Badge>
            </div>
            <div className="text-[11px] text-muted-foreground">
              {kpis.unackedTotal === 0 ? '当前所有分片告警已清零' : '含未确认紧急与警告事件，点击跳转告警中心'}
            </div>
          </CardContent>
        </Card>

        <Card className="gap-3 py-4">
          <CardHeader className="px-4">
            <CardDescription>储备能量与战备</CardDescription>
            <CardTitle className="font-mono text-2xl font-semibold tabular-nums">
              {formatNumber(kpis.totalStorageTerminalEnergy)}
            </CardTitle>
            <CardAction>
              <Badge
                variant={
                  kpis.incomingNukeCount > 0 ? 'destructive' : kpis.hostileRooms > 0 ? 'warning' : 'success'
                }
              >
                {kpis.incomingNukeCount > 0
                  ? `${kpis.incomingNukeCount} 在途核弹`
                  : kpis.hostileRooms > 0
                    ? `${kpis.hostileRooms} 房受袭`
                    : '防线平稳'}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-2 px-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
              <span>全容器 {formatNumber(kpis.totalStoredEnergy)}</span>
              <span className="font-mono">
                {kpis.hostileRooms === 0 && kpis.incomingNukeCount === 0
                  ? '0 敌情 · 0 核弹'
                  : `受袭 ${kpis.hostileRooms} 房 · 核弹 ${kpis.incomingNukeCount}`}
              </span>
            </div>
            <div className="text-[11px] text-muted-foreground">仓库 + 终端总储能</div>
          </CardContent>
        </Card>
      </section>

      {/* Shard Heartbeat Strip */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">分片心跳与资源脉搏</h2>
          <span className="text-xs text-muted-foreground">点击分片卡片快速筛选总览视角</span>
        </div>
        <Separator />

        {!visibleHeartbeats.length ? (
          <div className="rounded-xl border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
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
                    'flex flex-col gap-3 rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:bg-accent/40',
                    active ? 'border-primary/60 ring-1 ring-primary/30' : 'border-border',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={cn('size-2 rounded-full', stateColor, hb.state === 'healthy' && 'animate-tactical-pulse')} />
                      <span className="font-mono text-xs font-semibold text-foreground">{hb.shard}</span>
                      <Badge variant={hb.state === 'down' ? 'destructive' : hb.state === 'suspect' ? 'warning' : 'success'}>
                        {hb.state === 'down' ? '中断' : hb.state === 'suspect' ? '延迟' : '健康'}
                      </Badge>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      #{hb.lastGameTick != null ? hb.lastGameTick.toLocaleString('zh-CN') : '—'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="text-[11px] text-muted-foreground">CPU</div>
                      <div className="mt-0.5 font-mono font-medium text-foreground tabular-nums">
                        {hb.lastCpuUsed != null ? `${hb.lastCpuUsed.toFixed(1)}/${hb.lastCpuLimit || '?'}` : '—'}
                      </div>
                      <Progress value={cpuPct} className="mt-1.5" indicatorClassName="bg-sky-500" />
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">Bucket</div>
                      <div className="mt-0.5 font-mono font-medium text-foreground tabular-nums">
                        {hb.lastCpuBucket != null ? hb.lastCpuBucket.toLocaleString('zh-CN') : '—'}
                      </div>
                      <Progress
                        value={bucketPct}
                        className="mt-1.5"
                        indicatorClassName={
                          hb.lastCpuBucket < 3000 ? 'bg-rose-500' : hb.lastCpuBucket < 5000 ? 'bg-amber-500' : 'bg-emerald-500'
                        }
                      />
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">内存</div>
                      <div className="mt-0.5 font-mono font-medium text-foreground tabular-nums">
                        {memPct != null ? `${memPct.toFixed(0)}%` : '—'}
                      </div>
                      <div className="mt-1 truncate text-[11px] text-muted-foreground">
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
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">房间态势矩阵</h2>
            <Badge variant="secondary" className="tabular-nums">{filteredRooms.length} 座房间</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-48 sm:w-56">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="筛选房名 / 矿物…"
                className="pl-8"
              />
            </div>

            <Tabs value={statusFilter} onValueChange={setStatusFilter}>
              <TabsList>
                <TabsTrigger value="all">全部</TabsTrigger>
                <TabsTrigger value="alert">警报</TabsTrigger>
                <TabsTrigger value="low_energy">低能量</TabsTrigger>
                <TabsTrigger value="upgrading">升级中</TabsTrigger>
              </TabsList>
            </Tabs>

            <Tabs value={layoutMode} onValueChange={setLayoutMode}>
              <TabsList>
                <TabsTrigger value="cards">
                  <LayoutGrid className="size-3.5" />
                  <span>卡片网格</span>
                </TabsTrigger>
                <TabsTrigger value="table">
                  <List className="size-3.5" />
                  <span>紧凑表格</span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </div>

        {/* Empty State */}
        {!filteredRooms.length ? (
          <div className="rounded-xl border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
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
                    'group grid cursor-pointer grid-cols-[88px_1fr] gap-3.5 rounded-xl border bg-card p-3 text-left shadow-xs transition-colors hover:bg-accent/40',
                    state.hasNuke || state.hasHostiles
                      ? 'border-rose-500/45'
                      : state.lowEnergy || state.lowTower
                        ? 'border-amber-500/40'
                        : 'border-border',
                  )}
                >
                  <RoomTacticalMap room={room} size={88} />

                  <div className="flex min-w-0 flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="font-mono text-sm font-semibold text-foreground">{room.name}</span>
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
                        <span className="w-8 shrink-0 text-muted-foreground">升级</span>
                        <Progress
                          value={room.rcl >= 8 ? 100 : room.progressPercent}
                          className="flex-1"
                          indicatorClassName={room.rcl >= 8 ? 'bg-emerald-500' : 'bg-sky-500'}
                        />
                        <span className="w-12 shrink-0 text-right font-mono text-muted-foreground tabular-nums">
                          {room.rcl >= 8 ? '满级' : formatPercent(room.progressPercent)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="w-8 shrink-0 text-muted-foreground">可用</span>
                        <Progress
                          value={energyRatio(room)}
                          className="flex-1"
                          indicatorClassName="bg-amber-500"
                        />
                        <span className="w-20 shrink-0 text-right font-mono text-foreground tabular-nums">
                          {room.energyAvailable}/{room.energyCapacity}
                        </span>
                      </div>
                    </div>

                    {/* Tactical Stats Row */}
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono text-[11px] text-muted-foreground tabular-nums">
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
                        <span className="font-mono text-amber-600 tabular-nums dark:text-amber-400">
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
          <Card className="gap-0 overflow-hidden py-0">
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
                        <div className="font-mono font-semibold text-foreground">{room.name}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">{room.shard}</div>
                      </TableCell>
                      <TableCell className="min-w-32">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <Badge variant="info">RCL {room.rcl}</Badge>
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {room.rcl >= 8 ? '满级' : formatPercent(room.progressPercent)}
                          </span>
                        </div>
                        <Progress value={room.rcl >= 8 ? 100 : room.progressPercent} />
                      </TableCell>
                      <TableCell className="font-mono tabular-nums">
                        {room.energyAvailable} / {room.energyCapacity}
                      </TableCell>
                      <TableCell className="font-mono font-semibold tabular-nums">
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
