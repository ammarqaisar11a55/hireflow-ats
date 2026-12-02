import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, QueryState, SkeletonRows } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { useUrlState } from '@/hooks/useUrlState';
import { INTERVIEW_TYPE_LABEL, formatDateTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { getPage } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { InterviewSummary } from '@/types/api';

export function InterviewsPage() {
  const tz = useAuth((s) => s.user?.organization?.timezone);
  const [f, set] = useUrlState({ status: 'SCHEDULED', mine: '', page: '1' });
  const params = { status: f.status || undefined, mine: f.mine || undefined, page: f.page, pageSize: 25 };
  const q = useQuery({ queryKey: qk.interviews(params), queryFn: () => getPage<InterviewSummary>('/interviews', params), placeholderData: (p) => p });
  return (
    <>
      <PageHeader title="Interviews" description={`Structured interviews across your vacancies. Times shown in ${tz ?? 'your timezone'}.`} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs label="Interview status" value={f.status as string} onChange={(status) => set({ status })} tabs={[{ value: 'SCHEDULED', label: 'Upcoming' }, { value: 'COMPLETED', label: 'Completed' }, { value: 'CANCELLED', label: 'Cancelled' }, { value: '', label: 'All' }]} />
        <label className="check"><input type="checkbox" checked={f.mine === 'true'} onChange={(e) => set({ mine: e.target.checked ? 'true' : '' })} /> Only interviews I am on</label>
      </div>
      <div className="pt-4">
        <QueryState query={q} skeleton={<SkeletonRows rows={5} height={52} />} isEmpty={(r) => r.data.length === 0} empty={<EmptyState title="No interviews here" body="Schedule interviews from a shortlisted application. They appear here and in the candidate's web and Android apps." />}>
          {(r) => (
            <div className="panel px-2 overflow-x-auto">
              <table className="table table--stack">
                <thead><tr><th>When</th><th>Candidate</th><th>Vacancy</th><th>Type</th><th>Panel</th><th>Your evaluation</th></tr></thead>
                <tbody>
                  {r.data.map((i) => (
                    <tr key={i.id}>
                      <td className="fig text-sm whitespace-nowrap"><Link to={`/interviews/${i.id}`} className="no-underline hover:underline">{formatDateTime(i.scheduledAt, tz)}</Link></td>
                      <td data-label="Candidate"><Link to={`/interviews/${i.id}`} className="font-medium no-underline hover:underline">{i.candidateName}</Link><div className="text-xs muted">Round {i.round}</div></td>
                      <td data-label="Vacancy" className="text-sm">{i.job.title}</td>
                      <td data-label="Type" className="text-sm">{INTERVIEW_TYPE_LABEL[i.interviewType]}, <span className="fig">{i.duration}</span> min</td>
                      <td data-label="Panel" className="text-sm">{i.interviewers.map((p) => p.name).join(', ')}</td>
                      <td data-label="Your evaluation" className="text-sm">{!i.isInterviewer ? <span className="muted">Not on panel</span> : i.myEvaluationStatus === 'SUBMITTED' ? 'Submitted' : i.myEvaluationStatus === 'DRAFT' ? 'Draft saved' : <span className="font-medium">To do</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-3 pb-3"><Pagination meta={r.meta} onPage={(p) => set({ page: String(p) })} /></div>
            </div>
          )}
        </QueryState>
      </div>
    </>
  );
}
