import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { SkillList } from '@/components/Skills';
import { StatusChip } from '@/components/StatusChip';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextAreaField } from '@/components/ui/Field';
import { ErrorState, SkeletonRows } from '@/components/ui/States';
import { EDUCATION_LABEL, EMPLOYMENT_LABEL, WORKPLACE_LABEL, formatDate } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { ApiError, get, post } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { Job, MyApplicationDetail, MyProfile, Resume } from '@/types/api';
import { VerifyBanner } from './PortalHome';

export function JobViewPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const user = useAuth((s) => s.user);
  const job = useQuery({ queryKey: qk.job(id), queryFn: () => get<Job>(`/jobs/${id}`) });
  const profile = useQuery({ queryKey: qk.myProfile, queryFn: () => get<MyProfile>('/candidates/me') });
  const resumes = useQuery({ queryKey: qk.myResumes, queryFn: () => get<Resume[]>('/resumes/mine') });
  const [open, setOpen] = useState(false);
  const [resumeId, setResumeId] = useState('');
  const [cover, setCover] = useState('');
  const apply = useMutation({
    mutationFn: () => post<MyApplicationDetail>('/applications', { jobId: id, resumeId: resumeId || undefined, coverLetter: cover.trim() || undefined }),
    onSuccess: (a) => {
      qc.invalidateQueries({ queryKey: ['applications'] });
      qc.invalidateQueries({ queryKey: qk.job(id) });
      navigate(`/my/applications/${a.id}?submitted=1`);
    },
  });
  if (job.isPending) return <SkeletonRows rows={8} height={48} />;
  if (job.isError) return <ErrorState error={job.error} onRetry={() => job.refetch()} />;
  const j = job.data;
  const p = profile.data;
  const defaultResume = resumes.data?.find((r) => r.isDefault);
  return (
    <>
      <PageHeader
        back={{ to: '/my/jobs', label: 'Vacancies' }}
        title={j.title}
        description={`${j.organizationName}. ${j.location}, ${WORKPLACE_LABEL[j.workplaceType].toLowerCase()}, ${EMPLOYMENT_LABEL[j.employmentType].toLowerCase()}.`}
        actions={j.myApplication ? (
          <ButtonLink to={`/my/applications/${j.myApplication.id}`}>View your application</ButtonLink>
        ) : j.isOpen ? (
          <Button variant="primary" disabled={!user?.isVerified} onClick={() => { setResumeId(defaultResume?.id ?? ''); setOpen(true); }}>Apply now</Button>
        ) : <span className="chip chip--quiet">Not accepting applications</span>}
      />
      <VerifyBanner />
      {j.myApplication && <p className="banner mb-6" role="status"><CheckCircle2 aria-hidden /> You applied for this vacancy. Current stage: <StatusChip status={j.myApplication.status} /></p>}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="panel p-5 md:p-6 grid gap-4 content-start" aria-labelledby="about">
          <h2 id="about">About the role</h2>
          <p className="whitespace-pre-line leading-relaxed prose-measure">{j.description}</p>
          {j.requirements.length > 0 && <><h3>What you need</h3><ul className="list-disc pl-5 grid gap-1">{j.requirements.map((r) => <li key={r}>{r}</li>)}</ul></>}
        </section>
        <aside className="grid gap-6 content-start">
          <section className="panel p-5 grid gap-3" aria-labelledby="req">
            <h2 id="req">Requirements</h2>
            <div className="grid gap-1.5"><span className="label">Skills</span><SkillList skills={j.requiredSkills} matched={p?.skills} /></div>
            {j.niceToHaveSkills.length > 0 && <div className="grid gap-1.5"><span className="label">Nice to have</span><SkillList skills={j.niceToHaveSkills} matched={p?.skills} /></div>}
            <dl className="dl">
              <dt>Experience</dt><dd><span className="fig">{j.experienceRequirements.minYears}</span>+ years</dd>
              <dt>Education</dt><dd>{EDUCATION_LABEL[j.educationRequirements.minLevel]}</dd>
              <dt>Openings</dt><dd className="fig">{j.openings}</dd>
              {j.deadline && <><dt>Closes</dt><dd className="fig">{formatDate(j.deadline)}</dd></>}
            </dl>
            {p && <p className="text-xs muted">Skills outlined in ink appear on your profile.</p>}
          </section>
        </aside>
      </div>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        wide
        title={`Apply for ${j.title}`}
        description="Check what you are sending. The hiring team sees your profile as it is now; later edits do not change this application."
        footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={apply.isPending} onClick={() => apply.mutate()}>Submit application</Button></>}
      >
        <div className="grid gap-4">
          {p && (
            <div className="grid gap-2 text-sm">
              <div className="flex flex-wrap gap-x-3 gap-y-2 items-baseline justify-between"><strong>{user?.name}</strong><Link to="/my/profile" className="link text-xs">Edit profile</Link></div>
              {p.headline && <p className="muted">{p.headline}</p>}
              <SkillList skills={p.skills} matched={j.requiredSkills} />
              <p className="muted text-xs">{p.experience.length} experience entries, {p.education.length} education entries. Profile {p.completeness.percent}% complete.</p>
            </div>
          )}
          <SelectField label="Resume" value={resumeId} onChange={(v) => setResumeId(v)} help={resumes.data?.length ? 'The team can open it only after initial screening, or with a recorded reason.' : 'No resume uploaded. You can still apply, or upload one on your profile first.'}
            options={[{ value: '', label: resumes.data?.length ? 'Default resume' : 'No resume' }, ...(resumes.data ?? []).map((r) => ({ value: r.id, label: `${r.originalFilename}${r.isDefault ? ' (default)' : ''}` }))]} />
          <TextAreaField label="Cover letter (optional)" rows={6} maxLength={8000} help="Why this role, and anything your profile does not show." value={cover} onChange={(e) => setCover(e.target.value)} />
          {apply.isError && <ErrorState error={apply.error} title={apply.error instanceof ApiError && apply.error.code === 'DUPLICATE_APPLICATION' ? 'You already applied' : 'Your application was not sent'} />}
        </div>
      </Dialog>
    </>
  );
}
