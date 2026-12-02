import { NavLink } from 'react-router-dom';
import { AccountMenu, AnimatedOutlet, MobileNavButton, NotificationBell, SessionBanner, ShellFrame, SyncIndicator, Wordmark, useDrawer, useSync } from './Shell';

const LINKS = [
  { to: '/my', label: 'Home', end: true },
  { to: '/my/jobs', label: 'Vacancies' },
  { to: '/my/applications', label: 'My applications' },
  { to: '/my/interviews', label: 'Interviews' },
  { to: '/my/profile', label: 'Profile' },
];

export function CandidateLayout() {
  const sync = useSync();
  const [open, setOpen] = useDrawer();
  return (
    <ShellFrame>
      <header className="sticky top-0 z-[200] bg-paper/95 backdrop-blur-sm rule-b">
        <div className="max-w-[1200px] mx-auto h-[var(--topbar-h)] flex items-center gap-2 px-4 md:px-8">
          <MobileNavButton open={open} onClick={() => setOpen(!open)} />
          <Wordmark />
          <nav aria-label="Main" className="hidden lg:flex items-center gap-1 ml-8">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className="topnav-link">
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex-1" />
          <SyncIndicator state={sync} />
          <NotificationBell />
          <AccountMenu />
        </div>
        {open && (
          <nav aria-label="Main" className="lg:hidden grid px-4 pb-3 page-enter">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className="nav-link">
                {l.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>
      <SessionBanner />
      <main id="main" className="max-w-[1200px] mx-auto w-full px-4 md:px-8 py-6 md:py-10">
        <AnimatedOutlet />
      </main>
    </ShellFrame>
  );
}
