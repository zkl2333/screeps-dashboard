import {useMemo, useState} from 'react';
import {BellOff, BellRing, Check, CheckCheck, Plus, Send, Trash2} from 'lucide-react';
import {Badge} from './ui/badge.jsx';
import {Button} from './ui/button.jsx';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from './ui/card.jsx';
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from './ui/dialog.jsx';
import {Input} from './ui/input.jsx';
import {useDeliveries, useMutes} from '../hooks/use-hub.js';
import {
  formatCategoryLabel,
  formatDateTime,
  formatDurationMs,
  formatLevelLabel,
  formatSourceLabel,
} from '../lib/format.js';
import {groupAlertsWithRepeatCount} from '../lib/selectors.js';
import {cn} from '../lib/utils.js';

function levelBadgeVariant(level) {
  if (level === 'critical') return 'destructive';
  if (level === 'warning') return 'warning';
  if (level === 'info') return 'info';
  return 'secondary';
}

function levelBarClass(level) {
  if (level === 'critical') return 'bg-rose-500';
  if (level === 'warning') return 'bg-amber-500';
  if (level === 'info') return 'bg-sky-400';
  return 'bg-slate-500';
}

function deliveryStatusVariant(status) {
  if (status === 'sent') return 'success';
  if (status === 'failed') return 'destructive';
  if (status === 'suppressed') return 'warning';
  return 'secondary';
}

function deliveryStatusLabel(status) {
  if (status === 'sent') return '已送达';
  if (status === 'failed') return '投递失败';
  if (status === 'suppressed') return '已抑制';
  if (status === 'pending') return '排队中';
  return status;
}

