import { Bell, LogOut, Menu as MenuIcon, UserRound, Wifi, WifiOff } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu } from '@/components/ui/Menu';
import { PressFilter } from '@/components/StatusChip';
import { useChangeSync } from '@/hooks/useChangeSync';
import { ROLE_LABEL, excerpt, initials } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { getPage, post } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { Notification } from '@/types/api';

export function Wordmark() {
  return (
    <Link to="/" className="inline-flex items-center gap-2 font-semibold text-lg tracking-[-0.02em] no-underline" aria-label="HireFlow home">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" fill="var(--color-board)" />
        <path d="M9 8v16M9 16h9M18 8v16M23 13l-2 3 2 3" stroke="var(--color-board-type)" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="hidden min-[22.5rem]:inline">HireFlow</span>
    </Link>
  );
}

export function useLogout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    try {
      await post('/auth/logout');
    } finally {
      useAuth.getState().clear(false);
      qc.clear();
      navigate('/login', { replace: true });
    }
  };
}

function SyncIndicator({ state }: { state: string }) {
  if (state === 'live' || state === 'idle') return <span className="visually-hidden" role="status">Live updates connected</span>;
  return (
    <span role="status" className="inline-flex items-center gap-1.5 text-xs muted" title="Changes from other people appear when the connection returns">
      {state === 'offline' ? <WifiOff className="w-4 h-4" aria-hidden /> : <Wifi className="w-4 h-4" aria-hidden />}
      {state === 'offline' ? 'Offline' : 'Reconnecting'}
    </span>
  );
}

export function NotificationBell() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: qk.notifications({ peek: true }), queryFn: () => getPage<Notification>('/notifications', { pageSize: 6 }), refetchInterval: 60_000 });
  const unread = q.data?.meta.unread ?? 0;
  return (
    <Menu
      panelClassName="menu--sheet"
      trigger={(p) => (
        <button type="button" className="btn btn--quiet btn--icon relative" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} {...p}>
          <Bell />
          {unread > 0 && <span className="absolute top-0.5 right-0.5 min-w-4.5 h-4.5 px-1 rounded-full bg-ink text-cotton text-xs leading-4.5 fig text-center">{unread > 9 ? '9+' : unread}</span>}
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between px-2 py-1.5">
            <strong className="text-sm">Notifications</strong>
            {unread > 0 && (
              <button type="button" className="link text-xs" onClick={async () => { await post('/notifications/read-all'); qc.invalidateQueries({ queryKey: ['notifications'] }); }}>
                Mark all read
              </button>
            )}
          </div>
          {q.data?.data.length ? (
            q.data.data.map((n) => (
              <button
                key={n.id}
                type="button"
                role="menuitem"
                className="menu__item !items-start !py-2 !min-h-0"
                onClick={async () => {
                  close();
                  if (!n.isRead) await post(`/notifications/${n.id}/read`).catch(() => undefined).then(() => qc.invalidateQueries({ queryKey: ['notifications'] }));
                  if (n.link) navigate(n.link);
                }}
              >
                <span className="grid gap-0.5">
                  <span className={n.isRead ? 'text-sm' : 'text-sm font-semibold'}>{n.title}</span>
                  <span className="text-xs muted">{excerpt(n.message, 110)}</span>
                </span>
              </button>
            ))
          ) : (
            <p className="text-sm muted px-2 py-3">Nothing new. Updates about applications and interviews appear here.</p>
          )}
          <Link role="menuitem" to={useAuth.getState().user?.role === 'CANDIDATE' ? '/my/notifications' : '/notifications'} className="menu__item justify-center" onClick={close}>
            See all notifications
          </Link>
        </div>
      )}
    </Menu>
  );
}

export function AccountMenu() {
  const user = useAuth((s) => s.user);
  const logout = useLogout();
  if (!user) return null;
  return (
    <Menu
      trigger={(p) => (
        <button type="button" className="btn btn--quiet !px-1.5 gap-2" aria-label="Account menu" {...p}>
          <span className="inline-grid place-items-center w-8 h-8 rounded-full bg-paper-3 text-xs font-semibold" aria-hidden>{initials(user.name)}</span>
          <span className="hidden md:grid text-left leading-tight">
            <span className="text-sm">{user.name}</span>
            <span className="text-xs muted">{ROLE_LABEL[user.role]}</span>
          </span>
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="px-2.5 py-2 text-sm">
            <div className="font-medium">{user.name}</div>
            <div className="muted text-xs">{user.email}</div>
          </div>
          <Link role="menuitem" className="menu__item" to={user.role === 'CANDIDATE' ? '/my/profile' : user.role === 'PLATFORM_ADMIN' ? '/platform/account' : '/settings'} onClick={close}>
            <UserRound className="w-4 h-4" aria-hidden /> {user.role === 'CANDIDATE' ? 'Profile' : 'Account and settings'}
          </Link>
          <button role="menuitem" type="button" className="menu__item" onClick={() => { close(); void logout(); }}>
            <LogOut className="w-4 h-4" aria-hidden /> Sign out
          </button>
        </>
      )}
    </Menu>
  );
}

export function SessionBanner() {
  const expired = useAuth((s) => s.sessionExpired);
  if (!expired) return null;
  return (
    <div className="banner m-4" role="alert">
      Your session expired. <Link to="/login" className="link">Sign in again</Link> to continue.
    </div>
  );
}

/** Keeps route changes animated and moves focus to the new page's heading for screen readers. */
export function AnimatedOutlet() {
  const location = useLocation();
  useEffect(() => {
    const h1 = document.querySelector<HTMLElement>('main h1');
    if (h1) {
      h1.setAttribute('tabindex', '-1');
      h1.focus({ preventScroll: true });
    }
    window.scrollTo({ top: 0 });
  }, [location.pathname]);
  return (
    <div key={location.pathname} className="page-enter">
      <Outlet />
    </div>
  );
}

export function useSync() {
  return useChangeSync();
}

export function MobileNavButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button type="button" className="btn btn--quiet btn--icon lg:hidden" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={onClick}>
      <MenuIcon />
    </button>
  );
}

export function ShellFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <PressFilter />
      {children}
    </>
  );
}

export { SyncIndicator };
export function useDrawer() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  return [open, setOpen] as const;
}
