import * as DialogPrimitive from '@radix-ui/react-dialog';
import {X} from 'lucide-react';
import {cn} from '../../lib/utils.js';
export const Dialog=DialogPrimitive.Root; export const DialogTrigger=DialogPrimitive.Trigger;
export function DialogContent({className,children,...props}){return <DialogPrimitive.Portal><DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50"/><DialogPrimitive.Content className={cn('fixed left-1/2 top-1/2 z-50 grid max-h-[90vh] w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-lg border bg-background p-6 shadow-lg',className)} {...props}>{children}<DialogPrimitive.Close className="absolute right-4 top-4 rounded-sm p-1 text-muted-foreground hover:bg-accent hover:text-foreground"><X className="h-4 w-4"/></DialogPrimitive.Close></DialogPrimitive.Content></DialogPrimitive.Portal>}
export function DialogHeader({className,...props}){return <div className={cn('flex flex-col space-y-1.5',className)} {...props}/>}
export function DialogTitle({className,...props}){return <DialogPrimitive.Title className={cn('text-lg font-semibold',className)} {...props}/>}
export function DialogDescription({className,...props}){return <DialogPrimitive.Description className={cn('text-sm text-muted-foreground',className)} {...props}/>}
