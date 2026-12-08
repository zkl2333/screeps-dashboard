import {createContext, useCallback, useContext, useMemo, useState} from 'react';
import {Slot} from 'radix-ui';
import {PanelLeftIcon} from 'lucide-react';
import {cn} from '@/lib/utils';
import {Button} from '@/components/ui/button';
import {Separator} from '@/components/ui/separator';
import {Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle} from '@/components/ui/sheet';

const SidebarContext = createContext(null);

export function useSidebar() {
  const ctx = useContext(SidebarContext);
  if (!ctx) {
    throw new Error('useSidebar must be used within a SidebarProvider.');
  }
  return ctx;
}

export function SidebarProvider({children, className, ...props}) {
  const [openMobile, setOpenMobile] = useState(false);

  const toggleSidebar = useCallback(() => {
    setOpenMobile(prev => !prev);
  }, []);

  const value = useMemo(
    () => ({openMobile, setOpenMobile, toggleSidebar}),
    [openMobile, toggleSidebar],
  );

  return (
    <SidebarContext.Provider value={value}>
      <div
        data-slot="sidebar-wrapper"
        className={cn('flex h-dvh w-full overflow-hidden bg-background text-foreground', className)}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

export function Sidebar({className, children, mobileTitle = '导航菜单', ...props}) {
  const {openMobile, setOpenMobile} = useSidebar();

  return (
    <>
      <aside
        data-slot="sidebar"
        className={cn(
          'hidden h-full w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex',
          className,
        )}
        {...props}
      >
        {children}
      </aside>

      <Sheet open={openMobile} onOpenChange={setOpenMobile}>
        <SheetContent
          side="left"
          className="w-72 bg-sidebar p-0 text-sidebar-foreground lg:hidden"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{mobileTitle}</SheetTitle>
            <SheetDescription>导航菜单</SheetDescription>
          </SheetHeader>
          <div className="flex h-full flex-col">{children}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}

export function SidebarTrigger({className, onClick, ...props}) {
  const {toggleSidebar} = useSidebar();
  return (
    <Button
      data-slot="sidebar-trigger"
      variant="ghost"
      size="icon-sm"
      className={cn('lg:hidden', className)}
      onClick={e => {
        onClick?.(e);
        toggleSidebar();
      }}
      aria-label="打开导航菜单"
      {...props}
    >
      <PanelLeftIcon className="size-4" />
    </Button>
  );
}

export function SidebarInset({className, ...props}) {
  return (
    <div
      data-slot="sidebar-inset"
      className={cn('flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-background', className)}
      {...props}
    />
  );
}

export function SidebarHeader({className, ...props}) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn('flex shrink-0 flex-col gap-2 border-b border-sidebar-border px-3 py-3', className)}
      {...props}
    />
  );
}

export function SidebarFooter({className, ...props}) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn('mt-auto flex shrink-0 flex-col gap-1.5 border-t border-sidebar-border p-3', className)}
      {...props}
    />
  );
}

export function SidebarSeparator({className, ...props}) {
  return (
    <Separator
      data-slot="sidebar-separator"
      className={cn('bg-sidebar-border mx-2 w-auto', className)}
      {...props}
    />
  );
}

export function SidebarContent({className, ...props}) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn('flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 py-3', className)}
      {...props}
    />
  );
}

export function SidebarGroup({className, ...props}) {
  return (
    <div
      data-slot="sidebar-group"
      className={cn('relative flex w-full min-w-0 flex-col px-1', className)}
      {...props}
    />
  );
}

export function SidebarGroupLabel({className, ...props}) {
  return (
    <div
      data-slot="sidebar-group-label"
      className={cn(
        'text-sidebar-foreground/60 flex h-7 shrink-0 items-center px-2 text-[11px] font-medium tracking-wider uppercase',
        className,
      )}
      {...props}
    />
  );
}

export function SidebarGroupContent({className, ...props}) {
  return (
    <div data-slot="sidebar-group-content" className={cn('w-full text-xs', className)} {...props} />
  );
}

export function SidebarMenu({className, ...props}) {
  return (
    <ul data-slot="sidebar-menu" className={cn('flex w-full min-w-0 flex-col gap-0.5', className)} {...props} />
  );
}

export function SidebarMenuItem({className, ...props}) {
  return (
    <li data-slot="sidebar-menu-item" className={cn('group/menu-item relative', className)} {...props} />
  );
}

export function SidebarMenuButton({
  asChild = false,
  isActive = false,
  className,
  ...props
}) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      data-slot="sidebar-menu-button"
      data-active={isActive}
      className={cn(
        "flex w-full items-center gap-2.5 overflow-hidden rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
        isActive
          ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
          : 'text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground',
        "[&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:opacity-80",
        className,
      )}
      {...props}
    />
  );
}

export function SidebarMenuBadge({className, ...props}) {
  return (
    <span
      data-slot="sidebar-menu-badge"
      className={cn('ml-auto flex shrink-0 items-center justify-center text-[11px] tabular-nums', className)}
      {...props}
    />
  );
}
