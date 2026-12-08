import {useEffect, useMemo, useState} from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Cpu,
  Database,
  RefreshCw,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import {CartesianGrid, Line, LineChart, XAxis, YAxis} from 'recharts';
import {Alert, AlertDescription} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent} from '@/components/ui/chart';
import {Progress} from '@/components/ui/progress';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {useMetrics, useSystemStatus} from '@/hooks/use-hub';
import {api} from '@/lib/api';
import {
  formatBytes,
  formatDateTime,
  formatNumber,
  formatPollReasonLabel,
  formatStorageTableLabel,
  formatTimeShort,
} from '@/lib/format';
import {cn} from '@/lib/utils';

const TIME_WINDOWS = [
  {id: '6h', label: '6 小时', hours: 6},
  {id: '24h', label: '24 小时', hours: 24},
  {id: '72h', label: '72 小时', hours: 72},
  {id: '7d', label: '7 天', hours: 168},
];

const CPU_CHART_CONFIG = {
  cpu_used: {label: 'CPU 消耗', color: 'var(--chart-1)'},
  cpu_bucket: {label: '最低 Bucket', color: 'var(--chart-3)'},
};

const ROOM_CHART_CONFIG = {
  storedEnergy: {label: '库存能量', color: 'var(--chart-2)'},
  energyAvailable: {label: '可用能量', color: 'var(--chart-4)'},
};

const EMPTY_ROOM_VALUE = '__empty__';

