import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { SkillList } from '@/components/Skills';
import { StatusChip } from '@/components/StatusChip';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, QueryState, SkeletonRows } from '@/components/ui/States';
import { useDebounced } from '@/hooks/useDebounced';
import { useUrlState } from '@/hooks/useUrlState';
import { PIPELINE, STATUS_LABEL, relativeTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { getPage } from '@/services/api';
import type { CandidateListItem, Job } from '@/types/api';

export function CandidatesPage() {
  const [f, set] = useUrlState({ q: '', jobId: '', status: '', skill: '', page: '1' });
  const [search, setSearch] = useState(f.q);
  const q = useDebounced(search, 300);
  useEffect(() => { if (q !== f.q) set({ q }); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const jobs = useQuery({ queryKey: qk.jobs({ board: true }), queryFn: () => getPage<Job>('/jobs', { pageSize: 100 }) });
  const params = { q: f.q || undefined, jobId: f.jobId || undefined, status: f.status || undefined, skill: f.skill || undefined, page: f.page, pageSize: 20 };
  const list = useQuery({ queryKey: qk.candidates(params), queryFn: () => getPage<CandidateListItem>('/candidates', params), placeholderData: (p) => p });
  return (
    <>
      <PageHeader title="Candidates" description="Everyone who applied to your vacancies. Names stay hidden while every one of a person's applications is in blind screening." />
      <div className="flex flex-wrap gap-3 pb-4">
        <label className="relative flex-1 min-w-[220px] max-w-sm">
          <span className="visually-hidden">Search candidates</span>
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 muted" aria-hidden />
          <input className="input !pl-9" type="search" placeholder="Skill, headline or reference" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label className="w-56"><span className="visually-hidden">Vacancy</span>
          <select className="select" value={f.jobId} onChange={(e) => set({ jobId: e.target.value })}>
            <option value="">All vacancies</option>
            {jobs.data?.data.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
          </select>
        </label>
        <label className="w-52"><span className="visually-hidden">Stage</span>
          <select className="select" value={f.status} onChange={(e) => set({ status: e.target.value })}>
            <option value="">Any stage</option>
            {PIPELINE.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
      </div>
      <QueryState query={list} skeleton={<SkeletonRows rows={6} height={60} />} isEmpty={(r) => r.data.length === 0} empty={<EmptyState title="No candidates found" body={f.q || f.jobId || f.status ? 'Try a broader search or another vacancy.' : 'Candidates appear once they apply to one of your published vacancies.'} />}>
        {(r) => (
          <div className="panel px-2 overflow-x-auto">
            <table className="table table--stack">
              <thead><tr><th>Candidate</th><th>Skills</th><th className="num">Applications</th><th>Latest stage</th><th>Last activity</th></tr></thead>
              <tbody>
                {r.data.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link to={`/candidates/${c.id}`} className="font-medium no-underline hover:underline">{c.displayName}</Link>
                      <div className="text-xs muted">{c.blind ? `${c.headline ?? 'No headline'}, identity hidden` : c.headline ?? c.email}</div>
                    </td>
                    <td data-label="Skills"><SkillList skills={c.skills} max={4} /></td>
                    <td data-label="Applications" className="num fig">{c.applicationCount}</td>
                    <td data-label="Latest stage"><StatusChip status={c.latestStatus} /></td>
                    <td data-label="Last activity" className="text-sm muted">{relativeTime(c.lastActivity)}</td>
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
