import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { ErrorState, SkeletonRows } from '@/components/ui/States';
import { INTERVIEW_TYPE_LABEL, STATUS_LABEL, formatDateTime, utcToZonedInput, zonedToUtc } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { get, patch } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { EvaluationGroup, InterviewDetail } from '@/types/api';
import { EvaluationForm } from './EvaluationForm';
import { EvaluationSummary } from './EvaluationSummary';

export function InterviewDetailPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const tz = useAuth((s) => s.user?.organization?.timezone) ?? 'UTC';
  const q = useQuery({ queryKey: qk.interview(id), queryFn: () => get<InterviewDetail>(`/interviews/${id}`) });
  const evals = useQuery({ queryKey: qk.evaluations({ interviewId: id }), queryFn: () => get<EvaluationGroup[]>('/evaluations', { interviewId: id }) });
  const [dialog, setDialog] = useState<'reschedule' | 'cancel' | null>(null);
  const [when, setWhen] = useState('');
  const [duration, setDuration] = useState('60');
  const [reason, setReason] = useState('');
  const update = useMutation({
    mutationFn: (body: Record<string, unknown>) => patch<InterviewDetail>(`/interviews/${id}`, body),
    onSuccess: (d) => {
      qc.setQueryData(qk.interview(id), d);
      qc.invalidateQueries({ queryKey: ['interviews'] });
      qc.invalidateQueries({ queryKey: ['application'] });
      setDialog(null);
    },
  });
  if (q.isPending) return <SkeletonRows rows={8} height={48} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const i = q.data;
  const started = new Date(i.scheduledAt).getTime() <= Date.now() + 15 * 60_000;
  const group = evals.data?.[0];
  return (
    <>
      <PageHeader
        back={{ to: `/applications/${i.applicationId}`, label: 'Application' }}
        title={`Round ${i.round}: ${i.title ?? INTERVIEW_TYPE_LABEL[i.interviewType]}`}
        description={<>{i.candidate?.displayName} for <Link to={`/jobs/${i.job.id}`} className="link">{i.job.title}</Link>. {i.status === 'SCHEDULED' ? 'Scheduled' : i.status === 'COMPLETED' ? 'Completed' : i.status === 'NO_SHOW' ? 'Candidate did not attend' : 'Cancelled'}.</>}
        actions={i.status === 'SCHEDULED' && (
          <>
            {(i.canManage || i.isInterviewer) && started && <Button variant="primary" loading={update.isPending} onClick={() => update.mutate({ status: 'COMPLETED' })}>Mark completed</Button>}
            {(i.canManage || i.isInterviewer) && started && <Button onClick={() => update.mutate({ status: 'NO_SHOW' })}>Did not attend</Button>}
            {i.canManage && <Button icon={<CalendarClock aria-hidden />} onClick={() => { setWhen(utcToZonedInput(i.scheduledAt, tz)); setDuration(String(i.duration)); setReason(''); setDialog('reschedule'); }}>Reschedule</Button>}
            {i.canManage && <Button variant="danger" onClick={() => { setReason(''); setDialog('cancel'); }}>Cancel</Button>}
          </>
        )}
      />
      {update.isError && !dialog && <div className="mb-4"><ErrorState error={update.error} title="The interview was not updated" /></div>}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-6 content-start">
          {i.isInterviewer && i.status !== 'CANCELLED' && (
            <section className="panel p-5 md:p-6 grid gap-4" aria-labelledby="eval-h">
              <div className="grid gap-1">
                <h2 id="eval-h">Your evaluation</h2>
                <p className="text-sm muted prose-measure">Score each criterion from what you observed. Colleagues' ratings stay hidden until you submit, so your view is your own.</p>
              </div>
              <EvaluationForm interviewId={i.id} criteria={i.criteria} existing={group?.mine ?? null} canSubmit={started || i.status === 'COMPLETED'} />
            </section>
          )}
          {group && (group.summary?.submitted || group.hiddenCount) ? (
            <section className="panel p-5 grid gap-3" aria-labelledby="panel-h">
              <h2 id="panel-h">Panel evaluations</h2>
              <EvaluationSummary groups={evals.data ?? []} />
            </section>
          ) : null}
          {i.questions.length > 0 && (
            <section className="panel p-5 grid gap-3" aria-labelledby="q-h">
              <h2 id="q-h">Standard questions</h2>
              <ol className="list-decimal pl-5 grid gap-1.5 text-base">{i.questions.map((x) => <li key={x}>{x}</li>)}</ol>
            </section>
          )}
        </div>
        <aside className="grid gap-6 content-start">
          <section className="panel p-5 grid gap-3" aria-labelledby="d-h">
            <h2 id="d-h">Details</h2>
            <dl className="dl">
              <dt>When</dt><dd className="fig">{formatDateTime(i.scheduledAt, tz)}</dd>
              <dt>Duration</dt><dd><span className="fig">{i.duration}</span> minutes</dd>
              <dt>Type</dt><dd>{INTERVIEW_TYPE_LABEL[i.interviewType]}</dd>
              {i.location && <><dt>Location</dt><dd>{i.location}</dd></>}
              {i.meetingUrl && <><dt>Link</dt><dd><a className="link inline-flex items-center gap-1" href={i.meetingUrl} target="_blank" rel="noreferrer">Join meeting <ExternalLink className="w-3.5 h-3.5" aria-hidden /></a></dd></>}
              <dt>Panel</dt><dd>{i.interviewers.map((p) => p.name).join(', ')}</dd>
              <dt>Scheduled by</dt><dd>{i.scheduledBy ?? 'Not recorded'}</dd>
              <dt>Stage</dt><dd>{i.applicationStatus ? STATUS_LABEL[i.applicationStatus] : 'Not available'}</dd>
            </dl>
            {i.notes && <p className="text-sm muted whitespace-pre-line">{i.notes}</p>}
            {i.cancellationReason && <p className="text-sm">Cancelled: {i.cancellationReason}</p>}
            {i.rescheduleHistory.length > 0 && (
              <details className="text-sm"><summary className="cursor-pointer link w-fit">Rescheduled {i.rescheduleHistory.length} time{i.rescheduleHistory.length > 1 ? 's' : ''}</summary>
                <ul className="grid gap-1 pt-2 text-xs muted">{i.rescheduleHistory.map((r, k) => <li key={k}>{formatDateTime(r.from, tz)} to {formatDateTime(r.to, tz)}{r.reason ? `: ${r.reason}` : ''}</li>)}</ul>
              </details>
            )}
          </section>
          <section className="panel p-5 grid gap-3" aria-labelledby="crit-h">
            <h2 id="crit-h">Rubric</h2>
            <ul className="grid gap-2 text-sm">{i.criteria.map((c) => <li key={c.key}><span className="font-medium">{c.label}</span><span className="block muted text-xs">{c.description}</span></li>)}</ul>
          </section>
        </aside>
      </div>
      <Dialog
        open={dialog === 'reschedule'}
        onClose={() => setDialog(null)}
        title="Reschedule interview"
        description={`The candidate and panel are notified. Times are in ${tz}.`}
        footer={<><Button onClick={() => setDialog(null)}>Cancel</Button><Button variant="primary" loading={update.isPending} onClick={() => update.mutate({ scheduledAt: zonedToUtc(when, tz), duration: Number(duration), reason: reason || undefined })}>Reschedule</Button></>}
      >
        <div className="grid gap-2">
          <TextField label="New date and time" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          <SelectField label="Duration" value={duration} onChange={(v) => setDuration(v)} options={[30, 45, 60, 90, 120].map((n) => ({ value: String(n), label: `${n} minutes` }))} />
          <TextAreaField label="Reason (optional)" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          {update.isError && <ErrorState error={update.error} />}
        </div>
      </Dialog>
      <Dialog
        open={dialog === 'cancel'}
        onClose={() => setDialog(null)}
        title="Cancel this interview?"
        description="The candidate and panel are notified. The record stays in the history."
        footer={<><Button onClick={() => setDialog(null)}>Keep it</Button><Button variant="danger-solid" loading={update.isPending} onClick={() => update.mutate({ status: 'CANCELLED', reason: reason || undefined })}>Cancel interview</Button></>}
      >
        <TextAreaField label="Reason (shared with the candidate)" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        {update.isError && <ErrorState error={update.error} />}
      </Dialog>
    </>
  );
}
