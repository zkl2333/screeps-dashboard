import {useMemo, useState} from 'react';
import {Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from './ui/card.jsx';
import {useCpuMetrics} from '../hooks/use-hub.js';

export function CpuChart({shards = []}) {
  const [selectedShard, setSelectedShard] = useState(shards[0] || 'all');
  const effectiveShard = selectedShard === 'all' || shards.includes(selectedShard) ? selectedShard : (shards[0] || 'all');
  const {points} = useCpuMetrics({shard: effectiveShard});

  const series = useMemo(() => {
    const byTime = new Map();
    for (const pt of points) {
      const key = `${pt.recordedAt.slice(0, 16)}:${pt.shard}`;
      if (!byTime.has(key)) {
        byTime.set(key, {
          time: pt.recordedAt,
          label: new Date(pt.recordedAt).toLocaleTimeString('zh-CN', {hour: '2-digit', minute: '2-digit'}),
          shard: pt.shard,
        });
      }
      const row = byTime.get(key);
      row[pt.metric] = pt.value;
    }
    return [...byTime.values()].slice(-120);
  }, [points]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle>实时 CPU / 桶趋势</CardTitle>
          <CardDescription className="mt-1">来源：WebSocket `user/cpu` · 存储于本地 SQLite</CardDescription>
        </div>
        <select
          value={effectiveShard}
          onChange={e => setSelectedShard(e.target.value)}
          className="h-8 rounded-md border bg-background px-2 text-xs outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="all">全部分片</option>
          {shards.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </CardHeader>
      <CardContent>
        {!series.length ? (
          <div className="grid h-44 place-items-center rounded-md border border-dashed text-xs text-muted-foreground">
            等待 WebSocket CPU 采样点写入 SQLite…
          </div>
        ) : (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{top: 6, right: 8, left: -16, bottom: 0}}>
                <defs>
                  <linearGradient id="cpuFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis tickLine={false} axisLine={false} fontSize={11} />
                <Tooltip
                  formatter={(value, name) => [
                    Number(value).toFixed(2),
                    name === 'cpu_used' ? 'CPU 消耗' : name === 'cpu_bucket' ? 'Bucket' : name,
                  ]}
                  contentStyle={{borderRadius: 8, border: '1px solid hsl(var(--border))', background: 'hsl(var(--popover))'}}
                />
                <Area type="monotone" dataKey="cpu_used" stroke="hsl(var(--chart-1))" fill="url(#cpuFill)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
