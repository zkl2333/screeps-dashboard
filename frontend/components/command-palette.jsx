import {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Globe,
  Map as MapIcon,
  MapPin,
  RefreshCw,
  Sun,
} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {NAV_ITEMS} from '@/components/app-sidebar';
import {evaluateRoomAlertState} from '@/lib/selectors';

export function CommandPalette({
  open,
  onClose,
  rooms = [],
  shards = [],
  onSelectRoom,
  onOpenPlanSim,
  onSelectView,
  onSelectShard,
  onRefresh,
  onShowUnackedAlerts,
  onToggleTheme,
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) {
      setQuery('');
    }
  }, [open]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [];

    for (const room of rooms) {
      const state = evaluateRoomAlertState(room);
      list.push({
        id: `room:${room.shard}:${room.name}`,
        group: '房间',
        label: room.name,
        sub: `${room.shard} · RCL ${room.rcl}${room.mineral?.type ? ` · 矿 ${room.mineral.type}` : ''}`,
        hint: state.hasNuke ? '在途核弹' : state.hasHostiles ? '敌方单位' : state.lowEnergy ? '能量偏低' : '正常',
        hintVariant: state.hasNuke || state.hasHostiles ? 'destructive' : state.lowEnergy ? 'warning' : 'secondary',
        icon: MapPin,
        keywords: `${room.name} ${room.shard} rcl${room.rcl} ${room.mineral?.type || ''}`,
        run: () => onSelectRoom(room.name, room.shard),
      });
    }

    const trimmedUpper = query.trim().toUpperCase();
    if (/^[EW]\d+[NS]\d+$/.test(trimmedUpper)) {
      const matchedRoom = rooms.find(r => r.name === trimmedUpper);
      const targetShard = matchedRoom?.shard || shards[0] || undefined;
      if (onOpenPlanSim) {
        list.push({
          id: `plansim:${trimmedUpper}`,
          group: '房间规划',
          label: `在规划器中模拟 ${trimmedUpper}`,
          sub: `在沙盒规划模拟器中运行 ${targetShard ? `${targetShard}/` : ''}${trimmedUpper}`,
          hint: '模拟',
          hintVariant: 'success',
          icon: MapIcon,
          keywords: `${trimmedUpper} 规划 模拟 plan sim`,
          run: () => onOpenPlanSim(trimmedUpper, targetShard),
        });
      }
      if (!matchedRoom) {
        list.unshift({
          id: `arbitrary:${trimmedUpper}`,
          group: '查询房间',
          label: `直达房间 ${trimmedUpper}`,
          sub: '按当前/默认镜面查询公开房间对象',
          hint: '任意房',
          hintVariant: 'info',
          icon: MapPin,
          keywords: trimmedUpper,
          run: () => onSelectRoom(trimmedUpper, targetShard),
        });
      }
    }

    for (const nav of NAV_ITEMS) {
      list.push({
        id: `view:${nav.id}`,
        group: '视图',
        label: nav.label,
        sub: `快捷键 ${nav.kbd}`,
        hint: '主视图',
        hintVariant: 'info',
        icon: nav.icon,
        keywords: `${nav.label} ${nav.id} ${nav.kbd}`,
        run: () => onSelectView(nav.id),
      });
    }

    list.push({
      id: 'shard:all',
      group: '镜面',
      label: '全部镜面',
      sub: '取消分片过滤，显示全帝国房间与指标',
      hint: '镜面',
      hintVariant: 'secondary',
      icon: Globe,
      keywords: '全部镜面 all shards',
      run: () => onSelectShard('all'),
    });

    for (const s of shards) {
      list.push({
        id: `shard:${s}`,
        group: '镜面',
        label: `切换至 ${s}`,
        sub: `过滤总览与指标至 ${s}`,
        hint: '镜面',
        hintVariant: 'secondary',
        icon: Globe,
        keywords: `shard ${s} 镜面 切换`,
        run: () => onSelectShard(s),
      });
    }

    list.push(
      {
        id: 'act:refresh',
        group: '快捷操作',
        label: '立即刷新全部数据',
        sub: '重新拉取总览、心跳与告警',
        hint: '操作',
        hintVariant: 'success',
        icon: RefreshCw,
        keywords: '刷新 refresh reload',
        run: () => onRefresh?.(),
      },
      {
        id: 'act:unacked',
        group: '快捷操作',
        label: '仅看未确认告警',
        sub: '跳转到告警中心并筛选未确认事件',
        hint: '操作',
        hintVariant: 'warning',
        icon: AlertTriangle,
        keywords: '未确认 告警 alerts unacked',
        run: () => onShowUnackedAlerts?.(),
      },
      {
        id: 'act:theme',
        group: '快捷操作',
        label: '切换深色 / 浅色外观',
        sub: '在深色锌灰界面与浅色日间界面间切换',
        hint: '外观',
        hintVariant: 'secondary',
        icon: Sun,
        keywords: '主题 theme dark light',
        run: () => onToggleTheme?.(),
      },
    );

    if (!q) return list.slice(0, 24);
    return list
      .filter(item => item.keywords.toLowerCase().includes(q) || item.label.toLowerCase().includes(q))
      .slice(0, 24);
  }, [query, rooms, shards, onSelectRoom, onOpenPlanSim, onSelectView, onSelectShard, onRefresh, onShowUnackedAlerts, onToggleTheme]);

  const grouped = useMemo(() => {
    const groups = new Map();
    for (const item of items) {
      if (!groups.has(item.group)) groups.set(item.group, []);
      groups.get(item.group).push(item);
    }
    return [...groups.entries()];
  }, [items]);

  function handleSelect(item) {
    if (!item) return;
    item.run();
    onClose();
  }

  if (!open) return null;

  return (
    <CommandDialog
      open={open}
      onOpenChange={nextOpen => { if (!nextOpen) onClose(); }}
      title="全局命令面板"
      description="输入房间名、视图或命令，回车直达"
      commandProps={{shouldFilter: false}}
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="输入房间名（如 E43N29）、视图或命令，回车直达…"
      />
      <CommandList>
        {items.length === 0 ? (
          <CommandEmpty>未找到匹配的房间、视图或操作</CommandEmpty>
        ) : (
          grouped.map(([groupName, groupItems]) => (
            <CommandGroup key={groupName} heading={groupName}>
              {groupItems.map(item => {
                const Icon = item.icon;
                return (
                  <CommandItem
                    key={item.id}
                    value={item.id}
                    onSelect={() => handleSelect(item)}
                    className="justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <div className="truncate font-mono text-xs font-semibold text-foreground">
                          {item.label}
                        </div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          {item.sub}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge variant={item.hintVariant}>{item.hint}</Badge>
                      <ArrowRight className="size-3.5 text-muted-foreground" />
                    </div>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ))
        )}
      </CommandList>
    </CommandDialog>
  );
}
