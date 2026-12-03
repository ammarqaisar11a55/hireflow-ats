import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Eye, EyeOff, KanbanSquare, Pencil } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { SkillList } from '@/components/Skills';
import { JobStatusChip, StatusChip } from '@/components/StatusChip';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorState, QueryState, SkeletonRows } from '@/components/ui/States';
import { EDUCATION_LABEL, EMPLOYMENT_LABEL, PIPELINE, STATUS_LABEL, WORKPLACE_LABEL, formatDate, relativeTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { getPage, get, post } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { ApplicationListItem, Job } from '@/types/api';

export function JobDetailPage() {
  const { id = '' } = useParams();
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const job = useQuery({ queryKey: qk.job(id), queryFn: () => get<Job>(`/jobs/${id}`) });
  const apps = useQuery({ queryKey: qk.applications({ jobId: id, sort: 'match' }), queryFn: () => getPage<ApplicationListItem>('/applications', { jobId: id, sort: 'match', pageSize: 50 }) });
  const [confirmArchive, setConfirmArchive] = useState(false);
  const action = useMutation({
    mutationFn: (verb: 'publish' | 'unpublish' | 'archive') => post<Job>(`/jobs/${id}/${verb}`),
    onSuccess: (j) => {
      qc.setQueryData(qk.job(id), j);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      setConfirmArchive(false);
    },
  });
  const canManage = user?.role === 'HR_ADMIN' || user?.role === 'RECRUITER';

  if (job.isPending) return <SkeletonRows rows={8} height={48} />;
  if (job.isError) return <ErrorState error={job.error} onRetry={() => job.refetch()} />;
  const j = job.data;
  return (
    <>
      <PageHeader
        back={{ to: '/jobs', label: 'Vacancies' }}
        title={j.title}
        description={<span className="inline-flex flex-wrap items-center gap-2"><JobStatusChip status={j.status} /> {[j.department, j.location, EMPLOYMENT_LABEL[j.employmentType], WORKPLACE_LABEL[j.workplaceType]].filter(Boolean).join(', ')}</span>}
        actions={
          <>
            <ButtonLink to={`/pipeline?jobId=${j.id}`} icon={<KanbanSquare aria-hidden />}>Pipeline</ButtonLink>
            {canManage && j.status !== 'ARCHIVED' && <ButtonLink to={`/jobs/${j.id}/edit`} icon={<Pencil aria-hidden />}>Edit</ButtonLink>}
            {canManage && (j.status === 'DRAFT' || j.status === 'UNPUBLISHED') && <Button variant="primary" icon={<Eye aria-hidden />} loading={action.isPending && action.variables === 'publish'} onClick={() => action.mutate('publish')}>Publish</Button>}
            {canManage && j.status === 'PUBLISHED' && <Button icon={<EyeOff aria-hidden />} loading={action.isPending && action.variables === 'unpublish'} onClick={() => action.mutate('unpublish')}>Unpublish</Button>}
            {canManage && j.status !== 'ARCHIVED' && <Button variant="quiet" icon={<Archive aria-hidden />} onClick={() => setConfirmArchive(true)}>Archive</Button>}
          </>
        }
      />
      {action.isError && !confirmArchive && <div className="mb-4"><ErrorState error={action.error} title="The vacancy status did not change" /></div>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-6 content-start">
          <section className="panel p-5 grid gap-3" aria-labelledby="pipe">
            <h2 id="pipe">Pipeline</h2>
            <ol className="grid grid-cols-3 md:grid-cols-5 gap-px bg-rule rounded-md overflow-hidden">
              {PIPELINE.slice(0, 7).concat(['REJECTED']).map((s) => (
                <li key={s} className="bg-cotton px-3 py-2.5 grid gap-0.5">
                  <span className="text-xs muted">{STATUS_LABEL[s]}</span>
                  <span className="fig text-xl">{j.pipeline?.[s] ?? 0}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="panel p-5 grid gap-3" aria-labelledby="applicants">
            <div className="flex flex-wrap gap-x-3 gap-y-2 items-baseline justify-between">
              <h2 id="applicants">Applicants by match</h2>
              <span className="text-xs muted">The score assists review; people decide.</span>
            </div>
            <QueryState query={apps} skeleton={<SkeletonRows rows={4} />} isEmpty={(r) => r.data.length === 0} empty={<EmptyState title="No applications yet" body={j.status === 'PUBLISHED' ? 'Candidates who apply on the web or Android app appear here immediately.' : 'Publish the vacancy so candidates can find it.'} />}>
              {(r) => (
                <table className="table table--stack">
                  <thead><tr><th>Candidate</th><th>Stage</th><th className="num">Match</th><th>Applied</th></tr></thead>
                  <tbody>
                    {r.data.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <Link to={`/applications/${a.id}`} className="font-medium no-underline hover:underline">{a.candidate?.displayName}</Link>
                          {a.blind && <div className="text-xs muted">Identity hidden during screening</div>}
                        </td>
                        <td data-label="Stage"><StatusChip status={a.status} /></td>
                        <td data-label="Match" className="num fig">{a.matchScore ?? 'n/a'}</td>
                        <td data-label="Applied" className="text-sm muted">{relativeTime(a.appliedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </QueryState>
          </section>

          <section className="panel p-5 grid gap-3" aria-labelledby="desc">
            <h2 id="desc">Description</h2>
            <p className="whitespace-pre-line text-base leading-relaxed prose-measure">{j.description}</p>
            {j.requirements.length > 0 && (
              <>
                <h3 className="pt-2">Requirements</h3>
                <ul className="list-disc pl-5 grid gap-1 text-base">{j.requirements.map((r) => <li key={r}>{r}</li>)}</ul>
              </>
            )}
          </section>
        </div>

        <aside className="grid gap-6 content-start">
          <section className="panel p-5 grid gap-3" aria-labelledby="crit">
            <h2 id="crit">Screening criteria</h2>
            <div className="grid gap-1.5"><span className="label">Required skills</span><SkillList skills={j.requiredSkills} /></div>
            <div className="grid gap-1.5"><span className="label">Nice to have</span><SkillList skills={j.niceToHaveSkills} /></div>
            <dl className="dl">
              <dt>Experience</dt><dd><span className="fig">{j.experienceRequirements.minYears}</span> years minimum</dd>
              <dt>Education</dt><dd>{EDUCATION_LABEL[j.educationRequirements.minLevel]}{j.educationRequirements.fieldsOfStudy.length ? `, ${j.educationRequirements.fieldsOfStudy.join(' or ')}` : ''}</dd>
            </dl>
          </section>
          <section className="panel p-5 grid gap-3" aria-labelledby="facts">
            <h2 id="facts">Details</h2>
            <dl className="dl">
              <dt>Openings</dt><dd className="fig">{j.openings}</dd>
              <dt>Deadline</dt><dd className="fig">{formatDate(j.deadline)}</dd>
              <dt>Published</dt><dd className="fig">{formatDate(j.publishedAt)}</dd>
              <dt>Hiring team</dt><dd>{j.assignedHiringManagers.map((m) => m.name).join(', ') || 'Not assigned'}</dd>
              <dt>Reapplying</dt><dd>{j.allowReapplication ? 'Allowed after withdrawal' : 'Not allowed'}</dd>
            </dl>
          </section>
        </aside>
      </div>

      <Dialog
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        title="Archive this vacancy?"
        description="Archived vacancies close to new applications and leave the active lists. Existing applications, interviews and decisions are kept for your records."
        footer={<><Button onClick={() => setConfirmArchive(false)}>Keep it</Button><Button variant="primary" loading={action.isPending} onClick={() => action.mutate('archive')}>Archive vacancy</Button></>}
      >
        {action.isError && <ErrorState error={action.error} />}
      </Dialog>
    </>
  );
}
