import {useEffect, useMemo, useState} from 'react';
import {
  ArrowPathIcon,
  BellAlertIcon,
  ChartBarIcon,
  CircleStackIcon,
  CpuChipIcon,
  ShieldCheckIcon,
  WifiIcon,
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
import {Badge} from './catalyst/badge.jsx';
import {Button} from './catalyst/button.jsx';
import {DescriptionDetails, DescriptionList, DescriptionTerm} from './catalyst/description-list.jsx';
import {Divider} from './catalyst/divider.jsx';
import {Heading, Subheading} from './catalyst/heading.jsx';
import {Progress} from './catalyst/progress.jsx';
import {Select} from './catalyst/select.jsx';
import {Text} from './catalyst/text.jsx';
import {useMetrics, useSystemStatus} from '../hooks/use-hub.js';
import {api} from '../lib/api.js';
import {
  formatBytes,
  formatDateTime,
  formatNumber,
  formatPollReasonLabel,
  formatStorageTableLabel,
  formatTimeShort,
} from '../lib/format.js';
import {cn} from '../lib/utils.js';

const TIME_WINDOWS = [
  {id: '6h', label: '6 小时', hours: 6},
  {id: '24h', label: '24 小时', hours: 24},
  {id: '72h', label: '72 小时', hours: 72},
  {id: '7d', label: '7 天', hours: 168},
];

export function TrendsView({
  shards = [],
  rooms = [],
  selectedShard = 'all',
}) {
  const [windowId, setWindowId] = useState('24h');
  const [trendShard, setTrendShard] = useState(selectedShard || 'all');
  const [selectedRoomKey, setSelectedRoomKey] = useState('');
  const [roomHistoryFallback, setRoomHistoryFallback] = useState([]);

  const hours = TIME_WINDOWS.find(w => w.id === windowId)?.hours || 24;

  const availableRooms = useMemo(() => {
    if (trendShard && trendShard !== 'all') {
      return rooms.filter(r => r.shard === trendShard);
    }
    return rooms;
  }, [rooms, trendShard]);

  const effectiveRoom = useMemo(() => {
    if (!availableRooms.length) return null;
    const found = availableRooms.find(r => `${r.shard}:${r.name}` === selectedRoomKey);
    return found || availableRooms[0];
  }, [availableRooms, selectedRoomKey]);

  const cpuMetrics = useMetrics({
    scope: 'cpu',
    shard: trendShard,
    hours,
    limit: 600,
  });

  const roomMetrics = useMetrics({
    scope: 'room',
    target: effectiveRoom?.name || '',
    shard: effectiveRoom?.shard || trendShard,
    hours,
    limit: 600,
  });

  const {status, loading: sysLoading, error: sysError, refresh: refreshSystem} = useSystemStatus();

  useEffect(() => {
    if (!effectiveRoom) {
      setRoomHistoryFallback([]);
      return;
    }
    api(`/api/rooms/${encodeURIComponent(effectiveRoom.name)}/history?shard=${encodeURIComponent(effectiveRoom.shard)}&limit=288`)
      .then(rows => setRoomHistoryFallback(Array.isArray(rows) ? rows : []))
      .catch(() => setRoomHistoryFallback([]));
  }, [effectiveRoom?.name, effectiveRoom?.shard]);

  const cpuSeries = useMemo(() => {
    const byBucket = new Map();
    for (const pt of cpuMetrics.points) {
      const bucketKey = pt.recordedAt.slice(0, 16);
      if (!byBucket.has(bucketKey)) {
        byBucket.set(bucketKey, {
          time: pt.recordedAt,
          label: hours >= 72 ? formatDateTime(pt.recordedAt).slice(0, 11) : formatTimeShort(pt.recordedAt).slice(0, 5),
          cpuByShard: new Map(),
          bucketByShard: new Map(),
        });
      }
      const row = byBucket.get(bucketKey);
      if (pt.metric === 'cpu_used') row.cpuByShard.set(pt.shard, pt.value);
      if (pt.metric === 'cpu_bucket') row.bucketByShard.set(pt.shard, pt.value);
    }
    return [...byBucket.values()].map(row => {
      const cpuVals = [...row.cpuByShard.values()];
      const bucketVals = [...row.bucketByShard.values()];
      return {
        time: row.time,
        label: row.label,
        cpu_used: cpuVals.length ? Number(cpuVals.reduce((a, b) => a + b, 0).toFixed(2)) : undefined,
        cpu_bucket: bucketVals.length ? Math.min(...bucketVals) : undefined,
      };
    });
  }, [cpuMetrics.points, hours]);

  const roomSeries = useMemo(() => {
    if (roomMetrics.points.length) {
      const byBucket = new Map();
      for (const pt of roomMetrics.points) {
        const key = pt.recordedAt.slice(0, 16);
        if (!byBucket.has(key)) {
          byBucket.set(key, {
            time: pt.recordedAt,
            label: hours >= 72 ? formatDateTime(pt.recordedAt).slice(0, 11) : formatTimeShort(pt.recordedAt).slice(0, 5),
          });
        }
        const row = byBucket.get(key);
        if (pt.metric === 'stored_energy') row.storedEnergy = pt.value;
        if (pt.metric === 'energy_available') row.energyAvailable = pt.value;
      }
      return [...byBucket.values()];
    }
    const cutoff = Date.now() - hours * 3_600_000;
    return roomHistoryFallback
      .filter(row => {
        const ms = new Date(row.collectedAt).getTime();
        return Number.isNaN(ms) || ms >= cutoff;
      })
      .map(row => ({
        time: row.collectedAt,
        label: hours >= 72 ? formatDateTime(row.collectedAt).slice(0, 11) : formatTimeShort(row.collectedAt).slice(0, 5),
        storedEnergy: row.storedEnergy,
        energyAvailable: row.energyAvailable,
      }));
  }, [roomMetrics.points, roomHistoryFallback, hours]);

  const ws = status?.ws;
  const poller = status?.poller;
  const storage = status?.storage;
  const bark = status?.config?.bark;
  const quotaPct = poller?.dailyQuotaLimit
    ? Math.min(100, ((poller.dailyMemoryCalls || 0) / poller.dailyQuotaLimit) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Heading>趋势与系统诊断</Heading>
          <Text className="mt-1">
            SQLite 历史采样趋势与单容器运行诊断（WebSocket 链路、Memory 配额、SSE 与 Bark 通道）
          </Text>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-zinc-950/5 p-0.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10">
            {TIME_WINDOWS.map(win => (
              <button
                key={win.id}
                type="button"
                data-time-window={win.id}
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

          <div className="w-36">
            <Select
              aria-label="趋势分片选择"
              value={trendShard}
              onChange={e => setTrendShard(e.target.value)}
            >
              <option value="all">全部镜面</option>
              {shards.map(s => <option key={s} value={s}>{s}</option>)}
            </Select>
          </div>

          <div className="w-44">
            <Select
              aria-label="趋势房间选择"
              value={effectiveRoom ? `${effectiveRoom.shard}:${effectiveRoom.name}` : ''}
              onChange={e => setSelectedRoomKey(e.target.value)}
              className="font-mono"
            >
              {!availableRooms.length && <option value="">暂无可选房间</option>}
              {availableRooms.map(r => (
                <option key={`${r.shard}:${r.name}`} value={`${r.shard}:${r.name}`}>
                  {r.shard} · {r.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg bg-zinc-950/[0.02] p-5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Subheading className="flex items-center gap-2">
                <CpuChipIcon className="size-4 text-sky-400" />
                <span>CPU 与 Bucket 历史趋势</span>
              </Subheading>
              <Text className="mt-0.5 text-xs">
                最近 {TIME_WINDOWS.find(w => w.id === windowId)?.label}（{trendShard === 'all' ? '全部镜面' : trendShard}）
              </Text>
            </div>
            <Badge color="zinc">{cpuSeries.length} 点</Badge>
          </div>
          <Divider className="my-4" />

          {!cpuSeries.length ? (
            <div className="grid h-56 place-items-center rounded-lg border border-dashed border-zinc-950/15 text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
              当前时间窗内暂无 CPU / Bucket 采样数据
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height={224} minWidth={240}>
                <LineChart data={cpuSeries} margin={{top: 8, right: 8, left: -12, bottom: 0}}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(161,161,170,0.14)" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="#71717a" />
                  <YAxis yAxisId="cpu" tickLine={false} axisLine={false} fontSize={11} stroke="#38bdf8" />
                  <YAxis yAxisId="bucket" orientation="right" tickLine={false} axisLine={false} fontSize={11} stroke="#10b981" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid rgba(255,255,255,0.12)',
                      background: '#18181b',
                      color: '#fafafa',
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{fontSize: 11}} />
                  <Line
                    yAxisId="cpu"
                    type="monotone"
                    dataKey="cpu_used"
                    name="CPU 消耗"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="bucket"
                    type="monotone"
                    dataKey="cpu_bucket"
                    name="最低 Bucket"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-lg bg-zinc-950/[0.02] p-5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Subheading className="flex items-center gap-2">
                <ChartBarIcon className="size-4 text-amber-400" />
                <span>房间储能与可用能量趋势</span>
              </Subheading>
              <Text className="mt-0.5 text-xs">
                {effectiveRoom ? `${effectiveRoom.shard} · ${effectiveRoom.name}` : '未选定房间'}
              </Text>
            </div>
            <Badge color="zinc">{roomSeries.length} 点</Badge>
          </div>
          <Divider className="my-4" />

          {!roomSeries.length ? (
            <div className="grid h-56 place-items-center rounded-lg border border-dashed border-zinc-950/15 text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
              当前时间窗内暂无房间能量采样点
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height={224} minWidth={240}>
                <LineChart data={roomSeries} margin={{top: 8, right: 8, left: -8, bottom: 0}}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(161,161,170,0.14)" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="#71717a" />
                  <YAxis yAxisId="stored" tickFormatter={formatNumber} tickLine={false} axisLine={false} fontSize={11} stroke="#f59e0b" />
                  <YAxis yAxisId="avail" orientation="right" tickFormatter={formatNumber} tickLine={false} axisLine={false} fontSize={11} stroke="#a855f7" />
                  <Tooltip
                    formatter={(value, name) => [formatNumber(value, 'full'), name]}
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid rgba(255,255,255,0.12)',
                      background: '#18181b',
                      color: '#fafafa',
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{fontSize: 11}} />
                  <Line
                    yAxisId="stored"
                    type="monotone"
                    dataKey="storedEnergy"
                    name="库存能量"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="avail"
                    type="monotone"
                    dataKey="energyAvailable"
                    name="可用能量"
                    stroke="#a855f7"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* System Diagnostics */}
      <div className="flex items-center justify-between pt-2">
        <Subheading>系统运行诊断</Subheading>
        <Button type="button" outline onClick={refreshSystem} disabled={sysLoading}>
          <ArrowPathIcon data-slot="icon" className={cn(sysLoading && 'animate-spin')} />
          <span>刷新诊断</span>
        </Button>
      </div>

      {sysError && (
        <div className="rounded-lg bg-rose-500/10 p-3 text-xs text-rose-600 ring-1 ring-rose-500/25 dark:text-rose-300">
          获取系统状态失败：{sysError}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* WS & SSE Card */}
        <div className="rounded-lg bg-zinc-950/[0.02] p-5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Subheading className="flex items-center gap-2">
                <WifiIcon className="size-4 text-emerald-500" />
                <span>WebSocket 与 SSE 流状态</span>
              </Subheading>
              <Text className="mt-0.5 text-xs">上游实时事件订阅与浏览器推送连接数</Text>
            </div>
            <Badge color={ws?.authenticated ? 'emerald' : ws?.enabled === false ? 'zinc' : 'amber'}>
              {ws?.enabled === false ? 'WS 已禁用' : ws?.authenticated ? '已认证在线' : '重连 / 降级中'}
            </Badge>
          </div>
          <Divider className="my-3" />
          <DescriptionList>
            <DescriptionTerm>WS 传输状态</DescriptionTerm>
            <DescriptionDetails>{ws?.connected ? '已建立连接' : '未连接'}</DescriptionDetails>
            <DescriptionTerm>累计重连次数</DescriptionTerm>
            <DescriptionDetails className="font-mono tabular-nums">{ws?.reconnectAttempts ?? 0}</DescriptionDetails>
            <DescriptionTerm>活跃 SSE 客户端数</DescriptionTerm>
            <DescriptionDetails className="font-mono text-sky-600 tabular-nums dark:text-sky-400">{status?.sseClients ?? 0}</DescriptionDetails>
            <DescriptionTerm>最近连接时间</DescriptionTerm>
            <DescriptionDetails className="font-mono tabular-nums">{formatDateTime(ws?.lastConnectedAt)}</DescriptionDetails>
            <DescriptionTerm>最近有效帧时间</DescriptionTerm>
            <DescriptionDetails className="font-mono tabular-nums">{formatDateTime(ws?.lastMessageAt)}</DescriptionDetails>
          </DescriptionList>
          {ws?.lastError && (
            <div className="mt-3 rounded-lg bg-rose-500/10 p-2 text-xs text-rose-600 dark:text-rose-300">{ws.lastError}</div>
          )}
        </div>

        {/* Outbox Poller & Memory Quota */}
        <div className="rounded-lg bg-zinc-950/[0.02] p-5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Subheading className="flex items-center gap-2">
                <ShieldCheckIcon className="size-4 text-sky-500" />
                <span>Memory 对账配额保护</span>
              </Subheading>
              <Text className="mt-0.5 text-xs">只读发件箱兜底巡检（每日官方额度 1,440 次）</Text>
            </div>
            <Badge color={poller?.wsDegraded ? 'amber' : 'emerald'}>
              {poller?.wsDegraded ? 'WS 断线高频巡检' : '低频补漏巡检'}
            </Badge>
          </div>
          <Divider className="my-3" />
          <div className="mb-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-zinc-500 dark:text-zinc-400">今日 Memory API 配额使用</span>
              <span className="font-mono font-semibold text-zinc-950 tabular-nums dark:text-white">
                {poller?.dailyMemoryCalls ?? 0} / {poller?.dailyQuotaLimit ?? 1440} ({quotaPct.toFixed(1)}%)
              </span>
            </div>
            <Progress
              value={quotaPct}
              className="h-2"
              barClassName={quotaPct > 80 ? 'bg-rose-500' : quotaPct > 50 ? 'bg-amber-400' : 'bg-emerald-400'}
            />
          </div>
          <DescriptionList>
            <DescriptionTerm>累计巡检调用</DescriptionTerm>
            <DescriptionDetails className="font-mono tabular-nums">{poller?.totalMemoryCalls ?? 0} 次</DescriptionDetails>
            <DescriptionTerm>最近巡检时间</DescriptionTerm>
            <DescriptionDetails className="font-mono tabular-nums">{formatDateTime(poller?.lastPollAt)}</DescriptionDetails>
            <DescriptionTerm>最近触发原因</DescriptionTerm>
            <DescriptionDetails>{formatPollReasonLabel(poller?.lastReason)}</DescriptionDetails>
          </DescriptionList>
          {poller?.lastError && (
            <div className="mt-3 rounded-lg bg-rose-500/10 p-2 text-xs text-rose-600 dark:text-rose-300">{poller.lastError}</div>
          )}
        </div>

        {/* SQLite Storage */}
        <div className="rounded-lg bg-zinc-950/[0.02] p-5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Subheading className="flex items-center gap-2">
                <CircleStackIcon className="size-4 text-violet-400" />
                <span>SQLite 存储引擎状态</span>
              </Subheading>
              <Text className="mt-0.5 text-xs">WAL 模式本地单库存储 · 自动降采样归档</Text>
            </div>
            <Badge color="sky">{formatBytes(storage?.dbSizeBytes)}</Badge>
          </div>
          <Divider className="my-3" />
          <div className="grid grid-cols-2 gap-2 text-xs">
            {Object.entries(storage?.counts || {}).map(([table, count]) => (
              <div
                key={table}
                className="flex items-center justify-between rounded-lg bg-zinc-950/[0.02] px-3 py-2 ring-1 ring-inset ring-zinc-950/5 dark:bg-white/[0.02] dark:ring-white/10"
              >
                <span className="text-zinc-500 dark:text-zinc-400">{formatStorageTableLabel(table)}</span>
                <span className="font-mono font-semibold text-zinc-950 tabular-nums dark:text-white">{count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Bark Channel Status (Strictly Masked) */}
        <div className="rounded-lg bg-zinc-950/[0.02] p-5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.025] dark:ring-white/10">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Subheading className="flex items-center gap-2">
                <BellAlertIcon className="size-4 text-amber-400" />
                <span>Bark 通知通道状态</span>
              </Subheading>
              <Text className="mt-0.5 text-xs">密钥严格保留在服务端，界面仅显示脱敏标识</Text>
            </div>
            <Badge color={bark?.configured ? 'emerald' : 'zinc'}>
              {bark?.configured ? '已配置就绪' : '未配置'}
            </Badge>
          </div>
          <Divider className="my-3" />
          <DescriptionList>
            <DescriptionTerm>脱敏目标标识</DescriptionTerm>
            <DescriptionDetails className="font-mono">{bark?.targetLabel || 'unconfigured'}</DescriptionDetails>
            <DescriptionTerm>P0 紧急通知级别</DescriptionTerm>
            <DescriptionDetails className="font-mono">{bark?.criticalLevel || 'timeSensitive'}</DescriptionDetails>
            <DescriptionTerm>演练模式</DescriptionTerm>
            <DescriptionDetails>{bark?.dryRun ? '已开启（仅入库不发外部）' : '未开启'}</DescriptionDetails>
            <DescriptionTerm>后台采样状态</DescriptionTerm>
            <DescriptionDetails className={status?.sampler?.lastError ? 'text-rose-500 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
              {status?.sampler?.lastError || '运行正常'}
            </DescriptionDetails>
          </DescriptionList>
        </div>
      </div>
    </div>
  );
}
