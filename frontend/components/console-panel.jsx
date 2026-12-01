import {useState} from 'react';
import {Pause, Play, RefreshCw} from 'lucide-react';
import {Badge} from './ui/badge.jsx';
import {Button} from './ui/button.jsx';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from './ui/card.jsx';
import {Input} from './ui/input.jsx';
import {useConsoleLogs} from '../hooks/use-hub.js';
import {formatDateTime} from '../lib/format.js';

export function ConsolePanel({shards = []}) {
  const [shard, setShard] = useState('all');
  const [isErrorOnly, setIsErrorOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [paused, setPaused] = useState(false);

  const {logs, connected, refresh} = useConsoleLogs({shard, isErrorOnly, query, paused});

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">实时控制台与报错台</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            通过 Screeps 只读 WebSocket `user/console` 实时流式采集（已自动过滤 `[HM_OUTBOX_V1]` 协议行）
          </p>
        </div>

        <Badge variant={connected ? 'success' : 'warning'}>
          {connected ? 'SSE 实时流已连接' : 'SSE 重连中'}
        </Badge>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={shard}
              onChange={e => setShard(e.target.value)}
              className="h-9 rounded-md border bg-background px-2.5 text-sm"
            >
              <option value="all">全部分片</option>
              {shards.map(s => <option key={s} value={s}>{s}</option>)}
            </select>

            <Input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="关键词检索日志 / 堆栈…"
              className="w-60"
            />

            <Button
              type="button"
              size="sm"
              variant={isErrorOnly ? 'destructive' : 'outline'}
              onClick={() => setIsErrorOnly(v => !v)}
            >
              {isErrorOnly ? '正在只看报错' : '只看报错'}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setPaused(v => !v)}
            >
              {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
              {paused ? '恢复流' : '暂停流'}
            </Button>

            <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={refresh}>
              <RefreshCw className="size-3.5" />
              刷新历史
            </Button>
          </div>
          <CardTitle className="sr-only">控制台日志流</CardTitle>
          <CardDescription>保留最近窗口内的日志与异常栈，仅供只读排障</CardDescription>
        </CardHeader>

        <CardContent>
          {!logs.length ? (
            <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">
              暂无匹配的控制台日志
            </div>
          ) : (
            <div className="max-h-[60vh] space-y-1.5 overflow-y-auto rounded-md border bg-muted/30 p-3 font-mono text-xs">
              {logs.map(entry => (
                <div
                  key={entry.id}
                  className={`rounded px-2.5 py-1.5 ${
                    entry.isError
                      ? 'border border-destructive/30 bg-destructive/10 text-destructive'
                      : 'hover:bg-muted/60'
                  }`}
                >
                  <div className="mb-0.5 flex flex-wrap items-center gap-2 text-[11px] opacity-75">
                    <span>{formatDateTime(entry.createdAt)}</span>
                    <span className="font-semibold">[{entry.shard}]</span>
                    {entry.gameTick != null && <span>t:{entry.gameTick}</span>}
                    {entry.isError && <Badge variant="destructive" className="py-0 text-[10px]">ERROR</Badge>}
                  </div>
                  <pre className="whitespace-pre-wrap break-words font-mono leading-relaxed">{entry.message}</pre>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
