import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { StatusChip } from '@/components/StatusChip';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextAreaField } from '@/components/ui/Field';
import { EmptyState, ErrorState, QueryState, SkeletonRows } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { useUrlState } from '@/hooks/useUrlState';
import { INTERVIEW_TYPE_LABEL, PIPELINE, STATUS_LABEL, formatDate, formatDateTime, relativeTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { get, getPage, post } from '@/services/api';
import type { InterviewSummary, MyApplication, MyApplicationDetail } from '@/types/api';

const ACTIVE = 'APPLIED,UNDER_REVIEW,SHORTLISTED,INTERVIEW_SCHEDULED,INTERVIEW_COMPLETED,OFFERED';

export function MyApplicationsPage() {
  const [f, set] = useUrlState({ tab: 'active' });
  const params = { status: f.tab === 'active' ? ACTIVE : f.tab === 'closed' ? 'HIRED,REJECTED,WITHDRAWN' : undefined, pageSize: 50 };
  const q = useQuery({ queryKey: qk.applications({ mine: true, ...params }), queryFn: () => getPage<MyApplication>('/applications', params) });
  return (
    <>
      <header className="grid gap-1.5 pb-4"><h1>My applications</h1><p className="muted text-sm">Every status change made by a hiring team shows here within moments.</p></header>
      <Tabs label="Application filter" value={f.tab} onChange={(tab) => set({ tab })} tabs={[{ value: 'active', label: 'In progress' }, { value: 'closed', label: 'Closed' }, { value: 'all', label: 'All' }]} />
      <div className="pt-4">
        <QueryState query={q} skeleton={<SkeletonRows rows={4} height={64} />} isEmpty={(r) => r.data.length === 0} empty={<EmptyState title={f.tab === 'closed' ? 'Nothing closed yet' : 'No applications yet'} body="Applications you send on the web or Android app are listed here." action={<ButtonLink to="/my/jobs" variant="primary">Browse vacancies</ButtonLink>} />}>
          {(r) => (
            <ul className="grid gap-3">
              {r.data.map((a) => (
                <li key={a.id}>
                  <Link to={`/my/applications/${a.id}`} className="stock p-4 md:p-5 flex flex-wrap items-center justify-between gap-3 no-underline">
                    <span className="grid gap-0.5 min-w-0">
                      <span className="font-medium">{a.job.title}</span>
                      <span className="text-xs muted">{a.job.organizationName}, applied {formatDate(a.appliedAt)}, updated {relativeTime(a.updatedAt)}</span>
                      {a.nextInterview && <span className="text-xs">Interview {formatDateTime(a.nextInterview.scheduledAt)}</span>}
                    </span>
                    <StatusChip status={a.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </div>
    </>
  );
}

const STEPS = PIPELINE.slice(0, 7);

export function MyApplicationDetailPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: qk.application(id), queryFn: () => get<MyApplicationDetail>(`/applications/${id}`) });
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const withdraw = useMutation({ mutationFn: () => post<MyApplicationDetail>(`/applications/${id}/withdraw`, { reason: reason || undefined }), onSuccess: (d) => { qc.setQueryData(qk.application(id), d); qc.invalidateQueries({ queryKey: ['applications'] }); setOpen(false); } });
  if (q.isPending) return <SkeletonRows rows={6} height={48} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const a = q.data;
  const reached = new Set(a.statusHistory.map((h) => h.to));
  const closed = a.status === 'REJECTED' || a.status === 'WITHDRAWN';
  return (
    <>
      <PageHeader back={{ to: '/my/applications', label: 'My applications' }} title={a.job.title} description={`${a.job.organizationName}, applied ${formatDate(a.appliedAt, a.job.timezone)}`}
        actions={a.canWithdraw && <Button variant="danger" onClick={() => setOpen(true)}>Withdraw</Button>} />
      {params.get('submitted') && <p className="banner mb-6" role="status"><CheckCircle2 aria-hidden className="text-[var(--color-success)]" /> Application sent. The hiring team has been notified.</p>}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-6 content-start">
          <section className="panel p-5 grid gap-4" aria-labelledby="prog-h">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2"><h2 id="prog-h">Progress</h2><StatusChip status={a.status} /></div>
            {closed ? (
              <p className="text-sm muted">{a.status === 'WITHDRAWN' ? 'You withdrew this application.' : 'The team decided not to move forward with this application. Thank you for applying.'}</p>
            ) : (
              <ol className="grid gap-2">
                {STEPS.map((s) => {
                  const done = reached.has(s);
                  const current = a.status === s;
                  return (
                    <li key={s} className="flex items-center gap-3 text-sm">
                      <span className={`w-5 h-5 rounded-full grid place-items-center border ${done ? 'bg-ink border-ink text-cotton' : 'border-rule-2'}`} aria-hidden>{done && <CheckCircle2 className="w-3.5 h-3.5" />}</span>
                      <span className={current ? 'font-semibold' : done ? '' : 'muted'}>{STATUS_LABEL[s]}{current && <span className="visually-hidden"> (current stage)</span>}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
          <section className="panel p-5 grid gap-3" aria-labelledby="iv-h">
            <h2 id="iv-h">Interviews</h2>
            {a.interviews.length ? a.interviews.map((i) => (
              <div key={i.id} className="grid gap-0.5 rule-b last:border-0 pb-3">
                <span className="font-medium">Round {i.round}: {i.title ?? INTERVIEW_TYPE_LABEL[i.interviewType]} {i.status !== 'SCHEDULED' && <span className="muted font-normal">({i.status.replace('_', ' ').toLowerCase()})</span>}</span>
                <span className="text-sm fig">{formatDateTime(i.scheduledAt)}</span>
                <span className="text-xs muted">{INTERVIEW_TYPE_LABEL[i.interviewType]}, {i.duration} minutes, with {i.interviewers.map((p) => p.name).join(', ')}</span>
                {i.location && <span className="text-xs">{i.location}</span>}
                {i.meetingUrl && i.status === 'SCHEDULED' && <a className="link text-sm inline-flex items-center gap-1 w-fit" href={i.meetingUrl} target="_blank" rel="noreferrer">Join meeting <ExternalLink className="w-3.5 h-3.5" aria-hidden /></a>}
              </div>
            )) : <p className="text-sm muted">No interviews scheduled yet.</p>}
          </section>
        </div>
        <aside className="panel p-5 grid gap-3 content-start" aria-labelledby="hist-h">
          <h2 id="hist-h">History</h2>
          <ol className="grid gap-2 text-sm">{[...a.statusHistory].reverse().map((h, k) => <li key={k} className="flex justify-between gap-3"><span>{h.label}</span><time className="fig text-xs muted" dateTime={h.at}>{formatDate(h.at)}</time></li>)}</ol>
          {a.coverLetter && <details className="text-sm"><summary className="cursor-pointer link w-fit">Your cover letter</summary><p className="whitespace-pre-line pt-2 muted">{a.coverLetter}</p></details>}
        </aside>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Withdraw this application?" description="The hiring team is told you withdrew and any booked interviews are cancelled. This cannot be undone."
        footer={<><Button onClick={() => setOpen(false)}>Keep application</Button><Button variant="danger-solid" loading={withdraw.isPending} onClick={() => withdraw.mutate()}>Withdraw</Button></>}>
        <TextAreaField label="Reason (optional, shared with the team)" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        {withdraw.isError && <ErrorState error={withdraw.error} />}
      </Dialog>
    </>
  );
}

export function MyInterviewsPage() {
  const [f, set] = useUrlState({ tab: 'upcoming' });
  const params = f.tab === 'upcoming' ? { status: 'SCHEDULED', from: new Date(Date.now() - 3600_000).toISOString(), pageSize: 50 } : { pageSize: 50 };
  const q = useQuery({ queryKey: qk.interviews({ mine: true, tab: f.tab }), queryFn: () => getPage<InterviewSummary>('/interviews', params) });
  return (
    <>
      <header className="grid gap-1.5 pb-4"><h1>Interviews</h1><p className="muted text-sm">Times are shown in your device’s timezone.</p></header>
      <Tabs label="Interview filter" value={f.tab} onChange={(tab) => set({ tab })} tabs={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'all', label: 'All' }]} />
      <div className="pt-4">
        <QueryState query={q} skeleton={<SkeletonRows rows={3} height={72} />} isEmpty={(r) => r.data.length === 0} empty={<EmptyState title="No interviews" body="When a hiring team books an interview, it appears here and you get a notification and an email." />}>
          {(r) => (
            <ul className="grid gap-3">{r.data.map((i) => (
              <li key={i.id} className="stock p-4 md:p-5 grid gap-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2"><Link to={`/my/applications/${i.applicationId}`} className="font-medium no-underline hover:underline">{i.job.title}, round {i.round}</Link><span className="text-xs muted">{i.status.replace('_', ' ').toLowerCase()}</span></div>
                <span className="fig text-sm">{formatDateTime(i.scheduledAt)}</span>
                <span className="text-xs muted">{INTERVIEW_TYPE_LABEL[i.interviewType]}, {i.duration} minutes{i.location ? `, ${i.location}` : ''}</span>
                {i.meetingUrl && i.status === 'SCHEDULED' && <a className="link text-sm w-fit" href={i.meetingUrl} target="_blank" rel="noreferrer">Join link</a>}
              </li>
            ))}</ul>
          )}
        </QueryState>
      </div>
    </>
  );
}
