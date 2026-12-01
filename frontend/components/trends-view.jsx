import {useEffect, useMemo, useState} from 'react';
import {Activity, BellRing, Cpu, Database, Radio, RefreshCw, ShieldCheck, Wifi} from 'lucide-react';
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
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from './ui/card.jsx';
import {Progress} from './ui/progress.jsx';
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
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">趋势与系统诊断</h2>
          <p className="text-xs text-muted-foreground">
            SQLite 历史采样趋势与单容器运行诊断（WebSocket 链路、Memory 配额、SSE 与 Bark 通道）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-popover p-0.5">
            {TIME_WINDOWS.map(win => (
              <button
                key={win.id}
                type="button"
                data-time-window={win.id}
                onClick={() => setWindowId(win.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  windowId === win.id ? 'bg-sky-500/15 text-sky-400' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {win.label}
              </button>
            ))}
          </div>

          <select
            aria-label="趋势分片选择"
            value={trendShard}
            onChange={e => setTrendShard(e.target.value)}
            className="h-8 rounded-md border bg-background px-2 text-xs"
          >
            <option value="all">全部镜面</option>
            {shards.map(s => <option key={s} value={s}>{s}</option>)}
          </select>

          <select
            aria-label="趋势房间选择"
            value={effectiveRoom ? `${effectiveRoom.shard}:${effectiveRoom.name}` : ''}
            onChange={e => setSelectedRoomKey(e.target.value)}
            className="h-8 rounded-md border bg-background px-2 font-mono text-xs"
          >
            {!availableRooms.length && <option value="">暂无可选房间</option>}
            {availableRooms.map(r => (
              <option key={`${r.shard}:${r.name}`} value={`${r.shard}:${r.name}`}>
                {r.shard} · {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Cpu className="size-4 text-sky-400" />
                CPU 与 Bucket 历史趋势
              </CardTitle>
              <CardDescription>最近 {TIME_WINDOWS.find(w => w.id === windowId)?.label}（{trendShard === 'all' ? '全部镜面' : trendShard}）</CardDescription>
            </div>
            <Badge variant="secondary">{cpuSeries.length} 点</Badge>
          </CardHeader>
          <CardContent>
            {!cpuSeries.length ? (
              <div className="grid h-56 place-items-center rounded-lg border border-dashed text-xs text-muted-foreground">
                当前时间窗内暂无 CPU / Bucket 采样数据
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height={224} minWidth={240}>
                  <LineChart data={cpuSeries} margin={{top: 8, right: 8, left: -12, bottom: 0}}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="#64748b" />
                    <YAxis yAxisId="cpu" tickLine={false} axisLine={false} fontSize={11} stroke="#38bdf8" />
                    <YAxis yAxisId="bucket" orientation="right" tickLine={false} axisLine={false} fontSize={11} stroke="#10b981" />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 8,
                        border: '1px solid rgba(255,255,255,0.12)',
                        background: '#0f141e',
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="size-4 text-amber-400" />
                房间储能与可用能量趋势
              </CardTitle>
              <CardDescription>
                {effectiveRoom ? `${effectiveRoom.shard} · ${effectiveRoom.name}` : '未选定房间'}
              </CardDescription>
            </div>
            <Badge variant="secondary">{roomSeries.length} 点</Badge>
          </CardHeader>
          <CardContent>
            {!roomSeries.length ? (
              <div className="grid h-56 place-items-center rounded-lg border border-dashed text-xs text-muted-foreground">
                当前时间窗内暂无房间能量采样点
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height={224} minWidth={240}>
                  <LineChart data={roomSeries} margin={{top: 8, right: 8, left: -8, bottom: 0}}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="#64748b" />
                    <YAxis yAxisId="stored" tickFormatter={formatNumber} tickLine={false} axisLine={false} fontSize={11} stroke="#f59e0b" />
                    <YAxis yAxisId="avail" orientation="right" tickFormatter={formatNumber} tickLine={false} axisLine={false} fontSize={11} stroke="#a855f7" />
                    <Tooltip
                      formatter={(value, name) => [formatNumber(value, 'full'), name]}
                      contentStyle={{
                        borderRadius: 8,
                        border: '1px solid rgba(255,255,255,0.12)',
                        background: '#0f141e',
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
          </CardContent>
        </Card>
      </div>

      {/* System Diagnostics */}
      <div className="flex items-center justify-between pt-2">
        <h3 className="text-sm font-bold">系统运行诊断</h3>
        <Button type="button" size="sm" variant="outline" onClick={refreshSystem} disabled={sysLoading}>
          <RefreshCw className={cn('size-3.5', sysLoading && 'animate-spin')} />
          刷新诊断
        </Button>
      </div>

      {sysError && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 p-3 text-xs text-rose-300">
          获取系统状态失败：{sysError}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* WS & SSE Card */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Wifi className="size-4 text-emerald-400" />
                WebSocket 与 SSE 流状态
              </CardTitle>
              <CardDescription>上游实时事件订阅与浏览器推送连接数</CardDescription>
            </div>
            <Badge variant={ws?.authenticated ? 'success' : ws?.enabled === false ? 'secondary' : 'warning'}>
              {ws?.enabled === false ? 'WS 已禁用' : ws?.authenticated ? '已认证在线' : '重连 / 降级中'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">WS 传输状态</span>
              <span>{ws?.connected ? '已建立连接' : '未连接'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">累计重连次数</span>
              <span className="font-mono">{ws?.reconnectAttempts ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">活跃 SSE 客户端数</span>
              <span className="font-mono text-sky-400">{status?.sseClients ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">最近连接时间</span>
              <span className="font-mono">{formatDateTime(ws?.lastConnectedAt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">最近有效帧时间</span>
              <span className="font-mono">{formatDateTime(ws?.lastMessageAt)}</span>
            </div>
            {ws?.lastError && (
              <div className="rounded-lg bg-rose-500/12 p-2 text-rose-300">{ws.lastError}</div>
            )}
          </CardContent>
        </Card>

        {/* Outbox Poller & Memory Quota */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-sky-400" />
                Memory 对账配额保护
              </CardTitle>
              <CardDescription>只读发件箱兜底巡检（每日官方额度 1,440 次）</CardDescription>
            </div>
            <Badge variant={poller?.wsDegraded ? 'warning' : 'success'}>
              {poller?.wsDegraded ? 'WS 断线高频巡检' : '低频补漏巡检'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">今日 Memory API 配额使用</span>
                <span className="font-mono font-semibold">
                  {poller?.dailyMemoryCalls ?? 0} / {poller?.dailyQuotaLimit ?? 1440} ({quotaPct.toFixed(1)}%)
                </span>
              </div>
              <Progress
                value={quotaPct}
                className="h-2"
                barClassName={quotaPct > 80 ? 'bg-rose-500' : quotaPct > 50 ? 'bg-amber-400' : 'bg-emerald-400'}
              />
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">累计巡检调用</span>
              <span className="font-mono">{poller?.totalMemoryCalls ?? 0} 次</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">最近巡检时间</span>
              <span className="font-mono">{formatDateTime(poller?.lastPollAt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">最近触发原因</span>
              <span>{formatPollReasonLabel(poller?.lastReason)}</span>
            </div>
            {poller?.lastError && (
              <div className="rounded-lg bg-rose-500/12 p-2 text-rose-300">{poller.lastError}</div>
            )}
          </CardContent>
        </Card>

        {/* SQLite Storage */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Database className="size-4 text-violet-400" />
                SQLite 存储引擎状态
              </CardTitle>
              <CardDescription>WAL 模式本地单库存储 · 自动降采样归档</CardDescription>
            </div>
            <Badge variant="info">{formatBytes(storage?.dbSizeBytes)}</Badge>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {Object.entries(storage?.counts || {}).map(([table, count]) => (
                <div key={table} className="flex items-center justify-between rounded-lg border bg-secondary/40 px-2.5 py-1.5">
                  <span className="text-muted-foreground">{formatStorageTableLabel(table)}</span>
                  <span className="font-mono font-semibold text-foreground">{count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Bark Channel Status (Strictly Masked) */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BellRing className="size-4 text-amber-400" />
                Bark 通知通道状态
              </CardTitle>
              <CardDescription>密钥严格保留在服务端，界面仅显示脱敏标识</CardDescription>
            </div>
            <Badge variant={bark?.configured ? 'success' : 'secondary'}>
              {bark?.configured ? '已配置就绪' : '未配置'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">脱敏目标标识</span>
              <span className="font-mono">{bark?.targetLabel || 'unconfigured'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">P0 紧急通知级别</span>
              <span className="font-mono">{bark?.criticalLevel || 'timeSensitive'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">演练模式（仅入库不发外部）</span>
              <span>{bark?.dryRun ? '已开启' : '未开启'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">后台采样状态</span>
              <span className={status?.sampler?.lastError ? 'text-rose-400' : 'text-emerald-400'}>
                {status?.sampler?.lastError || '运行正常'}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
