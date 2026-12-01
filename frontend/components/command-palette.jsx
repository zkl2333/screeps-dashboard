import * as Headless from '@headlessui/react';
import {
  ArrowPathIcon,
  ArrowRightIcon,
  ExclamationTriangleIcon,
  GlobeAltIcon,
  MagnifyingGlassIcon,
  MapIcon,
  MapPinIcon,
  SunIcon,
} from '@heroicons/react/16/solid';
import {useEffect, useMemo, useState} from 'react';
import {Badge} from './catalyst/badge.jsx';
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
        hintColor: state.hasNuke || state.hasHostiles ? 'rose' : state.lowEnergy ? 'amber' : 'zinc',
        icon: MapPinIcon,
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
          hintColor: 'emerald',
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
          hintColor: 'sky',
          icon: MapPinIcon,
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
        hintColor: 'sky',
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
      hintColor: 'zinc',
      icon: GlobeAltIcon,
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
        hintColor: 'zinc',
        icon: GlobeAltIcon,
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
        hintColor: 'emerald',
        icon: ArrowPathIcon,
        keywords: '刷新 refresh reload',
        run: () => onRefresh?.(),
      },
      {
        id: 'act:unacked',
        group: '快捷操作',
        label: '仅看未确认告警',
        sub: '跳转到告警中心并筛选未确认事件',
        hint: '操作',
        hintColor: 'amber',
        icon: ExclamationTriangleIcon,
        keywords: '未确认 告警 alerts unacked',
        run: () => onShowUnackedAlerts?.(),
      },
      {
        id: 'act:theme',
        group: '快捷操作',
        label: '切换深色 / 浅色外观',
        sub: '在深色锌灰界面与浅色日间界面间切换',
        hint: '外观',
        hintColor: 'zinc',
        icon: SunIcon,
        keywords: '主题 theme dark light',
        run: () => onToggleTheme?.(),
      },
    );

    if (!q) return list.slice(0, 24);
    return list
      .filter(item => item.keywords.toLowerCase().includes(q) || item.label.toLowerCase().includes(q))
      .slice(0, 24);
  }, [query, rooms, shards, onSelectRoom, onOpenPlanSim, onSelectView, onSelectShard, onRefresh, onShowUnackedAlerts, onToggleTheme]);

  function handleSelect(item) {
    if (!item) return;
    item.run();
    onClose();
  }

  if (!open) return null;

  return (
    <Headless.Dialog
      open={open}
      onClose={onClose}
      aria-label="全局命令面板"
      className="fixed inset-0 z-50"
    >
      <Headless.DialogBackdrop
        className="fixed inset-0 bg-zinc-950/60 backdrop-blur-xs"
      />

      <div className="fixed inset-0 overflow-y-auto p-4 pt-[12vh]">
        <Headless.DialogPanel
          className="mx-auto w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-zinc-950/10 dark:bg-zinc-900 dark:ring-white/10"
        >
          <Headless.Combobox
            immediate
            value={null}
            onChange={handleSelect}
          >
            <div className="flex items-center gap-2.5 border-b border-zinc-950/5 px-4 py-3 dark:border-white/10">
              <MagnifyingGlassIcon className="size-4 shrink-0 text-zinc-400" />
              <Headless.ComboboxInput
                autoFocus
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && items.length > 0) {
                    const listbox = e.currentTarget.closest('[role="dialog"]')?.querySelector('[role="listbox"]');
                    const hasActive = Boolean(listbox?.querySelector('[data-focus]'));
                    if (!hasActive) {
                      e.preventDefault();
                      e.stopPropagation();
                      handleSelect(items[0]);
                    }
                  }
                }}
                placeholder="输入房间名（如 E43N29）、视图或命令，回车直达…"
                className="w-full bg-transparent text-sm text-zinc-950 outline-hidden placeholder:text-zinc-500 dark:text-white"
              />
              <kbd className="rounded bg-zinc-950/5 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
                ESC
              </kbd>
            </div>

            <Headless.ComboboxOptions static className="max-h-80 overflow-y-auto p-1.5">
              {!items.length ? (
                <div className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  未找到匹配的房间、视图或操作
                </div>
              ) : (
                items.map(item => {
                  const Icon = item.icon;
                  return (
                    <Headless.ComboboxOption
                      key={item.id}
                      value={item}
                      className={({focus}) =>
                        cn(
                          'flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors',
                          focus
                            ? 'bg-zinc-950/5 text-zinc-950 dark:bg-white/10 dark:text-white'
                            : 'text-zinc-700 dark:text-zinc-300',
                        )
                      }
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Icon className="size-4 shrink-0 text-zinc-400" />
                        <div className="min-w-0">
                          <div className="truncate font-mono text-xs font-semibold text-zinc-950 dark:text-white">
                            {item.label}
                          </div>
                          <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.sub}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge color={item.hintColor}>{item.hint}</Badge>
                        <ArrowRightIcon className="size-3.5 text-zinc-400" />
                      </div>
                    </Headless.ComboboxOption>
                  );
                })
              )}
            </Headless.ComboboxOptions>
          </Headless.Combobox>
        </Headless.DialogPanel>
      </div>
    </Headless.Dialog>
  );
}
