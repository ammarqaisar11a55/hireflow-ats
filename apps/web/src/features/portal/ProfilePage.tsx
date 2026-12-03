import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { ErrorState, SkeletonRows } from '@/components/ui/States';
import { EDUCATION_LABEL, fileSize, formatDate } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { ApiError, api, del, get, patch, post } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { Education, EducationLevel, Experience, MyProfile, Resume } from '@/types/api';
import { TagInput } from '../jobs/TagInput';
import { PasswordSection } from '../settings/SettingsPage';
import { VerifyBanner } from './PortalHome';

type Draft = {
  name: string; headline: string; summary: string; skills: string[];
  phone: string; location: string; linkedinUrl: string; portfolioUrl: string;
  experience: Experience[]; education: Education[];
};

const toDraft = (p: MyProfile, name: string): Draft => ({
  name, headline: p.headline ?? '', summary: p.summary ?? '', skills: p.skills,
  phone: p.contactInformation?.phone ?? '', location: p.contactInformation?.location ?? '',
  linkedinUrl: p.contactInformation?.linkedinUrl ?? '', portfolioUrl: p.contactInformation?.portfolioUrl ?? '',
  experience: p.experience.map((e) => ({ ...e, startDate: e.startDate?.slice(0, 7) ?? '', endDate: e.endDate?.slice(0, 7) ?? '' })),
  education: p.education,
});

const monthToIso = (m?: string | null) => (m ? new Date(`${m}-01T00:00:00Z`).toISOString() : null);

