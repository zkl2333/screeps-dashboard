import {useMemo, useState} from 'react';
import {
  Beaker,
  Globe,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import {Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Progress} from '@/components/ui/progress';
import {Separator} from '@/components/ui/separator';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {
  formatCategoryLabel,
  formatDateTime,
  formatHits,
  formatLevelLabel,
  formatNumber,
  formatTicks,
  formatUpdated,
  getResourceStyle,
  RESOURCE_GROUP_LABELS,
} from '@/lib/format';
import {aggregateResources} from '@/lib/selectors';
import {cn} from '@/lib/utils';

const SUB_TABS = [
  {id: 'defense', label: '防区与战备', icon: ShieldCheck},
  {id: 'resources', label: '资源与实验室矩阵', icon: Beaker},
  {id: 'economy', label: '孵化与经济', icon: Wrench},
  {id: 'shards', label: '跨镜面状态', icon: Globe},
];

function InfoRow({label, children, className}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border/60 py-2 text-xs last:border-b-0">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <div className={cn('text-right text-foreground', className)}>{children}</div>
    </div>
  );
}

export function StrategyView({
  overview,
  heartbeats = [],
  alerts = [],
  selectedShard = 'all',
  onSelectRoom,
}) {
  const [subTab, setSubTab] = useState('defense');
  const [resGroup, setResGroup] = useState('all');

  const rooms = useMemo(() => {
    const all = overview?.rooms || [];
    if (selectedShard && selectedShard !== 'all') return all.filter(r => r.shard === selectedShard);
    return all;
  }, [overview?.rooms, selectedShard]);

  const defenseAlerts = useMemo(() => {
    const keywords = ['defense', 'combat', 'nuke', 'hostile', 'attack', 'watchdog'];
    return alerts
      .filter(a => {
        if (selectedShard && selectedShard !== 'all' && a.shard !== selectedShard) return false;
        const cat = String(a.category || '').toLowerCase();
        return a.level === 'critical' || keywords.some(k => cat.includes(k));
      })
      .slice(0, 12);
  }, [alerts, selectedShard]);

  const aggregatedResources = useMemo(
    () => aggregateResources(overview?.rooms || [], selectedShard),
    [overview?.rooms, selectedShard],
  );

  const visibleResources = useMemo(
    () => (resGroup === 'all' ? aggregatedResources : aggregatedResources.filter(r => r.category === resGroup)),
    [aggregatedResources, resGroup],
  );

  const labRooms = useMemo(
    () => rooms.filter(r => (r.labs?.length || 0) > 0),
    [rooms],
  );

  const shardRows = useMemo(() => {
    const hbMap = new Map(heartbeats.map(h => [h.shard, h]));
    const names = new Set([
      ...(overview?.shards || []),
      ...rooms.map(r => r.shard),
      ...heartbeats.map(h => h.shard),
    ]);
    return [...names].filter(Boolean).sort().map(shard => {
      const shardRooms = (overview?.rooms || []).filter(r => r.shard === shard);
      const hb = hbMap.get(shard) || null;
      const energyTotal = shardRooms.reduce((acc, r) => acc + (r.storageEnergy || 0) + (r.terminalEnergy || 0), 0);
      const creepsTotal = shardRooms.reduce((acc, r) => acc + (r.creeps || 0), 0);
      const hostilesTotal = shardRooms.reduce((acc, r) => acc + (r.hostileCreeps || 0), 0);
      return {
        shard,
        hb,
        roomCount: shardRooms.length,
        energyTotal,
        creepsTotal,
        hostilesTotal,
        gameTime: overview?.shardTimes?.[shard] ?? hb?.lastGameTick ?? null,
      };
    });
  }, [overview, heartbeats, rooms]);

  return (
    <div className="space-y-6">
      <Tabs value={subTab} onValueChange={setSubTab} className="gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">战略与资源透视</h1>
            <p className="mt-1 text-xs text-muted-foreground">
              全帝国防区战备、仓库/终端矿物矩阵、母巢孵化经济与跨镜面心跳聚合
            </p>
          </div>

          <TabsList className="flex-wrap h-auto">
            {SUB_TABS.map(({id, label, icon: Icon}) => (
              <TabsTrigger key={id} value={id} data-strategy-tab={id}>
                <Icon className="size-3.5" />
                <span>{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {/* Sub-tab 1: Defense & Combat Readiness */}
        <TabsContent value="defense" className="mt-0 space-y-6">
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="text-sm">全房防线对比表</CardTitle>
              <CardDescription>
                统计己方城墙、建筑墙壁、塔能量、安全模式库存、敌方部件构成与在途核弹
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              {!rooms.length ? (
                <div className="p-10 text-center text-xs text-muted-foreground">暂无自有房间数据</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>房间 / 镜面</TableHead>
                      <TableHead>城墙最低血量</TableHead>
                      <TableHead>建筑墙壁最低血量</TableHead>
                      <TableHead>塔数与最低能量</TableHead>
                      <TableHead>安全模式</TableHead>
                      <TableHead>敌方兵力部件</TableHead>
                      <TableHead>在途核弹</TableHead>
                      <TableHead>降级倒计时</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rooms.map(room => {
                      const hp = room.hostilePower || {count: 0, attack: 0, ranged: 0, heal: 0, work: 0};
                      const lowTower = (room.towerCount || 0) > 0 && room.towerMinEnergy !== null && room.towerMinEnergy < 200;
                      return (
                        <TableRow
                          key={`${room.shard}:${room.name}`}
                          className="cursor-pointer"
                          onClick={() => onSelectRoom(room.name, room.shard)}
                        >
                          <TableCell>
                            <div className="font-mono font-semibold text-foreground">{room.name}</div>
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {room.shard} · RCL {room.rcl}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono tabular-nums">
                            {room.rampartCount > 0 ? (
                              <span>
                                {formatHits(room.minRampartHits)}
                                <span className="ml-1 text-xs text-muted-foreground">({room.rampartCount})</span>
                              </span>
                            ) : '—'}
                          </TableCell>
                          <TableCell className="font-mono tabular-nums">
                            {room.constructedWallCount > 0 ? (
                              <span>
                                {formatHits(room.minWallHits)}
                                <span className="ml-1 text-xs text-muted-foreground">({room.constructedWallCount})</span>
                              </span>
                            ) : '—'}
                          </TableCell>
                          <TableCell className="font-mono tabular-nums">
                            {room.towerCount > 0 ? (
                              <span className={lowTower ? 'text-amber-600 dark:text-amber-400' : ''}>
                                {room.towerCount} 塔 · 最低 {room.towerMinEnergy ?? '—'}
                              </span>
                            ) : '无塔'}
                          </TableCell>
                          <TableCell>
                            {room.safeMode > 0 ? (
                              <Badge variant="violet">激活中 {formatTicks(room.safeMode)}</Badge>
                            ) : (
                              <span className="font-mono text-muted-foreground tabular-nums">
                                库存 {room.safeModeAvailable ?? 0}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            {hp.count > 0 ? (
                              <div className="flex flex-wrap items-center gap-1 font-mono text-xs tabular-nums">
                                <Badge variant="destructive">{hp.count} 敌</Badge>
                                {hp.attack > 0 && <span className="text-rose-500">攻{hp.attack}</span>}
                                {hp.ranged > 0 && <span className="text-amber-500">远{hp.ranged}</span>}
                                {hp.heal > 0 && <span className="text-emerald-500">治{hp.heal}</span>}
                                {hp.work > 0 && <span className="text-sky-500">拆{hp.work}</span>}
                              </div>
                            ) : (
                              <Badge variant="success">安全</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            {room.incomingNukes?.count > 0 ? (
                              <Badge variant="destructive">
                                {room.incomingNukes.count} 枚 · {formatTicks(room.incomingNukes.minLandingTicks)}
                              </Badge>
                            ) : (
                              <span className="font-mono text-muted-foreground tabular-nums">0</span>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-muted-foreground tabular-nums">
                            {room.ticksToDowngrade != null ? formatTicks(room.ticksToDowngrade) : '—'}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="text-sm">近期防区与紧急告警</CardTitle>
            </CardHeader>
            <CardContent>
              {!defenseAlerts.length ? (
                <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                  近期无防御或紧急告警记录
                </div>
              ) : (
                <div className="space-y-2">
                  {defenseAlerts.map(a => (
                    <div
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <Badge variant={a.level === 'critical' ? 'destructive' : 'warning'}>
                          {formatLevelLabel(a.level)}
                        </Badge>
                        <span className="font-mono font-semibold text-foreground">{a.shard}</span>
                        {a.room && (
                          <button
                            type="button"
                            onClick={() => onSelectRoom(a.room, a.shard)}
                            className="font-mono font-semibold text-sky-600 hover:underline dark:text-sky-400"
                          >
                            {a.room}
                          </button>
                        )}
                        <Badge variant="secondary">{formatCategoryLabel(a.category)}</Badge>
                        <span className="truncate text-foreground">{a.message}</span>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {formatDateTime(a.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Sub-tab 2: Resource & Lab Matrix */}
        <TabsContent value="resources" className="mt-0 space-y-6">
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="text-sm">全帝国资源库存矩阵</CardTitle>
              <CardDescription>实时聚合各房仓库与终端资源总量，支持按化合物等级过滤</CardDescription>
              <CardAction>
                <Tabs value={resGroup} onValueChange={setResGroup}>
                  <TabsList className="flex-wrap h-auto">
                    {Object.entries(RESOURCE_GROUP_LABELS).map(([key, label]) => (
                      <TabsTrigger key={key} value={key} className="text-[11px]">
                        {label}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              </CardAction>
            </CardHeader>
            <CardContent className="space-y-6">
              {!visibleResources.length ? (
                <div className="rounded-lg border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                  当前分类下暂无资源库存记录
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
                    {visibleResources.map(item => {
                      const st = getResourceStyle(item.symbol);
                      return (
                        <div key={item.symbol} className="rounded-lg border border-border bg-muted/25 p-3">
                          <div className="flex items-center justify-between gap-1">
                            <span className={cn('rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold', st.bg, st.text, st.border)}>
                              {item.symbol}
                            </span>
                            <span className="text-[10px] text-muted-foreground tabular-nums">
                              {item.rooms.length} 房
                            </span>
                          </div>
                          <div className="mt-2 font-mono text-base font-semibold text-foreground tabular-nums">
                            {formatNumber(item.total)}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <Separator />

                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>资源</TableHead>
                        <TableHead>全服总量</TableHead>
                        <TableHead>分房明细（点击查看房间）</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleResources.map(item => {
                        const st = getResourceStyle(item.symbol);
                        return (
                          <TableRow key={item.symbol}>
                            <TableCell>
                              <span className={cn('rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold', st.bg, st.text, st.border)}>
                                {item.symbol}
                              </span>
                            </TableCell>
                            <TableCell className="font-mono font-semibold tabular-nums">
                              {formatNumber(item.total, 'full')}
                            </TableCell>
                            <TableCell className="whitespace-normal">
                              <div className="flex flex-wrap gap-1.5">
                                {item.rooms.map(rm => (
                                  <button
                                    key={`${rm.shard}:${rm.name}`}
                                    type="button"
                                    onClick={() => onSelectRoom(rm.name, rm.shard)}
                                    className="rounded border border-border bg-muted/40 px-2 py-0.5 font-mono text-[11px] text-foreground hover:bg-accent"
                                  >
                                    {rm.name} ({formatNumber(rm.amount)})
                                  </button>
                                ))}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="text-sm">各房实验室实时状态</CardTitle>
              <CardDescription>展示每座房间实验室当前装填矿物、库存量、能量与冷却状态</CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              {!labRooms.length ? (
                <div className="p-8 text-center text-xs text-muted-foreground">当前房间暂未建造实验室</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>镜面 / 房间</TableHead>
                      <TableHead>实验室数量</TableHead>
                      <TableHead>装填矿物分布</TableHead>
                      <TableHead>冷却中</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {labRooms.map(room => {
                      const activeLabs = room.labs.filter(l => l.mineralType);
                      const coolingCount = room.labs.filter(l => l.cooldown > 0).length;
                      return (
                        <TableRow
                          key={`${room.shard}:${room.name}`}
                          className="cursor-pointer"
                          onClick={() => onSelectRoom(room.name, room.shard)}
                        >
                          <TableCell>
                            <div className="font-mono font-semibold text-foreground">{room.name}</div>
                            <div className="font-mono text-[11px] text-muted-foreground">{room.shard}</div>
                          </TableCell>
                          <TableCell className="font-mono tabular-nums">{room.labs.length} 座</TableCell>
                          <TableCell className="whitespace-normal">
                            <div className="flex flex-wrap gap-1.5">
                              {activeLabs.length ? (
                                activeLabs.map((lab, idx) => {
                                  const st = getResourceStyle(lab.mineralType);
                                  return (
                                    <span
                                      key={idx}
                                      className={cn('rounded border px-1.5 py-0.5 font-mono text-[11px]', st.bg, st.text, st.border)}
                                    >
                                      {lab.mineralType} {formatNumber(lab.mineralAmount)}
                                    </span>
                                  );
                                })
                              ) : (
                                <span className="text-muted-foreground">全部空置</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono tabular-nums">
                            {coolingCount > 0 ? <Badge variant="warning">{coolingCount} 座冷却</Badge> : <Badge variant="success">就绪</Badge>}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Sub-tab 3: Hatching & Economy */}
        <TabsContent value="economy" className="mt-0">
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="text-sm">母巢孵化与房间经济统计</CardTitle>
              <CardDescription>
                汇总母巢即时孵化状态、工地、creep 数量、8 分钟官方统计与工厂/核弹发射井备战
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              {!rooms.length ? (
                <div className="p-10 text-center text-xs text-muted-foreground">暂无自有房间数据</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>房间 / 镜面</TableHead>
                      <TableHead>母巢孵化队列</TableHead>
                      <TableHead>Creep / 工地</TableHead>
                      <TableHead>8m 采集能量</TableHead>
                      <TableHead>8m 升级 / 建造</TableHead>
                      <TableHead>工厂 / 核弹发射井</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rooms.map(room => (
                      <TableRow
                        key={`${room.shard}:${room.name}`}
                        className="cursor-pointer"
                        onClick={() => onSelectRoom(room.name, room.shard)}
                      >
                        <TableCell>
                          <div className="font-mono font-semibold text-foreground">{room.name}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {room.shard} · RCL {room.rcl}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          {room.spawns?.length ? (
                            <div className="flex flex-wrap gap-1.5">
                              {room.spawns.map(s => (
                                <Badge key={s.name} variant={s.spawning ? 'info' : 'secondary'}>
                                  {s.spawning ? `${s.name}: ${s.spawning} (${s.remainingTicks}t)` : `${s.name}: 空闲`}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">无母巢</span>
                          )}
                        </TableCell>
                        <TableCell className="font-mono tabular-nums">
                          {room.creeps} 单位 · {room.constructionSites} 工地
                        </TableCell>
                        <TableCell className="font-mono text-emerald-600 tabular-nums dark:text-emerald-400">
                          {formatNumber(room.officialStats?.energyHarvested || 0, 'full')}
                        </TableCell>
                        <TableCell className="font-mono text-muted-foreground tabular-nums">
                          升级 {formatNumber(room.officialStats?.energyControl || 0)} · 建造 {formatNumber(room.officialStats?.energyConstruction || 0)}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          <div className="flex flex-wrap gap-1.5">
                            {room.factory && <Badge variant="secondary">工厂 Lv.{room.factory.level}</Badge>}
                            {room.nuker && (
                              <Badge variant="secondary">
                                核弹井 {formatNumber(room.nuker.energy)}E / {formatNumber(room.nuker.ghodium)}G
                              </Badge>
                            )}
                            {!room.factory && !room.nuker && <span className="text-muted-foreground">—</span>}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Sub-tab 4: Cross-Shard Status */}
        <TabsContent value="shards" className="mt-0">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {!shardRows.length ? (
              <div className="col-span-full rounded-xl border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
                尚未检测到镜面状态
              </div>
            ) : (
              shardRows.map(item => {
                const hb = item.hb;
                const cpuPct = hb?.lastCpuLimit ? Math.min(100, (hb.lastCpuUsed / hb.lastCpuLimit) * 100) : 0;
                const bucketPct = hb?.lastCpuBucket != null ? Math.min(100, (hb.lastCpuBucket / 10_000) * 100) : 0;
                const memPct = hb?.lastMemLimit ? Math.min(100, (hb.lastMemUsed / hb.lastMemLimit) * 100) : 0;
                return (
                  <Card key={item.shard}>
                    <CardHeader className="border-b border-border">
                      <CardTitle className="font-mono text-base">{item.shard}</CardTitle>
                      <CardDescription className="font-mono tabular-nums">
                        tick #{item.gameTime != null ? item.gameTime.toLocaleString('zh-CN') : '—'}
                      </CardDescription>
                      <CardAction>
                        <Badge variant={hb?.state === 'down' ? 'destructive' : hb?.state === 'suspect' ? 'warning' : 'success'}>
                          {hb?.state === 'down' ? '中断' : hb?.state === 'suspect' ? '延迟' : '健康'}
                        </Badge>
                      </CardAction>
                    </CardHeader>

                    <CardContent>
                      <InfoRow label="房间 / Creep" className="font-mono tabular-nums">
                        {item.roomCount} 房 · {item.creepsTotal} creep
                      </InfoRow>
                      <InfoRow label="总储能" className="font-mono font-semibold tabular-nums">
                        {formatNumber(item.energyTotal)}
                      </InfoRow>
                      <InfoRow label="CPU 负载" className="w-36">
                        <div className="font-mono text-xs tabular-nums">
                          {hb?.lastCpuUsed != null ? `${hb.lastCpuUsed.toFixed(1)} / ${hb.lastCpuLimit || '—'}` : '—'}
                        </div>
                        <Progress value={cpuPct} className="mt-1.5" indicatorClassName="bg-sky-500" />
                      </InfoRow>
                      <InfoRow label="Bucket 水位" className="w-36">
                        <div className="font-mono text-xs tabular-nums">
                          {hb?.lastCpuBucket != null ? hb.lastCpuBucket.toLocaleString('zh-CN') : '—'}
                        </div>
                        <Progress value={bucketPct} className="mt-1.5" indicatorClassName="bg-emerald-500" />
                      </InfoRow>
                      <InfoRow label="内存占用" className="w-36">
                        <div className="font-mono text-xs tabular-nums">
                          {hb?.lastMemLimit ? `${memPct.toFixed(1)}%` : '—'}
                        </div>
                        <Progress value={memPct} className="mt-1.5" indicatorClassName="bg-violet-500" />
                      </InfoRow>
                      <InfoRow label="最近活跃" className="text-muted-foreground">
                        {formatUpdated(hb?.lastWsAt || hb?.updatedAt)}
                      </InfoRow>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
