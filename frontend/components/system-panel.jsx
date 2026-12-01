import {useState} from 'react';
import {BellRing, Database, RefreshCw, ShieldCheck, Wifi} from 'lucide-react';
import {Badge} from './ui/badge.jsx';
import {Button} from './ui/button.jsx';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from './ui/card.jsx';
import {Progress} from './ui/progress.jsx';
import {useSystemStatus} from '../hooks/use-hub.js';
import {formatBytes, formatDateTime} from '../lib/format.js';

export function SystemPanel() {
  const {status, loading, error, refresh, sendTestNotification} = useSystemStatus();
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  async function handleTestPush() {
    setTesting(true);
    setTestResult(null);
    try {
      const delivery = await sendTestNotification();
      setTestResult(delivery);
    } catch (e) {
      setTestResult({status: 'failed', error: e.message});
    } finally {
      setTesting(false);
    }
  }

  const ws = status?.ws;
  const poller = status?.poller;
  const storage = status?.storage;
  const bark = status?.config?.bark;
  const quotaPct = poller?.dailyQuotaLimit
    ? Math.min(100, (poller.dailyMemoryCalls / poller.dailyQuotaLimit) * 100)
    : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">系统状态与配额观测</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            WebSocket 链路、Memory API 兜底配额、SQLite 单库体量与 Bark 推送配置状态（凭据严格脱敏）
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={refresh} disabled={loading}>
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
          刷新状态
        </Button>
      </div>

      {error && <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><Wifi className="size-4" />WebSocket 实时连接</CardTitle>
              <CardDescription className="mt-1">0 次 Memory API 配额消耗 · 1~3 秒直达</CardDescription>
            </div>
            <Badge variant={ws?.authenticated ? 'success' : ws?.enabled === false ? 'secondary' : 'warning'}>
              {ws?.enabled === false ? '已关闭' : ws?.authenticated ? '已认证在线' : '重连 / 降级中'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">TCP/WS 连接</span><span>{ws?.connected ? '已建立' : '未连接'}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">累计重连次数</span><span className="tabular-nums">{ws?.reconnectAttempts ?? 0}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">最近连接时间</span><span>{formatDateTime(ws?.lastConnectedAt)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">最近有效帧</span><span>{formatDateTime(ws?.lastMessageAt)}</span></div>
            {ws?.lastError && <div className="rounded bg-destructive/10 p-2 text-xs text-destructive">{ws.lastError}</div>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4" />Memory API 对账配额</CardTitle>
              <CardDescription className="mt-1">`GET /api/user/memory?path=hivemind.outbox`（官方日限 1,440 次）</CardDescription>
            </div>
            <Badge variant={poller?.wsDegraded ? 'warning' : 'success'}>
              {poller?.wsDegraded ? 'WS 断线降级 (5m)' : '低频巡检 (30m)'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">今日已消耗</span>
                <span className="font-mono tabular-nums">
                  {poller?.dailyMemoryCalls ?? 0} / {poller?.dailyQuotaLimit ?? 1440} ({quotaPct.toFixed(1)}%)
                </span>
              </div>
              <Progress value={quotaPct} />
            </div>
            <div className="flex justify-between"><span className="text-muted-foreground">最近巡检时间</span><span>{formatDateTime(poller?.lastPollAt)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">最近触发原因</span><span className="font-mono">{poller?.lastReason || '—'}</span></div>
            {poller?.lastError && <div className="rounded bg-destructive/10 p-2 text-xs text-destructive">{poller.lastError}</div>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><BellRing className="size-4" />Bark 推送通道</CardTitle>
              <CardDescription className="mt-1">凭据仅从环境变量或只读密钥文件加载，界面永不回显</CardDescription>
            </div>
            <Badge variant={bark?.configured ? 'success' : 'secondary'}>
              {bark?.configured ? '已配置' : '未配置'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">脱敏目标标识</span><span className="font-mono">{bark?.targetLabel || 'unconfigured'}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">P0 Bark 级别</span><span className="font-mono">{bark?.criticalLevel || 'timeSensitive'}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Dry-Run 演练模式</span><span>{bark?.dryRun ? '开启（仅入库）' : '关闭'}</span></div>

            <div className="pt-1">
              <Button type="button" size="sm" variant="outline" onClick={handleTestPush} disabled={testing}>
                <BellRing className="size-3.5" />
                {testing ? '发送中…' : '发送测试通知'}
              </Button>
            </div>
            {testResult && (
              <div className="rounded-md border bg-muted/40 p-2.5 text-xs">
                结果：<span className="font-mono font-medium">{testResult.status}</span>
                {testResult.suppressReason && ` (${testResult.suppressReason})`}
                {testResult.error && ` · ${testResult.error}`}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><Database className="size-4" />SQLite 单库存储</CardTitle>
              <CardDescription className="mt-1">WAL 模式 · 零外部时序库</CardDescription>
            </div>
            <Badge variant="outline">{formatBytes(storage?.dbSizeBytes)}</Badge>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {Object.entries(storage?.counts || {}).map(([table, count]) => (
                <div key={table} className="flex items-center justify-between rounded border bg-muted/30 px-2.5 py-1.5">
                  <span className="font-mono text-muted-foreground">{table}</span>
                  <span className="font-mono font-semibold tabular-nums">{count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
