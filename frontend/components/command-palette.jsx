import {useEffect, useMemo, useRef, useState} from 'react';
import {AlertTriangle, ArrowRight, Compass, Globe2, MapPin, RefreshCw, Search, Sun} from 'lucide-react';
import {Badge} from './ui/badge.jsx';
import {NAV_ITEMS} from './app-sidebar.jsx';
import {evaluateRoomAlertState} from '../lib/selectors.js';
import {cn} from '../lib/utils.js';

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
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setQuery('');
    setActiveIndex(0);
    const id = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(id);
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
          icon: Compass,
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
      icon: Globe2,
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
        icon: Globe2,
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
        sub: '在深色战术界面与浅色日间界面间切换',
        hint: '外观',
        hintVariant: 'secondary',
        icon: Sun,
        keywords: '主题 theme dark light',
        run: () => onToggleTheme?.(),
      },
    );

    if (!q) return list.slice(0, 24);
    return list.filter(item => item.keywords.toLowerCase().includes(q) || item.label.toLowerCase().includes(q)).slice(0, 24);
  }, [query, rooms, shards, onSelectRoom, onOpenPlanSim, onSelectView, onSelectShard, onRefresh, onShowUnackedAlerts, onToggleTheme]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  function handleKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(i => (items.length ? (i + 1) % items.length : 0));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(i => (items.length ? (i - 1 + items.length) % items.length : 0));
      return;
    }
    if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].run();
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-[12vh] backdrop-blur-xs"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="全局命令面板"
        className="w-[min(540px,92vw)] overflow-hidden rounded-xl border border-border-strong bg-popover shadow-2xl"
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 border-b px-4 py-3">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="输入房间名（如 E43N29）、视图或命令，回车直达…"
            className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">ESC</kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {!items.length ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              未找到匹配的房间、视图或操作
            </div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors',
                    selected ? 'bg-sky-500/15 text-sky-400' : 'text-foreground hover:bg-secondary',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon className="size-4 shrink-0 opacity-80" />
                    <div className="min-w-0">
                      <div className="truncate font-mono text-xs font-semibold">{item.label}</div>
                      <div className="truncate text-[11px] text-muted-foreground">{item.sub}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge variant={item.hintVariant}>{item.hint}</Badge>
                    <ArrowRight className="size-3.5 opacity-50" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
