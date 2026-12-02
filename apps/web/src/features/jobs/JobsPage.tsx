import { useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { JobStatusChip } from '@/components/StatusChip';
import { ButtonLink } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, QueryState, SkeletonRows } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { useDebounced } from '@/hooks/useDebounced';
import { useUrlState } from '@/hooks/useUrlState';
import { EMPLOYMENT_LABEL, WORKPLACE_LABEL, formatDate } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { getPage } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { Job } from '@/types/api';

const DEFAULTS = { status: '', q: '', employmentType: '', page: '1', sort: 'newest' };

export function JobsPage() {
  const user = useAuth((s) => s.user);
  const navigate = useNavigate();
  const [f, set] = useUrlState(DEFAULTS);
  const [search, setSearch] = useState(f.q);
  const q = useDebounced(search, 300);
  useEffect(() => {
    if (q !== f.q) set({ q });
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const params = { status: f.status || undefined, q: f.q || undefined, employmentType: f.employmentType || undefined, page: f.page, sort: f.sort, pageSize: 20 };
  const jobs = useQuery({ queryKey: qk.jobs(params), queryFn: () => getPage<Job>('/jobs', params), placeholderData: (p) => p });
  const canManage = user?.role === 'HR_ADMIN' || user?.role === 'RECRUITER';
  return (
    <>
      <PageHeader
        title="Vacancies"
        description={user?.role === 'HIRING_MANAGER' ? 'Vacancies you are assigned to as hiring manager.' : 'Create, publish and track every open position.'}
        actions={canManage && <ButtonLink to="/jobs/new" variant="primary" icon={<Plus aria-hidden />}>New vacancy</ButtonLink>}
      />
      <Tabs
        label="Vacancy status"
        value={f.status as '' | 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED'}
        onChange={(status) => set({ status })}
        tabs={[{ value: '', label: 'All active' }, { value: 'PUBLISHED', label: 'Published' }, { value: 'DRAFT', label: 'Drafts' }, { value: 'UNPUBLISHED', label: 'Unpublished' }, { value: 'ARCHIVED', label: 'Archived' }]}
      />
      <div className="flex flex-wrap gap-3 py-4">
        <label className="relative flex-1 min-w-[220px] max-w-md">
          <span className="visually-hidden">Search vacancies</span>
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 muted" aria-hidden />
          <input className="input !pl-9" type="search" placeholder="Title, skill or location" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label className="w-48">
          <span className="visually-hidden">Employment type</span>
          <select className="select" value={f.employmentType} onChange={(e) => set({ employmentType: e.target.value })}>
            <option value="">Any employment type</option>
            {Object.entries(EMPLOYMENT_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="w-44">
          <span className="visually-hidden">Sort</span>
          <select className="select" value={f.sort} onChange={(e) => set({ sort: e.target.value })}>
            <option value="newest">Newest first</option>
            <option value="deadline">Closing soonest</option>
            <option value="title">Title A–Z</option>
          </select>
        </label>
      </div>
      <QueryState
        query={jobs}
        skeleton={<SkeletonRows rows={6} height={52} />}
        isEmpty={(r) => r.data.length === 0}
        empty={<EmptyState title={f.q || f.status ? 'No vacancies match' : 'No vacancies yet'} body={f.q || f.status ? 'Try another search or status.' : 'Create a vacancy, add the skills it needs, then publish it so candidates can apply on the web and in the Android app.'} action={canManage && !f.q && <ButtonLink to="/jobs/new" variant="primary">New vacancy</ButtonLink>} />}
      >
        {(r) => (
          <div className="panel px-2 overflow-x-auto">
            <table className="table table--stack">
              <thead>
                <tr>
                  <th>Vacancy</th>
                  <th>Status</th>
                  <th>Type</th>
                  <th className="num">Applications</th>
                  <th className="num">In progress</th>
                  <th>Deadline</th>
                </tr>
              </thead>
              <tbody>
                {r.data.map((j) => (
                  <tr key={j.id} data-href onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) navigate(`/jobs/${j.id}`); }}>
                    <td>
                      <Link to={`/jobs/${j.id}`} className="font-medium no-underline hover:underline">{j.title}</Link>
                      <div className="text-xs muted">{[j.department, j.location].filter(Boolean).join(', ')}</div>
                    </td>
                    <td data-label="Status"><JobStatusChip status={j.status} /></td>
                    <td data-label="Type" className="text-sm">{EMPLOYMENT_LABEL[j.employmentType]}, {WORKPLACE_LABEL[j.workplaceType].toLowerCase()}</td>
                    <td data-label="Applications" className="num fig">{j.applicationCount ?? 0}</td>
                    <td data-label="In progress" className="num fig">{j.activeApplicationCount ?? 0}</td>
                    <td data-label="Deadline" className="fig text-sm">{formatDate(j.deadline)}</td>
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
