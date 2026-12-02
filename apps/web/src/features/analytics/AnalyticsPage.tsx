import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { JobStatusChip } from '@/components/StatusChip';
import { EmptyState, QueryState, Skeleton, SkeletonRows } from '@/components/ui/States';
import { useUrlState } from '@/hooks/useUrlState';
import { formatDateTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { get } from '@/services/api';
import type { HiringStats, JobStats, Overview, PipelineStats } from '@/types/api';
import { PipelineBars, StageDurations, WeeklyApplications } from './charts';

const pct = (v: number | null) => (v === null ? '—' : `${v}%`);

export function AnalyticsPage() {
  const [f, set] = useUrlState({ jobId: '' });
  const p = { jobId: f.jobId || undefined };
  const overview = useQuery({ queryKey: qk.analytics('overview', p), queryFn: () => get<Overview>('/analytics/overview', p) });
  const pipeline = useQuery({ queryKey: qk.analytics('pipeline', p), queryFn: () => get<PipelineStats>('/analytics/recruitment-pipeline', p) });
  const hiring = useQuery({ queryKey: qk.analytics('hiring', p), queryFn: () => get<HiringStats>('/analytics/hiring', p) });
  const jobs = useQuery({ queryKey: qk.analytics('jobs'), queryFn: () => get<JobStats[]>('/analytics/jobs') });
  return (
    <>
      <PageHeader
        title="Recruitment analytics"
        description={<>Calculated from your organization's records at request time{overview.data ? `, ${formatDateTime(overview.data.generatedAt, undefined, false)}` : ''}. Small samples move quickly; read rates with their counts.</>}
        actions={
          <label className="w-64"><span className="visually-hidden">Vacancy</span>
            <select className="select" value={f.jobId} onChange={(e) => set({ jobId: e.target.value })}>
              <option value="">All vacancies</option>
              {jobs.data?.map((j) => <option key={j.jobId} value={j.jobId}>{j.title}</option>)}
            </select>
          </label>
        }
      />
      <QueryState query={hiring} skeleton={<div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[92px]" />)}</div>}>
        {(h) => (
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-px bg-rule rounded-[var(--radius-card)] overflow-hidden mb-6" style={{ boxShadow: 'var(--edge-stock)' }}>
            {[
              { l: 'Shortlisting rate', v: pct(h.rates.shortlistingRate), s: `${h.totals.reachedShortlist} of ${h.totals.applications} applications` },
              { l: 'Interview completion', v: pct(h.rates.interviewCompletionRate), s: `${h.interviews.completed} completed, ${h.interviews.noShow} no-show` },
              { l: 'Offers extended', v: String(h.totals.reachedOffer), s: `${pct(h.rates.offerAcceptanceRate)} accepted so far` },
              { l: 'Median time to hire', v: h.timeToHire.medianDays === null ? '—' : `${h.timeToHire.medianDays}d`, s: `${h.totals.hired} hired` },
            ].map((x) => (
              <div key={x.l} className="bg-cotton px-4 py-3.5 grid gap-1">
                <dt className="text-sm muted">{x.l}</dt>
                <dd className="fig text-[1.75rem] leading-none">{x.v}</dd>
                <dd className="text-xs muted">{x.s}</dd>
              </div>
            ))}
          </dl>
        )}
      </QueryState>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="panel p-5 grid gap-3 content-start" aria-labelledby="dist-h">
          <h2 id="dist-h">Pipeline distribution</h2>
          <QueryState query={pipeline} skeleton={<SkeletonRows rows={8} height={24} />} isEmpty={(d) => d.total === 0} empty={<EmptyState title="No applications" body="Distribution appears once applications arrive." />}>
            {(d) => <PipelineBars data={d} />}
          </QueryState>
        </section>
        <section className="panel p-5 grid gap-3 content-start" aria-labelledby="dur-h">
          <h2 id="dur-h">Average days between stages</h2>
          <QueryState query={hiring} skeleton={<SkeletonRows rows={6} height={24} />}>{(h) => <StageDurations data={h.stageDurations} />}</QueryState>
        </section>
        <section className="panel p-5 grid gap-3 content-start xl:col-span-2" aria-labelledby="week-h">
          <h2 id="week-h">Applications per week</h2>
          <QueryState query={hiring} skeleton={<Skeleton className="h-56" />} isEmpty={(h) => h.applicationsPerWeek.length === 0} empty={<EmptyState title="No applications in the last 12 weeks" body="Weekly volume shows here." />}>{(h) => <WeeklyApplications data={h.applicationsPerWeek} />}</QueryState>
        </section>
      </div>
      <section className="panel px-2 pt-4 mt-6 overflow-x-auto" aria-labelledby="jobs-h">
        <h2 id="jobs-h" className="px-3 pb-2">Progress by vacancy</h2>
        <QueryState query={jobs} skeleton={<div className="p-3"><SkeletonRows rows={4} /></div>} isEmpty={(j) => j.length === 0} empty={<div className="px-3"><EmptyState title="No vacancies" body="Create a vacancy to track its progress." /></div>}>
          {(rows) => (
            <table className="table table--stack">
              <thead><tr><th>Vacancy</th><th>Status</th><th className="num">Applications</th><th className="num">In progress</th><th className="num">Shortlisted</th><th className="num">Offers</th><th className="num">Hired / openings</th></tr></thead>
              <tbody>
                {rows.map((j) => (
                  <tr key={j.jobId}>
                    <td><Link to={`/jobs/${j.jobId}`} className="font-medium no-underline hover:underline">{j.title}</Link><div className="text-xs muted">{j.department}</div></td>
                    <td data-label="Status"><JobStatusChip status={j.status} /></td>
                    <td data-label="Applications" className="num fig">{j.applications}</td>
                    <td data-label="In progress" className="num fig">{j.inProgress}</td>
                    <td data-label="Shortlisted" className="num fig">{pct(j.shortlistingRate)}</td>
                    <td data-label="Offers" className="num fig">{j.byStatus.OFFERED}</td>
                    <td data-label="Hired / openings" className="num fig">{j.hired} / {j.openings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </QueryState>
      </section>
    </>
  );
}
