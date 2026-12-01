import {useEffect, useRef, useState} from 'react';
import * as Headless from '@headlessui/react';
import {
  ArrowPathIcon,
  CheckIcon,
  ClipboardDocumentIcon,
  CommandLineIcon,
  EyeIcon,
  PauseIcon,
  PlayIcon,
  TrashIcon,
} from '@heroicons/react/16/solid';
import {Badge} from './catalyst/badge.jsx';
import {Button} from './catalyst/button.jsx';
import {Label} from './catalyst/fieldset.jsx';
import {Heading} from './catalyst/heading.jsx';
import {Input} from './catalyst/input.jsx';
import {Select} from './catalyst/select.jsx';
import {Switch} from './catalyst/switch.jsx';
import {Text} from './catalyst/text.jsx';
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Heading>实时终端</Heading>
            <Badge color="sky">
              <EyeIcon className="size-3.5" />
              <span>只读观测终端</span>
            </Badge>
          </div>
          <Text className="mt-1">
            直连服务端 SSE 实时推送流与历史控制台日志，仅限观测排障（不提供任何上行指令写入）
          </Text>
        </div>

        <div className="flex items-center gap-2.5">
          <Badge color={sseConnected ? 'emerald' : 'amber'}>
            {sseConnected ? 'SSE 实时流在线' : 'SSE 重连中'}
          </Badge>
          <span className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
            共 {logs.length} 行
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg bg-zinc-950/[0.02] ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.02] dark:ring-white/10">
        <div className="flex flex-wrap items-center gap-3 border-b border-zinc-950/5 px-4 py-3 dark:border-white/10">
          <div className="w-36">
            <Select
              aria-label="终端分片筛选"
              value={shardFilter}
              onChange={e => setShardFilter(e.target.value)}
            >
              <option value="all">全部镜面</option>
              {shards.map(s => <option key={s} value={s}>{s}</option>)}
            </Select>
          </div>

          <Headless.Field className="flex items-center gap-2 rounded-lg bg-zinc-950/[0.03] px-3 py-1.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.03] dark:ring-white/10">
            <Switch
              color="rose"
              checked={isErrorOnly}
              onChange={setIsErrorOnly}
            />
            <Label className="cursor-pointer text-xs">仅看报错</Label>
          </Headless.Field>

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
              color={paused ? 'amber' : undefined}
              outline={!paused}
              onClick={() => setPaused(v => !v)}
            >
              {paused ? <PlayIcon data-slot="icon" /> : <PauseIcon data-slot="icon" />}
              <span>{paused ? '继续滚屏' : '暂停滚屏'}</span>
            </Button>

            <Button type="button" outline onClick={clearScreen}>
              <TrashIcon data-slot="icon" />
              <span>清屏</span>
            </Button>

            <Button type="button" outline onClick={refresh} disabled={loading}>
              <ArrowPathIcon data-slot="icon" className={cn(loading && 'animate-spin')} />
              <span>拉取历史</span>
            </Button>
          </div>
        </div>

        <div className="bg-zinc-950">
          {!logs.length ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-zinc-400">
              <CommandLineIcon className="size-5 opacity-50" />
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
                      <Badge color="rose" className="shrink-0">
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
                      {copied ? <CheckIcon className="size-3.5 text-emerald-400" /> : <ClipboardDocumentIcon className="size-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
