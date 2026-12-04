import { BarChart3, Briefcase, CalendarClock, ClipboardList, KanbanSquare, LayoutDashboard, ScrollText, Settings, Users } from 'lucide-react';
import { useAuth } from '@/stores/auth';
import { SidebarLayout, type NavGroup } from './SidebarLayout';

const NAV: readonly NavGroup[] = [
  { group: 'Work', items: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/pipeline', label: 'Pipeline', icon: KanbanSquare },
    { to: '/jobs', label: 'Vacancies', icon: Briefcase },
    { to: '/candidates', label: 'Candidates', icon: Users },
    { to: '/interviews', label: 'Interviews', icon: CalendarClock },
  ] },
  { group: 'Insight', items: [{ to: '/analytics', label: 'Analytics', icon: BarChart3 }] },
  { group: 'Admin', items: [
    { to: '/team', label: 'Team', icon: ClipboardList, roles: ['HR_ADMIN', 'RECRUITER'] },
    { to: '/audit', label: 'Audit log', icon: ScrollText, roles: ['HR_ADMIN'] },
    { to: '/settings', label: 'Settings', icon: Settings },
  ] },
];

export function StaffLayout() {
  const org = useAuth((s) => s.user?.organization?.name);
  return <SidebarLayout nav={NAV} footer={org} />;
}
