import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Download, EyeOff, FileText, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { SkillList } from '@/components/Skills';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextAreaField } from '@/components/ui/Field';
import { ErrorState, SkeletonRows } from '@/components/ui/States';
import { EDUCATION_LABEL, INTERVIEW_TYPE_LABEL, STATUS_LABEL, formatDate, formatDateTime } from '@/lib/format';
import { DECISIONS } from '@/lib/pipeline';
import { qk } from '@/lib/queryKeys';
import { get, post } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { ApplicationDetail, ApplicationStatus, EvaluationGroup } from '@/types/api';
import { EvaluationSummary } from '../interviews/EvaluationSummary';
import { ScheduleInterviewDialog, StatusChangeDialog } from './dialogs';
import { ScreeningPanel } from './ScreeningPanel';

export function ApplicationDetailPage() {
  const { id = '' } = useParams();
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: qk.application(id), queryFn: () => get<ApplicationDetail>(`/applications/${id}`) });
  const evals = useQuery({ queryKey: qk.evaluations({ applicationId: id }), queryFn: () => get<EvaluationGroup[]>('/evaluations', { applicationId: id }), enabled: Boolean(q.data?.interviews.length) });
  const [to, setTo] = useState<ApplicationStatus | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const [revealOpen, setRevealOpen] = useState(false);
  const [revealReason, setRevealReason] = useState('');
  const reveal = useMutation({
    mutationFn: () => post<ApplicationDetail>(`/applications/${id}/reveal-identity`, { reason: revealReason }),
    onSuccess: (d) => { qc.setQueryData(qk.application(id), d); setRevealOpen(false); },
  });
  const recompute = useMutation({ mutationFn: () => post<ApplicationDetail>(`/applications/${id}/screening/recompute`), onSuccess: (d) => qc.setQueryData(qk.application(id), d) });
  const resume = useMutation({ mutationFn: () => get<{ url: string }>(`/resumes/${q.data?.resumeId}/download`), onSuccess: (r) => window.open(r.url, '_blank', 'noopener') });

  if (q.isPending) return <SkeletonRows rows={10} height={48} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const a = q.data;
  const c = a.candidate;
  const canScreen = user?.role === 'HR_ADMIN' || user?.role === 'RECRUITER';
  const tz = a.job.timezone;
  const moves = a.allowedTransitions.filter((s) => s !== 'INTERVIEW_SCHEDULED' && s !== 'INTERVIEW_COMPLETED');
  const canSchedule = a.allowedTransitions.includes('INTERVIEW_SCHEDULED') || (a.status === 'INTERVIEW_SCHEDULED' && a.allowedTransitions.length > 0);

  return (
    <>
      <PageHeader
        back={{ to: `/pipeline?jobId=${a.job.id}`, label: `${a.job.title} pipeline` }}
        title={c?.displayName ?? 'Application'}
        description={<span className="inline-flex flex-wrap items-center gap-2"><StatusChip status={a.status} /> for <Link className="link" to={`/jobs/${a.job.id}`}>{a.job.title}</Link>, applied {formatDate(a.appliedAt, tz)}{a.attempt > 1 ? ` (attempt ${a.attempt})` : ''}</span>}
        actions={
          <>
            {canSchedule && <Button icon={<CalendarPlus aria-hidden />} onClick={() => setScheduling(true)}>Schedule interview</Button>}
            {moves.filter((s) => !DECISIONS.includes(s)).map((s) => <Button key={s} onClick={() => setTo(s)}>{s === 'APPLIED' ? 'Back to applied' : `Move to ${STATUS_LABEL[s].toLowerCase()}`}</Button>)}
            {moves.includes('OFFERED') && <Button variant="primary" onClick={() => setTo('OFFERED')}>Record offer</Button>}
            {moves.includes('HIRED') && <Button variant="primary" onClick={() => setTo('HIRED')}>Confirm hire</Button>}
            {moves.includes('REJECTED') && <Button variant="danger" onClick={() => setTo('REJECTED')}>Decline</Button>}
          </>
        }
      />

      {a.blind && (
        <div className="banner mb-6">
          <EyeOff aria-hidden />
          <div className="grid gap-1 flex-1 text-sm">
            <strong className="font-medium">Blind screening is on for this stage</strong>
            <span className="muted">Name, contact details and the resume file are hidden while the application is in initial review, so the first read rests on skills and experience. This reduces some bias but cannot guarantee anonymity: employers, schools or project details may still reveal who someone is.</span>
          </div>
          {canScreen && <Button size="sm" onClick={() => setRevealOpen(true)}>Reveal identity</Button>}
        </div>
      )}
      {a.identityReveal.revealed && <p className="text-xs muted mb-4 inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" aria-hidden /> Identity revealed by {a.identityReveal.revealedBy} on {formatDateTime(a.identityReveal.revealedAt, tz)}: {a.identityReveal.reason}</p>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid gap-6 content-start">
          <section className="panel p-5 grid gap-4" aria-labelledby="cand-h">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="grid gap-1">
                <h2 id="cand-h">{c?.blind ? `Candidate ${c.referenceId}` : c?.name}</h2>
                {c?.headline && <p className="text-sm muted">{c.headline}</p>}
              </div>
              <div className="flex gap-2">
                {c && <Link className="btn btn--secondary btn--sm" to={`/candidates/${c.id}`}>Full profile</Link>}
                {a.resumeId && <Button size="sm" icon={<Download aria-hidden />} loading={resume.isPending} onClick={() => resume.mutate()}>Resume</Button>}
              </div>
            </div>
            {resume.isError && <ErrorState error={resume.error} title="The resume could not be opened" />}
            {!c?.blind && c && (
              <dl className="dl">
                <dt>Email</dt><dd><a className="link" href={`mailto:${c.email}`}>{c.email}</a></dd>
                {c.contactInformation?.phone && <><dt>Phone</dt><dd className="fig">{c.contactInformation.phone}</dd></>}
                {c.contactInformation?.location && <><dt>Location</dt><dd>{c.contactInformation.location}</dd></>}
              </dl>
            )}
            {a.resumeHidden && <p className="text-xs muted inline-flex items-center gap-1.5"><FileText className="w-4 h-4" aria-hidden /> A resume is attached and hidden during blind screening.</p>}
            <div className="grid gap-1.5"><span className="label">Skills</span><SkillList skills={c?.skills ?? []} matched={a.screening?.breakdown.skills.matched} /></div>
            <div className="grid md:grid-cols-2 gap-5">
              <div className="grid gap-2 content-start">
                <h3>Experience</h3>
                {c?.experience.length ? c.experience.map((e, i) => (
                  <div key={i} className="text-sm">
                    <div className="font-medium">{e.title}</div>
                    <div className="muted">{e.company}, <span className="fig">{formatDate(e.startDate)}</span> to <span className="fig">{e.current ? 'present' : formatDate(e.endDate)}</span></div>
                    {e.description && <p className="pt-1 text-ink-2">{e.description}</p>}
                  </div>
                )) : <p className="text-sm muted">None listed.</p>}
              </div>
              <div className="grid gap-2 content-start">
                <h3>Education</h3>
                {c?.education.length ? c.education.map((e, i) => (
                  <div key={i} className="text-sm">
                    <div className="font-medium">{e.degree || EDUCATION_LABEL[e.level]}</div>
                    <div className="muted">{e.institution}{e.endYear ? <>, <span className="fig">{e.endYear}</span></> : null}</div>
                  </div>
                )) : <p className="text-sm muted">None listed.</p>}
              </div>
            </div>
            {a.coverLetter && <div className="grid gap-1.5"><h3>Cover letter</h3><p className="text-sm whitespace-pre-line prose-measure">{a.coverLetter}</p></div>}
          </section>

          <section className="panel p-5 grid gap-3" aria-labelledby="int-h">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="int-h">Interviews</h2>
              {canSchedule && <button type="button" className="link text-sm" onClick={() => setScheduling(true)}>Schedule another round</button>}
            </div>
            {a.interviews.length ? (
              <ul className="grid">
                {a.interviews.map((i) => (
                  <li key={i.id} className="rule-b last:border-0">
                    <Link to={`/interviews/${i.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 no-underline">
                      <span className="grid">
                        <span className="text-sm font-medium">Round {i.round}: {i.title ?? INTERVIEW_TYPE_LABEL[i.interviewType]}</span>
                        <span className="text-xs muted">{formatDateTime(i.scheduledAt, tz)}, {i.interviewers.map((p) => p.name).join(', ')}</span>
                      </span>
                      <span className="text-xs muted">{i.status === 'SCHEDULED' ? 'Scheduled' : i.status === 'COMPLETED' ? `Completed, ${i.submittedEvaluations} evaluation${i.submittedEvaluations === 1 ? '' : 's'}` : i.status.replace('_', ' ').toLowerCase()}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm muted">No interviews yet. Shortlist the candidate, then schedule a structured interview.</p>}
            {evals.data && evals.data.some((g) => g.summary?.submitted || g.mine || g.hiddenCount) && <EvaluationSummary groups={evals.data} />}
          </section>
        </div>

        <aside className="grid gap-6 content-start">
          {a.screening?.breakdown && <ScreeningPanel m={a.screening} onRecompute={canScreen ? () => recompute.mutate() : undefined} recomputing={recompute.isPending} />}
          {a.decision && (
            <section className="panel p-5 grid gap-2" aria-labelledby="dec-h">
              <h2 id="dec-h">Decision</h2>
              <p className="text-sm"><strong>{STATUS_LABEL[a.decision.outcome]}</strong> by {a.decision.decidedBy ?? 'a team member'} on {formatDate(a.decision.decidedAt, tz)}</p>
              {a.decision.justification && <p className="text-sm muted">{a.decision.justification}</p>}
            </section>
          )}
          <section className="panel p-5 grid gap-3" aria-labelledby="hist-h">
            <h2 id="hist-h">History</h2>
            <ol className="grid gap-3 border-l border-rule-2 pl-4">
              {[...a.statusHistory].reverse().map((h, i) => (
                <li key={i} className="grid gap-0.5 text-sm relative">
                  <span className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-cotton border border-ink-2" aria-hidden />
                  <span className="font-medium">{STATUS_LABEL[h.to]}</span>
                  <span className="text-xs muted">{formatDateTime(h.at, tz)}{h.changedBy ? `, ${h.automatic ? 'after an action by' : 'by'} ${h.changedBy.name}` : ''}</span>
                  {h.reason && <span className="text-xs text-ink-2">{h.reason}</span>}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>

      <StatusChangeDialog open={Boolean(to)} onClose={() => setTo(null)} applicationId={a.id} version={a.version} to={to} candidateName={c?.displayName} />
      <ScheduleInterviewDialog open={scheduling} onClose={() => setScheduling(false)} applicationId={a.id} candidateName={c?.displayName} />
      <Dialog
        open={revealOpen}
        onClose={() => setRevealOpen(false)}
        title="Reveal candidate identity"
        description="Revealing shows the name, contact details and resume to everyone reviewing this application. Your name, the time and your reason are written to the audit log."
        footer={<><Button onClick={() => setRevealOpen(false)}>Cancel</Button><Button variant="primary" loading={reveal.isPending} disabled={revealReason.trim().length < 5} onClick={() => reveal.mutate()}>Reveal identity</Button></>}
      >
        <TextAreaField label="Reason" required rows={3} help="For example: contact needed to arrange an interview." value={revealReason} onChange={(e) => setRevealReason(e.target.value)} />
        {reveal.isError && <ErrorState error={reveal.error} />}
      </Dialog>
    </>
  );
}
