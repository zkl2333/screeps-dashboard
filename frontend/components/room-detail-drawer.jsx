import {useEffect, useState} from 'react';
import {Check, Maximize2, Minimize2, Radio, ShieldCheck, X} from 'lucide-react';
import {CartesianGrid, Line, LineChart, XAxis, YAxis} from 'recharts';
import {Alert, AlertDescription} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent} from '@/components/ui/chart';
import {Progress} from '@/components/ui/progress';
import {ScrollArea} from '@/components/ui/scroll-area';
import {Separator} from '@/components/ui/separator';
import {Sheet, SheetContent, SheetDescription, SheetTitle} from '@/components/ui/sheet';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {RoomTacticalMap} from '@/components/room-tactical-map';
import {useRoomDetail} from '@/hooks/use-dashboard';
import {api} from '@/lib/api';
import {
  classifyResource,
  energyRatio,
  formatCategoryLabel,
  formatDateTime,
  formatHits,
  formatLevelLabel,
  formatNumber,
  formatOfficialStatLabel,
  formatPercent,
  formatStructureLabel,
  formatTicks,
  formatTimeShort,
  getResourceStyle,
  RESOURCE_GROUP_LABELS,
} from '@/lib/format';
import {evaluateRoomAlertState} from '@/lib/selectors';
import {cn} from '@/lib/utils';

const DRAWER_TABS = [
  {id: 'overview', label: '实时概况'},
  {id: 'resources', label: '资源与建筑'},
  {id: 'trends', label: '趋势与告警'},
];

const ENERGY_CHART_CONFIG = {
  storedEnergy: {label: '储备能量', color: 'var(--chart-2)'},
  energyAvailable: {label: '可用能量', color: 'var(--chart-1)'},
};

function DetailRow({label, children, className}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border/60 py-2 text-xs last:border-b-0">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className={cn('text-right text-foreground', className)}>{children}</span>
    </div>
  );
}