export function AlertsView({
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

  const [testingPush, setTestingPush] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Quick mute modal state
  const [muteModalOpen, setMuteModalOpen] = useState(false);
  const [muteForm, setMuteForm] = useState({
    name: '',
    shard: '',
    room: '',
    category: '',
    level: '',
    dedupeKey: '',
    durationMinutes: '60',
    bypassCritical: false,
  });

  // Inline create mute form in "静默规则" tab
  const [inlineMuteForm, setInlineMuteForm] = useState({
    shard: '',
    room: '',
    category: '',
    level: '',
    dedupeKey: '',
    durationMinutes: '60',
    bypassCritical: false,
  });

  const groupedItems = useMemo(() => groupAlertsWithRepeatCount(items), [items]);

  function openQuickMuteDialog(alert) {
    setMuteForm({
      name: `静默 ${alert.shard}${alert.room ? ` · ${alert.room}` : ''} · ${formatCategoryLabel(alert.category)}`,
      shard: alert.shard || '',
      room: alert.room || '',
      category: alert.category || '',
      level: '',
      dedupeKey: alert.dedupeKey || '',
      durationMinutes: '60',
      bypassCritical: false,
    });
    setMuteModalOpen(true);
  }

  async function submitQuickMute(event) {
    event.preventDefault();
    const duration = Number(muteForm.durationMinutes);
    await mutes.createMute({
      name: muteForm.name.trim() || undefined,
      shard: muteForm.shard || null,
      room: muteForm.room.trim().toUpperCase() || null,
      category: muteForm.category.trim() || null,
      level: muteForm.level || null,
      dedupeKey: muteForm.dedupeKey.trim() || null,
      durationMinutes: Number.isFinite(duration) && duration > 0 ? duration : null,
      bypassCritical: Boolean(muteForm.bypassCritical),
    });
    setMuteModalOpen(false);
  }

  async function submitInlineMute(event) {
    event.preventDefault();
    const duration = Number(inlineMuteForm.durationMinutes);
    await mutes.createMute({
      shard: inlineMuteForm.shard || null,
      room: inlineMuteForm.room.trim().toUpperCase() || null,
      category: inlineMuteForm.category.trim() || null,
      level: inlineMuteForm.level || null,
      dedupeKey: inlineMuteForm.dedupeKey.trim() || null,
      durationMinutes: Number.isFinite(duration) && duration > 0 ? duration : null,
      bypassCritical: Boolean(inlineMuteForm.bypassCritical),
    });
    setInlineMuteForm({
      shard: '',
      room: '',
      category: '',
      level: '',
      dedupeKey: '',
      durationMinutes: '60',
      bypassCritical: false,
    });
  }

  async function handleTestPush() {
    setTestingPush(true);
    setTestResult(null);
    try {
      const response = await fetch('/api/notifications/test', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      setTestResult(data.delivery || {status: 'sent'});
      await deliveries.refresh();
    } catch (e) {
      setTestResult({status: 'failed', error: e.message});
    } finally {
      setTestingPush(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">告警中心</h2>
          <p className="text-xs text-muted-foreground">
            实时订阅 SSE `alert` 事件并持久化入库，支持去重计数、单条确认与静默规则（当前匹配 {total} 条）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-popover p-0.5">
            {[
              ['events', '实时告警流'],
              ['mutes', `静默规则 (${mutes.items.length})`],
              ['deliveries', `推送投递记录 (${deliveries.items.length})`],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-alert-subtab={key}
                onClick={() => setSubTab(key)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  subTab === key
                    ? 'bg-sky-500/15 text-sky-400'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <Button type="button" size="sm" variant="default" onClick={handleTestPush} disabled={testingPush}>
            <Send className="size-3.5" />
            {testingPush ? '发送测试中…' : '测试推送'}
          </Button>
        </div>
      </div>

      {/* Test Push Feedback */}
      {testResult && (
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs',
            testResult.status === 'sent'
              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
              : testResult.status === 'failed'
                ? 'border-rose-500/35 bg-rose-500/12 text-rose-300'
                : 'border-amber-500/35 bg-amber-500/12 text-amber-300',
          )}
        >
          <div className="flex items-center gap-2">
            <BellRing className="size-4 shrink-0" />
            <span>
              测试推送结果：<strong>{deliveryStatusLabel(testResult.status)}</strong>
              {testResult.targetLabel ? ` · 目标 ${testResult.targetLabel}` : ''}
              {testResult.httpStatus ? ` · HTTP ${testResult.httpStatus}` : ''}
              {testResult.suppressReason ? ` · 原因: ${testResult.suppressReason}` : ''}
              {testResult.error ? ` · ${testResult.error}` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setTestResult(null)}
            className="text-muted-foreground hover:text-foreground"
          >
            关闭
          </button>
        </div>
      )}

      {/* Sub-tab 1: Events Stream */}
      {subTab === 'events' && (
        <Card>
          <CardHeader className="border-b pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="按级别筛选"
                value={filters.level}
                onChange={e => setFilters(prev => ({...prev, level: e.target.value}))}
                className="h-8 rounded-md border bg-background px-2 text-xs"
              >
                <option value="all">全部级别</option>
                <option value="critical">紧急 (P0)</option>
                <option value="warning">警告 (P1)</option>
                <option value="info">信息 (P2)</option>
                <option value="audit">流水 (P3)</option>
              </select>

              <select
                aria-label="按分片筛选"
                value={filters.shard}
                onChange={e => setFilters(prev => ({...prev, shard: e.target.value}))}
                className="h-8 rounded-md border bg-background px-2 text-xs"
              >
                <option value="all">全部分片</option>
                {shards.map(s => <option key={s} value={s}>{s}</option>)}
              </select>

              <select
                aria-label="按确认状态筛选"
                value={filters.acked}
                onChange={e => setFilters(prev => ({...prev, acked: e.target.value}))}
                className="h-8 rounded-md border bg-background px-2 text-xs"
              >
                <option value="all">全部状态</option>
                <option value="unacked">仅未确认</option>
                <option value="acked">仅已确认</option>
              </select>

              <select
                aria-label="按来源筛选"
                value={filters.source || 'all'}
                onChange={e => setFilters(prev => ({...prev, source: e.target.value}))}
                className="h-8 rounded-md border bg-background px-2 text-xs"
              >
                <option value="all">全部来源</option>
                <option value="outbox">游戏内发件箱</option>
                <option value="console_error">控制台异常</option>
                <option value="watchdog">分片看门狗</option>
              </select>

              <Input
                value={filters.room}
                onChange={e => setFilters(prev => ({...prev, room: e.target.value.toUpperCase()}))}
                placeholder="房间如 E43N29"
                className="h-8 w-32 text-xs"
              />

              <Input
                value={filters.q}
                onChange={e => setFilters(prev => ({...prev, q: e.target.value}))}
                placeholder="关键词 / 分类 / 去重键…"
                className="h-8 w-44 text-xs"
              />

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="ml-auto"
                onClick={() => ackAll({shard: filters.shard, level: filters.level})}
              >
                <CheckCheck className="size-3.5" />
                一键全部确认
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {error && <div className="m-4 rounded-lg bg-rose-500/12 p-3 text-xs text-rose-300">{error}</div>}
            {loading && !groupedItems.length && (
              <div className="p-8 text-center text-xs text-muted-foreground">正在加载告警记录…</div>
            )}
            {!loading && !groupedItems.length && (
              <div className="p-10 text-center text-xs text-muted-foreground">
                当前筛选条件下暂无告警事件
              </div>
            )}

            <div className="divide-y divide-border">
              {groupedItems.map(item => (
                <div
                  key={item.id}
                  data-alert-id={item.id}
                  className={cn(
                    'flex flex-col justify-between gap-3 px-4 py-3 transition-colors hover:bg-secondary/60 sm:flex-row sm:items-start',
                    item.ackedAt && 'opacity-60',
                  )}
                >
                  <div className="flex min-w-0 flex-1 gap-3">
                    <div className={cn('w-1 shrink-0 self-stretch rounded-full', levelBarClass(item.level))} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <Badge variant={levelBadgeVariant(item.level)}>{formatLevelLabel(item.level)}</Badge>
                        <Badge variant="outline">{formatSourceLabel(item.source)}</Badge>
                        <span className="font-mono font-semibold text-foreground">{item.shard}</span>
                        {item.room && (
                          <button
                            type="button"
                            onClick={() => onSelectRoom?.(item.room, item.shard)}
                            className="font-mono font-semibold text-sky-400 underline-offset-2 hover:underline"
                          >
                            {item.room}
                          </button>
                        )}
                        <Badge variant="secondary">{formatCategoryLabel(item.category)}</Badge>
                        {item.repeatCount > 1 && (
                          <Badge variant="warning">折叠 ×{item.repeatCount}</Badge>
                        )}
                        {item.seq != null && (
                          <span className="font-mono text-[11px] text-muted-foreground">序号 #{item.seq}</span>
                        )}
                        {item.gameTick > 0 && (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            tick {item.gameTick.toLocaleString('zh-CN')}
                          </span>
                        )}
                        <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                          {formatDateTime(item.createdAt)}
                        </span>
                      </div>

                      <p className="break-words text-xs leading-relaxed text-foreground">{item.message}</p>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        去重标识：{item.dedupeKey}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-4 sm:pl-0">
                    {!item.ackedAt ? (
                      <Button type="button" size="sm" variant="outline" onClick={() => ackAlert(item.id)}>
                        <Check className="size-3.5" />
                        确认
                      </Button>
                    ) : (
                      <span className="px-2 text-[11px] text-muted-foreground">已确认</span>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => openQuickMuteDialog(item)}
                    >
                      <BellOff className="size-3.5" />
                      静默此类
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Sub-tab 2: Mute Rules */}
      {subTab === 'mutes' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>新建静默规则</CardTitle>
              <CardDescription>
                默认不屏蔽 P0 紧急告警，除非显式开启「P0 穿透屏蔽」
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={submitInlineMute} className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                <select
                  value={inlineMuteForm.shard}
                  onChange={e => setInlineMuteForm(prev => ({...prev, shard: e.target.value}))}
                  className="h-9 rounded-md border bg-background px-2 text-xs"
                >
                  <option value="">全部镜面</option>
                  {shards.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <Input
                  value={inlineMuteForm.room}
                  onChange={e => setInlineMuteForm(prev => ({...prev, room: e.target.value}))}
                  placeholder="房间（如 E43N29）"
                  className="text-xs"
                />
                <Input
                  value={inlineMuteForm.category}
                  onChange={e => setInlineMuteForm(prev => ({...prev, category: e.target.value}))}
                  placeholder="分类（如 remote）"
                  className="text-xs"
                />
                <select
                  value={inlineMuteForm.level}
                  onChange={e => setInlineMuteForm(prev => ({...prev, level: e.target.value}))}
                  className="h-9 rounded-md border bg-background px-2 text-xs"
                >
                  <option value="">全部级别</option>
                  <option value="warning">警告 (P1)</option>
                  <option value="info">信息 (P2)</option>
                  <option value="audit">流水 (P3)</option>
                  <option value="critical">紧急 (P0)</option>
                </select>
                <Input
                  type="number"
                  min="0"
                  value={inlineMuteForm.durationMinutes}
                  onChange={e => setInlineMuteForm(prev => ({...prev, durationMinutes: e.target.value}))}
                  placeholder="时长（分钟，0为永久）"
                  className="text-xs"
                />
                <Button type="submit" size="sm" className="h-9">
                  <Plus className="size-3.5" />
                  添加静默规则
                </Button>
                <Input
                  value={inlineMuteForm.dedupeKey}
                  onChange={e => setInlineMuteForm(prev => ({...prev, dedupeKey: e.target.value}))}
                  placeholder="可选：去重键前缀（如 defense:E49N32）"
                  className="text-xs sm:col-span-2"
                />
                <label className="col-span-full flex items-center gap-2 text-xs text-muted-foreground lg:col-span-4">
                  <input
                    type="checkbox"
                    checked={inlineMuteForm.bypassCritical}
                    onChange={e => setInlineMuteForm(prev => ({...prev, bypassCritical: e.target.checked}))}
                  />
                  <span>P0 穿透开关：允许此规则屏蔽 P0 紧急告警（谨慎开启）</span>
                </label>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>生效中的静默规则</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {!mutes.items.length ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
                  暂无静默规则
                </div>
              ) : (
                mutes.items.map(rule => (
                  <div
                    key={rule.id}
                    data-mute-id={rule.id}
                    className="flex items-center justify-between gap-3 rounded-lg border bg-secondary/40 px-3.5 py-2.5 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">{rule.name}</span>
                        {rule.shard && <Badge variant="outline">{rule.shard}</Badge>}
                        {rule.room && <Badge variant="info">{rule.room}</Badge>}
                        {rule.category && <Badge variant="secondary">{formatCategoryLabel(rule.category)}</Badge>}
                        {rule.level && <Badge variant="outline">{formatLevelLabel(rule.level)}</Badge>}
                        {rule.dedupeKey && <Badge variant="secondary">键 {rule.dedupeKey}</Badge>}
                        {rule.bypassCritical && <Badge variant="destructive">屏蔽 P0</Badge>}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        失效时间：{rule.expiresAt ? formatDateTime(rule.expiresAt) : '永久生效'} · 创建于 {formatDateTime(rule.createdAt)}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`删除静默规则 ${rule.name}`}
                      onClick={() => mutes.deleteMute(rule.id)}
                    >
                      <Trash2 className="size-4 text-rose-400" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Sub-tab 3: Deliveries */}
      {subTab === 'deliveries' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Bark 推送投递记录</CardTitle>
              <CardDescription className="mt-1">
                展示每次通知投递状态、HTTP 返回码与发送耗时（目标标识已脱敏）
              </CardDescription>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={deliveries.refresh}>
              刷新记录
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {!deliveries.items.length ? (
              <div className="rounded-lg border border-dashed p-10 text-center text-xs text-muted-foreground">
                暂无推送投递记录，可点击右上角「测试推送」验证通道
              </div>
            ) : (
              deliveries.items.map(row => {
                const latencyMs = row.sentAt && row.createdAt
                  ? Math.max(0, new Date(row.sentAt).getTime() - new Date(row.createdAt).getTime())
                  : null;
                return (
                  <div key={row.id} className="rounded-lg border bg-secondary/40 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={deliveryStatusVariant(row.status)}>
                          {deliveryStatusLabel(row.status)}
                        </Badge>
                        <Badge variant="outline">{row.channel}</Badge>
                        <span className="font-mono text-muted-foreground">{row.targetLabel}</span>
                        {row.httpStatus && <Badge variant="secondary">HTTP {row.httpStatus}</Badge>}
                        {row.attempts > 0 && (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            重试 {row.attempts} 次
                          </span>
                        )}
                        {latencyMs !== null && (
                          <span className="font-mono text-[11px] text-emerald-400">
                            耗时 {formatDurationMs(latencyMs)}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {formatDateTime(row.sentAt || row.createdAt)}
                      </span>
                    </div>
                    <div className="mt-1.5 font-semibold text-foreground">{row.title}</div>
                    {row.bodyPreview && (
                      <p className="mt-0.5 truncate text-muted-foreground">{row.bodyPreview}</p>
                    )}
                    {(row.suppressReason || row.error) && (
                      <div className="mt-1 text-amber-400">
                        {row.suppressReason ? `抑制原因：${row.suppressReason}` : row.error}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      )}

      {/* Quick Mute Modal */}
      <Dialog open={muteModalOpen} onOpenChange={setMuteModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>静默此类告警</DialogTitle>
            <DialogDescription>
              已自动预填分片、房间、分类与去重键，可根据需要调整持续时长
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitQuickMute} className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="text-muted-foreground">规则名称</label>
              <Input
                value={muteForm.name}
                onChange={e => setMuteForm(prev => ({...prev, name: e.target.value}))}
                className="text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-muted-foreground">分片</label>
                <Input
                  value={muteForm.shard}
                  onChange={e => setMuteForm(prev => ({...prev, shard: e.target.value}))}
                  placeholder="留空匹配全部"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-muted-foreground">房间</label>
                <Input
                  value={muteForm.room}
                  onChange={e => setMuteForm(prev => ({...prev, room: e.target.value.toUpperCase()}))}
                  placeholder="留空匹配全部"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-muted-foreground">分类</label>
                <Input
                  value={muteForm.category}
                  onChange={e => setMuteForm(prev => ({...prev, category: e.target.value}))}
                  placeholder="留空匹配全部"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-muted-foreground">持续时长（分钟，0为永久）</label>
                <Input
                  type="number"
                  min="0"
                  value={muteForm.durationMinutes}
                  onChange={e => setMuteForm(prev => ({...prev, durationMinutes: e.target.value}))}
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-muted-foreground">去重键前缀</label>
              <Input
                value={muteForm.dedupeKey}
                onChange={e => setMuteForm(prev => ({...prev, dedupeKey: e.target.value}))}
                className="font-mono text-xs"
              />
            </div>
            <label className="flex items-center gap-2 text-muted-foreground">
              <input
                type="checkbox"
                checked={muteForm.bypassCritical}
                onChange={e => setMuteForm(prev => ({...prev, bypassCritical: e.target.checked}))}
              />
              <span>允许屏蔽 P0 紧急告警</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setMuteModalOpen(false)}>
                取消
              </Button>
              <Button type="submit" size="sm">
                保存静默规则
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
