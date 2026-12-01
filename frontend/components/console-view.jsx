import {useEffect, useRef, useState} from 'react';
import {Check, Copy, Eraser, Eye, Pause, Play, RefreshCw, Terminal} from 'lucide-react';
import {Badge} from './ui/badge.jsx';
import {Button} from './ui/button.jsx';
import {Card, CardContent, CardHeader} from './ui/card.jsx';
import {Input} from './ui/input.jsx';
import {formatTimeShort} from '../lib/format.js';
import {cn} from '../lib/utils.js';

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold tracking-tight">实时终端</h2>
            <Badge variant="info">
              <Eye className="size-3" />
              只读观测终端
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            直连服务端 SSE 实时推送流与历史控制台日志，仅限观测排障（不提供任何上行指令写入）
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={sseConnected ? 'success' : 'warning'}>
            {sseConnected ? 'SSE 实时流在线' : 'SSE 重连中'}
          </Badge>
          <span className="font-mono text-xs text-muted-foreground">共 {logs.length} 行</span>
        </div>
      </div>

      <Card className="overflow-hidden border-border">
        <CardHeader className="border-b bg-popover/60 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
              <button
                type="button"
                onClick={() => setShardFilter('all')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  shardFilter === 'all' ? 'bg-sky-500/15 text-sky-400' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                全分片
              </button>
              {shards.map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setShardFilter(s)}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors',
                    shardFilter === s ? 'bg-sky-500/15 text-sky-400' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {s}
                </button>
              ))}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-foreground">
              <input
                type="checkbox"
                checked={isErrorOnly}
                onChange={e => setIsErrorOnly(e.target.checked)}
              />
              <span>仅看报错</span>
            </label>

            <Input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="关键词高亮过滤（如 E43N29 / Error）…"
              className="h-8 w-56 text-xs"
            />

            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={paused ? 'warning' : 'outline'}
                onClick={() => setPaused(v => !v)}
              >
                {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
                {paused ? '继续滚屏' : '暂停滚屏'}
              </Button>

              <Button type="button" size="sm" variant="outline" onClick={clearScreen}>
                <Eraser className="size-3.5" />
                清屏
              </Button>

              <Button type="button" size="sm" variant="outline" onClick={refresh} disabled={loading}>
                <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
                拉取历史
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="bg-[#05080e] p-0">
          {!logs.length ? (
            <div className="flex flex-col items-center justify-center gap-2 py-14 text-xs text-slate-400">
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
                      'group flex items-start gap-2.5 border-l-2 px-3.5 py-2 transition-colors hover:bg-white/[0.03]',
                      entry.isError
                        ? 'border-l-rose-500 bg-rose-500/10 text-rose-200'
                        : 'border-l-transparent text-slate-200',
                    )}
                  >
                    <span className="shrink-0 text-[11px] text-slate-500">
                      {formatTimeShort(entry.createdAt)}
                    </span>
                    <span className="w-14 shrink-0 text-[11px] font-semibold text-sky-400">
                      {entry.shard}
                    </span>
                    {entry.gameTick != null && (
                      <span className="shrink-0 text-[11px] text-violet-300">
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
                      className="shrink-0 rounded p-1 text-slate-400 opacity-70 transition hover:bg-white/10 hover:text-white group-hover:opacity-100"
                    >
                      {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
