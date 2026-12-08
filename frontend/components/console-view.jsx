import {useEffect, useRef, useState} from 'react';
import {
  Check,
  Copy,
  Eye,
  Pause,
  Play,
  RefreshCw,
  Terminal,
  Trash2,
} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {Switch} from '@/components/ui/switch';
import {formatTimeShort} from '@/lib/format';
import {cn} from '@/lib/utils';

function HighlightText({text, query}) {
  const str = String(text ?? '');
  const q = String(query ?? '').trim();
  if (!q) return str;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = str.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="rounded bg-amber-400/30 px-0.5 text-amber-200">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export function ConsoleView({
  shards = [],
  logsState,
  sseConnected = false,
  shardFilter,
  setShardFilter,
  isErrorOnly,
  setIsErrorOnly,
  query,
  setQuery,
  paused,
  setPaused,
}) {
  const {logs, loading, refresh, clearScreen} = logsState;
  const [copiedId, setCopiedId] = useState(null);
  const scrollBoxRef = useRef(null);

  useEffect(() => {
    if (paused) return;
    const el = scrollBoxRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [logs, paused]);

  async function handleCopy(entry) {
    const line = `[${formatTimeShort(entry.createdAt)}][${entry.shard}]${entry.gameTick != null ? `[t:${entry.gameTick}]` : ''} ${entry.message}`;
    try {
      await navigator.clipboard?.writeText(line);
      setCopiedId(entry.id ?? entry.createdAt);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // clipboard unavailable in non-secure context
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">实时终端</h1>
            <Badge variant="info">
              <Eye className="size-3" />
              <span>只读观测终端</span>
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            直连服务端 SSE 实时推送流与历史控制台日志，仅限观测排障（不提供任何上行指令写入）
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Badge variant={sseConnected ? 'success' : 'warning'}>
            {sseConnected ? 'SSE 实时流在线' : 'SSE 重连中'}
          </Badge>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            共 {logs.length} 行
          </span>
        </div>
      </div>

      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
          <Select value={shardFilter} onValueChange={setShardFilter}>
            <SelectTrigger className="w-36" aria-label="终端分片筛选">
              <SelectValue placeholder="全部镜面" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部镜面</SelectItem>
              {shards.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>

          <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-1.5">
            <Switch
              id="console-errors-only"
              checked={isErrorOnly}
              onCheckedChange={setIsErrorOnly}
            />
            <label htmlFor="console-errors-only" className="cursor-pointer text-xs text-foreground">
              仅看报错
            </label>
          </div>

          <div className="w-60">
            <Input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="关键词高亮过滤（如 E43N29 / Error）…"
            />
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={paused ? 'default' : 'outline'}
              size="sm"
              onClick={() => setPaused(v => !v)}
            >
              {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
              <span>{paused ? '继续滚屏' : '暂停滚屏'}</span>
            </Button>

            <Button type="button" variant="outline" size="sm" onClick={clearScreen}>
              <Trash2 className="size-3.5" />
              <span>清屏</span>
            </Button>

            <Button type="button" variant="outline" size="sm" onClick={refresh} disabled={loading}>
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              <span>拉取历史</span>
            </Button>
          </div>
        </div>

        <div className="bg-zinc-950 text-zinc-200">
          {!logs.length ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-zinc-400">
              <Terminal className="size-5 opacity-50" />
              <span>当前筛选条件下暂无控制台日志</span>
            </div>
          ) : (
            <div
              ref={scrollBoxRef}
              data-console-lines="true"
              className="max-h-[62vh] divide-y divide-white/5 overflow-y-auto font-mono text-xs"
            >
              {logs.map((entry, idx) => {
                const key = entry.id ?? `${entry.createdAt}-${idx}`;
                const copied = copiedId === (entry.id ?? entry.createdAt);
                return (
                  <div
                    key={key}
                    className={cn(
                      'group flex items-start gap-2.5 border-l-2 px-4 py-2 transition-colors hover:bg-white/[0.03]',
                      entry.isError
                        ? 'border-l-rose-500 bg-rose-500/10 text-rose-200'
                        : 'border-l-transparent text-zinc-200',
                    )}
                  >
                    <span className="shrink-0 text-[11px] text-zinc-500 tabular-nums">
                      {formatTimeShort(entry.createdAt)}
                    </span>
                    <span className="w-16 shrink-0 text-[11px] font-semibold text-sky-400">
                      {entry.shard}
                    </span>
                    {entry.gameTick != null && (
                      <span className="shrink-0 text-[11px] text-zinc-400 tabular-nums">
                        #{entry.gameTick}
                      </span>
                    )}
                    {entry.isError && (
                      <Badge variant="destructive" className="shrink-0 px-1.5 py-0 text-[10px]">
                        ERROR
                      </Badge>
                    )}
                    <pre className="min-w-0 flex-1 whitespace-pre-wrap break-words font-mono leading-relaxed">
                      <HighlightText text={entry.message} query={query} />
                    </pre>
                    <button
                      type="button"
                      onClick={() => handleCopy(entry)}
                      title="复制此条日志"
                      className="shrink-0 rounded p-1 text-zinc-500 opacity-70 transition hover:bg-white/10 hover:text-white group-hover:opacity-100"
                    >
                      {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
