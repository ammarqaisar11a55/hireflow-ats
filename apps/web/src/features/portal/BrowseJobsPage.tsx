import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusChip } from '@/components/StatusChip';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, QueryState, Skeleton } from '@/components/ui/States';
import { useDebounced } from '@/hooks/useDebounced';
import { useUrlState } from '@/hooks/useUrlState';
import { EMPLOYMENT_LABEL, WORKPLACE_LABEL, excerpt, formatDate } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { getPage } from '@/services/api';
import type { Job } from '@/types/api';
import { Listbox } from '@/components/ui/Listbox';

export function BrowseJobsPage() {
  const [f, set] = useUrlState({ q: '', employmentType: '', workplaceType: '', location: '', page: '1' });
  const [search, setSearch] = useState(f.q);
  const q = useDebounced(search, 300);
  useEffect(() => { if (q !== f.q) set({ q }); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const params = { q: f.q || undefined, employmentType: f.employmentType || undefined, workplaceType: f.workplaceType || undefined, location: f.location || undefined, page: f.page, pageSize: 12 };
  const jobs = useQuery({ queryKey: qk.jobs({ ...params, portal: true }), queryFn: () => getPage<Job>('/jobs', params), placeholderData: (p) => p });
  return (
    <>
      <header className="grid gap-1.5 pb-6"><h1>Open vacancies</h1><p className="muted text-sm">Vacancies that are accepting applications now.</p></header>
      <div className="flex flex-wrap gap-3 pb-6">
        <label className="relative flex-1 basis-55 min-w-0"><span className="visually-hidden">Search vacancies</span>
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 muted" aria-hidden />
          <input className="input !pl-9" type="search" placeholder="Job title or skill" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <div className="w-full sm:w-44"><Listbox ariaLabel="Employment type" value={f.employmentType} onChange={(v) => set({ employmentType: v })} options={[{ value: '', label: 'Any type' }, ...Object.entries(EMPLOYMENT_LABEL).map(([v, l]) => ({ value: v, label: l }))]} /></div>
        <div className="w-full sm:w-40"><Listbox ariaLabel="Workplace" value={f.workplaceType} onChange={(v) => set({ workplaceType: v })} options={[{ value: '', label: 'Any workplace' }, ...Object.entries(WORKPLACE_LABEL).map(([v, l]) => ({ value: v, label: l }))]} /></div>
      </div>
      <QueryState query={jobs} skeleton={<div className="grid md:grid-cols-2 gap-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-40" />)}</div>} isEmpty={(r) => r.data.length === 0} empty={<EmptyState title="No vacancies match" body="Try fewer filters or a different keyword. New vacancies appear here as soon as they are published." />}>
        {(r) => (
          <>
            <ul className="grid md:grid-cols-2 gap-4">
              {r.data.map((j) => (
                <li key={j.id} className="min-w-0">
                  <Link to={`/my/jobs/${j.id}`} className="stock p-5 grid gap-3 no-underline h-full transition-transform hover:-translate-y-px">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                      <div className="grid gap-0.5"><h2 className="!text-lg">{j.title}</h2><span className="text-sm muted">{j.organizationName}</span></div>
                      {j.myApplication && <StatusChip status={j.myApplication.status} />}
                    </div>
                    <p className="text-sm text-ink-2">{excerpt(j.description)}</p>
                    <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
                      <div><dt className="visually-hidden">Location</dt><dd>{j.location}, {WORKPLACE_LABEL[j.workplaceType].toLowerCase()}</dd></div>
                      <div><dt className="visually-hidden">Type</dt><dd>{EMPLOYMENT_LABEL[j.employmentType]}</dd></div>
                      {j.deadline && <div><dt className="inline muted">Closes </dt><dd className="inline fig">{formatDate(j.deadline)}</dd></div>}
                    </dl>
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination meta={r.meta} onPage={(p) => set({ page: String(p) })} />
          </>
        )}
      </QueryState>
    </>
  );
}