function InfoRow({label, children, className}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border/60 py-2 text-xs last:border-b-0">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className={cn('text-right text-foreground', className)}>{children}</span>
    </div>
  );
}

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
          <h1 className="text-xl font-semibold tracking-tight text-foreground">趋势与系统诊断</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            SQLite 历史采样趋势与单容器运行诊断（WebSocket 链路、Memory 配额、SSE 与 Bark 通道）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={windowId} onValueChange={setWindowId}>
            <TabsList>
              {TIME_WINDOWS.map(win => (
                <TabsTrigger key={win.id} value={win.id} data-time-window={win.id}>
                  {win.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <Select value={trendShard} onValueChange={setTrendShard}>
            <SelectTrigger className="w-36" aria-label="趋势分片选择">
              <SelectValue placeholder="全部镜面" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部镜面</SelectItem>
              {shards.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>

          <Select
            value={effectiveRoom ? `${effectiveRoom.shard}:${effectiveRoom.name}` : EMPTY_ROOM_VALUE}
            onValueChange={v => setSelectedRoomKey(v === EMPTY_ROOM_VALUE ? '' : v)}
          >
            <SelectTrigger className="w-44 font-mono" aria-label="趋势房间选择">
              <SelectValue placeholder="暂无可选房间" />
            </SelectTrigger>
            <SelectContent>
              {!availableRooms.length && <SelectItem value={EMPTY_ROOM_VALUE}>暂无可选房间</SelectItem>}
              {availableRooms.map(r => (
                <SelectItem key={`${r.shard}:${r.name}`} value={`${r.shard}:${r.name}`}>
                  {r.shard} · {r.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Cpu className="size-4 text-sky-500" />
              <span>CPU 与 Bucket 历史趋势</span>
            </CardTitle>
            <CardDescription>
              最近 {TIME_WINDOWS.find(w => w.id === windowId)?.label}（{trendShard === 'all' ? '全部镜面' : trendShard}）
            </CardDescription>
            <CardAction>
              <Badge variant="secondary" className="font-mono tabular-nums">{cpuSeries.length} 点</Badge>
            </CardAction>
          </CardHeader>

          <CardContent>
            {!cpuSeries.length ? (
              <div className="grid h-56 place-items-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
                当前时间窗内暂无 CPU / Bucket 采样数据
              </div>
            ) : (
              <ChartContainer config={CPU_CHART_CONFIG} className="h-56 w-full">
                <LineChart data={cpuSeries} margin={{top: 8, right: 8, left: -12, bottom: 0}}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis yAxisId="cpu" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis yAxisId="bucket" orientation="right" tickLine={false} axisLine={false} fontSize={11} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Line
                    yAxisId="cpu"
                    type="monotone"
                    dataKey="cpu_used"
                    name="CPU 消耗"
                    stroke="var(--color-cpu_used)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="bucket"
                    type="monotone"
                    dataKey="cpu_bucket"
                    name="最低 Bucket"
                    stroke="var(--color-cpu_bucket)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-sm">
              <BarChart3 className="size-4 text-amber-500" />
              <span>房间储能与可用能量趋势</span>
            </CardTitle>
            <CardDescription>
              {effectiveRoom ? `${effectiveRoom.shard} · ${effectiveRoom.name}` : '未选定房间'}
            </CardDescription>
            <CardAction>
              <Badge variant="secondary" className="font-mono tabular-nums">{roomSeries.length} 点</Badge>
            </CardAction>
          </CardHeader>

          <CardContent>
            {!roomSeries.length ? (
              <div className="grid h-56 place-items-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
                当前时间窗内暂无房间能量采样点
              </div>
            ) : (
              <ChartContainer config={ROOM_CHART_CONFIG} className="h-56 w-full">
                <LineChart data={roomSeries} margin={{top: 8, right: 8, left: -8, bottom: 0}}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis yAxisId="stored" tickFormatter={formatNumber} tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis yAxisId="avail" orientation="right" tickFormatter={formatNumber} tickLine={false} axisLine={false} fontSize={11} />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        formatter={(value, name) => [formatNumber(value, 'full'), name]}
                      />
                    }
                  />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Line
                    yAxisId="stored"
                    type="monotone"
                    dataKey="storedEnergy"
                    name="库存能量"
                    stroke="var(--color-storedEnergy)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="avail"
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
            )}
          </CardContent>
        </Card>
      </div>

      {/* System Diagnostics */}
      <div className="flex items-center justify-between pt-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
          <Activity className="size-4 text-muted-foreground" />
          <span>系统运行诊断</span>
        </h2>
        <Button type="button" variant="outline" size="sm" onClick={refreshSystem} disabled={sysLoading}>
          <RefreshCw className={cn('size-3.5', sysLoading && 'animate-spin')} />
          <span>刷新诊断</span>
        </Button>
      </div>

      {sysError && (
        <Alert variant="destructive">
          <AlertDescription>获取系统状态失败：{sysError}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* WS & SSE Card */}
        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Wifi className="size-4 text-emerald-500" />
              <span>WebSocket 与 SSE 流状态</span>
            </CardTitle>
            <CardDescription>上游实时事件订阅与浏览器推送连接数</CardDescription>
            <CardAction>
              <Badge variant={ws?.authenticated ? 'success' : ws?.enabled === false ? 'secondary' : 'warning'}>
                {ws?.enabled === false ? 'WS 已禁用' : ws?.authenticated ? '已认证在线' : '重连 / 降级中'}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <InfoRow label="WS 传输状态">{ws?.connected ? '已建立连接' : '未连接'}</InfoRow>
              <InfoRow label="累计重连次数" className="font-mono tabular-nums">{ws?.reconnectAttempts ?? 0}</InfoRow>
              <InfoRow label="活跃 SSE 客户端数" className="font-mono text-sky-600 tabular-nums dark:text-sky-400">
                {status?.sseClients ?? 0}
              </InfoRow>
              <InfoRow label="最近连接时间" className="font-mono tabular-nums">{formatDateTime(ws?.lastConnectedAt)}</InfoRow>
              <InfoRow label="最近有效帧时间" className="font-mono tabular-nums">{formatDateTime(ws?.lastMessageAt)}</InfoRow>
            </div>
            {ws?.lastError && (
              <Alert variant="destructive">
                <AlertDescription>{ws.lastError}</AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* Outbox Poller & Memory Quota */}
        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck className="size-4 text-sky-500" />
              <span>Memory 对账配额保护</span>
            </CardTitle>
            <CardDescription>只读发件箱兜底巡检（每日官方额度 1,440 次）</CardDescription>
            <CardAction>
              <Badge variant={poller?.wsDegraded ? 'warning' : 'success'}>
                {poller?.wsDegraded ? 'WS 断线高频巡检' : '低频补漏巡检'}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">今日 Memory API 配额使用</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {poller?.dailyMemoryCalls ?? 0} / {poller?.dailyQuotaLimit ?? 1440} ({quotaPct.toFixed(1)}%)
                </span>
              </div>
              <Progress
                value={quotaPct}
                className="h-2"
                indicatorClassName={quotaPct > 80 ? 'bg-rose-500' : quotaPct > 50 ? 'bg-amber-500' : 'bg-emerald-500'}
              />
            </div>
            <div>
              <InfoRow label="累计巡检调用" className="font-mono tabular-nums">{poller?.totalMemoryCalls ?? 0} 次</InfoRow>
              <InfoRow label="最近巡检时间" className="font-mono tabular-nums">{formatDateTime(poller?.lastPollAt)}</InfoRow>
              <InfoRow label="最近触发原因">{formatPollReasonLabel(poller?.lastReason)}</InfoRow>
            </div>
            {poller?.lastError && (
              <Alert variant="destructive">
                <AlertDescription>{poller.lastError}</AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* SQLite Storage */}
        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Database className="size-4 text-violet-500" />
              <span>SQLite 存储引擎状态</span>
            </CardTitle>
            <CardDescription>WAL 模式本地单库存储 · 自动降采样归档</CardDescription>
            <CardAction>
              <Badge variant="info" className="font-mono">{formatBytes(storage?.dbSizeBytes)}</Badge>
            </CardAction>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {Object.entries(storage?.counts || {}).map(([table, count]) => (
                <div
                  key={table}
                  className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2"
                >
                  <span className="text-muted-foreground">{formatStorageTableLabel(table)}</span>
                  <span className="font-mono font-semibold text-foreground tabular-nums">{count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Bark Channel Status */}
        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Bell className="size-4 text-amber-500" />
              <span>Bark 通知通道状态</span>
            </CardTitle>
            <CardDescription>密钥严格保留在服务端，界面仅显示脱敏标识</CardDescription>
            <CardAction>
              <Badge variant={bark?.configured ? 'success' : 'secondary'}>
                {bark?.configured ? '已配置就绪' : '未配置'}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent>
            <div>
              <InfoRow label="脱敏目标标识" className="font-mono">{bark?.targetLabel || 'unconfigured'}</InfoRow>
              <InfoRow label="P0 紧急通知级别" className="font-mono">{bark?.criticalLevel || 'timeSensitive'}</InfoRow>
              <InfoRow label="演练模式">{bark?.dryRun ? '已开启（仅入库不发外部）' : '未开启'}</InfoRow>
              <InfoRow
                label="后台采样状态"
                className={status?.sampler?.lastError ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}
              >
                {status?.sampler?.lastError || '运行正常'}
              </InfoRow>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
