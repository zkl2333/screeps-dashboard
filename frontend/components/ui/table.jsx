import {cn} from '../../lib/utils.js';
export function Table({className,...props}){return <div className="relative w-full overflow-auto"><table className={cn('w-full caption-bottom text-sm',className)} {...props}/></div>}
export function TableHeader(props){return <thead className="[&_tr]:border-b" {...props}/>}
export function TableBody(props){return <tbody className="[&_tr:last-child]:border-0" {...props}/>}
export function TableRow({className,...props}){return <tr className={cn('border-b transition-colors hover:bg-muted/50',className)} {...props}/>}
export function TableHead({className,...props}){return <th className={cn('h-11 px-4 text-left align-middle text-xs font-medium text-muted-foreground',className)} {...props}/>}
export function TableCell({className,...props}){return <td className={cn('p-4 align-middle',className)} {...props}/>}
