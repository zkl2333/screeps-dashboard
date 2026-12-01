import {RefreshCw, Search} from 'lucide-react';
import {Button} from './ui/button.jsx';
import {Input} from './ui/input.jsx';
import {NAV_ITEMS} from './app-sidebar.jsx';
import {cn} from '../lib/utils.js';

export function Header({
  activeView,
  onSelectView,
  loading,
  error,
  onRefresh,
  roomName,
  setRoomName,
  shard,
  setShard,
  shards,
  onSearch,
}) {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
      <div className="flex h-16 items-center gap-3 px-4 md:px-6">
        <div className="hidden md:block">
          <h1 className="text-sm font-semibold">帝国观测与调试指挥台</h1>
          <p className="text-xs text-muted-foreground">官方 API + 实时 WS · SQLite 单库</p>
        </div>
        <div className="font-semibold text-sm md:hidden">Screeps 指挥台</div>
        <form onSubmit={onSearch} className="ml-auto flex min-w-0 items-center gap-2">
          <div className="relative hidden w-56 sm:block">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              value={roomName}
              onChange={e => setRoomName(e.target.value.toUpperCase())}
              className="pl-8"
              placeholder="查询房间 E43N29"
            />
          </div>
          <select
            value={shard}
            onChange={e => setShard(e.target.value)}
            className="h-9 rounded-md border bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          >
            {shards.map(x => <option key={x}>{x}</option>)}
          </select>
          <Button type="button" variant="outline" size="icon" onClick={onRefresh} disabled={loading} title="刷新">
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
          <span
            className={`hidden items-center gap-2 rounded-full px-2 py-1 text-xs lg:flex ${
              error
                ? 'bg-destructive/10 text-destructive'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
            }`}
          >
            <span className={`size-1.5 rounded-full ${error ? 'bg-destructive' : 'bg-emerald-500'}`} />
            {error ? '连接失败' : 'API 在线'}
          </span>
        </form>
      </div>

      <div className="flex gap-1 overflow-x-auto border-t px-2 py-1.5 md:hidden">
        {NAV_ITEMS.map(({id, label, icon: Icon}) => (
          <button
            key={id}
            type="button"
            onClick={() => onSelectView(id)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium',
              activeView === id
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted',
            )}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        ))}
      </div>
    </header>
  );
}
