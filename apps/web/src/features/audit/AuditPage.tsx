import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, QueryState, SkeletonRows } from '@/components/ui/States';
import { useUrlState } from '@/hooks/useUrlState';
import { ROLE_LABEL, formatDateTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { getPage } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { AuditEntry, Role } from '@/types/api';

const FILTERS = [
  { value: '', label: 'All actions' },
  { value: 'application.decision_recorded', label: 'Hiring decisions' },
  { value: 'application.identity_revealed', label: 'Identity reveals' },
  { value: 'application', label: 'Application changes' },
  { value: 'resume', label: 'Resume access' },
  { value: 'interview', label: 'Interviews' },
  { value: 'evaluation', label: 'Evaluations' },
  { value: 'job', label: 'Vacancies' },
  { value: 'auth', label: 'Sign-ins' },
  { value: 'user', label: 'Team changes' },
];

function describe(v: unknown): string {
  if (!v || typeof v !== 'object') return '';
  return Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== null && x !== undefined && typeof x !== 'object').map(([k, x]) => `${k}: ${String(x)}`).join(', ');
}

export function AuditPage() {
  const tz = useAuth((s) => s.user?.organization?.timezone);
  const [f, set] = useUrlState({ action: '', page: '1' });
  const params = { action: f.action || undefined, page: f.page, pageSize: 50 };
  const q = useQuery({ queryKey: qk.audit(params), queryFn: () => getPage<AuditEntry>('/audit', params), placeholderData: (p) => p });
  return (
    <>
      <PageHeader title="Audit log" description="An append-only record of sensitive actions: decisions, identity reveals, resume downloads, sign-ins and permission changes." />
      <label className="w-64 block pb-4"><span className="visually-hidden">Filter</span>
        <select className="select" value={f.action} onChange={(e) => set({ action: e.target.value })}>{FILTERS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select>
      </label>
      <QueryState query={q} skeleton={<SkeletonRows rows={10} height={40} />} isEmpty={(r) => r.data.length === 0} empty={<EmptyState title="No entries" body="Nothing matches this filter yet." />}>
        {(r) => (
          <div className="panel px-2 overflow-x-auto">
            <table className="table table--stack">
              <thead><tr><th>When</th><th>Action</th><th>Who</th><th>Change</th></tr></thead>
              <tbody>
                {r.data.map((e) => (
                  <tr key={e.id}>
                    <td className="fig text-xs whitespace-nowrap">{formatDateTime(e.timestamp, tz)}</td>
                    <td data-label="Action" className="text-sm"><span className="font-medium">{e.action}</span><div className="text-xs muted">{e.resourceType} <span className="fig">{e.resourceId?.slice(-6)}</span></div></td>
                    <td data-label="Who" className="text-sm">{e.actor?.name ?? 'System'}<div className="text-xs muted">{e.actorRole ? ROLE_LABEL[e.actorRole as Role] : ''}</div></td>
                    <td data-label="Change" className="text-xs max-w-[420px]">
                      {describe(e.previousValues) && <div className="muted">Before: {describe(e.previousValues)}</div>}
                      {describe(e.newValues) && <div>After: {describe(e.newValues)}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-3 pb-3"><Pagination meta={r.meta} onPage={(p) => set({ page: String(p) })} /></div>
          </div>
        )}
      </QueryState>
    </>
  );
}
