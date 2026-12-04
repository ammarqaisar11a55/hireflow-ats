import type { ComponentType, ReactNode, SVGProps } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '@/stores/auth';
import type { Role } from '@/types/api';
import { AccountMenu, AnimatedOutlet, MobileNavButton, NotificationBell, SessionBanner, ShellFrame, SyncIndicator, Wordmark, useDrawer, useSync } from './Shell';

export interface NavGroup {
  group: string;
  items: readonly { to: string; label: string; icon: ComponentType<SVGProps<SVGSVGElement>>; roles?: readonly Role[]; end?: boolean }[];
}

/** The signed-in frame shared by staff and platform administration: sidebar on desktop, drawer on phones. */
export function SidebarLayout({ nav: groups, footer }: { nav: readonly NavGroup[]; footer?: ReactNode }) {
  const user = useAuth((s) => s.user);
  const sync = useSync();
  const [open, setOpen] = useDrawer();
  const nav = (
    <nav aria-label="Main" className="grid gap-5 px-3 py-4">
      {groups.map((g) => (
        <div key={g.group} className="grid gap-0.5">
          <p className="label px-3 pb-2">{g.group}</p>
          {g.items
            .filter((i) => !i.roles || (user && i.roles.includes(user.role)))
            .map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="nav-link">
                <Icon aria-hidden /> {label}
              </NavLink>
            ))}
        </div>
      ))}
    </nav>
  );
  return (
    <ShellFrame>
      <div className="min-h-dvh lg:grid lg:grid-cols-[var(--sidebar-w)_minmax(0,1fr)] lg:gap-x-2">
        <aside className="sidebar hidden lg:flex flex-col sticky top-0 h-dvh">
          <div className="h-[var(--topbar-h)] flex items-center px-6 rule-b">
            <Wordmark />
          </div>
          <div className="flex-1 overflow-y-auto">{nav}</div>
          {footer && <p className="px-6 py-4 text-xs muted rule-t">{footer}</p>}
        </aside>
        <div className="scrim fixed inset-0 z-[300] lg:hidden" data-open={open} onClick={() => setOpen(false)} aria-hidden />
        <aside className="drawer sidebar fixed inset-y-0 left-0 z-[310] lg:hidden overflow-y-auto" data-open={open} aria-hidden={!open} {...(open ? {} : { inert: '' })}>
          <div className="h-[var(--topbar-h)] flex items-center px-6 rule-b"><Wordmark /></div>
          {nav}
        </aside>
        <div className="min-w-0 flex flex-col">
          <header className="sticky top-0 z-[200] h-[var(--topbar-h)] flex items-center gap-2 sm:gap-3 px-3 sm:px-4 md:px-6 bg-paper/95 backdrop-blur-sm rule-b">
            <MobileNavButton open={open} onClick={() => setOpen(!open)} />
            <div className="lg:hidden"><Wordmark /></div>
            <div className="flex-1" />
            <SyncIndicator state={sync} />
            <NotificationBell />
            <AccountMenu />
          </header>
          <SessionBanner />
          <main id="main" className="flex-1 w-full max-w-[var(--container)] mx-auto px-4 md:px-8 py-6 md:py-8">
            <AnimatedOutlet />
          </main>
        </div>
      </div>
    </ShellFrame>
  );
}