export function RoomDetailDrawer({selection, onClose, onAckAlert, onOpenPlanSim, onOpenLiveRoom}) {
  const open = Boolean(selection);
  const [activeTab, setActiveTab] = useState('overview');
  const [expanded, setExpanded] = useState(false);

  const {data, history, alerts, loading, error, refresh} = useRoomDetail(
    selection?.name,
    selection?.shard,
    open,
  );

  useEffect(() => {
    if (open) {
      setActiveTab('overview');
    }
  }, [open, selection?.name, selection?.shard]);

  const state = data ? evaluateRoomAlertState(data) : null;
  const chartData = history.map(row => ({
    label: formatTimeShort(row.collectedAt).slice(0, 5),
    storedEnergy: row.storedEnergy,
    energyAvailable: row.energyAvailable,
  }));

  async function handleAck(alertId) {
    await api(`/api/alerts/${alertId}/ack`, {method: 'POST'});
    await refresh();
    await onAckAlert?.();
  }

  return (
    <Sheet open={open} onOpenChange={nextOpen => { if (!nextOpen) onClose(); }}>
      <SheetContent
        side="right"
        showCloseButton={false}
        aria-label={`房间详情 ${selection?.name || ''}`}
        className={cn(
          'flex h-full flex-col gap-0 p-0 transition-all',
          expanded ? 'w-screen max-w-none sm:max-w-none' : 'w-[min(860px,96vw)] sm:max-w-[860px]',
        )}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <RoomTacticalMap room={data || {name: selection?.name, rcl: 0}} size={40} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle className="font-mono text-base font-semibold">
                  {selection?.name}
                </SheetTitle>
                <Badge variant="info">{data?.shard || selection?.shard || '默认镜面'}</Badge>
                {data && <Badge variant="secondary">RCL {data.rcl}</Badge>}
                {data?.mineral?.type && <Badge variant="outline">矿物 {data.mineral.type}</Badge>}
              </div>
              <SheetDescription className="mt-0.5 text-xs">
                {data?.owned ? '己方控制房间' : data ? '中立 / 他人房间' : '正在读取房间实时快照…'}
              </SheetDescription>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {state?.hasNuke && (
              <Badge variant="destructive">核弹 {data.incomingNukes.count}</Badge>
            )}
            {state?.hasHostiles && (
              <Badge variant="destructive">敌军 {data.hostileCreeps}</Badge>
            )}
            {onOpenLiveRoom && selection?.name && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-drawer-live-room={selection.name}
                onClick={() => {
                  const targetRoom = selection.name;
                  const targetShard = data?.shard || selection.shard;
                  onClose();
                  onOpenLiveRoom(targetRoom, targetShard);
                }}
              >
                <Radio className="size-3.5" />
                <span>1:1 实时观战</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => setExpanded(v => !v)}
              title={expanded ? '还原宽度' : '展开全屏'}
              aria-label={expanded ? '还原宽度' : '展开全屏'}
            >
              {expanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onClose} aria-label="关闭抽屉">
              <X className="size-3.5" />
              <span>关闭</span>
            </Button>
          </div>
        </div>

        {/* Tabs + Content */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex min-h-0 flex-1 flex-col gap-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-5 py-2">
            <TabsList>
              {DRAWER_TABS.map(tab => (
                <TabsTrigger key={tab.id} value={tab.id} data-drawer-tab={tab.id}>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>

            {data?.safeMode > 0 && (
              <Badge variant="violet">
                <ShieldCheck className="size-3.5" />
                安全模式剩余 {formatTicks(data.safeMode)}
              </Badge>
            )}
          </div>

          <ScrollArea className="min-h-0 flex-1">
            <div className="p-5">
              {loading && !data && (
                <div className="grid h-64 place-items-center text-xs text-muted-foreground">
                  正在读取房间实时对象与历史…
                </div>
              )}
              {error && (
                <Alert variant="destructive" className="mb-4">
                  <AlertDescription>读取失败：{error}</AlertDescription>
                </Alert>
              )}

              {data && (
                <>
                  <TabsContent value="overview" className="mt-0 space-y-5">
                    <RoomTacticalMap
                      room={data}
                      size={260}
                      interactive
                      onOpenPlanSim={(roomName, roomShard) => {
                        onClose();
                        onOpenPlanSim?.(roomName, roomShard);
                      }}
                    />

                    {/* Controller & Energy Summary */}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <Card className="gap-2 py-3">
                        <CardContent className="px-3.5">
                          <div className="text-[11px] text-muted-foreground">控制器</div>
                          <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                            RCL {data.rcl} · {data.rcl >= 8 ? '满级' : formatPercent(data.progressPercent)}
                          </div>
                          <Progress
                            value={data.rcl >= 8 ? 100 : data.progressPercent}
                            className="mt-2"
                            indicatorClassName="bg-sky-500"
                          />
                          <div className="mt-1.5 text-[11px] text-muted-foreground tabular-nums">
                            降级：{data.ticksToDowngrade != null ? formatTicks(data.ticksToDowngrade) : '—'}
                          </div>
                        </CardContent>
                      </Card>

                      <Card className="gap-2 py-3">
                        <CardContent className="px-3.5">
                          <div className="text-[11px] text-muted-foreground">可用能量</div>
                          <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                            {data.energyAvailable} / {data.energyCapacity}
                          </div>
                          <Progress
                            value={energyRatio(data)}
                            className="mt-2"
                            indicatorClassName="bg-amber-500"
                          />
                          <div className="mt-1.5 text-[11px] text-muted-foreground tabular-nums">
                            可用占比 {Math.round(energyRatio(data))}%
                          </div>
                        </CardContent>
                      </Card>

                      <Card className="gap-2 py-3">
                        <CardContent className="px-3.5">
                          <div className="text-[11px] text-muted-foreground">仓库与终端能量</div>
                          <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                            {formatNumber(data.storedEnergy, 'full')}
                          </div>
                          <div className="mt-2 space-y-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                            <div>仓库：{formatNumber(data.storageEnergy || 0, 'full')}</div>
                            <div>终端：{formatNumber(data.terminalEnergy || 0, 'full')}</div>
                          </div>
                        </CardContent>
                      </Card>

                      <Card className="gap-2 py-3">
                        <CardContent className="px-3.5">
                          <div className="text-[11px] text-muted-foreground">单位与安全模式</div>
                          <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                            {data.creeps} 己方 / {data.hostileCreeps} 敌对
                          </div>
                          <div className="mt-2 space-y-0.5 text-[11px] text-muted-foreground tabular-nums">
                            <div>安全模式库存：{data.safeModeAvailable ?? 0} 次</div>
                            <div>建造工地：{data.constructionSites} 处</div>
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    {/* Defense & Spawns */}
                    <div className="grid gap-4 md:grid-cols-2">
                      <Card className="gap-2 py-4">
                        <CardHeader className="px-4">
                          <CardTitle className="text-xs font-semibold">防线与防御设施</CardTitle>
                        </CardHeader>
                        <CardContent className="px-4">
                          <DetailRow label="塔状态" className="font-mono tabular-nums">
                            {data.towerCount} 座 · 最低 {data.towerMinEnergy ?? '—'}（总 {formatNumber(data.towerTotalEnergy || 0)}）
                          </DetailRow>
                          <DetailRow label="城墙最低血量" className="font-mono tabular-nums">
                            {formatHits(data.minRampartHits)}（共 {data.rampartCount} 段）
                          </DetailRow>
                          <DetailRow label="建筑墙壁最低血量" className="font-mono tabular-nums">
                            {formatHits(data.minWallHits)}（共 {data.constructedWallCount} 段）
                          </DetailRow>
                          <DetailRow label="核弹与工厂" className="font-mono tabular-nums">
                            {data.nuker ? `核弹井 ${formatNumber(data.nuker.ghodium)}G` : '无核弹发射井'} ·{' '}
                            {data.factory ? `工厂 Lv.${data.factory.level}` : '无工厂'}
                          </DetailRow>
                        </CardContent>
                      </Card>

                      <Card className="gap-2 py-4">
                        <CardHeader className="px-4">
                          <CardTitle className="text-xs font-semibold">母巢孵化与敌情预警</CardTitle>
                        </CardHeader>
                        <CardContent className="px-4">
                          <DetailRow label="母巢状态">
                            {data.spawns?.length ? (
                              <div className="flex flex-wrap justify-end gap-1">
                                {data.spawns.map(sp => (
                                  <Badge key={sp.name} variant={sp.spawning ? 'info' : 'success'}>
                                    {sp.spawning ? `${sp.name}: ${sp.spawning} (${sp.remainingTicks}t)` : `${sp.name}: 空闲`}
                                  </Badge>
                                ))}
                              </div>
                            ) : (
                              <span className="text-muted-foreground">暂无己方母巢</span>
                            )}
                          </DetailRow>
                          <DetailRow label="敌方兵力部件" className="font-mono tabular-nums">
                            {data.hostilePower?.count > 0
                              ? `${data.hostilePower.count} 敌（攻${data.hostilePower.attack} / 远${data.hostilePower.ranged} / 治${data.hostilePower.heal} / 工${data.hostilePower.work}）`
                              : '无敌方单位'}
                          </DetailRow>
                          <DetailRow
                            label="在途核弹"
                            className={cn('font-mono tabular-nums', data.incomingNukes?.count > 0 && 'font-semibold text-rose-500')}
                          >
                            {data.incomingNukes?.count > 0
                              ? `${data.incomingNukes.count} 枚 · 最快 ${formatTicks(data.incomingNukes.minLandingTicks)}`
                              : '天空晴朗（0 枚）'}
                          </DetailRow>
                        </CardContent>
                      </Card>
                    </div>

                    {/* Official 8m Stats */}
                    <div>
                      <div className="mb-2 text-xs font-semibold text-foreground">官方 8 分钟统计</div>
                      <Separator className="mb-3" />
                      {Object.keys(data.officialStats || {}).length ? (
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                          {Object.entries(data.officialStats).map(([key, val]) => (
                            <div key={key} className="rounded-lg border border-border bg-muted/30 px-3 py-2.5">
                              <div className="text-[11px] text-muted-foreground">{formatOfficialStatLabel(key)}</div>
                              <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                                {formatNumber(val, 'full')}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-xs text-muted-foreground">暂无官方统计数据</div>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="resources" className="mt-0 space-y-6 text-xs">
                    <div>
                      <div className="mb-2 text-xs font-semibold text-foreground">仓库与终端完整资源清单</div>
                      <Separator className="mb-3" />
                      {Object.keys(data.resources || {}).length ? (
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                          {Object.entries(data.resources)
                            .sort((a, b) => b[1] - a[1])
                            .map(([sym, amt]) => {
                              const st = getResourceStyle(sym);
                              const grp = classifyResource(sym);
                              return (
                                <div key={sym} className="rounded-lg border border-border bg-card p-3">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className={cn('rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold', st.bg, st.text, st.border)}>
                                      {sym}
                                    </span>
                                    <span className="text-[10px] text-muted-foreground">
                                      {RESOURCE_GROUP_LABELS[grp] || '资源'}
                                    </span>
                                  </div>
                                  <div className="mt-2 font-mono text-sm font-semibold tabular-nums">
                                    {formatNumber(amt, 'full')}
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      ) : (
                        <div className="py-6 text-center text-muted-foreground">该房间暂无仓库或终端资源</div>
                      )}
                    </div>

                    <div>
                      <div className="mb-2 text-xs font-semibold text-foreground">建筑结构明细</div>
                      <Separator className="mb-3" />
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                        {Object.entries(data.structures || {}).map(([key, count]) => (
                          <div key={key} className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2">
                            <span className="text-muted-foreground">{formatStructureLabel(key)}</span>
                            <span className="font-mono font-semibold tabular-nums">{count}</span>
                          </div>
                        ))}
                        {data.rampartCount > 0 && (
                          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2">
                            <span className="text-muted-foreground">城墙</span>
                            <span className="font-mono font-semibold tabular-nums">{data.rampartCount}</span>
                          </div>
                        )}
                        {data.constructedWallCount > 0 && (
                          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2">
                            <span className="text-muted-foreground">建筑墙壁</span>
                            <span className="font-mono font-semibold tabular-nums">{data.constructedWallCount}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 text-xs font-semibold text-foreground">
                        实验室明细（{data.labs?.length || 0} 座）
                      </div>
                      <Separator className="mb-3" />
                      {!data.labs?.length ? (
                        <div className="py-6 text-center text-muted-foreground">该房间未建造实验室</div>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {data.labs.map((lab, idx) => {
                            const st = lab.mineralType ? getResourceStyle(lab.mineralType) : null;
                            return (
                              <div key={idx} className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-muted-foreground">实验室 #{idx + 1}</span>
                                  {lab.mineralType ? (
                                    <span className={cn('rounded border px-1.5 py-0.5 font-mono text-[11px]', st.bg, st.text, st.border)}>
                                      {lab.mineralType} × {formatNumber(lab.mineralAmount, 'full')}
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground">空置</span>
                                  )}
                                </div>
                                <div className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                  能量 {lab.energy} · 冷却 {lab.cooldown}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="trends" className="mt-0 space-y-6 text-xs">
                    <div>
                      <div className="mb-2 text-xs font-semibold text-foreground">近期能量储备曲线</div>
                      <Separator className="mb-3" />
                      {!chartData.length ? (
                        <div className="grid h-48 place-items-center rounded-lg border border-dashed border-border text-muted-foreground">
                          等待本地快照采样数据
                        </div>
                      ) : (
                        <div className="rounded-lg border border-border bg-card p-3">
                          <ChartContainer config={ENERGY_CHART_CONFIG} className="h-52 w-full">
                            <LineChart data={chartData} margin={{top: 8, right: 8, left: -10, bottom: 0}}>
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                              <YAxis tickFormatter={formatNumber} tickLine={false} axisLine={false} fontSize={11} />
                              <ChartTooltip
                                content={
                                  <ChartTooltipContent
                                    formatter={(val, name) => [formatNumber(val, 'full'), name]}
                                  />
                                }
                              />
                              <ChartLegend content={<ChartLegendContent />} />
                              <Line
                                type="monotone"
                                dataKey="storedEnergy"
                                name="储备能量"
                                stroke="var(--color-storedEnergy)"
                                strokeWidth={2}
                                dot={false}
                                isAnimationActive={false}
                              />
                              <Line
                                type="monotone"
                                dataKey="energyAvailable"
                                name="可用能量"
                                stroke="var(--color-energyAvailable)"
                                strokeWidth={2}
                                dot={false}
                                isAnimationActive={false}
                              />
                            </LineChart>
                          </ChartContainer>
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="mb-2 text-xs font-semibold text-foreground">该房间近期告警记录</div>
                      <Separator className="mb-3" />
                      {!alerts.length ? (
                        <div className="rounded-lg border border-dashed border-border py-6 text-center text-muted-foreground">
                          该房间暂无历史告警事件
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {alerts.map(a => (
                            <div key={a.id} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge variant={a.level === 'critical' ? 'destructive' : a.level === 'warning' ? 'warning' : 'info'}>
                                    {formatLevelLabel(a.level)}
                                  </Badge>
                                  <Badge variant="secondary">{formatCategoryLabel(a.category)}</Badge>
                                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                    {formatDateTime(a.createdAt)}
                                  </span>
                                </div>
                                <p className="text-foreground">{a.message}</p>
                              </div>
                              {!a.ackedAt ? (
                                <Button type="button" variant="outline" size="xs" onClick={() => handleAck(a.id)}>
                                  <Check className="size-3" />
                                  <span>确认</span>
                                </Button>
                              ) : (
                                <Badge variant="outline" className="shrink-0 text-[11px] text-muted-foreground">
                                  已确认
                                </Badge>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </TabsContent>
                </>
              )}
            </div>
          </ScrollArea>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
