import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, MailWarning } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusChip } from '@/components/StatusChip';
import { Button, ButtonLink } from '@/components/ui/Button';
import { EmptyState, QueryState, SkeletonRows } from '@/components/ui/States';
import { INTERVIEW_TYPE_LABEL, formatDateTime, relativeTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { get, getPage, post } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { InterviewSummary, MyApplication, MyProfile, Notification } from '@/types/api';

export function VerifyBanner() {
  const user = useAuth((s) => s.user);
  const resend = useMutation({ mutationFn: () => post('/auth/resend-verification') });
  if (!user || user.isVerified) return null;
  return (
    <div className="banner mb-6" role="status">
      <MailWarning aria-hidden />
      <span className="flex-1 text-sm">Confirm your email address to apply for vacancies. We sent a link to {user.email}.</span>
      {resend.isSuccess ? <span className="text-sm">Sent</span> : <Button size="sm" loading={resend.isPending} onClick={() => resend.mutate()}>Send again</Button>}
    </div>
  );
}

export function PortalHome() {
  const user = useAuth((s) => s.user);
  const profile = useQuery({ queryKey: qk.myProfile, queryFn: () => get<MyProfile>('/candidates/me') });
  const apps = useQuery({ queryKey: qk.applications({ mine: true, active: true }), queryFn: () => getPage<MyApplication>('/applications', { status: 'APPLIED,UNDER_REVIEW,SHORTLISTED,INTERVIEW_SCHEDULED,INTERVIEW_COMPLETED,OFFERED', pageSize: 6 }) });
  const interviews = useQuery({ queryKey: qk.interviews({ mine: true, upcoming: true }), queryFn: () => getPage<InterviewSummary>('/interviews', { status: 'SCHEDULED', from: new Date().toISOString(), pageSize: 5 }) });
  const notes = useQuery({ queryKey: qk.notifications({ home: true }), queryFn: () => getPage<Notification>('/notifications', { pageSize: 5 }) });
  return (
    <>
      <header className="grid gap-1.5 pb-8">
        <h1>Welcome back, {user?.name.split(' ')[0]}</h1>
        <p className="muted text-sm">Your applications and interviews, the same on the web and in the HireFlow Android app.</p>
      </header>
      <VerifyBanner />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid gap-6 content-start">
          <section className="panel p-5 grid gap-3" aria-labelledby="active-h">
            <div className="flex flex-wrap gap-x-3 gap-y-2 items-baseline justify-between"><h2 id="active-h">Active applications</h2><Link className="link text-sm" to="/my/applications">All applications</Link></div>
            <QueryState query={apps} skeleton={<SkeletonRows rows={3} />} isEmpty={(r) => r.data.length === 0} empty={<EmptyState title="No active applications" body="Find a vacancy that fits and apply in a few minutes with your saved profile and resume." action={<ButtonLink to="/my/jobs" variant="primary">Browse vacancies</ButtonLink>} />}>
              {(r) => (
                <ul>{r.data.map((a) => (
                  <li key={a.id} className="rule-b last:border-0"><Link to={`/my/applications/${a.id}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 no-underline">
                    <span className="grid min-w-0"><span className="font-medium truncate">{a.job.title}</span><span className="text-xs muted">{a.job.organizationName}, updated {relativeTime(a.updatedAt)}</span></span>
                    <StatusChip status={a.status} />
                  </Link></li>
                ))}</ul>
              )}
            </QueryState>
          </section>
          <section className="panel p-5 grid gap-3" aria-labelledby="iv-h">
            <h2 id="iv-h">Upcoming interviews</h2>
            <QueryState query={interviews} skeleton={<SkeletonRows rows={2} />} isEmpty={(r) => r.data.length === 0} empty={<p className="text-sm muted">No interviews booked yet. When a team schedules one, it appears here with the time, format and link.</p>}>
              {(r) => <ul>{r.data.map((i) => (
                <li key={i.id} className="rule-b last:border-0 py-3 grid gap-0.5">
                  <span className="font-medium">{i.job.title}, round {i.round}</span>
                  <span className="text-sm fig">{formatDateTime(i.scheduledAt)}</span>
                  <span className="text-xs muted">{INTERVIEW_TYPE_LABEL[i.interviewType]}, {i.duration} minutes{i.meetingUrl ? '' : i.location ? `, ${i.location}` : ''}</span>
                  {i.meetingUrl && <a className="link text-sm w-fit" href={i.meetingUrl} target="_blank" rel="noreferrer">Join link</a>}
                </li>
              ))}</ul>}
            </QueryState>
          </section>
        </div>
        <aside className="grid gap-6 content-start">
          <section className="panel p-5 grid gap-3" aria-labelledby="prof-h">
            <h2 id="prof-h">Your profile</h2>
            <QueryState query={profile} skeleton={<SkeletonRows rows={3} height={24} />}>
              {(p) => (
                <>
                  <div className="flex items-baseline justify-between"><span className="text-sm muted">Complete</span><span className="fig text-xl">{p.completeness.percent}%</span></div>
                  <div className="progress" role="progressbar" aria-valuenow={p.completeness.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completeness"><span style={{ transform: `scaleX(${p.completeness.percent / 100})` }} /></div>
                  <ul className="grid gap-1 text-sm">{p.completeness.checks.filter((c) => !c.done).slice(0, 4).map((c) => <li key={c.key}>{c.label}</li>)}</ul>
                  <ButtonLink to="/my/profile" size="sm" icon={<ArrowRight aria-hidden />}>Edit profile</ButtonLink>
                </>
              )}
            </QueryState>
          </section>
          <section className="panel p-5 grid gap-3" aria-labelledby="n-h">
            <div className="flex flex-wrap gap-x-3 gap-y-2 items-baseline justify-between"><h2 id="n-h">Notifications</h2><Link className="link text-sm" to="/my/notifications">All</Link></div>
            <QueryState query={notes} skeleton={<SkeletonRows rows={3} height={28} />} isEmpty={(r) => r.data.length === 0} empty={<p className="text-sm muted">Nothing new.</p>}>
              {(r) => <ul className="grid gap-2.5">{r.data.map((n) => <li key={n.id} className="text-sm grid"><span className={n.isRead ? '' : 'font-semibold'}>{n.title}</span><span className="text-xs muted">{relativeTime(n.createdAt)}</span></li>)}</ul>}
            </QueryState>
          </section>
        </aside>
      </div>
    </>
  );
}
