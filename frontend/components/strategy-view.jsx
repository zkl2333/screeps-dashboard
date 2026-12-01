import {useMemo, useState} from 'react';
import {
  BeakerIcon,
  GlobeAltIcon,
  ShieldCheckIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/16/solid';
import {Badge} from './catalyst/badge.jsx';
import {DescriptionDetails, DescriptionList, DescriptionTerm} from './catalyst/description-list.jsx';
import {Divider} from './catalyst/divider.jsx';
import {Heading, Subheading} from './catalyst/heading.jsx';
import {Progress} from './catalyst/progress.jsx';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from './catalyst/table.jsx';
import {Text} from './catalyst/text.jsx';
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
  {id: 'defense', label: '防区与战备', icon: ShieldCheckIcon},
  {id: 'resources', label: '资源与实验室矩阵', icon: BeakerIcon},
  {id: 'economy', label: '孵化与经济', icon: WrenchScrewdriverIcon},
  {id: 'shards', label: '跨镜面状态', icon: GlobeAltIcon},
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Heading>战略与资源透视</Heading>
          <Text className="mt-1">
            全帝国防区战备、仓库/终端矿物矩阵、母巢孵化经济与跨镜面心跳聚合
          </Text>
        </div>

        <div className="inline-flex flex-wrap rounded-lg bg-zinc-950/5 p-0.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10">
          {SUB_TABS.map(({id, label, icon: Icon}) => (
            <button
              key={id}
              type="button"
              data-strategy-tab={id}
              onClick={() => setSubTab(id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                subTab === id
                  ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                  : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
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
        <div className="space-y-6">
          <section>
            <Subheading>全房防线对比表</Subheading>
            <Text className="mt-1">
              统计己方城墙、建筑墙壁、塔能量、安全模式库存、敌方部件构成与在途核弹
            </Text>
            <Divider className="mt-3 mb-2" />

            {!rooms.length ? (
              <div className="p-10 text-center text-xs text-zinc-500 dark:text-zinc-400">暂无自有房间数据</div>
            ) : (
              <Table dense className="[--gutter:--spacing(4)]">
                <TableHead>
                  <TableRow>
                    <TableHeader>房间 / 镜面</TableHeader>
                    <TableHeader>城墙最低血量</TableHeader>
                    <TableHeader>建筑墙壁最低血量</TableHeader>
                    <TableHeader>塔数与最低能量</TableHeader>
                    <TableHeader>安全模式</TableHeader>
                    <TableHeader>敌方兵力部件</TableHeader>
                    <TableHeader>在途核弹</TableHeader>
                    <TableHeader>降级倒计时</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rooms.map(room => {
                    const hp = room.hostilePower || {count: 0, attack: 0, ranged: 0, heal: 0, work: 0};
                    const lowTower = (room.towerCount || 0) > 0 && room.towerMinEnergy !== null && room.towerMinEnergy < 200;
                    return (
                      <TableRow
                        key={`${room.shard}:${room.name}`}
                        className="cursor-pointer hover:bg-zinc-950/2.5 dark:hover:bg-white/2.5"
                        onClick={() => onSelectRoom(room.name, room.shard)}
                      >
                        <TableCell>
                          <div className="font-mono font-semibold text-zinc-950 dark:text-white">{room.name}</div>
                          <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                            {room.shard} · RCL {room.rcl}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono tabular-nums">
                          {room.rampartCount > 0 ? (
                            <span>
                              {formatHits(room.minRampartHits)}
                              <span className="ml-1 text-xs text-zinc-500 dark:text-zinc-400">({room.rampartCount})</span>
                            </span>
                          ) : '—'}
                        </TableCell>
                        <TableCell className="font-mono tabular-nums">
                          {room.constructedWallCount > 0 ? (
                            <span>
                              {formatHits(room.minWallHits)}
                              <span className="ml-1 text-xs text-zinc-500 dark:text-zinc-400">({room.constructedWallCount})</span>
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
                            <Badge color="violet">激活中 {formatTicks(room.safeMode)}</Badge>
                          ) : (
                            <span className="font-mono text-zinc-500 tabular-nums dark:text-zinc-400">
                              库存 {room.safeModeAvailable ?? 0}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {hp.count > 0 ? (
                            <div className="flex flex-wrap items-center gap-1 font-mono text-xs tabular-nums">
                              <Badge color="rose">{hp.count} 敌</Badge>
                              {hp.attack > 0 && <span className="text-rose-500 dark:text-rose-300">攻{hp.attack}</span>}
                              {hp.ranged > 0 && <span className="text-amber-500 dark:text-amber-300">远{hp.ranged}</span>}
                              {hp.heal > 0 && <span className="text-emerald-500 dark:text-emerald-300">治{hp.heal}</span>}
                              {hp.work > 0 && <span className="text-sky-500 dark:text-sky-300">拆{hp.work}</span>}
                            </div>
                          ) : (
                            <Badge color="emerald">安全</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {room.incomingNukes?.count > 0 ? (
                            <Badge color="rose">
                              {room.incomingNukes.count} 枚 · {formatTicks(room.incomingNukes.minLandingTicks)}
                            </Badge>
                          ) : (
                            <span className="font-mono text-zinc-500 tabular-nums dark:text-zinc-400">0</span>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-zinc-500 tabular-nums dark:text-zinc-400">
                          {room.ticksToDowngrade != null ? formatTicks(room.ticksToDowngrade) : '—'}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </section>

          <section>
            <Subheading>近期防区与紧急告警</Subheading>
            <Divider className="mt-2 mb-3" />
            {!defenseAlerts.length ? (
              <div className="rounded-lg border border-dashed border-zinc-950/15 p-6 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                近期无防御或紧急告警记录
              </div>
            ) : (
              <div className="space-y-2">
                {defenseAlerts.map(a => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-zinc-950/[0.02] px-3.5 py-2.5 text-xs ring-1 ring-inset ring-zinc-950/5 dark:bg-white/[0.025] dark:ring-white/10"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <Badge color={a.level === 'critical' ? 'rose' : 'amber'}>
                        {formatLevelLabel(a.level)}
                      </Badge>
                      <span className="font-mono font-semibold text-zinc-950 dark:text-white">{a.shard}</span>
                      {a.room && (
                        <button
                          type="button"
                          onClick={() => onSelectRoom(a.room, a.shard)}
                          className="font-mono font-semibold text-sky-600 hover:underline dark:text-sky-400"
                        >
                          {a.room}
                        </button>
                      )}
                      <Badge color="zinc">{formatCategoryLabel(a.category)}</Badge>
                      <span className="truncate text-zinc-900 dark:text-zinc-200">{a.message}</span>
                    </div>
                    <span className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                      {formatDateTime(a.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Sub-tab 2: Resource & Lab Matrix */}
      {subTab === 'resources' && (
        <div className="space-y-6">
          <section>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Subheading>全帝国资源库存矩阵</Subheading>
                <Text className="mt-1">实时聚合各房仓库与终端资源总量，支持按化合物等级过滤</Text>
              </div>
              <div className="inline-flex flex-wrap rounded-lg bg-zinc-950/5 p-0.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10">
                {Object.entries(RESOURCE_GROUP_LABELS).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setResGroup(key)}
                    className={cn(
                      'rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                      resGroup === key
                        ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                        : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <Divider className="mt-3 mb-4" />

            {!visibleResources.length ? (
              <div className="rounded-lg border border-dashed border-zinc-950/15 p-8 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                当前分类下暂无资源库存记录
              </div>
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
                  {visibleResources.map(item => {
                    const st = getResourceStyle(item.symbol);
                    return (
                      <div key={item.symbol} className="rounded-lg bg-zinc-950/[0.02] p-3 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
                        <div className="flex items-center justify-between gap-1">
                          <span className={cn('rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold', st.bg, st.text, st.border)}>
                            {item.symbol}
                          </span>
                          <span className="text-[10px] text-zinc-500 tabular-nums dark:text-zinc-400">
                            {item.rooms.length} 房
                          </span>
                        </div>
                        <div className="mt-2 font-mono text-base font-semibold text-zinc-950 tabular-nums dark:text-white">
                          {formatNumber(item.total)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <Table dense className="[--gutter:--spacing(4)]">
                  <TableHead>
                    <TableRow>
                      <TableHeader>资源</TableHeader>
                      <TableHeader>全服总量</TableHeader>
                      <TableHeader>分房明细（点击查看房间）</TableHeader>
                    </TableRow>
                  </TableHead>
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
                                  className="rounded bg-zinc-950/5 px-2 py-0.5 font-mono text-[11px] text-zinc-900 ring-1 ring-zinc-950/10 hover:bg-zinc-950/10 dark:bg-white/5 dark:text-zinc-200 dark:ring-white/10 dark:hover:bg-white/10"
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
              </div>
            )}
          </section>

          <section>
            <Subheading>各房实验室实时状态</Subheading>
            <Text className="mt-1">展示每座房间实验室当前装填矿物、库存量、能量与冷却状态</Text>
            <Divider className="mt-3 mb-2" />

            {!labRooms.length ? (
              <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">当前房间暂未建造实验室</div>
            ) : (
              <Table dense className="[--gutter:--spacing(4)]">
                <TableHead>
                  <TableRow>
                    <TableHeader>镜面 / 房间</TableHeader>
                    <TableHeader>实验室数量</TableHeader>
                    <TableHeader>装填矿物分布</TableHeader>
                    <TableHeader>冷却中</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {labRooms.map(room => {
                    const activeLabs = room.labs.filter(l => l.mineralType);
                    const coolingCount = room.labs.filter(l => l.cooldown > 0).length;
                    return (
                      <TableRow
                        key={`${room.shard}:${room.name}`}
                        className="cursor-pointer hover:bg-zinc-950/2.5 dark:hover:bg-white/2.5"
                        onClick={() => onSelectRoom(room.name, room.shard)}
                      >
                        <TableCell>
                          <div className="font-mono font-semibold text-zinc-950 dark:text-white">{room.name}</div>
                          <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{room.shard}</div>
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
                              <span className="text-zinc-500 dark:text-zinc-400">全部空置</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono tabular-nums">
                          {coolingCount > 0 ? <Badge color="amber">{coolingCount} 座冷却</Badge> : <Badge color="emerald">就绪</Badge>}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </section>
        </div>
      )}

      {/* Sub-tab 3: Hatching & Economy */}
      {subTab === 'economy' && (
        <section>
          <Subheading>母巢孵化与房间经济统计</Subheading>
          <Text className="mt-1">
            汇总母巢即时孵化状态、工地、creep 数量、8 分钟官方统计与工厂/核弹发射井备战
          </Text>
          <Divider className="mt-3 mb-2" />

          {!rooms.length ? (
            <div className="p-10 text-center text-xs text-zinc-500 dark:text-zinc-400">暂无自有房间数据</div>
          ) : (
            <Table dense className="[--gutter:--spacing(4)]">
              <TableHead>
                <TableRow>
                  <TableHeader>房间 / 镜面</TableHeader>
                  <TableHeader>母巢孵化队列</TableHeader>
                  <TableHeader>Creep / 工地</TableHeader>
                  <TableHeader>8m 采集能量</TableHeader>
                  <TableHeader>8m 升级 / 建造</TableHeader>
                  <TableHeader>工厂 / 核弹发射井</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {rooms.map(room => (
                  <TableRow
                    key={`${room.shard}:${room.name}`}
                    className="cursor-pointer hover:bg-zinc-950/2.5 dark:hover:bg-white/2.5"
                    onClick={() => onSelectRoom(room.name, room.shard)}
                  >
                    <TableCell>
                      <div className="font-mono font-semibold text-zinc-950 dark:text-white">{room.name}</div>
                      <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        {room.shard} · RCL {room.rcl}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {room.spawns?.length ? (
                        <div className="flex flex-wrap gap-1.5">
                          {room.spawns.map(s => (
                            <Badge key={s.name} color={s.spawning ? 'sky' : 'zinc'}>
                              {s.spawning ? `${s.name}: ${s.spawning} (${s.remainingTicks}t)` : `${s.name}: 空闲`}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-zinc-500 dark:text-zinc-400">无母巢</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">
                      {room.creeps} 单位 · {room.constructionSites} 工地
                    </TableCell>
                    <TableCell className="font-mono text-emerald-600 tabular-nums dark:text-emerald-400">
                      {formatNumber(room.officialStats?.energyHarvested || 0, 'full')}
                    </TableCell>
                    <TableCell className="font-mono text-zinc-500 tabular-nums dark:text-zinc-400">
                      升级 {formatNumber(room.officialStats?.energyControl || 0)} · 建造 {formatNumber(room.officialStats?.energyConstruction || 0)}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      <div className="flex flex-wrap gap-1.5">
                        {room.factory && <Badge color="zinc">工厂 Lv.{room.factory.level}</Badge>}
                        {room.nuker && (
                          <Badge color="zinc">
                            核弹井 {formatNumber(room.nuker.energy)}E / {formatNumber(room.nuker.ghodium)}G
                          </Badge>
                        )}
                        {!room.factory && !room.nuker && <span className="text-zinc-500 dark:text-zinc-400">—</span>}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      )}

      {/* Sub-tab 4: Cross-Shard Status */}
      {subTab === 'shards' && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {!shardRows.length ? (
            <div className="col-span-full rounded-lg border border-dashed border-zinc-950/15 p-10 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
              尚未检测到镜面状态
            </div>
          ) : (
            shardRows.map(item => {
              const hb = item.hb;
              const cpuPct = hb?.lastCpuLimit ? Math.min(100, (hb.lastCpuUsed / hb.lastCpuLimit) * 100) : 0;
              const bucketPct = hb?.lastCpuBucket != null ? Math.min(100, (hb.lastCpuBucket / 10_000) * 100) : 0;
              const memPct = hb?.lastMemLimit ? Math.min(100, (hb.lastMemUsed / hb.lastMemLimit) * 100) : 0;
              return (
                <div
                  key={item.shard}
                  className="flex flex-col gap-4 rounded-lg bg-zinc-950/[0.02] p-5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-base font-semibold text-zinc-950 dark:text-white">{item.shard}</div>
                      <div className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                        tick #{item.gameTime != null ? item.gameTime.toLocaleString('zh-CN') : '—'}
                      </div>
                    </div>
                    <Badge color={hb?.state === 'down' ? 'rose' : hb?.state === 'suspect' ? 'amber' : 'emerald'}>
                      {hb?.state === 'down' ? '中断' : hb?.state === 'suspect' ? '延迟' : '健康'}
                    </Badge>
                  </div>

                  <DescriptionList>
                    <DescriptionTerm>房间 / Creep</DescriptionTerm>
                    <DescriptionDetails className="font-mono tabular-nums">
                      {item.roomCount} 房 · {item.creepsTotal} creep
                    </DescriptionDetails>
                    <DescriptionTerm>总储能</DescriptionTerm>
                    <DescriptionDetails className="font-mono font-semibold text-amber-600 tabular-nums dark:text-amber-300">
                      {formatNumber(item.energyTotal)}
                    </DescriptionDetails>
                    <DescriptionTerm>CPU 负载</DescriptionTerm>
                    <DescriptionDetails>
                      <div className="flex items-center justify-between gap-2 font-mono text-xs tabular-nums">
                        <span>{hb?.lastCpuUsed != null ? `${hb.lastCpuUsed.toFixed(1)} / ${hb.lastCpuLimit || '—'}` : '—'}</span>
                      </div>
                      <Progress value={cpuPct} className="mt-1.5" barClassName="bg-sky-400" />
                    </DescriptionDetails>
                    <DescriptionTerm>Bucket 水位</DescriptionTerm>
                    <DescriptionDetails>
                      <div className="font-mono text-xs tabular-nums">
                        {hb?.lastCpuBucket != null ? hb.lastCpuBucket.toLocaleString('zh-CN') : '—'}
                      </div>
                      <Progress value={bucketPct} className="mt-1.5" barClassName="bg-emerald-400" />
                    </DescriptionDetails>
                    <DescriptionTerm>内存占用</DescriptionTerm>
                    <DescriptionDetails>
                      <div className="font-mono text-xs tabular-nums">
                        {hb?.lastMemLimit ? `${memPct.toFixed(1)}%` : '—'}
                      </div>
                      <Progress value={memPct} className="mt-1.5" barClassName="bg-violet-400" />
                    </DescriptionDetails>
                    <DescriptionTerm>最近活跃</DescriptionTerm>
                    <DescriptionDetails className="text-xs text-zinc-500 dark:text-zinc-400">
                      {formatUpdated(hb?.lastWsAt || hb?.updatedAt)}
                    </DescriptionDetails>
                  </DescriptionList>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
