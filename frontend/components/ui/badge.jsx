import {cva} from 'class-variance-authority';
import {cn} from '../../lib/utils.js';

const variants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-border bg-secondary text-muted-foreground',
        outline: 'border-border text-foreground',
        success: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-400',
        warning: 'border-amber-500/30 bg-amber-500/12 text-amber-400',
        destructive: 'border-rose-500/35 bg-rose-500/15 text-rose-400',
        info: 'border-sky-500/30 bg-sky-500/12 text-sky-400',
        violet: 'border-violet-500/30 bg-violet-500/12 text-violet-400',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export function Badge({className, variant, ...props}) {
  return <span className={cn(variants({variant}), className)} {...props} />;
}
