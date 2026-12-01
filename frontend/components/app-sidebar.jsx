import {Bell, LayoutDashboard, Server, Terminal} from 'lucide-react';
import {cn} from '../lib/utils.js';

export const NAV_ITEMS = [
  {id: 'overview', label: '总览', icon: LayoutDashboard},
  {id: 'alerts', label: '告警与发件箱', icon: Bell},
  {id: 'console', label: '实时控制台', icon: Terminal},
  {id: 'system', label: '系统状态', icon: Server},
];

export function AppSidebar({activeView, onSelectView, unackedCritical = 0, unackedWarning = 0}) {
  const badgeCount = unackedCritical + unackedWarning;

  return (
    <aside className="hidden w-60 shrink-0 border-r bg-sidebar md:flex md:flex-col">
      <div className="flex h-16 items-center gap-3 border-b px-5">
        <div className="grid size-8 place-items-center rounded-md bg-primary text-sm font-bold text-primary-foreground">
          S
        </div>
        <div>
          <div className="text-sm font-semibold">Screeps</div>
          <div className="text-xs text-muted-foreground">统一指挥台</div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {NAV_ITEMS.map(({id, label, icon: Icon}) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectView(id)}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                active
                  ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground/75 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground',
              )}
            >
              <span className="flex items-center gap-3">
                <Icon className="size-4" />
                {label}
              </span>
              {id === 'alerts' && badgeCount > 0 && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                    unackedCritical > 0
                      ? 'bg-destructive text-white'
                      : 'bg-amber-500/20 text-amber-400',
                  )}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t p-4 text-xs text-muted-foreground">
        <div className="mb-1 flex items-center gap-2">
          <span className="size-2 rounded-full bg-emerald-500" />
          上游绝对只读
        </div>
        <p>凭据仅保存在服务端，不返回浏览器</p>
      </div>
    </aside>
  );
}
