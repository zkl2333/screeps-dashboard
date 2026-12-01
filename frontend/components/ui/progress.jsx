import {cn} from '../../lib/utils.js';

export function Progress({value = 0, className, barClassName}) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className={cn('relative h-1.5 w-full overflow-hidden rounded-full bg-slate-400/15', className)}>
      <div
        className={cn('h-full rounded-full bg-primary transition-all duration-300', barClassName)}
        style={{width: `${clamped}%`}}
      />
    </div>
  );
}
