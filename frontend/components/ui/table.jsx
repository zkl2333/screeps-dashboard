import {cn} from '../../lib/utils.js';

export function Table({className, ...props}) {
  return (
    <div className="relative w-full overflow-x-auto">
      <table className={cn('w-full caption-bottom border-collapse text-xs', className)} {...props} />
    </div>
  );
}

export function TableHeader({className, ...props}) {
  return <thead className={cn('bg-secondary/60 [&_tr]:border-b', className)} {...props} />;
}

export function TableBody(props) {
  return <tbody className="[&_tr:last-child]:border-0" {...props} />;
}

export function TableRow({className, ...props}) {
  return <tr className={cn('border-b border-border transition-colors hover:bg-secondary/50', className)} {...props} />;
}

export function TableHead({className, ...props}) {
  return <th className={cn('h-9 px-3 text-left align-middle text-[11px] font-semibold text-muted-foreground whitespace-nowrap', className)} {...props} />;
}

export function TableCell({className, ...props}) {
  return <td className={cn('px-3 py-2.5 align-middle', className)} {...props} />;
}
