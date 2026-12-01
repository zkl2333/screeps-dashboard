import {formatNumber} from '../lib/format.js';

export function KeyValueGrid({items, empty = '暂无数据', labelFormatter = key => key}) {
  const entries = Object.entries(items || {}).sort((a, b) => Number(b[1]) - Number(a[1]));
  if (!entries.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {entries.map(([key, value]) => (
        <div key={key} className="flex items-center justify-between rounded-md border bg-muted/30 px-3 py-2 text-sm">
          <span className="truncate text-muted-foreground">{labelFormatter(key)}</span>
          <span className="ml-3 font-mono font-medium tabular-nums">{formatNumber(value)}</span>
        </div>
      ))}
    </div>
  );
}
