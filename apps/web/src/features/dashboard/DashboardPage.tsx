import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { StatusChip } from '@/components/StatusChip';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, QueryState, Skeleton, SkeletonRows } from '@/components/ui/States';
import { INTERVIEW_TYPE_LABEL, formatDateTime, relativeTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { get, getPage } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { Activity, ApplicationListItem, InterviewSummary, Overview, PipelineStats } from '@/types/api';
import { PipelineBars } from '../analytics/charts';

const FIGURES: { key: keyof Overview; label: string; to: string }[] = [
  { key: 'activeJobs', label: 'Active vacancies', to: '/jobs?status=PUBLISHED' },
  { key: 'totalApplications', label: 'Applications', to: '/pipeline' },
  { key: 'awaitingReview', label: 'Awaiting review', to: '/pipeline' },
  { key: 'shortlisted', label: 'Shortlisted', to: '/pipeline' },
  { key: 'scheduledInterviews', label: 'Interviews scheduled', to: '/interviews' },
  { key: 'completedInterviews', label: 'Interviews completed', to: '/interviews?status=COMPLETED' },
  { key: 'offers', label: 'Open offers', to: '/pipeline' },
  { key: 'hired', label: 'Hired', to: '/analytics' },
];

export function DashboardPage() {
  const user = useAuth((s) => s.user);
  const tz = user?.organization?.timezone;
  const overview = useQuery({ queryKey: qk.analytics('overview'), queryFn: () => get<Overview>('/analytics/overview') });
  const pipeline = useQuery({ queryKey: qk.analytics('pipeline'), queryFn: () => get<PipelineStats>('/analytics/recruitment-pipeline') });
  const activity = useQuery({ queryKey: qk.analytics('activity'), queryFn: () => get<Activity[]>('/analytics/activity') });
  const upcoming = useQuery({ queryKey: qk.interviews({ upcoming: true }), queryFn: () => getPage<InterviewSummary>('/interviews', { status: 'SCHEDULED', from: new Date(Date.now() - 3600_000).toISOString(), pageSize: 5 }) });
  const review = useQuery({ queryKey: qk.applications({ status: 'APPLIED,UNDER_REVIEW', dash: true }), queryFn: () => getPage<ApplicationListItem>('/applications', { status: 'APPLIED,UNDER_REVIEW', pageSize: 5, sort: 'oldest' }) });
  const canCreate = user?.role === 'HR_ADMIN' || user?.role === 'RECRUITER';

  return (
    <>
      <PageHeader
        title="Recruitment overview"
        description={`${user?.organization?.name ?? ''}. Figures are counted live from your organization's records${user?.role === 'HIRING_MANAGER' ? ' for the vacancies you are assigned to' : ''}.`}
        actions={canCreate && <ButtonLink to="/jobs/new" variant="primary" icon={<Plus aria-hidden />}>New vacancy</ButtonLink>}
      />

      <section aria-labelledby="figures" className="mb-8">
        <h2 id="figures" className="visually-hidden">Key figures</h2>
        <QueryState query={overview} skeleton={<div className="grid grid-cols-2 md:grid-cols-4 gap-3">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-21" />)}</div>}>
          {(o) => (
            <dl className="grid grid-cols-2 md:grid-cols-4 gap-px bg-rule rounded-[var(--radius-card)] overflow-hidden" style={{ boxShadow: 'var(--edge-stock)' }}>
              {FIGURES.map((f) => (
                <div key={f.key} className="relative bg-cotton px-4 py-3.5 grid gap-1 hover:bg-paper transition-colors">
                  <dt className="text-sm muted">
                    {/* The link covers the whole tile; the list keeps dt and dd as direct pairs. */}
                    <Link to={f.to} className="no-underline after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-[var(--color-focus)]">{f.label}</Link>
                  </dt>
                  <dd className="fig text-3xl leading-none text-ink">{o[f.key] as number}</dd>
                </div>
              ))}
            </dl>
          )}
        </QueryState>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="panel p-5 grid gap-4 content-start" aria-labelledby="pipeline-h">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="pipeline-h">Pipeline distribution</h2>
            <Link to="/pipeline" className="link text-sm">Open the board</Link>
          </div>
          <QueryState query={pipeline} skeleton={<SkeletonRows rows={6} height={26} />} isEmpty={(p) => p.total === 0} empty={<EmptyState title="No applications yet" body="When candidates apply, every stage of your pipeline is counted here." />}>
            {(p) => <PipelineBars data={p} />}
          </QueryState>
        </section>

        <section className="panel p-5 grid gap-3 content-start" aria-labelledby="review-h">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="review-h">Waiting longest for review</h2>
            <Link to="/pipeline" className="link text-sm">All</Link>
          </div>
          <QueryState query={review} skeleton={<SkeletonRows rows={4} />} isEmpty={(r) => r.data.length === 0} empty={<EmptyState title="Review queue is clear" body="New applications land here until someone reviews them." />}>
            {(r) => (
              <ul className="grid">
                {r.data.map((a) => (
                  <li key={a.id} className="rule-b last:border-0">
                    <Link to={`/applications/${a.id}`} className="flex items-center justify-between gap-3 py-2.5 no-underline">
                      <span className="grid min-w-0">
                        <span className="text-sm font-medium truncate">{a.candidate?.displayName}</span>
                        <span className="text-xs muted truncate">{a.job.title}, applied {relativeTime(a.appliedAt)}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {a.matchScore !== null && <span className="fig text-sm" title="Explainable match score">{a.matchScore}</span>}
                        <StatusChip status={a.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </section>

        <section className="panel p-5 grid gap-3 content-start" aria-labelledby="upcoming-h">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="upcoming-h">Upcoming interviews</h2>
            <Link to="/interviews" className="link text-sm">Schedule</Link>
          </div>
          <QueryState query={upcoming} skeleton={<SkeletonRows rows={3} />} isEmpty={(r) => r.data.length === 0} empty={<EmptyState title="No interviews booked" body="Shortlist a candidate, then schedule a structured interview from their application." />}>
            {(r) => (
              <ul className="grid">
                {r.data.map((i) => (
                  <li key={i.id} className="rule-b last:border-0">
                    <Link to={`/interviews/${i.id}`} className="grid gap-0.5 py-2.5 no-underline">
                      <span className="text-sm font-medium">{i.candidateName}, {i.job.title}</span>
                      <span className="text-xs muted">{formatDateTime(i.scheduledAt, tz)}, {INTERVIEW_TYPE_LABEL[i.interviewType].toLowerCase()}, {i.duration} min</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </section>

        <section className="panel p-5 grid gap-3 content-start" aria-labelledby="activity-h">
          <h2 id="activity-h">Recent activity</h2>
          <QueryState query={activity} skeleton={<SkeletonRows rows={5} height={32} />} isEmpty={(a) => a.length === 0} empty={<EmptyState title="Nothing yet" body="Applications, decisions and interviews will be listed here as they happen." />}>
            {(items) => (
              <ol className="grid">
                {items.map((a) => (
                  <li key={a.id} className="flex items-baseline justify-between gap-3 py-2 rule-b last:border-0 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium">{a.label}</span>
                      {a.detail && <span className="muted">: {a.detail}</span>}
                      <span className="muted"> by {a.actor}</span>
                    </span>
                    <time className="text-xs muted shrink-0" dateTime={a.timestamp}>{relativeTime(a.timestamp)}</time>
                  </li>
                ))}
              </ol>
            )}
          </QueryState>
        </section>
      </div>
    </>
  );
}
