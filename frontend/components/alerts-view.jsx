import {useMemo, useState} from 'react';
import {
  BellAlertIcon,
  BellSlashIcon,
  CheckCircleIcon,
  CheckIcon,
  PaperAirplaneIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/16/solid';
import {Badge} from './catalyst/badge.jsx';
import {Button} from './catalyst/button.jsx';
import {Checkbox, CheckboxField} from './catalyst/checkbox.jsx';
import {
  Dialog,
  DialogActions,
  DialogBody,
  DialogDescription,
  DialogTitle,
} from './catalyst/dialog.jsx';
import {Divider} from './catalyst/divider.jsx';
import {Field, FieldGroup, Fieldset, Label} from './catalyst/fieldset.jsx';
import {Heading, Subheading} from './catalyst/heading.jsx';
import {Input} from './catalyst/input.jsx';
import {Select} from './catalyst/select.jsx';
import {Switch, SwitchField} from './catalyst/switch.jsx';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from './catalyst/table.jsx';
import {Text} from './catalyst/text.jsx';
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

function levelBadgeColor(level) {
  if (level === 'critical') return 'rose';
  if (level === 'warning') return 'amber';
  if (level === 'info') return 'sky';
  return 'zinc';
}

function levelBarClass(level) {
  if (level === 'critical') return 'bg-rose-500';
  if (level === 'warning') return 'bg-amber-500';
  if (level === 'info') return 'bg-sky-400';
  return 'bg-zinc-500';
}

function deliveryStatusColor(status) {
  if (status === 'sent') return 'emerald';
  if (status === 'failed') return 'rose';
  if (status === 'suppressed') return 'amber';
  return 'zinc';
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

  // Quick mute dialog state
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
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Heading>告警中心</Heading>
          <Text className="mt-1">
            实时订阅 SSE alert 事件并持久化入库，支持去重计数、单条确认与静默规则（当前匹配 {total} 条）
          </Text>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-zinc-950/5 p-0.5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/5 dark:ring-white/10">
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
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <Button type="button" onClick={handleTestPush} disabled={testingPush}>
            <PaperAirplaneIcon data-slot="icon" />
            <span>{testingPush ? '发送测试中…' : '测试推送'}</span>
          </Button>
        </div>
      </div>

      {/* Test Push Feedback */}
      {testResult && (
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 rounded-lg px-4 py-3 text-xs ring-1 ring-inset',
            testResult.status === 'sent'
              ? 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300'
              : testResult.status === 'failed'
                ? 'bg-rose-500/10 text-rose-700 ring-rose-500/25 dark:text-rose-300'
                : 'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-300',
          )}
        >
          <div className="flex items-center gap-2">
            <BellAlertIcon className="size-4 shrink-0" />
            <span>
              测试推送结果：<strong className="font-semibold">{deliveryStatusLabel(testResult.status)}</strong>
              {testResult.targetLabel ? ` · 目标 ${testResult.targetLabel}` : ''}
              {testResult.httpStatus ? ` · HTTP ${testResult.httpStatus}` : ''}
              {testResult.suppressReason ? ` · 原因: ${testResult.suppressReason}` : ''}
              {testResult.error ? ` · ${testResult.error}` : ''}
            </span>
          </div>
          <Button type="button" plain onClick={() => setTestResult(null)}>
            关闭
          </Button>
        </div>
      )}

      {/* Sub-tab 1: Events Stream */}
      {subTab === 'events' && (
        <div className="overflow-hidden rounded-lg bg-zinc-950/[0.02] ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.02] dark:ring-white/10">
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-950/5 px-4 py-3 dark:border-white/10">
            <div className="w-32">
              <Select
                aria-label="按级别筛选"
                value={filters.level}
                onChange={e => setFilters(prev => ({...prev, level: e.target.value}))}
              >
                <option value="all">全部级别</option>
                <option value="critical">紧急 (P0)</option>
                <option value="warning">警告 (P1)</option>
                <option value="info">信息 (P2)</option>
                <option value="audit">流水 (P3)</option>
              </Select>
            </div>

            <div className="w-32">
              <Select
                aria-label="按分片筛选"
                value={filters.shard}
                onChange={e => setFilters(prev => ({...prev, shard: e.target.value}))}
              >
                <option value="all">全部分片</option>
                {shards.map(s => <option key={s} value={s}>{s}</option>)}
              </Select>
            </div>

            <div className="w-32">
              <Select
                aria-label="按确认状态筛选"
                value={filters.acked}
                onChange={e => setFilters(prev => ({...prev, acked: e.target.value}))}
              >
                <option value="all">全部状态</option>
                <option value="unacked">仅未确认</option>
                <option value="acked">仅已确认</option>
              </Select>
            </div>

            <div className="w-36">
              <Select
                aria-label="按来源筛选"
                value={filters.source || 'all'}
                onChange={e => setFilters(prev => ({...prev, source: e.target.value}))}
              >
                <option value="all">全部来源</option>
                <option value="outbox">游戏内发件箱</option>
                <option value="console_error">控制台异常</option>
                <option value="watchdog">分片看门狗</option>
              </Select>
            </div>

            <div className="w-32">
              <Input
                value={filters.room}
                onChange={e => setFilters(prev => ({...prev, room: e.target.value.toUpperCase()}))}
                placeholder="房间如 E43N29"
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
              outline
              className="ml-auto"
              onClick={() => ackAll({shard: filters.shard, level: filters.level})}
            >
              <CheckCircleIcon data-slot="icon" />
              <span>一键全部确认</span>
            </Button>
          </div>

          <div>
            {error && (
              <div className="m-4 rounded-lg bg-rose-500/10 p-3 text-xs text-rose-600 ring-1 ring-rose-500/25 dark:text-rose-300">
                {error}
              </div>
            )}
            {loading && !groupedItems.length && (
              <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">正在加载告警记录…</div>
            )}
            {!loading && !groupedItems.length && (
              <div className="p-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                当前筛选条件下暂无告警事件
              </div>
            )}

            <div className="divide-y divide-zinc-950/5 dark:divide-white/5">
              {groupedItems.map(item => (
                <div
                  key={item.id}
                  data-alert-id={item.id}
                  className={cn(
                    'flex flex-col justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-zinc-950/[0.02] sm:flex-row sm:items-start dark:hover:bg-white/[0.025]',
                    item.ackedAt && 'opacity-55',
                  )}
                >
                  <div className="flex min-w-0 flex-1 gap-3">
                    <div className={cn('w-1 shrink-0 self-stretch rounded-full', levelBarClass(item.level))} />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <Badge color={levelBadgeColor(item.level)}>{formatLevelLabel(item.level)}</Badge>
                        <Badge color="zinc">{formatSourceLabel(item.source)}</Badge>
                        <span className="font-mono font-semibold text-zinc-950 dark:text-white">{item.shard}</span>
                        {item.room && (
                          <button
                            type="button"
                            onClick={() => onSelectRoom?.(item.room, item.shard)}
                            className="font-mono font-semibold text-sky-600 underline-offset-2 hover:underline dark:text-sky-400"
                          >
                            {item.room}
                          </button>
                        )}
                        <Badge color="zinc">{formatCategoryLabel(item.category)}</Badge>
                        {item.repeatCount > 1 && (
                          <Badge color="amber">折叠 ×{item.repeatCount}</Badge>
                        )}
                        {item.seq != null && (
                          <span className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                            序号 #{item.seq}
                          </span>
                        )}
                        {item.gameTick > 0 && (
                          <span className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                            tick {item.gameTick.toLocaleString('zh-CN')}
                          </span>
                        )}
                        <span className="ml-auto font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                          {formatDateTime(item.createdAt)}
                        </span>
                      </div>

                      <p className="break-words text-sm/6 text-zinc-900 dark:text-zinc-100">{item.message}</p>
                      <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        去重标识：{item.dedupeKey}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-4 sm:pl-0">
                    {!item.ackedAt ? (
                      <Button type="button" outline onClick={() => ackAlert(item.id)}>
                        <CheckIcon data-slot="icon" />
                        <span>确认</span>
                      </Button>
                    ) : (
                      <Badge color="zinc">已确认</Badge>
                    )}
                    <Button
                      type="button"
                      plain
                      onClick={() => openQuickMuteDialog(item)}
                    >
                      <BellSlashIcon data-slot="icon" />
                      <span>静默此类</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Mute Rules */}
      {subTab === 'mutes' && (
        <div className="space-y-6">
          <div className="rounded-lg bg-zinc-950/[0.02] p-5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.02] dark:ring-white/10">
            <Subheading>新建静默规则</Subheading>
            <Text className="mt-1">
              默认不屏蔽 P0 紧急告警，除非显式开启「P0 穿透屏蔽」
            </Text>
            <Divider className="my-4" />

            <form onSubmit={submitInlineMute}>
              <Fieldset>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                  <Field>
                    <Label>镜面</Label>
                    <Select
                      value={inlineMuteForm.shard}
                      onChange={e => setInlineMuteForm(prev => ({...prev, shard: e.target.value}))}
                    >
                      <option value="">全部镜面</option>
                      {shards.map(s => <option key={s} value={s}>{s}</option>)}
                    </Select>
                  </Field>

                  <Field>
                    <Label>房间</Label>
                    <Input
                      value={inlineMuteForm.room}
                      onChange={e => setInlineMuteForm(prev => ({...prev, room: e.target.value}))}
                      placeholder="房间（如 E43N29）"
                    />
                  </Field>

                  <Field>
                    <Label>分类</Label>
                    <Input
                      value={inlineMuteForm.category}
                      onChange={e => setInlineMuteForm(prev => ({...prev, category: e.target.value}))}
                      placeholder="分类（如 remote）"
                    />
                  </Field>

                  <Field>
                    <Label>级别</Label>
                    <Select
                      value={inlineMuteForm.level}
                      onChange={e => setInlineMuteForm(prev => ({...prev, level: e.target.value}))}
                    >
                      <option value="">全部级别</option>
                      <option value="warning">警告 (P1)</option>
                      <option value="info">信息 (P2)</option>
                      <option value="audit">流水 (P3)</option>
                      <option value="critical">紧急 (P0)</option>
                    </Select>
                  </Field>

                  <Field>
                    <Label>时长（分钟）</Label>
                    <Input
                      type="number"
                      min="0"
                      value={inlineMuteForm.durationMinutes}
                      onChange={e => setInlineMuteForm(prev => ({...prev, durationMinutes: e.target.value}))}
                      placeholder="0 为永久"
                    />
                  </Field>

                  <div className="flex items-end">
                    <Button type="submit" className="w-full">
                      <PlusIcon data-slot="icon" />
                      <span>添加静默规则</span>
                    </Button>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field>
                    <Label>去重键前缀（可选）</Label>
                    <Input
                      value={inlineMuteForm.dedupeKey}
                      onChange={e => setInlineMuteForm(prev => ({...prev, dedupeKey: e.target.value}))}
                      placeholder="可选：去重键前缀（如 defense:E49N32）"
                    />
                  </Field>

                  <SwitchField className="items-center pt-5">
                    <Label>P0 穿透开关：允许此规则屏蔽 P0 紧急告警</Label>
                    <Switch
                      color="rose"
                      checked={inlineMuteForm.bypassCritical}
                      onChange={checked => setInlineMuteForm(prev => ({...prev, bypassCritical: checked}))}
                    />
                  </SwitchField>
                </div>
              </Fieldset>
            </form>
          </div>

          <div className="rounded-lg bg-zinc-950/[0.02] p-5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.02] dark:ring-white/10">
            <Subheading>生效中的静默规则</Subheading>
            <Divider className="my-3" />

            {!mutes.items.length ? (
              <div className="rounded-lg border border-dashed border-zinc-950/15 p-8 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                暂无静默规则
              </div>
            ) : (
              <div className="space-y-2">
                {mutes.items.map(rule => (
                  <div
                    key={rule.id}
                    data-mute-id={rule.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-zinc-950/[0.02] px-4 py-3 text-xs ring-1 ring-inset ring-zinc-950/5 dark:bg-white/[0.03] dark:ring-white/10"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-zinc-950 dark:text-white">{rule.name}</span>
                        {rule.shard && <Badge color="zinc">{rule.shard}</Badge>}
                        {rule.room && <Badge color="sky">{rule.room}</Badge>}
                        {rule.category && <Badge color="zinc">{formatCategoryLabel(rule.category)}</Badge>}
                        {rule.level && <Badge color="zinc">{formatLevelLabel(rule.level)}</Badge>}
                        {rule.dedupeKey && <Badge color="zinc">键 {rule.dedupeKey}</Badge>}
                        {rule.bypassCritical && <Badge color="rose">屏蔽 P0</Badge>}
                      </div>
                      <div className="text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                        失效时间：{rule.expiresAt ? formatDateTime(rule.expiresAt) : '永久生效'} · 创建于 {formatDateTime(rule.createdAt)}
                      </div>
                    </div>
                    <Button
                      type="button"
                      plain
                      aria-label={`删除静默规则 ${rule.name}`}
                      onClick={() => mutes.deleteMute(rule.id)}
                    >
                      <TrashIcon data-slot="icon" className="text-rose-500" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 3: Deliveries */}
      {subTab === 'deliveries' && (
        <div className="rounded-lg bg-zinc-950/[0.02] p-5 ring-1 ring-inset ring-zinc-950/10 dark:bg-white/[0.02] dark:ring-white/10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Subheading>Bark 推送投递记录</Subheading>
              <Text className="mt-1">
                展示每次通知投递状态、HTTP 返回码与发送耗时（目标标识已脱敏）
              </Text>
            </div>
            <Button type="button" outline onClick={deliveries.refresh}>
              刷新记录
            </Button>
          </div>
          <Divider className="my-4" />

          {!deliveries.items.length ? (
            <div className="rounded-lg border border-dashed border-zinc-950/15 p-10 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
              暂无推送投递记录，可点击右上角「测试推送」验证通道
            </div>
          ) : (
            <Table dense className="[--gutter:--spacing(4)]">
              <TableHead>
                <TableRow>
                  <TableHeader>状态 / 通道</TableHeader>
                  <TableHeader>标题与摘要</TableHeader>
                  <TableHeader>目标标识</TableHeader>
                  <TableHeader>HTTP / 耗时</TableHeader>
                  <TableHeader>时间</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {deliveries.items.map(row => {
                  const latencyMs = row.sentAt && row.createdAt
                    ? Math.max(0, new Date(row.sentAt).getTime() - new Date(row.createdAt).getTime())
                    : null;
                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge color={deliveryStatusColor(row.status)}>
                            {deliveryStatusLabel(row.status)}
                          </Badge>
                          <Badge color="zinc">{row.channel}</Badge>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-md whitespace-normal">
                        <div className="font-medium text-zinc-950 dark:text-white">{row.title}</div>
                        {row.bodyPreview && (
                          <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">{row.bodyPreview}</div>
                        )}
                        {(row.suppressReason || row.error) && (
                          <div className="text-xs text-amber-600 dark:text-amber-400">
                            {row.suppressReason ? `抑制原因：${row.suppressReason}` : row.error}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        {row.targetLabel}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {row.httpStatus && <Badge color="zinc">HTTP {row.httpStatus}</Badge>}
                          {row.attempts > 0 && <span className="text-zinc-500 dark:text-zinc-400">重试 {row.attempts}</span>}
                          {latencyMs !== null && (
                            <span className="text-emerald-600 dark:text-emerald-400">{formatDurationMs(latencyMs)}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                        {formatDateTime(row.sentAt || row.createdAt)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      {/* Quick Mute Dialog (Catalyst Dialog) */}
      <Dialog open={muteModalOpen} onClose={setMuteModalOpen} size="lg">
        <DialogTitle>静默此类告警</DialogTitle>
        <DialogDescription>
          已自动预填分片、房间、分类与去重键，可根据需要调整持续时长
        </DialogDescription>
        <form onSubmit={submitQuickMute}>
          <DialogBody>
            <FieldGroup className="space-y-4">
              <Field>
                <Label>规则名称</Label>
                <Input
                  value={muteForm.name}
                  onChange={e => setMuteForm(prev => ({...prev, name: e.target.value}))}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <Label>分片</Label>
                  <Input
                    value={muteForm.shard}
                    onChange={e => setMuteForm(prev => ({...prev, shard: e.target.value}))}
                    placeholder="留空匹配全部"
                    className="font-mono"
                  />
                </Field>
                <Field>
                  <Label>房间</Label>
                  <Input
                    value={muteForm.room}
                    onChange={e => setMuteForm(prev => ({...prev, room: e.target.value.toUpperCase()}))}
                    placeholder="留空匹配全部"
                    className="font-mono"
                  />
                </Field>
                <Field>
                  <Label>分类</Label>
                  <Input
                    value={muteForm.category}
                    onChange={e => setMuteForm(prev => ({...prev, category: e.target.value}))}
                    placeholder="留空匹配全部"
                    className="font-mono"
                  />
                </Field>
                <Field>
                  <Label>持续时长（分钟，0为永久）</Label>
                  <Input
                    type="number"
                    min="0"
                    value={muteForm.durationMinutes}
                    onChange={e => setMuteForm(prev => ({...prev, durationMinutes: e.target.value}))}
                    className="font-mono"
                  />
                </Field>
              </div>
              <Field>
                <Label>去重键前缀</Label>
                <Input
                  value={muteForm.dedupeKey}
                  onChange={e => setMuteForm(prev => ({...prev, dedupeKey: e.target.value}))}
                  className="font-mono"
                />
              </Field>
              <CheckboxField>
                <Checkbox
                  color="rose"
                  checked={muteForm.bypassCritical}
                  onChange={checked => setMuteForm(prev => ({...prev, bypassCritical: checked}))}
                />
                <Label>允许屏蔽 P0 紧急告警</Label>
              </CheckboxField>
            </FieldGroup>
          </DialogBody>
          <DialogActions>
            <Button type="button" plain onClick={() => setMuteModalOpen(false)}>
              取消
            </Button>
            <Button type="submit">保存静默规则</Button>
          </DialogActions>
        </form>
      </Dialog>
    </div>
  );
}