export function ProfilePage() {
  const qc = useQueryClient();
  const user = useAuth((s) => s.user);
  const [params] = useSearchParams();
  const profile = useQuery({ queryKey: qk.myProfile, queryFn: () => get<MyProfile>('/candidates/me') });
  const resumes = useQuery({ queryKey: qk.myResumes, queryFn: () => get<Resume[]>('/resumes/mine') });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (profile.data && !dirty) setDraft(toDraft(profile.data, user?.name ?? ''));
  }, [profile.data, dirty, user?.name]);
  const update = (patchV: Partial<Draft>) => { setDraft((d) => (d ? { ...d, ...patchV } : d)); setDirty(true); };

  const save = useMutation({
    mutationFn: () => patch<MyProfile>('/candidates/me', {
      name: draft!.name, headline: draft!.headline, summary: draft!.summary, skills: draft!.skills,
      contactInformation: { phone: draft!.phone, location: draft!.location, linkedinUrl: draft!.linkedinUrl, portfolioUrl: draft!.portfolioUrl },
      experience: draft!.experience.map((e) => ({ ...e, id: undefined, startDate: monthToIso(e.startDate), endDate: e.current ? null : monthToIso(e.endDate) })),
      education: draft!.education.map((e) => ({ ...e, id: undefined, startYear: e.startYear || null, endYear: e.endYear || null })),
    }),
    onSuccess: (p) => {
      qc.setQueryData(qk.myProfile, p);
      qc.invalidateQueries({ queryKey: qk.me });
      setDirty(false);
    },
  });

  const [uploadState, setUploadState] = useState<{ pct: number; error?: string } | null>(null);
  const [parsed, setParsed] = useState<Resume | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const upload = (file: File) => {
    if (!/\.(pdf|docx)$/i.test(file.name)) return setUploadState({ pct: 0, error: 'Choose a PDF or DOCX file.' });
    if (file.size > 5 * 1024 * 1024) return setUploadState({ pct: 0, error: 'The file is larger than 5 MB.' });
    const form = new FormData();
    form.append('file', file);
    // XMLHttpRequest reports upload progress; fetch cannot yet.
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${import.meta.env.VITE_API_URL ?? ''}/api/v1/resumes/upload`);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Authorization', `Bearer ${useAuth.getState().accessToken}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && setUploadState({ pct: Math.round((e.loaded / e.total) * 100) });
    xhr.onload = () => {
      const body = JSON.parse(xhr.responseText || '{}');
      if (xhr.status >= 200 && xhr.status < 300) {
        setUploadState(null);
        setParsed(body.data);
        qc.invalidateQueries({ queryKey: qk.myResumes });
        qc.invalidateQueries({ queryKey: qk.myProfile });
      } else setUploadState({ pct: 0, error: body.error?.message ?? 'Upload failed.' });
    };
    xhr.onerror = () => setUploadState({ pct: 0, error: 'Cannot reach the server. Check your connection and try again.' });
    setUploadState({ pct: 0 });
    xhr.send(form);
  };
  const setDefault = useMutation({ mutationFn: (id: string) => patch('/candidates/me', { resumeId: id }), onSuccess: () => { qc.invalidateQueries({ queryKey: qk.myResumes }); qc.invalidateQueries({ queryKey: qk.myProfile }); } });
  const remove = useMutation({ mutationFn: (id: string) => del(`/resumes/${id}`), onSuccess: () => { qc.invalidateQueries({ queryKey: qk.myResumes }); qc.invalidateQueries({ queryKey: qk.myProfile }); } });
  const download = useMutation({ mutationFn: (id: string) => get<{ url: string }>(`/resumes/${id}/download`), onSuccess: (r) => window.open(r.url, '_blank', 'noopener') });

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const changePw = useMutation({ mutationFn: () => post('/auth/change-password', pw), onSuccess: () => setPw({ currentPassword: '', newPassword: '' }) });

  if (profile.isPending || !draft) return <SkeletonRows rows={10} height={48} />;
  if (profile.isError) return <ErrorState error={profile.error} onRetry={() => profile.refetch()} />;
  const fe = save.error instanceof ApiError ? save.error.fieldErrors() : {};

  return (
    <>
      <header className="grid gap-1.5 pb-6">
        <h1>{params.get('welcome') ? 'Set up your profile' : 'Your profile'}</h1>
        <p className="muted text-sm prose-measure">Hiring teams see this profile when you apply. Upload a resume to fill it faster: you review everything before it is saved, and nothing is added that the document does not say.</p>
      </header>
      <VerifyBanner />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <form className="grid gap-6 content-start" noValidate onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <section className="panel p-5 md:p-6 grid gap-3" aria-labelledby="pd">
            <h2 id="pd">Personal details</h2>
            <div className="grid md:grid-cols-2 gap-x-4">
              <TextField label="Full name" autoComplete="name" value={draft.name} onChange={(e) => update({ name: e.target.value })} />
              <TextField label="Phone" type="tel" autoComplete="tel" inputMode="tel" value={draft.phone} onChange={(e) => update({ phone: e.target.value })} />
              <TextField label="Location" autoComplete="address-level2" value={draft.location} onChange={(e) => update({ location: e.target.value })} />
              <TextField label="LinkedIn" type="url" placeholder="https://linkedin.com/in/…" error={fe['contactInformation.linkedinUrl']} value={draft.linkedinUrl} onChange={(e) => update({ linkedinUrl: e.target.value })} />
              <TextField label="Portfolio" type="url" placeholder="https://" className="md:col-span-2" error={fe['contactInformation.portfolioUrl']} value={draft.portfolioUrl} onChange={(e) => update({ portfolioUrl: e.target.value })} />
            </div>
            <TextField label="Headline" placeholder="Backend engineer, Node.js and MongoDB" value={draft.headline} onChange={(e) => update({ headline: e.target.value })} />
            <TextAreaField label="Summary" rows={4} value={draft.summary} onChange={(e) => update({ summary: e.target.value })} />
          </section>
          <section className="panel p-5 md:p-6 grid gap-3" aria-labelledby="sk">
            <h2 id="sk">Skills</h2>
            <TagInput label="Skills" help="Press Enter or comma after each skill. Teams compare these with each vacancy's requirements." value={draft.skills} onChange={(skills) => update({ skills })} />
          </section>
          <ExperienceEditor items={draft.experience} onChange={(experience) => update({ experience })} />
          <EducationEditor items={draft.education} onChange={(education) => update({ education })} />
          {save.isError && <ErrorState error={save.error} title="Your profile was not saved" />}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-4 rule-t">
            {save.isSuccess && !dirty && <span className="text-sm text-[var(--color-success)]" role="status">Saved. Your profile is up to date on every device.</span>}
            {dirty && <span className="text-sm muted">Unsaved changes</span>}
            <Button type="submit" variant="primary" loading={save.isPending} disabled={!dirty}>Save profile</Button>
          </div>
        </form>

        <aside className="grid gap-6 content-start">
          <section className="panel p-5 grid gap-3" aria-labelledby="rs">
            <h2 id="rs">Resumes</h2>
            <p className="text-xs muted">PDF or DOCX, up to 5 MB, up to five files. Stored privately; employers you apply to open them through expiring links.</p>
            <input ref={fileRef} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="visually-hidden" id="resume-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
            <label htmlFor="resume-file" className="btn btn--secondary w-full cursor-pointer" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) upload(f); }}>
              <FileUp aria-hidden /> <span className="btn__label">Upload resume</span>
            </label>
            {uploadState && !uploadState.error && (
              <div className="grid gap-1" role="status"><span className="text-xs muted">{uploadState.pct < 100 ? `Uploading ${uploadState.pct}%` : 'Reading your resume…'}</span><div className="progress"><span style={{ transform: `scaleX(${uploadState.pct / 100})` }} /></div></div>
            )}
            {uploadState?.error && <p className="text-sm text-[var(--color-error)]" role="alert">{uploadState.error}</p>}
            {(remove.isError || setDefault.isError || download.isError) && <ErrorState error={remove.error ?? setDefault.error ?? download.error} />}
            <ul className="grid">
              {resumes.data?.map((r) => (
                <li key={r.id} className="grid gap-1 py-2.5 rule-b last:border-0">
                  <button type="button" className="link text-sm text-left" onClick={() => download.mutate(r.id)}>{r.originalFilename}</button>
                  <span className="text-xs muted">{fileSize(r.fileSize)}, {formatDate(r.uploadedAt)}{r.isDefault ? ', default' : ''}{r.parseStatus === 'FAILED' ? ', text not readable' : ''}</span>
                  <div className="flex gap-1">
                    <Button size="sm" variant="quiet" onClick={() => setParsed(r)}>Review details</Button>
                    {!r.isDefault && <Button size="sm" variant="quiet" onClick={() => setDefault.mutate(r.id)}>Make default</Button>}
                    <Button size="sm" variant="quiet" iconOnly icon={<Trash2 />} aria-label={`Delete ${r.originalFilename}`} loading={remove.isPending && remove.variables === r.id} onClick={() => remove.mutate(r.id)} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <PasswordSection pw={pw} setPw={setPw} m={changePw} />
          <DeleteAccount />
        </aside>
      </div>
      <ParsedReview resume={parsed} onClose={() => setParsed(null)} draft={draft} onApply={(d) => { update(d); setParsed(null); }} />
    </>
  );
}

function ExperienceEditor({ items, onChange }: { items: Experience[]; onChange: (v: Experience[]) => void }) {
  const set = (i: number, p: Partial<Experience>) => onChange(items.map((x, k) => (k === i ? { ...x, ...p } : x)));
  return (
    <section className="panel p-5 md:p-6 grid gap-4" aria-labelledby="ex">
      <div className="flex flex-wrap gap-x-3 gap-y-2 items-center justify-between"><h2 id="ex">Experience</h2><Button size="sm" icon={<Plus aria-hidden />} onClick={() => onChange([...items, { company: '', title: '', current: false, startDate: '', endDate: '' }])}>Add role</Button></div>
      {!items.length && <p className="text-sm muted">No roles yet. Add your work history, most recent first.</p>}
      {items.map((e, i) => (
        <fieldset key={i} className="grid md:grid-cols-2 gap-x-4 rule-b pb-4 last:border-0">
          <legend className="visually-hidden">Role {i + 1}</legend>
          <TextField label="Job title" value={e.title} onChange={(ev) => set(i, { title: ev.target.value })} />
          <TextField label="Organization" value={e.company} onChange={(ev) => set(i, { company: ev.target.value })} />
          <TextField label="Start" type="month" value={e.startDate ?? ''} onChange={(ev) => set(i, { startDate: ev.target.value })} />
          <TextField label="End" type="month" value={e.endDate ?? ''} disabled={e.current} onChange={(ev) => set(i, { endDate: ev.target.value })} />
          <label className="check md:col-span-2"><input type="checkbox" checked={e.current} onChange={(ev) => set(i, { current: ev.target.checked })} /> I work here now</label>
          <TextAreaField label="What you did" rows={2} className="md:col-span-2" value={e.description ?? ''} onChange={(ev) => set(i, { description: ev.target.value })} />
          <div className="md:col-span-2"><Button size="sm" variant="quiet" icon={<Trash2 aria-hidden />} onClick={() => onChange(items.filter((_, k) => k !== i))}>Remove role</Button></div>
        </fieldset>
      ))}
    </section>
  );
}

function EducationEditor({ items, onChange }: { items: Education[]; onChange: (v: Education[]) => void }) {
  const set = (i: number, p: Partial<Education>) => onChange(items.map((x, k) => (k === i ? { ...x, ...p } : x)));
  return (
    <section className="panel p-5 md:p-6 grid gap-4" aria-labelledby="ed">
      <div className="flex flex-wrap gap-x-3 gap-y-2 items-center justify-between"><h2 id="ed">Education</h2><Button size="sm" icon={<Plus aria-hidden />} onClick={() => onChange([...items, { institution: '', degree: '', level: 'BACHELOR' }])}>Add education</Button></div>
      {!items.length && <p className="text-sm muted">No education yet.</p>}
      {items.map((e, i) => (
        <fieldset key={i} className="grid md:grid-cols-2 gap-x-4 rule-b pb-4 last:border-0">
          <legend className="visually-hidden">Education {i + 1}</legend>
          <TextField label="Institution" value={e.institution} onChange={(ev) => set(i, { institution: ev.target.value })} />
          <TextField label="Degree" value={e.degree ?? ''} onChange={(ev) => set(i, { degree: ev.target.value })} />
          <TextField label="Field of study" value={e.fieldOfStudy ?? ''} onChange={(ev) => set(i, { fieldOfStudy: ev.target.value })} />
          <SelectField label="Level" value={e.level} onChange={(v) => set(i, { level: v as EducationLevel })} options={Object.entries(EDUCATION_LABEL).filter(([v]) => v !== 'NONE').map(([value, label]) => ({ value, label }))} />
          <TextField label="Start year" type="number" inputMode="numeric" value={e.startYear ?? ''} onChange={(ev) => set(i, { startYear: ev.target.value ? Number(ev.target.value) : null })} />
          <TextField label="End year" type="number" inputMode="numeric" value={e.endYear ?? ''} onChange={(ev) => set(i, { endYear: ev.target.value ? Number(ev.target.value) : null })} />
          <div className="md:col-span-2"><Button size="sm" variant="quiet" icon={<Trash2 aria-hidden />} onClick={() => onChange(items.filter((_, k) => k !== i))}>Remove</Button></div>
        </fieldset>
      ))}
    </section>
  );
}

/** Shows exactly what was extracted and lets the candidate choose what to copy into the profile draft. */
function ParsedReview({ resume, onClose, draft, onApply }: { resume: Resume | null; onClose: () => void; draft: Draft; onApply: (d: Partial<Draft>) => void }) {
  const p = resume?.parsedData;
  const [pick, setPick] = useState({ skills: true, experience: true, education: true, phone: true });
  const newSkills = (p?.skills ?? []).filter((s) => !draft.skills.some((x) => x.toLowerCase() === s.toLowerCase()));
  const apply = () => {
    const d: Partial<Draft> = {};
    if (pick.skills && newSkills.length) d.skills = [...draft.skills, ...newSkills];
    if (pick.experience && p?.experience?.length) d.experience = [...draft.experience, ...p.experience.map((e) => ({ title: e.title ?? '', company: e.company ?? '', startDate: e.startDate?.slice(0, 7) ?? '', endDate: e.endDate?.slice(0, 7) ?? '', current: e.current }))];
    if (pick.education && p?.education?.length) d.education = [...draft.education, ...p.education.map((e) => ({ institution: e.institution ?? '', degree: e.degree ?? '', fieldOfStudy: e.fieldOfStudy ?? '', level: (e.level ?? 'BACHELOR') as EducationLevel, startYear: e.startYear, endYear: e.endYear }))];
    if (pick.phone && p?.phone && !draft.phone) d.phone = p.phone;
    onApply(d);
  };
  return (
    <Dialog open={Boolean(resume)} onClose={onClose} wide title="Review what we found" description={`From ${resume?.originalFilename}. Choose what to add, then check and correct it in your profile before saving. Anything the document did not state is left empty.`}
      footer={<><Button onClick={onClose}>Close</Button><Button variant="primary" onClick={apply}>Add selected to profile</Button></>}>
      {resume?.parseStatus === 'FAILED' ? <p className="banner">{resume.parseError ?? 'No text could be read from this file.'} You can still use it when applying.</p> : p && (
        <div className="grid gap-4 text-sm">
          <dl className="dl"><dt>Name</dt><dd>{p.name ?? 'Not found'}</dd><dt>Email</dt><dd>{p.email ?? 'Not found'}</dd><dt>Phone</dt><dd className="fig">{p.phone ?? 'Not found'}</dd>{p.organizations?.length ? <><dt>Organizations</dt><dd>{p.organizations.join(', ')}</dd></> : null}</dl>
          <label className="check"><input type="checkbox" checked={pick.skills} onChange={(e) => setPick({ ...pick, skills: e.target.checked })} /> Add {newSkills.length} new skill{newSkills.length === 1 ? '' : 's'}{newSkills.length ? `: ${newSkills.join(', ')}` : ''}</label>
          <div className="grid gap-1">
            <label className="check"><input type="checkbox" checked={pick.experience} onChange={(e) => setPick({ ...pick, experience: e.target.checked })} /> Add {p.experience?.length ?? 0} role{p.experience?.length === 1 ? '' : 's'}</label>
            <ul className="pl-7 grid gap-1 muted">{p.experience?.map((e, i) => <li key={i}>{e.title ?? 'Untitled role'}{e.company ? ` at ${e.company}` : ''}, {e.startDate ? formatDate(e.startDate) : '?'} to {e.current ? 'present' : e.endDate ? formatDate(e.endDate) : '?'}</li>)}</ul>
          </div>
          <div className="grid gap-1">
            <label className="check"><input type="checkbox" checked={pick.education} onChange={(e) => setPick({ ...pick, education: e.target.checked })} /> Add {p.education?.length ?? 0} education entr{p.education?.length === 1 ? 'y' : 'ies'}</label>
            <ul className="pl-7 grid gap-1 muted">{p.education?.map((e, i) => <li key={i}>{e.degree ?? 'Degree not stated'}{e.institution ? `, ${e.institution}` : ''}{e.endYear ? `, ${e.endYear}` : ''}</li>)}</ul>
          </div>
          {p.phone && !draft.phone && <label className="check"><input type="checkbox" checked={pick.phone} onChange={(e) => setPick({ ...pick, phone: e.target.checked })} /> Use phone number {p.phone}</label>}
          {p.warnings?.length ? <ul className="banner grid gap-1 !block">{p.warnings.map((w) => <li key={w}>{w}</li>)}</ul> : null}
        </div>
      )}
    </Dialog>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const navigate = useNavigate();
  const qc = useQueryClient();
  const m = useMutation({ mutationFn: () => api('/candidates/me', { method: 'DELETE' }), onSuccess: () => { useAuth.getState().clear(false); qc.clear(); navigate('/login', { replace: true }); } });
  return (
    <section className="panel p-5 grid gap-3" aria-labelledby="del-h">
      <h2 id="del-h">Delete account</h2>
      <p className="text-sm muted">Removes your resumes and profile, withdraws open applications and closes the account. Hiring decisions already made stay in employers' records without your details.</p>
      <Button variant="danger" onClick={() => { setConfirm(''); setOpen(true); }}>Delete my account</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Delete your account permanently?" description="This cannot be undone. Type DELETE to confirm."
        footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="danger-solid" disabled={confirm !== 'DELETE'} loading={m.isPending} onClick={() => m.mutate()}>Delete account</Button></>}>
        <TextField label="Confirmation" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {m.isError && <ErrorState error={m.error} />}
      </Dialog>
    </section>
  );
}
