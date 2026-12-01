import {useMemo, useState} from 'react';
import {FlaskConical, Globe2, Hammer, Radiation, Shield, Swords} from 'lucide-react';
import {Badge} from './ui/badge.jsx';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from './ui/card.jsx';
import {Progress} from './ui/progress.jsx';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from './ui/table.jsx';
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
} from '../lib/format.js';
import {aggregateResources} from '../lib/selectors.js';
import {cn} from '../lib/utils.js';

const SUB_TABS = [
  {id: 'defense', label: '防区与战备', icon: Shield},
  {id: 'resources', label: '资源与实验室矩阵', icon: FlaskConical},
  {id: 'economy', label: '孵化与经济', icon: Hammer},
  {id: 'shards', label: '跨镜面状态', icon: Globe2},
];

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">战略与资源透视</h2>
          <p className="text-xs text-muted-foreground">
            全帝国防区战备、仓库/终端矿物矩阵、母巢孵化经济与跨镜面心跳聚合
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-lg border border-border bg-popover p-0.5">
          {SUB_TABS.map(({id, label, icon: Icon}) => (
            <button
              key={id}
              type="button"
              data-strategy-tab={id}
              onClick={() => setSubTab(id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                subTab === id ? 'bg-sky-500/15 text-sky-400' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Sub-tab 1: Defense & Combat Readiness */}
      {subTab === 'defense' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Swords className="size-4 text-sky-400" />
                全房防线对比表
              </CardTitle>
              <CardDescription>
                统计己方城墙、建筑墙壁、塔能量、安全模式库存、敌方部件构成与在途核弹
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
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
                            <div className="font-mono font-bold">{room.name}</div>
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {room.shard} · RCL {room.rcl}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono">
                            {room.rampartCount > 0 ? (
                              <span>
                                {formatHits(room.minRampartHits)}
                                <span className="ml-1 text-[11px] text-muted-foreground">({room.rampartCount})</span>
                              </span>
                            ) : '—'}
                          </TableCell>
                          <TableCell className="font-mono">
                            {room.constructedWallCount > 0 ? (
                              <span>
                                {formatHits(room.minWallHits)}
                                <span className="ml-1 text-[11px] text-muted-foreground">({room.constructedWallCount})</span>
                              </span>
                            ) : '—'}
                          </TableCell>
                          <TableCell className="font-mono">
                            {room.towerCount > 0 ? (
                              <span className={lowTower ? 'text-amber-400' : 'text-foreground'}>
                                {room.towerCount} 塔 · 最低 {room.towerMinEnergy ?? '—'}
                              </span>
                            ) : '无塔'}
                          </TableCell>
                          <TableCell>
                            {room.safeMode > 0 ? (
                              <Badge variant="violet">激活中 {formatTicks(room.safeMode)}</Badge>
                            ) : (
                              <span className="font-mono text-muted-foreground">库存 {room.safeModeAvailable ?? 0}</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {hp.count > 0 ? (
                              <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
                                <Badge variant="destructive">{hp.count} 敌</Badge>
                                {hp.attack > 0 && <span className="text-rose-300">攻{hp.attack}</span>}
                                {hp.ranged > 0 && <span className="text-amber-300">远{hp.ranged}</span>}
                                {hp.heal > 0 && <span className="text-emerald-300">治{hp.heal}</span>}
                                {hp.work > 0 && <span className="text-sky-300">拆{hp.work}</span>}
                              </div>
                            ) : (
                              <span className="text-emerald-400">安全</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {room.incomingNukes?.count > 0 ? (
                              <Badge variant="destructive">
                                <Radiation className="size-3" /> {room.incomingNukes.count} 枚 · {formatTicks(room.incomingNukes.minLandingTicks)}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground">0</span>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-muted-foreground">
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
            <CardHeader>
              <CardTitle>近期防区与紧急告警</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {!defenseAlerts.length ? (
                <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                  近期无防御或紧急告警记录
                </div>
              ) : (
                defenseAlerts.map(a => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-secondary/40 px-3 py-2 text-xs">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <Badge variant={a.level === 'critical' ? 'destructive' : 'warning'}>
                        {formatLevelLabel(a.level)}
                      </Badge>
                      <span className="font-mono font-semibold">{a.shard}</span>
                      {a.room && (
                        <button
                          type="button"
                          onClick={() => onSelectRoom(a.room, a.shard)}
                          className="font-mono text-sky-400 hover:underline"
                        >
                          {a.room}
                        </button>
                      )}
                      <Badge variant="secondary">{formatCategoryLabel(a.category)}</Badge>
                      <span className="truncate text-foreground">{a.message}</span>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">{formatDateTime(a.createdAt)}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Sub-tab 2: Resource & Lab Matrix */}
      {subTab === 'resources' && (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>全帝国资源库存矩阵</CardTitle>
                <CardDescription>实时聚合各房仓库与终端资源总量，支持按化合物等级过滤</CardDescription>
              </div>
              <div className="inline-flex flex-wrap rounded-lg border border-border bg-popover p-0.5">
                {Object.entries(RESOURCE_GROUP_LABELS).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setResGroup(key)}
                    className={cn(
                      'rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                      resGroup === key ? 'bg-sky-500/15 text-sky-400' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {!visibleResources.length ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
                  当前分类下暂无资源库存记录
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
                    {visibleResources.map(item => {
                      const st = getResourceStyle(item.symbol);
                      return (
                        <div key={item.symbol} className="rounded-lg border bg-secondary/40 p-2.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className={cn('rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold', st.bg, st.text, st.border)}>
                              {item.symbol}
                            </span>
                            <span className="text-[10px] text-muted-foreground">{item.rooms.length} 房</span>
                          </div>
                          <div className="mt-1.5 font-mono text-base font-bold text-foreground">
                            {formatNumber(item.total)}
                          </div>
                        </div>
                      );
                    })}
                  </div>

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
                            <TableCell className="font-mono font-semibold">
                              {formatNumber(item.total, 'full')}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1.5">
                                {item.rooms.map(rm => (
                                  <button
                                    key={`${rm.shard}:${rm.name}`}
                                    type="button"
                                    onClick={() => onSelectRoom(rm.name, rm.shard)}
                                    className="rounded border bg-secondary px-2 py-0.5 font-mono text-[11px] text-foreground hover:border-sky-400/50 hover:text-sky-400"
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
            <CardHeader>
              <CardTitle>各房实验室实时状态</CardTitle>
              <CardDescription>展示每座房间实验室当前装填矿物、库存量、能量与冷却状态</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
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
                            <div className="font-mono font-bold">{room.name}</div>
                            <div className="font-mono text-[11px] text-muted-foreground">{room.shard}</div>
                          </TableCell>
                          <TableCell className="font-mono">{room.labs.length} 座</TableCell>
                          <TableCell>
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
                          <TableCell className="font-mono">
                            {coolingCount > 0 ? <Badge variant="warning">{coolingCount} 座冷却</Badge> : '就绪'}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Sub-tab 3: Hatching & Economy */}
      {subTab === 'economy' && (
        <Card>
          <CardHeader>
            <CardTitle>母巢孵化与房间经济统计</CardTitle>
            <CardDescription>汇总母巢即时孵化状态、工地、creep 数量、8 分钟官方统计与工厂/核弹发射井备战</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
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
                        <div className="font-mono font-bold">{room.name}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {room.shard} · RCL {room.rcl}
                        </div>
                      </TableCell>
                      <TableCell>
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
                      <TableCell className="font-mono">
                        {room.creeps} 单位 · {room.constructionSites} 工地
                      </TableCell>
                      <TableCell className="font-mono text-emerald-400">
                        {formatNumber(room.officialStats?.energyHarvested || 0, 'full')}
                      </TableCell>
                      <TableCell className="font-mono text-muted-foreground">
                        升级 {formatNumber(room.officialStats?.energyControl || 0)} · 建造 {formatNumber(room.officialStats?.energyConstruction || 0)}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        <div className="flex flex-wrap gap-1.5">
                          {room.factory && <Badge variant="secondary">工厂 Lv.{room.factory.level}</Badge>}
                          {room.nuker && (
                            <Badge variant="outline">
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
      )}

      {/* Sub-tab 4: Cross-Shard Status */}
      {subTab === 'shards' && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {!shardRows.length ? (
            <Card className="col-span-full border-dashed p-10 text-center text-xs text-muted-foreground">
              尚未检测到镜面状态
            </Card>
          ) : (
            shardRows.map(item => {
              const hb = item.hb;
              const cpuPct = hb?.lastCpuLimit ? Math.min(100, (hb.lastCpuUsed / hb.lastCpuLimit) * 100) : 0;
              const bucketPct = hb?.lastCpuBucket != null ? Math.min(100, (hb.lastCpuBucket / 10_000) * 100) : 0;
              const memPct = hb?.lastMemLimit ? Math.min(100, (hb.lastMemUsed / hb.lastMemLimit) * 100) : 0;
              return (
                <Card key={item.shard}>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <div>
                      <CardTitle className="font-mono text-base">{item.shard}</CardTitle>
                      <CardDescription className="font-mono">
                        tick #{item.gameTime != null ? item.gameTime.toLocaleString('zh-CN') : '—'}
                      </CardDescription>
                    </div>
                    <Badge variant={hb?.state === 'down' ? 'destructive' : hb?.state === 'suspect' ? 'warning' : 'success'}>
                      {hb?.state === 'down' ? '中断' : hb?.state === 'suspect' ? '延迟' : '健康'}
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div className="grid grid-cols-3 gap-2 rounded-lg border bg-secondary/40 p-2.5 text-center">
                      <div>
                        <div className="text-[11px] text-muted-foreground">房间</div>
                        <div className="font-mono text-sm font-bold">{item.roomCount}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-muted-foreground">Creep</div>
                        <div className="font-mono text-sm font-bold">{item.creepsTotal}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-muted-foreground">储能</div>
                        <div className="font-mono text-sm font-bold text-amber-300">{formatNumber(item.energyTotal)}</div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">CPU 负载</span>
                        <span className="font-mono">
                          {hb?.lastCpuUsed != null ? `${hb.lastCpuUsed.toFixed(1)} / ${hb.lastCpuLimit || '—'}` : '—'}
                        </span>
                      </div>
                      <Progress value={cpuPct} barClassName="bg-sky-400" />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Bucket 水位</span>
                        <span className="font-mono">
                          {hb?.lastCpuBucket != null ? hb.lastCpuBucket.toLocaleString('zh-CN') : '—'}
                        </span>
                      </div>
                      <Progress value={bucketPct} barClassName="bg-emerald-400" />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">内存占用</span>
                        <span className="font-mono">
                          {hb?.lastMemLimit ? `${memPct.toFixed(1)}%` : '—'}
                        </span>
                      </div>
                      <Progress value={memPct} barClassName="bg-violet-400" />
                    </div>

                    <div className="flex justify-between pt-1 text-[11px] text-muted-foreground">
                      <span>最近活跃</span>
                      <span>{formatUpdated(hb?.lastWsAt || hb?.updatedAt)}</span>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
