import {cn} from '../lib/utils.js';
export function StatusDot({status='ok'}){return <span className={cn('inline-block size-2 rounded-full',status==='danger'?'bg-destructive':status==='busy'?'bg-amber-500':'bg-emerald-500')}/>}
