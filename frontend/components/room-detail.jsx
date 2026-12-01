import {Badge} from './ui/badge.jsx';
import {Card, CardContent, CardHeader, CardTitle} from './ui/card.jsx';
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from './ui/dialog.jsx';
import {Progress} from './ui/progress.jsx';
import {HistoryChart} from './history-chart.jsx';
import {KeyValueGrid} from './key-value-grid.jsx';
import {useRoomDetail} from '../hooks/use-dashboard.js';
import {energyRatio, formatNumber, formatPercent, formatStructureLabel} from '../lib/format.js';

function Summary({room}) {
  const rows = [
    ['控制等级', `RCL ${room.rcl}`],
    ['升级进度', formatPercent(room.progressPercent)],
    ['可用能量', `${room.energyAvailable} / ${room.energyCapacity}`],
    ['储备能量', formatNumber(room.storedEnergy)],
    ['己方 Creep', room.creeps],
    ['敌对 Creep', room.hostileCreeps],
    ['建筑工地', room.constructionSites],
    ['能量源', room.sources],
  ];

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {rows.map(([k, v]) => (
          <div key={k} className="rounded-md border p-3">
            <div className="text-xs text-muted-foreground">{k}</div>
            <div className="mt-1 font-medium tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      <div className="mt-4 space-y-2">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>房间能量</span>
          <span>{Math.round(energyRatio(room))}%</span>
        </div>
        <Progress value={energyRatio(room)} />
      </div>
    </>
  );
}

export function RoomDetail({selection, onOpenChange}) {
  const open = Boolean(selection);
  const {data, history, loading, error} = useRoomDetail(selection?.name, selection?.shard, open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogTitle className="font-mono">{selection?.name}</DialogTitle>
            <Badge variant="outline">{selection?.shard}</Badge>
          </div>
          <DialogDescription>官方房间对象、8 分钟统计与本地采样历史</DialogDescription>
        </DialogHeader>
        {loading && <div className="grid h-64 place-items-center text-sm text-muted-foreground">正在读取房间数据…</div>}
        {error && <div className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>}
        {data && !loading && (
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle>房间概览</CardTitle></CardHeader>
              <CardContent><Summary room={data} /></CardContent>
            </Card>
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>仓库 / 终端资源</CardTitle></CardHeader>
                <CardContent><KeyValueGrid items={data.resources} /></CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>结构数量</CardTitle></CardHeader>
                <CardContent><KeyValueGrid items={data.structures} labelFormatter={formatStructureLabel} /></CardContent>
              </Card>
            </div>
            <Card>
              <CardHeader><CardTitle>储备能量历史</CardTitle></CardHeader>
              <CardContent><HistoryChart history={history} /></CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>官方 8 分钟统计</CardTitle></CardHeader>
              <CardContent><KeyValueGrid items={data.officialStats} /></CardContent>
            </Card>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
