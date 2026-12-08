import {Progress as ProgressPrimitive} from 'radix-ui';
import {cn} from '@/lib/utils';

export function Progress({className, indicatorClassName, value = 0, ...props}) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={clamped}
      className={cn(
        'bg-primary/15 relative h-1.5 w-full overflow-hidden rounded-full',
        className,
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn('bg-primary h-full w-full flex-1 transition-all', indicatorClassName)}
        style={{transform: `translateX(-${100 - clamped}%)`}}
      />
    </ProgressPrimitive.Root>
  );
}
