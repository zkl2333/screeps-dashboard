'use client'

import * as Headless from '@headlessui/react'
import clsx from 'clsx'
import { useState } from 'react'
import { NavbarItem } from './navbar'

function OpenMenuIcon() {
  return (
    <svg data-slot="icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M2 6.75C2 6.33579 2.33579 6 2.75 6H17.25C17.6642 6 18 6.33579 18 6.75C18 7.16421 17.6642 7.5 17.25 7.5H2.75C2.33579 7.5 2 7.16421 2 6.75ZM2 13.25C2 12.8358 2.33579 12.5 2.75 12.5H17.25C17.6642 12.5 18 12.8358 18 13.25C18 13.6642 17.6642 14 17.25 14H2.75C2.33579 14 2 13.6642 2 13.25Z" />
    </svg>
  )
}

function CloseMenuIcon() {
  return (
    <svg data-slot="icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
    </svg>
  )
}

function MobileSidebar({ open, close, children }) {
  return (
    <Headless.Dialog open={open} onClose={close} className="lg:hidden">
      <Headless.DialogBackdrop
        transition
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs transition data-closed:opacity-0 data-enter:duration-300 data-enter:ease-out data-leave:duration-200 data-leave:ease-in"
      />
      <Headless.DialogPanel
        transition
        className="fixed inset-y-0 left-0 z-50 w-full max-w-72 p-2 transition duration-300 ease-in-out data-closed:-translate-x-full"
      >
        <div className="flex h-full flex-col rounded-lg bg-white shadow-xs ring-1 ring-zinc-950/5 dark:bg-zinc-900 dark:ring-white/10">
          <div className="-mb-3 flex items-center justify-between px-4 pt-3">
            <Headless.CloseButton as={NavbarItem} aria-label="关闭导航">
              <CloseMenuIcon />
            </Headless.CloseButton>
          </div>
          {children}
        </div>
      </Headless.DialogPanel>
    </Headless.Dialog>
  )
}

export function SidebarLayout({
  navbar,
  topbar,
  sidebar,
  mobileSidebar,
  mobileBottomNav,
  fullCanvas = false,
  children,
}) {
  const [showSidebar, setShowSidebar] = useState(false)

  return (
    <div className="relative isolate flex min-h-svh w-full bg-white text-zinc-950 max-lg:flex-col lg:h-screen lg:overflow-hidden lg:bg-zinc-100 dark:bg-zinc-900 dark:text-white dark:lg:bg-zinc-950">
      {/* Desktop Left Sidebar: locked to viewport height, never stretched or scrolled */}
      <aside className="hidden lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:overflow-hidden">
        {sidebar}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <MobileSidebar open={showSidebar} close={() => setShowSidebar(false)}>
        {typeof mobileSidebar === 'function' ? mobileSidebar(() => setShowSidebar(false)) : sidebar}
      </MobileSidebar>

      {/* Mobile Top Navbar */}
      <header className="sticky top-0 z-30 flex items-center border-b border-zinc-950/5 bg-white/95 px-3 backdrop-blur lg:hidden dark:border-white/10 dark:bg-zinc-900/95">
        <div className="py-2">
          <NavbarItem onClick={() => setShowSidebar(true)} aria-label="打开导航">
            <OpenMenuIcon />
          </NavbarItem>
        </div>
        <div className="min-w-0 flex-1">{navbar}</div>
      </header>

      {/* Desktop Floating Panel & Content */}
      <div className="flex min-w-0 flex-1 flex-col lg:h-screen lg:overflow-hidden lg:p-2 lg:pl-0">
        <div className="flex min-h-0 flex-1 flex-col lg:overflow-hidden lg:rounded-lg lg:bg-white lg:shadow-xs lg:ring-1 lg:ring-zinc-950/5 dark:lg:bg-zinc-900 dark:lg:ring-white/10">
          {topbar}

          <main
            data-main-scroll="true"
            className={clsx(
              'min-h-0 flex-1',
              fullCanvas
                ? 'flex flex-col overflow-hidden p-3 pb-16 lg:p-4 lg:pb-4'
                : 'px-4 py-5 pb-20 lg:overflow-y-auto lg:px-8 lg:py-6',
            )}
          >
            <div className={clsx(fullCanvas ? 'flex min-h-0 flex-1 flex-col' : 'mx-auto max-w-7xl')}>
              {children}
            </div>
          </main>
        </div>
      </div>

      {/* Mobile Compact Bottom Navigation */}
      {mobileBottomNav}
    </div>
  )
}
