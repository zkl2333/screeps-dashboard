import {useEffect, useState} from 'react';
import {Check, Maximize2, Minimize2, Radiation, Shield, Swords, X} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {Badge} from './ui/badge.jsx';
import {Button} from './ui/button.jsx';
import {Progress} from './ui/progress.jsx';
import {RoomTacticalMap} from './room-tactical-map.jsx';
import {useRoomDetail} from '../hooks/use-dashboard.js';
import {api} from '../lib/api.js';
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
} from '../lib/format.js';
import {evaluateRoomAlertState} from '../lib/selectors.js';
import {cn} from '../lib/utils.js';

const DRAWER_TABS = [
  {id: 'overview', label: '实时概况'},
  {id: 'resources', label: '资源与建筑'},
  {id: 'trends', label: '趋势与告警'},
];

export function RoomDetailDrawer({selection, onClose, onAckAlert, onOpenPlanSim}) {
  const open = Boolean(selection);
  const [activeTab, setActiveTab] = useState('overview');
  const [expanded, setExpanded] = useState(false);

  const {data, history, alerts, loading, error, refresh} = useRoomDetail(
    selection?.name,
    selection?.shard,
    open,
  );

  useEffect(() => {
    if (!open) return undefined;
    setActiveTab('overview');
    const onKeyDown = e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, selection?.name, selection?.shard, onClose]);

  if (!open) return null;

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
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-xs"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`房间详情 ${selection?.name}`}
        className={cn(
          'animate-drawer-in flex h-full flex-col border-l border-border-strong bg-popover shadow-2xl transition-all',
          expanded ? 'w-full' : 'w-[min(820px,96vw)]',
        )}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <RoomTacticalMap room={data || {name: selection?.name, rcl: 0}} size={38} />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-mono text-base font-bold text-foreground">{selection?.name}</h2>
                <Badge variant="info">{data?.shard || selection?.shard || '默认镜面'}</Badge>
                {data && <Badge variant="secondary">RCL {data.rcl}</Badge>}
                {data?.mineral?.type && <Badge variant="outline">矿物 {data.mineral.type}</Badge>}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {data?.owned ? '己方控制房间' : data ? '中立 / 他人房间' : '正在读取房间实时快照…'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {state?.hasNuke && (
              <Badge variant="destructive">
                <Radiation className="size-3" /> 核弹 {data.incomingNukes.count}
              </Badge>
            )}
            {state?.hasHostiles && (
              <Badge variant="destructive">
                <Swords className="size-3" /> 敌军 {data.hostileCreeps}
              </Badge>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setExpanded(v => !v)}
              title={expanded ? '还原宽度' : '展开全屏'}
            >
              {expanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={onClose} aria-label="关闭抽屉">
              <X className="size-3.5" />
              关闭
            </Button>
          </div>
        </div>

        {/* Drawer Tab Switcher */}
        <div className="flex items-center justify-between border-b bg-background/40 px-4 py-2">
          <div className="inline-flex rounded-lg border border-border bg-background p-0.5" role="tablist">
            {DRAWER_TABS.map(tab => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                data-drawer-tab={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                  activeTab === tab.id
                    ? 'bg-sky-500/15 text-sky-400'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {data?.safeMode > 0 && (
            <Badge variant="violet">
              <Shield className="size-3" /> 安全模式剩余 {formatTicks(data.safeMode)}
            </Badge>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading && !data && (
            <div className="grid h-64 place-items-center text-xs text-muted-foreground">
              正在读取房间实时对象与历史…
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 p-4 text-xs text-rose-300">
              读取失败：{error}
            </div>
          )}

          {data && (
            <>
              {/* Tab 1: Overview */}
              {activeTab === 'overview' && (
                <div className="space-y-4">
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
                    <div className="rounded-xl border bg-card p-3">
                      <div className="text-[11px] text-muted-foreground">控制器</div>
                      <div className="mt-1 font-mono text-base font-bold">
                        RCL {data.rcl} · {data.rcl >= 8 ? '满级' : formatPercent(data.progressPercent)}
                      </div>
                      <Progress
                        value={data.rcl >= 8 ? 100 : data.progressPercent}
                        className="mt-2"
                        barClassName="bg-sky-400"
                      />
                      <div className="mt-1.5 text-[11px] text-muted-foreground">
                        降级倒计时：{data.ticksToDowngrade != null ? formatTicks(data.ticksToDowngrade) : '—'}
                      </div>
                    </div>

                    <div className="rounded-xl border bg-card p-3">
                      <div className="text-[11px] text-muted-foreground">可用能量</div>
                      <div className="mt-1 font-mono text-base font-bold">
                        {data.energyAvailable} / {data.energyCapacity}
                      </div>
                      <Progress value={energyRatio(data)} className="mt-2" barClassName="bg-amber-400" />
                      <div className="mt-1.5 text-[11px] text-muted-foreground">
                        可用占比 {Math.round(energyRatio(data))}%
                      </div>
                    </div>

                    <div className="rounded-xl border bg-card p-3">
                      <div className="text-[11px] text-muted-foreground">仓库与终端能量</div>
                      <div className="mt-1 font-mono text-base font-bold text-amber-300">
                        {formatNumber(data.storedEnergy, 'full')}
                      </div>
                      <div className="mt-2 space-y-0.5 font-mono text-[11px] text-muted-foreground">
                        <div>仓库：{formatNumber(data.storageEnergy || 0, 'full')}</div>
                        <div>终端：{formatNumber(data.terminalEnergy || 0, 'full')}</div>
                      </div>
                    </div>

                    <div className="rounded-xl border bg-card p-3">
                      <div className="text-[11px] text-muted-foreground">单位与安全模式</div>
                      <div className="mt-1 font-mono text-base font-bold">
                        {data.creeps} 己方 / {data.hostileCreeps} 敌对
                      </div>
                      <div className="mt-2 space-y-0.5 text-[11px] text-muted-foreground">
                        <div>安全模式库存：{data.safeModeAvailable ?? 0} 次</div>
                        <div>建造工地：{data.constructionSites} 处</div>
                      </div>
                    </div>
                  </div>

                  {/* Defense & Combat */}
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-xl border bg-card p-3.5 text-xs">
                      <div className="mb-2.5 font-semibold text-foreground">防线与防御设施</div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-lg bg-secondary/50 p-2.5">
                          <div className="text-[11px] text-muted-foreground">塔状态</div>
                          <div className="mt-0.5 font-mono font-semibold">
                            {data.towerCount} 座 · 最低 {data.towerMinEnergy ?? '—'}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            总能量 {formatNumber(data.towerTotalEnergy || 0)}
                          </div>
                        </div>
                        <div className="rounded-lg bg-secondary/50 p-2.5">
                          <div className="text-[11px] text-muted-foreground">城墙最低血量</div>
                          <div className="mt-0.5 font-mono font-semibold">
                            {formatHits(data.minRampartHits)}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            共 {data.rampartCount} 段城墙
                          </div>
                        </div>
                        <div className="rounded-lg bg-secondary/50 p-2.5">
                          <div className="text-[11px] text-muted-foreground">建筑墙壁最低血量</div>
                          <div className="mt-0.5 font-mono font-semibold">
                            {formatHits(data.minWallHits)}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            共 {data.constructedWallCount} 段
                          </div>
                        </div>
                        <div className="rounded-lg bg-secondary/50 p-2.5">
                          <div className="text-[11px] text-muted-foreground">核弹与工厂</div>
                          <div className="mt-0.5 font-mono font-semibold">
                            {data.nuker ? `发射井 ${formatNumber(data.nuker.ghodium)}G` : '无核弹发射井'}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {data.factory ? `工厂 Lv.${data.factory.level}` : '无工厂'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border bg-card p-3.5 text-xs">
                      <div className="mb-2.5 font-semibold text-foreground">母巢孵化与敌情预警</div>
                      <div className="space-y-2">
                        {data.spawns?.length ? (
                          data.spawns.map(sp => (
                            <div key={sp.name} className="flex items-center justify-between rounded-lg bg-secondary/50 px-2.5 py-2">
                              <span className="font-mono font-medium">{sp.name}</span>
                              {sp.spawning ? (
                                <Badge variant="info">
                                  孵化 {sp.spawning} · 剩余 {sp.remainingTicks} tick
                                </Badge>
                              ) : (
                                <Badge variant="success">空闲待命</Badge>
                              )}
                            </div>
                          ))
                        ) : (
                          <div className="rounded-lg bg-secondary/50 px-2.5 py-2 text-muted-foreground">
                            该房间暂无己方母巢
                          </div>
                        )}

                        <div className="rounded-lg bg-secondary/50 px-2.5 py-2">
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">敌方兵力部件</span>
                            <span className="font-mono">
                              {data.hostilePower?.count > 0
                                ? `${data.hostilePower.count} 敌（攻${data.hostilePower.attack} / 远${data.hostilePower.ranged} / 治${data.hostilePower.heal} / 工${data.hostilePower.work}）`
                                : '无敌方单位'}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between">
                            <span className="text-muted-foreground">在途核弹</span>
                            <span className={cn('font-mono', data.incomingNukes?.count > 0 && 'font-bold text-rose-400')}>
                              {data.incomingNukes?.count > 0
                                ? `${data.incomingNukes.count} 枚 · 最快 ${formatTicks(data.incomingNukes.minLandingTicks)}`
                                : '天空晴朗（0 枚）'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Official 8m Stats */}
                  <div className="rounded-xl border bg-card p-3.5 text-xs">
                    <div className="mb-2 font-semibold text-foreground">官方 8 分钟统计</div>
                    {Object.keys(data.officialStats || {}).length ? (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {Object.entries(data.officialStats).map(([key, val]) => (
                          <div key={key} className="rounded-lg bg-secondary/50 px-2.5 py-2">
                            <div className="text-[11px] text-muted-foreground">{formatOfficialStatLabel(key)}</div>
                            <div className="mt-0.5 font-mono font-semibold">{formatNumber(val, 'full')}</div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-muted-foreground">暂无官方统计数据</div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 2: Resources & Structures */}
              {activeTab === 'resources' && (
                <div className="space-y-4 text-xs">
                  <div className="rounded-xl border bg-card p-3.5">
                    <div className="mb-2.5 font-semibold text-foreground">仓库与终端完整资源清单</div>
                    {Object.keys(data.resources || {}).length ? (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                        {Object.entries(data.resources)
                          .sort((a, b) => b[1] - a[1])
                          .map(([sym, amt]) => {
                            const st = getResourceStyle(sym);
                            const grp = classifyResource(sym);
                            return (
                              <div key={sym} className="rounded-lg border bg-secondary/40 p-2.5">
                                <div className="flex items-center justify-between gap-1">
                                  <span className={cn('rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold', st.bg, st.text, st.border)}>
                                    {sym}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground">
                                    {RESOURCE_GROUP_LABELS[grp] || '资源'}
                                  </span>
                                </div>
                                <div className="mt-1.5 font-mono text-sm font-bold">{formatNumber(amt, 'full')}</div>
                              </div>
                            );
                          })}
                      </div>
                    ) : (
                      <div className="py-4 text-center text-muted-foreground">该房间暂无仓库或终端资源</div>
                    )}
                  </div>

                  <div className="rounded-xl border bg-card p-3.5">
                    <div className="mb-2.5 font-semibold text-foreground">建筑结构明细</div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                      {Object.entries(data.structures || {}).map(([key, count]) => (
                        <div key={key} className="flex items-center justify-between rounded-lg border bg-secondary/40 px-2.5 py-2">
                          <span className="text-muted-foreground">{formatStructureLabel(key)}</span>
                          <span className="font-mono font-semibold">{count}</span>
                        </div>
                      ))}
                      {data.rampartCount > 0 && (
                        <div className="flex items-center justify-between rounded-lg border bg-secondary/40 px-2.5 py-2">
                          <span className="text-muted-foreground">城墙</span>
                          <span className="font-mono font-semibold">{data.rampartCount}</span>
                        </div>
                      )}
                      {data.constructedWallCount > 0 && (
                        <div className="flex items-center justify-between rounded-lg border bg-secondary/40 px-2.5 py-2">
                          <span className="text-muted-foreground">建筑墙壁</span>
                          <span className="font-mono font-semibold">{data.constructedWallCount}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border bg-card p-3.5">
                    <div className="mb-2.5 font-semibold text-foreground">实验室明细（{data.labs?.length || 0} 座）</div>
                    {!data.labs?.length ? (
                      <div className="py-4 text-center text-muted-foreground">该房间未建造实验室</div>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {data.labs.map((lab, idx) => {
                          const st = lab.mineralType ? getResourceStyle(lab.mineralType) : null;
                          return (
                            <div key={idx} className="flex items-center justify-between rounded-lg border bg-secondary/40 px-3 py-2">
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
                              <div className="font-mono text-[11px] text-muted-foreground">
                                能量 {lab.energy} · 冷却 {lab.cooldown}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 3: Trends & Alerts */}
              {activeTab === 'trends' && (
                <div className="space-y-4 text-xs">
                  <div className="rounded-xl border bg-card p-3.5">
                    <div className="mb-2.5 font-semibold text-foreground">近期能量储备曲线</div>
                    {!chartData.length ? (
                      <div className="grid h-48 place-items-center rounded-lg border border-dashed text-muted-foreground">
                        等待本地快照采样数据
                      </div>
                    ) : (
                      <div className="h-52 w-full">
                        <ResponsiveContainer width="100%" height={208} minWidth={240}>
                          <LineChart data={chartData} margin={{top: 8, right: 8, left: -10, bottom: 0}}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.12)" />
                            <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="#64748b" />
                            <YAxis tickFormatter={formatNumber} tickLine={false} axisLine={false} fontSize={11} stroke="#f59e0b" />
                            <Tooltip
                              formatter={(val, name) => [formatNumber(val, 'full'), name]}
                              contentStyle={{
                                borderRadius: 8,
                                border: '1px solid rgba(255,255,255,0.12)',
                                background: '#0f141e',
                                fontSize: 12,
                              }}
                            />
                            <Legend wrapperStyle={{fontSize: 11}} />
                            <Line type="monotone" dataKey="storedEnergy" name="储备能量" stroke="#f59e0b" strokeWidth={2} dot={false} isAnimationActive={false} />
                            <Line type="monotone" dataKey="energyAvailable" name="可用能量" stroke="#38bdf8" strokeWidth={2} dot={false} isAnimationActive={false} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border bg-card p-3.5">
                    <div className="mb-2.5 font-semibold text-foreground">该房间近期告警记录</div>
                    {!alerts.length ? (
                      <div className="rounded-lg border border-dashed py-6 text-center text-muted-foreground">
                        该房间暂无历史告警事件
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {alerts.map(a => (
                          <div key={a.id} className="flex items-start justify-between gap-2 rounded-lg border bg-secondary/40 p-2.5">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant={a.level === 'critical' ? 'destructive' : a.level === 'warning' ? 'warning' : 'info'}>
                                  {formatLevelLabel(a.level)}
                                </Badge>
                                <Badge variant="secondary">{formatCategoryLabel(a.category)}</Badge>
                                <span className="font-mono text-[11px] text-muted-foreground">
                                  {formatDateTime(a.createdAt)}
                                </span>
                              </div>
                              <p className="text-foreground">{a.message}</p>
                            </div>
                            {!a.ackedAt ? (
                              <Button type="button" size="sm" variant="outline" onClick={() => handleAck(a.id)}>
                                <Check className="size-3.5" />
                                确认
                              </Button>
                            ) : (
                              <span className="shrink-0 text-[11px] text-muted-foreground">已确认</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
