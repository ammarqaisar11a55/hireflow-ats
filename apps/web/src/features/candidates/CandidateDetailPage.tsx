import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, EyeOff } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { SkillList } from '@/components/Skills';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/Button';
import { ErrorState, SkeletonRows } from '@/components/ui/States';
import { EDUCATION_LABEL, INTERVIEW_TYPE_LABEL, STATUS_LABEL, fileSize, formatDate, formatDateTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { get } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { CandidateDetail } from '@/types/api';

export function CandidateDetailPage() {
  const { id = '' } = useParams();
  const tz = useAuth((s) => s.user?.organization?.timezone);
  const q = useQuery({ queryKey: qk.candidate(id), queryFn: () => get<CandidateDetail>(`/candidates/${id}`) });
  const dl = useMutation({ mutationFn: () => get<{ download: { url: string } }>(`/candidates/${id}/resume`), onSuccess: (r) => window.open(r.download.url, '_blank', 'noopener') });
  if (q.isPending) return <SkeletonRows rows={8} height={48} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const c = q.data;
  return (
    <>
      <PageHeader back={{ to: '/candidates', label: 'Candidates' }} title={c.displayName} description={c.headline ?? undefined}
        actions={c.resume && <Button icon={<Download aria-hidden />} loading={dl.isPending} onClick={() => dl.mutate()}>Resume ({fileSize(c.resume.fileSize)})</Button>} />
      {c.blind && <p className="banner mb-6"><EyeOff aria-hidden /> Identity hidden: every application from this person is in blind screening. Open an application to reveal identity with a recorded reason.</p>}
      {dl.isError && <div className="mb-4"><ErrorState error={dl.error} title="The resume could not be opened" /></div>}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid gap-6 content-start">
          <section className="panel p-5 grid gap-4" aria-labelledby="apps-h">
            <h2 id="apps-h">Application history</h2>
            <table className="table table--stack">
              <thead><tr><th>Vacancy</th><th>Stage</th><th className="num">Match</th><th>Applied</th></tr></thead>
              <tbody>
                {c.applications.map((a) => (
                  <tr key={a.id}>
                    <td><Link to={`/applications/${a.id}`} className="font-medium no-underline hover:underline">{a.job.title}</Link><div className="text-xs muted">{a.statusHistory.map((h) => STATUS_LABEL[h.to]).join(' to ')}</div></td>
                    <td data-label="Stage"><StatusChip status={a.status} /></td>
                    <td data-label="Match" className="num fig">{a.matchScore ?? 'n/a'}</td>
                    <td data-label="Applied" className="fig text-sm">{formatDate(a.appliedAt, tz)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="panel p-5 grid gap-3" aria-labelledby="iv-h">
            <h2 id="iv-h">Interview records</h2>
            {c.interviews.length ? (
              <ul className="grid">{c.interviews.map((i) => (
                <li key={i.id} className="rule-b last:border-0"><Link to={`/interviews/${i.id}`} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2.5 no-underline text-sm">
                  <span>Round {i.round}: {i.title ?? INTERVIEW_TYPE_LABEL[i.interviewType]} <span className="muted">with {i.interviewers.map((p) => p.name).join(', ')}</span></span>
                  <span className="fig muted whitespace-nowrap">{formatDateTime(i.scheduledAt, tz, false)}</span>
                </Link></li>
              ))}</ul>
            ) : <p className="text-sm muted">No interviews yet.</p>}
          </section>
          <section className="panel p-5 grid gap-4" aria-labelledby="exp-h">
            <h2 id="exp-h">Experience and education</h2>
            {c.summary && <p className="text-sm prose-measure">{c.summary}</p>}
            <div className="grid md:grid-cols-2 gap-5">
              <ul className="grid gap-3 content-start">{c.experience.map((e, k) => <li key={k} className="text-sm"><div className="font-medium">{e.title}</div><div className="muted">{e.company}, <span className="fig">{formatDate(e.startDate)}</span> to <span className="fig">{e.current ? 'present' : formatDate(e.endDate)}</span></div>{e.description && <p className="pt-1">{e.description}</p>}</li>)}{!c.experience.length && <li className="text-sm muted">No experience listed.</li>}</ul>
              <ul className="grid gap-3 content-start">{c.education.map((e, k) => <li key={k} className="text-sm"><div className="font-medium">{e.degree || EDUCATION_LABEL[e.level]}</div><div className="muted">{e.institution}{e.endYear ? `, ${e.endYear}` : ''}</div></li>)}{!c.education.length && <li className="text-sm muted">No education listed.</li>}</ul>
            </div>
          </section>
        </div>
        <aside className="grid gap-6 content-start">
          <section className="panel p-5 grid gap-3" aria-labelledby="info-h">
            <h2 id="info-h">Candidate</h2>
            <dl className="dl">
              <dt>Reference</dt><dd className="fig">{c.referenceId}</dd>
              {!c.blind && <><dt>Email</dt><dd><a className="link" href={`mailto:${c.email}`}>{c.email}</a></dd></>}
              {!c.blind && c.contactInformation?.phone && <><dt>Phone</dt><dd className="fig">{c.contactInformation.phone}</dd></>}
              {!c.blind && c.contactInformation?.location && <><dt>Location</dt><dd>{c.contactInformation.location}</dd></>}
              {!c.blind && c.contactInformation?.linkedinUrl && <><dt>LinkedIn</dt><dd><a className="link" href={c.contactInformation.linkedinUrl} target="_blank" rel="noreferrer">Profile</a></dd></>}
              <dt>Profile updated</dt><dd className="fig">{formatDate(c.updatedAt, tz)}</dd>
            </dl>
            <div className="grid gap-1.5"><span className="label">Skills</span><SkillList skills={c.skills} /></div>
          </section>
          {c.resume && (
            <section className="panel p-5 grid gap-2" aria-labelledby="res-h">
              <h2 id="res-h">Resume</h2>
              <p className="text-sm">{c.resume.originalFilename} <span className="muted">uploaded {formatDate(c.resume.uploadedAt, tz)}</span></p>
              <p className="text-xs muted">Files are stored privately and open through a link that expires after five minutes. Each download is audited.</p>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
