import {cva} from 'class-variance-authority';
import {cn} from '../../lib/utils.js';
const variants=cva('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',{variants:{variant:{default:'border-transparent bg-primary text-primary-foreground',secondary:'border-transparent bg-secondary text-secondary-foreground',outline:'text-foreground',success:'border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',warning:'border-transparent bg-amber-500/15 text-amber-700 dark:text-amber-400',destructive:'border-transparent bg-destructive/15 text-destructive'}},defaultVariants:{variant:'default'}});
export function Badge({className,variant,...props}){return <div className={cn(variants({variant}),className)} {...props}/>}
