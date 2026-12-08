import {useMemo, useState} from 'react';
import {
  BellOff,
  BellRing,
  Check,
  CheckCircle2,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import {Alert, AlertDescription} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Checkbox} from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {Switch} from '@/components/ui/switch';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {useDeliveries, useMutes} from '@/hooks/use-hub';
import {
  formatCategoryLabel,
  formatDateTime,
  formatDurationMs,
  formatLevelLabel,
  formatSourceLabel,
} from '@/lib/format';
import {groupAlertsWithRepeatCount} from '@/lib/selectors';
import {cn} from '@/lib/utils';

function levelBadgeVariant(level) {
  if (level === 'critical') return 'destructive';
  if (level === 'warning') return 'warning';
  if (level === 'info') return 'info';
  return 'secondary';
}

function levelBarClass(level) {
  if (level === 'critical') return 'bg-rose-500';
  if (level === 'warning') return 'bg-amber-500';
  if (level === 'info') return 'bg-sky-500';
  return 'bg-muted-foreground';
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

const ALL_SENTINEL = '__all__';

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
    <div className="space-y-6">
      <Tabs value={subTab} onValueChange={setSubTab} className="gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">告警中心</h1>
            <p className="mt-1 text-xs text-muted-foreground">
              实时订阅 SSE alert 事件并持久化入库，支持去重计数、单条确认与静默规则（当前匹配 {total} 条）
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TabsList>
              <TabsTrigger value="events" data-alert-subtab="events">
                实时告警流
              </TabsTrigger>
              <TabsTrigger value="mutes" data-alert-subtab="mutes">
                静默规则 ({mutes.items.length})
              </TabsTrigger>
              <TabsTrigger value="deliveries" data-alert-subtab="deliveries">
                推送投递记录 ({deliveries.items.length})
              </TabsTrigger>
            </TabsList>

            <Button type="button" size="sm" onClick={handleTestPush} disabled={testingPush}>
              <Send className="size-3.5" />
              <span>{testingPush ? '发送测试中…' : '测试推送'}</span>
            </Button>
          </div>
        </div>

        {testResult && (
          <Alert
            variant={
              testResult.status === 'sent'
                ? 'success'
                : testResult.status === 'failed'
                  ? 'destructive'
                  : 'warning'
            }
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              <BellRing className="size-4 shrink-0" />
              <AlertDescription className="text-current">
                测试推送结果：<strong className="font-semibold">{deliveryStatusLabel(testResult.status)}</strong>
                {testResult.targetLabel ? ` · 目标 ${testResult.targetLabel}` : ''}
                {testResult.httpStatus ? ` · HTTP ${testResult.httpStatus}` : ''}
                {testResult.suppressReason ? ` · 原因: ${testResult.suppressReason}` : ''}
                {testResult.error ? ` · ${testResult.error}` : ''}
              </AlertDescription>
            </div>
            <Button type="button" variant="ghost" size="xs" onClick={() => setTestResult(null)}>
              关闭
            </Button>
          </Alert>
        )}

        {/* Sub-tab 1: Events Stream */}
        <TabsContent value="events" className="mt-0">
          <Card className="gap-0 overflow-hidden py-0">
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
              <Select
                value={filters.level}
                onValueChange={v => setFilters(prev => ({...prev, level: v}))}
              >
                <SelectTrigger className="w-32" aria-label="按级别筛选">
                  <SelectValue placeholder="全部级别" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部级别</SelectItem>
                  <SelectItem value="critical">紧急 (P0)</SelectItem>
                  <SelectItem value="warning">警告 (P1)</SelectItem>
                  <SelectItem value="info">信息 (P2)</SelectItem>
                  <SelectItem value="audit">流水 (P3)</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={filters.shard}
                onValueChange={v => setFilters(prev => ({...prev, shard: v}))}
              >
                <SelectTrigger className="w-32" aria-label="按分片筛选">
                  <SelectValue placeholder="全部分片" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部分片</SelectItem>
                  {shards.map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={filters.acked}
                onValueChange={v => setFilters(prev => ({...prev, acked: v}))}
              >
                <SelectTrigger className="w-32" aria-label="按确认状态筛选">
                  <SelectValue placeholder="全部状态" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部状态</SelectItem>
                  <SelectItem value="unacked">仅未确认</SelectItem>
                  <SelectItem value="acked">仅已确认</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={filters.source || 'all'}
                onValueChange={v => setFilters(prev => ({...prev, source: v}))}
              >
                <SelectTrigger className="w-36" aria-label="按来源筛选">
                  <SelectValue placeholder="全部来源" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部来源</SelectItem>
                  <SelectItem value="outbox">游戏内发件箱</SelectItem>
                  <SelectItem value="console_error">控制台异常</SelectItem>
                  <SelectItem value="watchdog">分片看门狗</SelectItem>
                </SelectContent>
              </Select>

              <div className="w-32">
                <Input
                  value={filters.room}
                  onChange={e => setFilters(prev => ({...prev, room: e.target.value.toUpperCase()}))}
                  placeholder="房间如 E43N29"
                  className="font-mono"
                />
              </div>

              <div className="w-48">
                <Input
                  value={filters.q}
                  onChange={e => setFilters(prev => ({...prev, q: e.target.value}))}
                  placeholder="关键词 / 分类 / 去重键…"
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="ml-auto"
                onClick={() => ackAll({shard: filters.shard, level: filters.level})}
              >
                <CheckCircle2 className="size-3.5" />
                <span>一键全部确认</span>
              </Button>
            </div>

            <div>
              {error && (
                <Alert variant="destructive" className="m-4 w-auto">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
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
                      'flex flex-col justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/35 sm:flex-row sm:items-start',
                      item.ackedAt && 'opacity-55',
                    )}
                  >
                    <div className="flex min-w-0 flex-1 gap-3">
                      <div className={cn('w-1 shrink-0 self-stretch rounded-full', levelBarClass(item.level))} />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <Badge variant={levelBadgeVariant(item.level)}>{formatLevelLabel(item.level)}</Badge>
                          <Badge variant="outline">{formatSourceLabel(item.source)}</Badge>
                          <span className="font-mono font-semibold text-foreground">{item.shard}</span>
                          {item.room && (
                            <button
                              type="button"
                              onClick={() => onSelectRoom?.(item.room, item.shard)}
                              className="font-mono font-semibold text-sky-600 underline-offset-2 hover:underline dark:text-sky-400"
                            >
                              {item.room}
                            </button>
                          )}
                          <Badge variant="secondary">{formatCategoryLabel(item.category)}</Badge>
                          {item.repeatCount > 1 && (
                            <Badge variant="warning">折叠 ×{item.repeatCount}</Badge>
                          )}
                          {item.seq != null && (
                            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                              序号 #{item.seq}
                            </span>
                          )}
                          {item.gameTick > 0 && (
                            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                              tick {item.gameTick.toLocaleString('zh-CN')}
                            </span>
                          )}
                          <span className="ml-auto font-mono text-[11px] text-muted-foreground tabular-nums">
                            {formatDateTime(item.createdAt)}
                          </span>
                        </div>

                        <p className="break-words text-sm leading-relaxed text-foreground">{item.message}</p>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          去重标识：{item.dedupeKey}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-4 sm:pl-0">
                      {!item.ackedAt ? (
                        <Button type="button" variant="outline" size="xs" onClick={() => ackAlert(item.id)}>
                          <Check className="size-3" />
                          <span>确认</span>
                        </Button>
                      ) : (
                        <Badge variant="secondary">已确认</Badge>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => openQuickMuteDialog(item)}
                      >
                        <BellOff className="size-3" />
                        <span>静默此类</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </TabsContent>

        {/* Sub-tab 2: Mute Rules */}
        <TabsContent value="mutes" className="mt-0 space-y-5">
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="text-sm">新建静默规则</CardTitle>
              <CardDescription>
                默认不屏蔽 P0 紧急告警，除非显式开启「P0 穿透屏蔽」
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={submitInlineMute} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">镜面</label>
                    <Select
                      value={inlineMuteForm.shard || ALL_SENTINEL}
                      onValueChange={v => setInlineMuteForm(prev => ({...prev, shard: v === ALL_SENTINEL ? '' : v}))}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="全部镜面" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL_SENTINEL}>全部镜面</SelectItem>
                        {shards.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">房间</label>
                    <Input
                      value={inlineMuteForm.room}
                      onChange={e => setInlineMuteForm(prev => ({...prev, room: e.target.value}))}
                      placeholder="房间（如 E43N29）"
                      className="font-mono"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">分类</label>
                    <Input
                      value={inlineMuteForm.category}
                      onChange={e => setInlineMuteForm(prev => ({...prev, category: e.target.value}))}
                      placeholder="分类（如 remote）"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">级别</label>
                    <Select
                      value={inlineMuteForm.level || ALL_SENTINEL}
                      onValueChange={v => setInlineMuteForm(prev => ({...prev, level: v === ALL_SENTINEL ? '' : v}))}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="全部级别" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL_SENTINEL}>全部级别</SelectItem>
                        <SelectItem value="warning">警告 (P1)</SelectItem>
                        <SelectItem value="info">信息 (P2)</SelectItem>
                        <SelectItem value="audit">流水 (P3)</SelectItem>
                        <SelectItem value="critical">紧急 (P0)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">时长（分钟）</label>
                    <Input
                      type="number"
                      min="0"
                      value={inlineMuteForm.durationMinutes}
                      onChange={e => setInlineMuteForm(prev => ({...prev, durationMinutes: e.target.value}))}
                      placeholder="0 为永久"
                      className="font-mono"
                    />
                  </div>

                  <div className="flex items-end">
                    <Button type="submit" size="sm" className="w-full">
                      <Plus className="size-3.5" />
                      <span>添加静默规则</span>
                    </Button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">去重键前缀（可选）</label>
                    <Input
                      value={inlineMuteForm.dedupeKey}
                      onChange={e => setInlineMuteForm(prev => ({...prev, dedupeKey: e.target.value}))}
                      placeholder="可选：去重键前缀（如 defense:E49N32）"
                      className="font-mono"
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2 sm:mt-5">
                    <label htmlFor="inline-bypass-p0" className="cursor-pointer text-xs text-foreground">
                      P0 穿透开关：允许此规则屏蔽 P0 紧急告警
                    </label>
                    <Switch
                      id="inline-bypass-p0"
                      checked={inlineMuteForm.bypassCritical}
                      onCheckedChange={checked => setInlineMuteForm(prev => ({...prev, bypassCritical: checked}))}
                    />
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="text-sm">生效中的静默规则</CardTitle>
            </CardHeader>
            <CardContent>
              {!mutes.items.length ? (
                <div className="rounded-lg border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                  暂无静默规则
                </div>
              ) : (
                <div className="space-y-2">
                  {mutes.items.map(rule => (
                    <div
                      key={rule.id}
                      data-mute-id={rule.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/25 px-4 py-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-foreground">{rule.name}</span>
                          {rule.shard && <Badge variant="secondary">{rule.shard}</Badge>}
                          {rule.room && <Badge variant="info">{rule.room}</Badge>}
                          {rule.category && <Badge variant="outline">{formatCategoryLabel(rule.category)}</Badge>}
                          {rule.level && <Badge variant="secondary">{formatLevelLabel(rule.level)}</Badge>}
                          {rule.dedupeKey && <Badge variant="outline">键 {rule.dedupeKey}</Badge>}
                          {rule.bypassCritical && <Badge variant="destructive">屏蔽 P0</Badge>}
                        </div>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          失效时间：{rule.expiresAt ? formatDateTime(rule.expiresAt) : '永久生效'} · 创建于 {formatDateTime(rule.createdAt)}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`删除静默规则 ${rule.name}`}
                        onClick={() => mutes.deleteMute(rule.id)}
                      >
                        <Trash2 className="size-3.5 text-rose-500" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Sub-tab 3: Deliveries */}
        <TabsContent value="deliveries" className="mt-0">
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="text-sm">Bark 推送投递记录</CardTitle>
              <CardDescription>
                展示每次通知投递状态、HTTP 返回码与发送耗时（目标标识已脱敏）
              </CardDescription>
              <CardAction>
                <Button type="button" variant="outline" size="sm" onClick={deliveries.refresh}>
                  刷新记录
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent>
              {!deliveries.items.length ? (
                <div className="rounded-lg border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
                  暂无推送投递记录，可点击右上角「测试推送」验证通道
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>状态 / 通道</TableHead>
                      <TableHead>标题与摘要</TableHead>
                      <TableHead>目标标识</TableHead>
                      <TableHead>HTTP / 耗时</TableHead>
                      <TableHead>时间</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deliveries.items.map(row => {
                      const latencyMs = row.sentAt && row.createdAt
                        ? Math.max(0, new Date(row.sentAt).getTime() - new Date(row.createdAt).getTime())
                        : null;
                      return (
                        <TableRow key={row.id}>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant={deliveryStatusVariant(row.status)}>
                                {deliveryStatusLabel(row.status)}
                              </Badge>
                              <Badge variant="outline">{row.channel}</Badge>
                            </div>
                          </TableCell>
                          <TableCell className="max-w-md whitespace-normal">
                            <div className="font-medium text-foreground">{row.title}</div>
                            {row.bodyPreview && (
                              <div className="truncate text-xs text-muted-foreground">{row.bodyPreview}</div>
                            )}
                            {(row.suppressReason || row.error) && (
                              <div className="text-xs text-amber-600 dark:text-amber-400">
                                {row.suppressReason ? `抑制原因：${row.suppressReason}` : row.error}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {row.targetLabel}
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {row.httpStatus && <Badge variant="secondary">HTTP {row.httpStatus}</Badge>}
                              {row.attempts > 0 && <span className="text-muted-foreground">重试 {row.attempts}</span>}
                              {latencyMs !== null && (
                                <span className="text-emerald-600 dark:text-emerald-400">{formatDurationMs(latencyMs)}</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                            {formatDateTime(row.sentAt || row.createdAt)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Quick Mute Dialog */}
      <Dialog open={muteModalOpen} onOpenChange={setMuteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>静默此类告警</DialogTitle>
            <DialogDescription>
              已自动预填分片、房间、分类与去重键，可根据需要调整持续时长
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitQuickMute} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">规则名称</label>
              <Input
                value={muteForm.name}
                onChange={e => setMuteForm(prev => ({...prev, name: e.target.value}))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">分片</label>
                <Input
                  value={muteForm.shard}
                  onChange={e => setMuteForm(prev => ({...prev, shard: e.target.value}))}
                  placeholder="留空匹配全部"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">房间</label>
                <Input
                  value={muteForm.room}
                  onChange={e => setMuteForm(prev => ({...prev, room: e.target.value.toUpperCase()}))}
                  placeholder="留空匹配全部"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">分类</label>
                <Input
                  value={muteForm.category}
                  onChange={e => setMuteForm(prev => ({...prev, category: e.target.value}))}
                  placeholder="留空匹配全部"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">持续时长（分钟，0为永久）</label>
                <Input
                  type="number"
                  min="0"
                  value={muteForm.durationMinutes}
                  onChange={e => setMuteForm(prev => ({...prev, durationMinutes: e.target.value}))}
                  className="font-mono"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">去重键前缀</label>
              <Input
                value={muteForm.dedupeKey}
                onChange={e => setMuteForm(prev => ({...prev, dedupeKey: e.target.value}))}
                className="font-mono"
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="modal-bypass-p0"
                checked={muteForm.bypassCritical}
                onCheckedChange={checked => setMuteForm(prev => ({...prev, bypassCritical: Boolean(checked)}))}
              />
              <label htmlFor="modal-bypass-p0" className="cursor-pointer text-xs text-foreground">
                允许屏蔽 P0 紧急告警
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setMuteModalOpen(false)}>
                取消
              </Button>
              <Button type="submit" size="sm">保存静默规则</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
