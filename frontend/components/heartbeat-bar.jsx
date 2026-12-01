import {AlertTriangle, Radio, Wifi, WifiOff} from 'lucide-react';
import {Badge} from './ui/badge.jsx';
import {Button} from './ui/button.jsx';
import {StatusDot} from './status-dot.jsx';
import {formatUpdated} from '../lib/format.js';

function heartbeatDotStatus(state) {
  if (state === 'down') return 'danger';
  if (state === 'suspect') return 'busy';
  return 'ok';
}

export function HeartbeatBar({shards, ws, summary, onOpenAlerts, onAckAlert}) {
  const criticalCount = summary?.unackedByLevel?.critical || 0;
  const warningCount = summary?.unackedByLevel?.warning || 0;
  const topCritical = summary?.recentCritical?.[0] || null;
  const wsOnline = Boolean(ws?.authenticated);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 pr-2 font-medium">
          {wsOnline ? (
            <Wifi className="size-3.5 text-emerald-500" />
          ) : (
            <WifiOff className="size-3.5 text-amber-500" />
          )}
          <span>{ws?.enabled === false ? 'WS 已禁用' : wsOnline ? 'WS 实时已连接' : 'WS 重连中'}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {shards?.length ? (
            shards.map(item => (
              <div
                key={item.shard}
                className="flex items-center gap-2 rounded-md border bg-muted/40 px-2.5 py-1"
              >
                <StatusDot status={heartbeatDotStatus(item.state)} />
                <span className="font-mono font-semibold">{item.shard}</span>
                <span className="text-muted-foreground tabular-nums">
                  Tick {item.lastGameTick != null ? item.lastGameTick.toLocaleString('zh-CN') : '—'}
                </span>
                {item.lastCpuUsed != null && (
                  <span className="hidden text-muted-foreground tabular-nums sm:inline">
                    CPU {item.lastCpuUsed.toFixed(1)}
                  </span>
                )}
                {item.lastOutboxSeq != null && (
                  <span className="hidden text-muted-foreground tabular-nums lg:inline">
                    seq #{item.lastOutboxSeq}
                  </span>
                )}
                <span className="hidden text-muted-foreground xl:inline">
                  · {formatUpdated(item.lastWsAt || item.updatedAt)}
                </span>
              </div>
            ))
          ) : (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Radio className="size-3.5" />
              等待分片心跳采样
            </span>
          )}
        </div>
      </div>

      {(criticalCount > 0 || warningCount > 0) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            criticalCount > 0
              ? 'border-destructive/40 bg-destructive/10 text-destructive'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <AlertTriangle className="size-4 shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-medium">
                <span>未处理告警：</span>
                {criticalCount > 0 && <Badge variant="destructive">{criticalCount} 紧急</Badge>}
                {warningCount > 0 && <Badge variant="warning">{warningCount} 警告</Badge>}
              </div>
              {topCritical && (
                <p className="mt-0.5 truncate text-xs opacity-90">
                  [{topCritical.shard}]{topCritical.room ? `[${topCritical.room}]` : ''} {topCritical.message}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {topCritical && (
              <Button type="button" size="sm" variant="outline" onClick={() => onAckAlert?.(topCritical.id)}>
                标为已读
              </Button>
            )}
            <Button type="button" size="sm" onClick={onOpenAlerts}>
              进入告警中心
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
