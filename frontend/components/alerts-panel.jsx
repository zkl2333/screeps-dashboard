import {useState} from 'react';
import {BellOff, Check, CheckCheck, Plus, Trash2} from 'lucide-react';
import {Badge} from './ui/badge.jsx';
import {Button} from './ui/button.jsx';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from './ui/card.jsx';
import {Input} from './ui/input.jsx';
import {useDeliveries, useMutes} from '../hooks/use-hub.js';
import {formatDateTime, formatLevelLabel, formatSourceLabel} from '../lib/format.js';

function levelBadgeVariant(level) {
  if (level === 'critical') return 'destructive';
  if (level === 'warning') return 'warning';
  if (level === 'info') return 'success';
  return 'secondary';
}

function deliveryStatusVariant(status) {
  if (status === 'sent') return 'success';
  if (status === 'failed') return 'destructive';
  return 'secondary';
}

export function AlertsPanel({
  shards = [],
  alertsState,
  filters,
  setFilters,
  onSelectRoom,
}) {
  const [subTab, setSubTab] = useState('events');
  const {items, total, loading, error, ackAlert, ackAll} = alertsState;
  const deliveries = useDeliveries();
  const mutes = useMutes();

  const [muteForm, setMuteForm] = useState({
    shard: '',
    room: '',
    category: '',
    level: '',
    durationMinutes: '60',
    bypassCritical: false,
  });

  async function quickMuteRoom(alert, durationMinutes) {
    await mutes.createMute({
      name: `${alert.shard}${alert.room ? ` · ${alert.room}` : ''} (${durationMinutes === 60 ? '1h' : '24h'})`,
      shard: alert.shard,
      room: alert.room || null,
      category: alert.room ? null : alert.category,
      durationMinutes,
      bypassCritical: false,
    });
  }

  async function submitMute(event) {
    event.preventDefault();
    const duration = Number(muteForm.durationMinutes);
    await mutes.createMute({
      shard: muteForm.shard || null,
      room: muteForm.room.trim().toUpperCase() || null,
      category: muteForm.category.trim() || null,
      level: muteForm.level || null,
      durationMinutes: Number.isFinite(duration) && duration > 0 ? duration : null,
      bypassCritical: muteForm.bypassCritical,
    });
    setMuteForm({shard: '', room: '', category: '', level: '', durationMinutes: '60', bypassCritical: false});
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">告警与发件箱中心</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            汇集游戏内 Outbox v1、控制台未捕获异常与分片看门狗告警（共 {total} 条）
          </p>
        </div>

        <div className="flex items-center gap-2">
          {[['events', '告警流水'], ['deliveries', '推送审计'], ['mutes', `静音规则 (${mutes.items.length})`]].map(([key, label]) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={subTab === key ? 'default' : 'outline'}
              onClick={() => setSubTab(key)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {subTab === 'events' && (
        <Card>
          <CardHeader className="space-y-3 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filters.shard}
                onChange={e => setFilters(prev => ({...prev, shard: e.target.value}))}
                className="h-9 rounded-md border bg-background px-2.5 text-sm"
              >
                <option value="all">全部分片</option>
                {shards.map(s => <option key={s} value={s}>{s}</option>)}
              </select>

              <select
                value={filters.level}
                onChange={e => setFilters(prev => ({...prev, level: e.target.value}))}
                className="h-9 rounded-md border bg-background px-2.5 text-sm"
              >
                <option value="all">全部级别</option>
                <option value="critical">紧急 (P0)</option>
                <option value="warning">警告 (P1)</option>
                <option value="info">信息 (P2)</option>
                <option value="audit">审计 (P3)</option>
              </select>

              <select
                value={filters.acked}
                onChange={e => setFilters(prev => ({...prev, acked: e.target.value}))}
                className="h-9 rounded-md border bg-background px-2.5 text-sm"
              >
                <option value="all">全部状态</option>
                <option value="unacked">仅未读</option>
                <option value="acked">仅已读</option>
              </select>

              <Input
                value={filters.room}
                onChange={e => setFilters(prev => ({...prev, room: e.target.value.toUpperCase()}))}
                placeholder="筛选房间 E1N1"
                className="w-36"
              />

              <Input
                value={filters.q}
                onChange={e => setFilters(prev => ({...prev, q: e.target.value}))}
                placeholder="搜索关键词 / 分类…"
                className="w-48"
              />

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="ml-auto"
                onClick={() => ackAll({shard: filters.shard, level: filters.level})}
              >
                <CheckCheck className="size-4" />
                全部标已读
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-2">
            {error && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
            {loading && !items.length && <div className="p-8 text-center text-sm text-muted-foreground">正在加载告警记录…</div>}
            {!loading && !items.length && (
              <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">
                当前筛选条件下暂无告警事件
              </div>
            )}

            {items.map(item => (
              <div
                key={item.id}
                className={`flex flex-col justify-between gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-start ${
                  item.ackedAt ? 'bg-muted/20 opacity-75' : 'bg-card'
                }`}
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant={levelBadgeVariant(item.level)}>{formatLevelLabel(item.level)}</Badge>
                    <Badge variant="outline">{formatSourceLabel(item.source)}</Badge>
                    <span className="font-mono font-medium">{item.shard}</span>
                    {item.room && (
                      <button
                        type="button"
                        onClick={() => onSelectRoom?.(item.room, item.shard)}
                        className="font-mono text-primary underline-offset-2 hover:underline"
                      >
                        {item.room}
                      </button>
                    )}
                    <span className="text-muted-foreground">{item.category}</span>
                    {item.seq != null && <span className="font-mono text-muted-foreground">seq #{item.seq}</span>}
                    {item.gameTick > 0 && <span className="tabular-nums text-muted-foreground">Tick {item.gameTick}</span>}
                    <span className="text-muted-foreground">{formatDateTime(item.createdAt)}</span>
                  </div>

                  <p className="break-words text-sm leading-relaxed">{item.message}</p>
                  <div className="font-mono text-[11px] text-muted-foreground">key: {item.dedupeKey}</div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {!item.ackedAt ? (
                    <Button type="button" size="sm" variant="outline" onClick={() => ackAlert(item.id)}>
                      <Check className="size-3.5" />
                      标已读
                    </Button>
                  ) : (
                    <span className="px-2 text-xs text-muted-foreground">已读</span>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    title={item.room ? `静音房间 ${item.room} 1 小时` : `静音分类 ${item.category} 1 小时`}
                    onClick={() => quickMuteRoom(item, 60)}
                  >
                    <BellOff className="size-3.5" />
                    静音 1h
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => quickMuteRoom(item, 1440)}
                  >
                    24h
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {subTab === 'deliveries' && (
        <Card>
          <CardHeader>
            <CardTitle>推送投递审计</CardTitle>
            <CardDescription>记录每次 Bark 推送、15 分钟合并抑制与静音命中情况（已脱敏，不含任何密钥）</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {!deliveries.items.length ? (
              <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">暂无推送审计记录</div>
            ) : (
              deliveries.items.map(row => (
                <div key={row.id} className="flex flex-col justify-between gap-2 rounded-lg border p-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant={deliveryStatusVariant(row.status)}>{row.status}</Badge>
                      <Badge variant="outline">{row.channel}</Badge>
                      <span className="font-mono text-muted-foreground">{row.targetLabel}</span>
                      <span className="text-muted-foreground">{formatDateTime(row.createdAt)}</span>
                      {row.httpStatus && <span className="font-mono text-muted-foreground">HTTP {row.httpStatus}</span>}
                    </div>
                    <div className="text-sm font-medium">{row.title}</div>
                    <p className="truncate text-xs text-muted-foreground">{row.bodyPreview}</p>
                    {(row.suppressReason || row.error) && (
                      <div className="text-xs text-amber-600 dark:text-amber-400">
                        {row.suppressReason ? `原因: ${row.suppressReason}` : row.error}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {subTab === 'mutes' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>新增静音规则</CardTitle>
              <CardDescription>P0 紧急告警默认穿透普通静音规则，除非显式勾选「允许屏蔽紧急告警」</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={submitMute} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <select
                  value={muteForm.shard}
                  onChange={e => setMuteForm(prev => ({...prev, shard: e.target.value}))}
                  className="h-9 rounded-md border bg-background px-2 text-sm"
                >
                  <option value="">全部分片</option>
                  {shards.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <Input
                  value={muteForm.room}
                  onChange={e => setMuteForm(prev => ({...prev, room: e.target.value}))}
                  placeholder="房间（如 E1N1）"
                />
                <Input
                  value={muteForm.category}
                  onChange={e => setMuteForm(prev => ({...prev, category: e.target.value}))}
                  placeholder="分类（如 remote）"
                />
                <select
                  value={muteForm.level}
                  onChange={e => setMuteForm(prev => ({...prev, level: e.target.value}))}
                  className="h-9 rounded-md border bg-background px-2 text-sm"
                >
                  <option value="">全部级别</option>
                  <option value="warning">warning</option>
                  <option value="info">info</option>
                  <option value="critical">critical</option>
                </select>
                <select
                  value={muteForm.durationMinutes}
                  onChange={e => setMuteForm(prev => ({...prev, durationMinutes: e.target.value}))}
                  className="h-9 rounded-md border bg-background px-2 text-sm"
                >
                  <option value="60">静音 1 小时</option>
                  <option value="360">静音 6 小时</option>
                  <option value="1440">静音 24 小时</option>
                  <option value="0">永久有效</option>
                </select>
                <Button type="submit">
                  <Plus className="size-4" />
                  添加规则
                </Button>
                <label className="col-span-full flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={muteForm.bypassCritical}
                    onChange={e => setMuteForm(prev => ({...prev, bypassCritical: e.target.checked}))}
                  />
                  允许此规则屏蔽 P0 紧急告警（谨慎勾选）
                </label>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>生效中的静音规则</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {!mutes.items.length ? (
                <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">暂无静音规则</div>
              ) : (
                mutes.items.map(rule => (
                  <div key={rule.id} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{rule.name}</span>
                        {rule.shard && <Badge variant="outline">{rule.shard}</Badge>}
                        {rule.room && <Badge variant="secondary">{rule.room}</Badge>}
                        {rule.category && <Badge variant="secondary">{rule.category}</Badge>}
                        {rule.level && <Badge variant="outline">{rule.level}</Badge>}
                        {rule.bypassCritical && <Badge variant="destructive">屏蔽 P0</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        过期时间：{rule.expiresAt ? formatDateTime(rule.expiresAt) : '永久'} · 创建：{formatDateTime(rule.createdAt)}
                      </div>
                    </div>
                    <Button type="button" size="sm" variant="ghost" onClick={() => mutes.deleteMute(rule.id)}>
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
