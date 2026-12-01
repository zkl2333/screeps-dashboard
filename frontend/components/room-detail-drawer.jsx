import * as Headless from '@headlessui/react';
import {
  ArrowsPointingInIcon,
  ArrowsPointingOutIcon,
  CheckIcon,
  ShieldCheckIcon,
  XMarkIcon,
} from '@heroicons/react/16/solid';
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
import {useState, useEffect} from 'react';
import {Badge} from './catalyst/badge.jsx';
import {Button} from './catalyst/button.jsx';
import {DescriptionDetails, DescriptionList, DescriptionTerm} from './catalyst/description-list.jsx';
import {Divider} from './catalyst/divider.jsx';
import {Subheading} from './catalyst/heading.jsx';
import {Progress} from './catalyst/progress.jsx';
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
    <Headless.Dialog
      open={open}
      onClose={onClose}
      aria-label={`房间详情 ${selection?.name || ''}`}
      className="fixed inset-0 z-50"
    >
      <Headless.DialogBackdrop
        transition
        className="fixed inset-0 bg-zinc-950/60 backdrop-blur-xs transition duration-200 ease-out data-closed:opacity-0"
      />

      <div className="fixed inset-0 overflow-hidden">
        <div className="absolute inset-0 overflow-hidden">
          <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pl-6 sm:pl-10">
            <Headless.DialogPanel
              transition
              className={cn(
                'pointer-events-auto flex h-full flex-col bg-white shadow-2xl ring-1 ring-zinc-950/10 transition duration-200 ease-out data-closed:translate-x-full dark:bg-zinc-900 dark:ring-white/10',
                expanded ? 'w-screen' : 'w-[min(840px,96vw)]',
              )}
            >
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-950/5 px-5 py-4 dark:border-white/10">
                <div className="flex flex-wrap items-center gap-3">
                  <RoomTacticalMap room={data || {name: selection?.name, rcl: 0}} size={40} />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Headless.DialogTitle className="font-mono text-base/6 font-semibold text-zinc-950 dark:text-white">
                        {selection?.name}
                      </Headless.DialogTitle>
                      <Badge color="sky">{data?.shard || selection?.shard || '默认镜面'}</Badge>
                      {data && <Badge color="zinc">RCL {data.rcl}</Badge>}
                      {data?.mineral?.type && <Badge color="zinc">矿物 {data.mineral.type}</Badge>}
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      {data?.owned ? '己方控制房间' : data ? '中立 / 他人房间' : '正在读取房间实时快照…'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {state?.hasNuke && (
                    <Badge color="rose">核弹 {data.incomingNukes.count}</Badge>
                  )}
                  {state?.hasHostiles && (
                    <Badge color="rose">敌军 {data.hostileCreeps}</Badge>
                  )}
                  <Button
                    type="button"
                    outline
                    onClick={() => setExpanded(v => !v)}
                    title={expanded ? '还原宽度' : '展开全屏'}
                  >
                    {expanded ? <ArrowsPointingInIcon data-slot="icon" /> : <ArrowsPointingOutIcon data-slot="icon" />}
                  </Button>
                  <Button type="button" outline onClick={onClose} aria-label="关闭抽屉">
                    <XMarkIcon data-slot="icon" />
                    <span>关闭</span>
                  </Button>
                </div>
              </div>

              {/* Drawer Tab Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-950/5 bg-zinc-50 px-5 py-2.5 dark:border-white/10 dark:bg-zinc-950/40">
                <div
                  className="inline-flex rounded-lg bg-zinc-950/5 p-0.5 ring-1 ring-inset ring-zinc-950/5 dark:bg-white/5 dark:ring-white/10"
                  role="tablist"
                >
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
                          ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                          : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {data?.safeMode > 0 && (
                  <Badge color="violet">
                    <ShieldCheckIcon className="size-3.5" />
                    安全模式剩余 {formatTicks(data.safeMode)}
                  </Badge>
                )}
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-5">
                {loading && !data && (
                  <div className="grid h-64 place-items-center text-xs text-zinc-500 dark:text-zinc-400">
                    正在读取房间实时对象与历史…
                  </div>
                )}
                {error && (
                  <div className="rounded-lg bg-rose-500/10 p-4 text-xs text-rose-600 ring-1 ring-rose-500/25 dark:text-rose-300">
                    读取失败：{error}
                  </div>
                )}

                {data && (
                  <>
                    {/* Tab 1: Overview */}
                    {activeTab === 'overview' && (
                      <div className="space-y-6">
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
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="rounded-lg bg-zinc-950/[0.02] p-3.5 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">控制器</div>
                            <div className="mt-1 font-mono text-base font-semibold text-zinc-950 tabular-nums dark:text-white">
                              RCL {data.rcl} · {data.rcl >= 8 ? '满级' : formatPercent(data.progressPercent)}
                            </div>
                            <Progress
                              value={data.rcl >= 8 ? 100 : data.progressPercent}
                              className="mt-2.5"
                              barClassName="bg-sky-400"
                            />
                            <div className="mt-2 text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                              降级倒计时：{data.ticksToDowngrade != null ? formatTicks(data.ticksToDowngrade) : '—'}
                            </div>
                          </div>

                          <div className="rounded-lg bg-zinc-950/[0.02] p-3.5 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">可用能量</div>
                            <div className="mt-1 font-mono text-base font-semibold text-zinc-950 tabular-nums dark:text-white">
                              {data.energyAvailable} / {data.energyCapacity}
                            </div>
                            <Progress value={energyRatio(data)} className="mt-2.5" barClassName="bg-amber-400" />
                            <div className="mt-2 text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                              可用占比 {Math.round(energyRatio(data))}%
                            </div>
                          </div>

                          <div className="rounded-lg bg-zinc-950/[0.02] p-3.5 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">仓库与终端能量</div>
                            <div className="mt-1 font-mono text-base font-semibold text-amber-600 tabular-nums dark:text-amber-300">
                              {formatNumber(data.storedEnergy, 'full')}
                            </div>
                            <div className="mt-2.5 space-y-0.5 font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                              <div>仓库：{formatNumber(data.storageEnergy || 0, 'full')}</div>
                              <div>终端：{formatNumber(data.terminalEnergy || 0, 'full')}</div>
                            </div>
                          </div>

                          <div className="rounded-lg bg-zinc-950/[0.02] p-3.5 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">单位与安全模式</div>
                            <div className="mt-1 font-mono text-base font-semibold text-zinc-950 tabular-nums dark:text-white">
                              {data.creeps} 己方 / {data.hostileCreeps} 敌对
                            </div>
                            <div className="mt-2.5 space-y-0.5 text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                              <div>安全模式库存：{data.safeModeAvailable ?? 0} 次</div>
                              <div>建造工地：{data.constructionSites} 处</div>
                            </div>
                          </div>
                        </div>

                        {/* Defense & Spawns via Catalyst DescriptionList */}
                        <div className="grid gap-6 md:grid-cols-2">
                          <div>
                            <Subheading>防线与防御设施</Subheading>
                            <Divider className="mt-2" />
                            <DescriptionList>
                              <DescriptionTerm>塔状态</DescriptionTerm>
                              <DescriptionDetails className="font-mono tabular-nums">
                                {data.towerCount} 座 · 最低 {data.towerMinEnergy ?? '—'}（总 {formatNumber(data.towerTotalEnergy || 0)}）
                              </DescriptionDetails>
                              <DescriptionTerm>城墙最低血量</DescriptionTerm>
                              <DescriptionDetails className="font-mono tabular-nums">
                                {formatHits(data.minRampartHits)}（共 {data.rampartCount} 段）
                              </DescriptionDetails>
                              <DescriptionTerm>建筑墙壁最低血量</DescriptionTerm>
                              <DescriptionDetails className="font-mono tabular-nums">
                                {formatHits(data.minWallHits)}（共 {data.constructedWallCount} 段）
                              </DescriptionDetails>
                              <DescriptionTerm>核弹与工厂</DescriptionTerm>
                              <DescriptionDetails className="font-mono tabular-nums">
                                {data.nuker ? `核弹井 ${formatNumber(data.nuker.ghodium)}G` : '无核弹发射井'} ·{' '}
                                {data.factory ? `工厂 Lv.${data.factory.level}` : '无工厂'}
                              </DescriptionDetails>
                            </DescriptionList>
                          </div>

                          <div>
                            <Subheading>母巢孵化与敌情预警</Subheading>
                            <Divider className="mt-2" />
                            <DescriptionList>
                              <DescriptionTerm>母巢状态</DescriptionTerm>
                              <DescriptionDetails>
                                {data.spawns?.length ? (
                                  <div className="flex flex-wrap gap-1.5">
                                    {data.spawns.map(sp => (
                                      <Badge key={sp.name} color={sp.spawning ? 'sky' : 'emerald'}>
                                        {sp.spawning ? `${sp.name}: ${sp.spawning} (${sp.remainingTicks}t)` : `${sp.name}: 空闲`}
                                      </Badge>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-zinc-500 dark:text-zinc-400">暂无己方母巢</span>
                                )}
                              </DescriptionDetails>
                              <DescriptionTerm>敌方兵力部件</DescriptionTerm>
                              <DescriptionDetails className="font-mono tabular-nums">
                                {data.hostilePower?.count > 0
                                  ? `${data.hostilePower.count} 敌（攻${data.hostilePower.attack} / 远${data.hostilePower.ranged} / 治${data.hostilePower.heal} / 工${data.hostilePower.work}）`
                                  : '无敌方单位'}
                              </DescriptionDetails>
                              <DescriptionTerm>在途核弹</DescriptionTerm>
                              <DescriptionDetails className={cn('font-mono tabular-nums', data.incomingNukes?.count > 0 && 'font-semibold text-rose-500 dark:text-rose-400')}>
                                {data.incomingNukes?.count > 0
                                  ? `${data.incomingNukes.count} 枚 · 最快 ${formatTicks(data.incomingNukes.minLandingTicks)}`
                                  : '天空晴朗（0 枚）'}
                              </DescriptionDetails>
                            </DescriptionList>
                          </div>
                        </div>

                        {/* Official 8m Stats */}
                        <div>
                          <Subheading>官方 8 分钟统计</Subheading>
                          <Divider className="mt-2 mb-3" />
                          {Object.keys(data.officialStats || {}).length ? (
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                              {Object.entries(data.officialStats).map(([key, val]) => (
                                <div key={key} className="rounded-lg bg-zinc-950/[0.02] px-3 py-2.5 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
                                  <div className="text-xs text-zinc-500 dark:text-zinc-400">{formatOfficialStatLabel(key)}</div>
                                  <div className="mt-1 font-mono text-sm font-semibold text-zinc-950 tabular-nums dark:text-white">
                                    {formatNumber(val, 'full')}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">暂无官方统计数据</div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Tab 2: Resources & Structures */}
                    {activeTab === 'resources' && (
                      <div className="space-y-6 text-xs">
                        <div>
                          <Subheading>仓库与终端完整资源清单</Subheading>
                          <Divider className="mt-2 mb-3" />
                          {Object.keys(data.resources || {}).length ? (
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                              {Object.entries(data.resources)
                                .sort((a, b) => b[1] - a[1])
                                .map(([sym, amt]) => {
                                  const st = getResourceStyle(sym);
                                  const grp = classifyResource(sym);
                                  return (
                                    <div key={sym} className="rounded-lg bg-zinc-950/[0.02] p-3 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className={cn('rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold', st.bg, st.text, st.border)}>
                                          {sym}
                                        </span>
                                        <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                          {RESOURCE_GROUP_LABELS[grp] || '资源'}
                                        </span>
                                      </div>
                                      <div className="mt-2 font-mono text-sm font-semibold text-zinc-950 tabular-nums dark:text-white">
                                        {formatNumber(amt, 'full')}
                                      </div>
                                    </div>
                                  );
                                })}
                            </div>
                          ) : (
                            <div className="py-6 text-center text-zinc-500 dark:text-zinc-400">该房间暂无仓库或终端资源</div>
                          )}
                        </div>

                        <div>
                          <Subheading>建筑结构明细</Subheading>
                          <Divider className="mt-2 mb-3" />
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                            {Object.entries(data.structures || {}).map(([key, count]) => (
                              <div key={key} className="flex items-center justify-between rounded-lg bg-zinc-950/[0.02] px-3 py-2 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
                                <span className="text-zinc-500 dark:text-zinc-400">{formatStructureLabel(key)}</span>
                                <span className="font-mono font-semibold text-zinc-950 tabular-nums dark:text-white">{count}</span>
                              </div>
                            ))}
                            {data.rampartCount > 0 && (
                              <div className="flex items-center justify-between rounded-lg bg-zinc-950/[0.02] px-3 py-2 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
                                <span className="text-zinc-500 dark:text-zinc-400">城墙</span>
                                <span className="font-mono font-semibold text-zinc-950 tabular-nums dark:text-white">{data.rampartCount}</span>
                              </div>
                            )}
                            {data.constructedWallCount > 0 && (
                              <div className="flex items-center justify-between rounded-lg bg-zinc-950/[0.02] px-3 py-2 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
                                <span className="text-zinc-500 dark:text-zinc-400">建筑墙壁</span>
                                <span className="font-mono font-semibold text-zinc-950 tabular-nums dark:text-white">{data.constructedWallCount}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div>
                          <Subheading>实验室明细（{data.labs?.length || 0} 座）</Subheading>
                          <Divider className="mt-2 mb-3" />
                          {!data.labs?.length ? (
                            <div className="py-6 text-center text-zinc-500 dark:text-zinc-400">该房间未建造实验室</div>
                          ) : (
                            <div className="grid gap-2 sm:grid-cols-2">
                              {data.labs.map((lab, idx) => {
                                const st = lab.mineralType ? getResourceStyle(lab.mineralType) : null;
                                return (
                                  <div key={idx} className="flex items-center justify-between rounded-lg bg-zinc-950/[0.02] px-3 py-2.5 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono text-zinc-500 dark:text-zinc-400">实验室 #{idx + 1}</span>
                                      {lab.mineralType ? (
                                        <span className={cn('rounded border px-1.5 py-0.5 font-mono text-[11px]', st.bg, st.text, st.border)}>
                                          {lab.mineralType} × {formatNumber(lab.mineralAmount, 'full')}
                                        </span>
                                      ) : (
                                        <span className="text-zinc-500 dark:text-zinc-400">空置</span>
                                      )}
                                    </div>
                                    <div className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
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
                      <div className="space-y-6 text-xs">
                        <div>
                          <Subheading>近期能量储备曲线</Subheading>
                          <Divider className="mt-2 mb-3" />
                          {!chartData.length ? (
                            <div className="grid h-48 place-items-center rounded-lg border border-dashed border-zinc-950/10 text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                              等待本地快照采样数据
                            </div>
                          ) : (
                            <div className="h-52 w-full rounded-lg bg-zinc-950/[0.02] p-3 ring-1 ring-zinc-950/5 dark:bg-white/[0.02] dark:ring-white/10">
                              <ResponsiveContainer width="100%" height={192} minWidth={240}>
                                <LineChart data={chartData} margin={{top: 8, right: 8, left: -10, bottom: 0}}>
                                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(161,161,170,0.14)" />
                                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="#71717a" />
                                  <YAxis tickFormatter={formatNumber} tickLine={false} axisLine={false} fontSize={11} stroke="#f59e0b" />
                                  <Tooltip
                                    formatter={(val, name) => [formatNumber(val, 'full'), name]}
                                    contentStyle={{
                                      borderRadius: 8,
                                      border: '1px solid rgba(255,255,255,0.12)',
                                      background: '#18181b',
                                      color: '#fafafa',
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

                        <div>
                          <Subheading>该房间近期告警记录</Subheading>
                          <Divider className="mt-2 mb-3" />
                          {!alerts.length ? (
                            <div className="rounded-lg border border-dashed border-zinc-950/10 py-6 text-center text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                              该房间暂无历史告警事件
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {alerts.map(a => (
                                <div key={a.id} className="flex items-start justify-between gap-3 rounded-lg bg-zinc-950/[0.02] p-3 ring-1 ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10">
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <Badge color={a.level === 'critical' ? 'rose' : a.level === 'warning' ? 'amber' : 'sky'}>
                                        {formatLevelLabel(a.level)}
                                      </Badge>
                                      <Badge color="zinc">{formatCategoryLabel(a.category)}</Badge>
                                      <span className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                                        {formatDateTime(a.createdAt)}
                                      </span>
                                    </div>
                                    <p className="text-zinc-950 dark:text-zinc-200">{a.message}</p>
                                  </div>
                                  {!a.ackedAt ? (
                                    <Button type="button" outline onClick={() => handleAck(a.id)}>
                                      <CheckIcon data-slot="icon" />
                                      <span>确认</span>
                                    </Button>
                                  ) : (
                                    <span className="shrink-0 text-[11px] text-zinc-500 dark:text-zinc-400">已确认</span>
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
            </Headless.DialogPanel>
          </div>
        </div>
      </div>
    </Headless.Dialog>
  );
}
