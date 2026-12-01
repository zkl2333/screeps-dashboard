import {ChevronRight} from 'lucide-react';
import {Badge} from './ui/badge.jsx';
import {Progress} from './ui/progress.jsx';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from './ui/table.jsx';
import {StatusDot} from './status-dot.jsx';
import {energyRatio, formatNumber, formatPercent} from '../lib/format.js';

function SpawnStatus({room}) {
  const spawn = room.spawns?.[0];
  if (!spawn) return <span className="text-muted-foreground">无母巢</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <StatusDot status={spawn.spawning ? 'busy' : 'ok'} />
      <span>{spawn.spawning ? `${spawn.name} · ${spawn.spawning}` : `${spawn.name} 空闲`}</span>
    </span>
  );
}

export function RoomsTable({rooms, onSelect}) {
  if (!rooms?.length) return <div className="p-12 text-center text-sm text-muted-foreground">未发现自有房间</div>;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>房间</TableHead>
          <TableHead>RCL / 升级</TableHead>
          <TableHead>能量</TableHead>
          <TableHead>储备</TableHead>
          <TableHead>Creep</TableHead>
          <TableHead>8m 采集</TableHead>
          <TableHead>母巢</TableHead>
          <TableHead className="w-12" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rooms.map(room => (
          <TableRow key={`${room.shard}:${room.name}`} className="cursor-pointer" onClick={() => onSelect(room.name, room.shard)}>
            <TableCell>
              <div className="font-mono font-medium">{room.name}</div>
              <div className="text-xs text-muted-foreground">{room.shard}</div>
            </TableCell>
            <TableCell className="min-w-36">
              <div className="mb-2 flex items-center justify-between">
                <Badge variant="secondary">RCL {room.rcl}</Badge>
                <span className="text-xs tabular-nums text-muted-foreground">{formatPercent(room.progressPercent)}</span>
              </div>
              <Progress value={room.progressPercent} className="h-1.5" />
            </TableCell>
            <TableCell>
              <div className="font-medium tabular-nums">{room.energyAvailable} / {room.energyCapacity}</div>
              <div className="text-xs text-muted-foreground">{Math.round(energyRatio(room))}% 可用</div>
            </TableCell>
            <TableCell className="font-medium tabular-nums">{formatNumber(room.storedEnergy)}</TableCell>
            <TableCell>
              <div className="flex items-center gap-2">
                <StatusDot status={room.hostileCreeps ? 'danger' : 'ok'} />
                <span className="tabular-nums">{room.creeps}</span>
                {room.hostileCreeps > 0 && <Badge variant="destructive">{room.hostileCreeps} 敌对</Badge>}
              </div>
            </TableCell>
            <TableCell className="tabular-nums">{formatNumber(room.officialStats?.energyHarvested)}</TableCell>
            <TableCell className="min-w-40 text-xs"><SpawnStatus room={room} /></TableCell>
            <TableCell><ChevronRight className="size-4 text-muted-foreground" /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
