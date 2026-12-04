import { Building2, UserCog } from 'lucide-react';
import { SidebarLayout, type NavGroup } from './SidebarLayout';

const NAV: readonly NavGroup[] = [
  { group: 'Platform', items: [{ to: '/platform/organizations', label: 'Organizations', icon: Building2 }] },
  { group: 'You', items: [{ to: '/platform/account', label: 'Account', icon: UserCog }] },
];

/** Platform administration: organizations and their HR admins, outside any one organization. */
export function PlatformLayout() {
  return <SidebarLayout nav={NAV} footer="Platform administration" />;
}
