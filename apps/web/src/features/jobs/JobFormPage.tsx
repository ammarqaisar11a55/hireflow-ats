import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/Button';
import { Field, SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { ErrorState, SkeletonRows } from '@/components/ui/States';
import { EDUCATION_LABEL, EMPLOYMENT_LABEL, WORKPLACE_LABEL } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { ApiError, get, getPage, patch, post } from '@/services/api';
import type { Job, User } from '@/types/api';
import { TagInput } from './TagInput';

const schema = z.object({
  title: z.string().trim().min(3, 'Enter a title of at least 3 characters'),
  department: z.string().trim().optional(),
  description: z.string().trim().min(20, 'Describe the role in at least 20 characters'),
  requirements: z.array(z.string()),
  requiredSkills: z.array(z.string()),
  niceToHaveSkills: z.array(z.string()),
  minYears: z.coerce.number().min(0, 'Use 0 or more').max(50),
  experienceDescription: z.string().optional(),
  minLevel: z.enum(['NONE', 'HIGH_SCHOOL', 'DIPLOMA', 'BACHELOR', 'MASTER', 'DOCTORATE']),
  fieldsOfStudy: z.array(z.string()),
  location: z.string().trim().min(2, 'Enter a location'),
  workplaceType: z.enum(['ONSITE', 'HYBRID', 'REMOTE']),
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'TEMPORARY']),
  openings: z.coerce.number().int().min(1, 'At least one opening'),
  deadline: z.string().optional(),
  allowReapplication: z.boolean(),
  assignedHiringManagers: z.array(z.string()),
});
type FormValues = z.infer<typeof schema>;

const toForm = (j?: Job): FormValues => ({
  title: j?.title ?? '',
  department: j?.department ?? '',
  description: j?.description ?? '',
  requirements: j?.requirements ?? [],
  requiredSkills: j?.requiredSkills ?? [],
  niceToHaveSkills: j?.niceToHaveSkills ?? [],
  minYears: j?.experienceRequirements.minYears ?? 0,
  experienceDescription: j?.experienceRequirements.description ?? '',
  minLevel: j?.educationRequirements.minLevel ?? 'NONE',
  fieldsOfStudy: j?.educationRequirements.fieldsOfStudy ?? [],
  location: j?.location ?? '',
  workplaceType: j?.workplaceType ?? 'ONSITE',
  employmentType: j?.employmentType ?? 'FULL_TIME',
  openings: j?.openings ?? 1,
  deadline: j?.deadline ? j.deadline.slice(0, 10) : '',
  allowReapplication: j?.allowReapplication ?? false,
  assignedHiringManagers: j?.assignedHiringManagers.map((m) => m.id) ?? [],
});

export function JobFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const job = useQuery({ queryKey: qk.job(id ?? ''), queryFn: () => get<Job>(`/jobs/${id}`), enabled: editing });
  const managers = useQuery({ queryKey: qk.users({ role: 'HIRING_MANAGER' }), queryFn: () => getPage<User>('/users', { role: 'HIRING_MANAGER', pageSize: 100 }) });
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: toForm(), mode: 'onTouched' });
  useEffect(() => {
    if (job.data) form.reset(toForm(job.data));
  }, [job.data, form]);

  const save = useMutation({
    mutationFn: (v: FormValues) => {
      const body = {
        title: v.title, department: v.department || undefined, description: v.description, requirements: v.requirements,
        requiredSkills: v.requiredSkills, niceToHaveSkills: v.niceToHaveSkills,
        experienceRequirements: { minYears: v.minYears, description: v.experienceDescription || undefined },
        educationRequirements: { minLevel: v.minLevel, fieldsOfStudy: v.fieldsOfStudy },
        location: v.location, workplaceType: v.workplaceType, employmentType: v.employmentType, openings: v.openings,
        deadline: v.deadline ? new Date(`${v.deadline}T23:59:59`).toISOString() : null,
        allowReapplication: v.allowReapplication, assignedHiringManagers: v.assignedHiringManagers,
      };
      return editing ? patch<Job>(`/jobs/${id}`, body) : post<Job>('/jobs', body);
    },
    onSuccess: (j) => {
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.setQueryData(qk.job(j.id), j);
      navigate(`/jobs/${j.id}`);
    },
    onError: (err) => {
      if (err instanceof ApiError) for (const [path, message] of Object.entries(err.fieldErrors())) form.setError(path.split('.')[0] as keyof FormValues, { message });
    },
  });

  if (editing && job.isPending) return <SkeletonRows rows={8} height={56} />;
  if (editing && job.isError) return <ErrorState error={job.error} onRetry={() => job.refetch()} />;
  const e = form.formState.errors;
  return (
    <>
      <PageHeader title={editing ? `Edit ${job.data?.title}` : 'New vacancy'} description="Saved as a draft. Publish it from the vacancy page when it is ready for candidates." back={{ to: editing ? `/jobs/${id}` : '/jobs', label: editing ? 'Back to vacancy' : 'Vacancies' }} />
      <form className="grid gap-8 max-w-215" noValidate onSubmit={form.handleSubmit((v) => save.mutate(v), (errs) => form.setFocus(Object.keys(errs)[0] as keyof FormValues))}>
        <section className="panel p-5 md:p-6 grid gap-4" aria-labelledby="basics">
          <h2 id="basics">The role</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <TextField label="Job title" required error={e.title?.message} {...form.register('title')} className="md:col-span-2" />
            <TextField label="Department" {...form.register('department')} />
            <TextField label="Location" required placeholder="Lahore" error={e.location?.message} {...form.register('location')} />
            <Controller control={form.control} name="employmentType" render={({ field }) => <SelectField label="Employment type" value={field.value} onChange={field.onChange} onBlur={field.onBlur} options={Object.entries(EMPLOYMENT_LABEL).map(([value, label]) => ({ value, label }))} />} />
            <Controller control={form.control} name="workplaceType" render={({ field }) => <SelectField label="Workplace" value={field.value} onChange={field.onChange} onBlur={field.onBlur} options={Object.entries(WORKPLACE_LABEL).map(([value, label]) => ({ value, label }))} />} />
            <TextField label="Openings" type="number" min={1} inputMode="numeric" error={e.openings?.message} {...form.register('openings')} />
            <TextField label="Application deadline" type="date" help="Applications close at the end of this day." {...form.register('deadline')} />
          </div>
          <TextAreaField label="Description" required rows={8} error={e.description?.message} help="What the person will do, who they work with and what success looks like." {...form.register('description')} />
          <Controller control={form.control} name="requirements" render={({ field }) => <TagInput label="Requirements" help="Press Enter after each requirement." value={field.value} onChange={field.onChange} multiline />} />
        </section>

        <section className="panel p-5 md:p-6 grid gap-4" aria-labelledby="criteria">
          <div className="grid gap-1">
            <h2 id="criteria">Screening criteria</h2>
            <p className="text-sm muted prose-measure">These drive the explainable match score shown to reviewers. The score only assists people; it never rejects anyone.</p>
          </div>
          <Controller control={form.control} name="requiredSkills" render={({ field }) => <TagInput label="Required skills" help="Press Enter or comma after each skill." value={field.value} onChange={field.onChange} />} />
          <Controller control={form.control} name="niceToHaveSkills" render={({ field }) => <TagInput label="Nice-to-have skills" value={field.value} onChange={field.onChange} />} />
          <div className="grid md:grid-cols-2 gap-4">
            <TextField label="Minimum years of experience" type="number" min={0} step={0.5} inputMode="decimal" error={e.minYears?.message} {...form.register('minYears')} />
            <Controller control={form.control} name="minLevel" render={({ field }) => <SelectField label="Minimum education" value={field.value} onChange={field.onChange} onBlur={field.onBlur} options={Object.entries(EDUCATION_LABEL).map(([value, label]) => ({ value, label }))} />} />
          </div>
          <TextField label="Experience notes" placeholder="Backend development in a product team" {...form.register('experienceDescription')} />
          <Controller control={form.control} name="fieldsOfStudy" render={({ field }) => <TagInput label="Preferred fields of study" help="Reported to reviewers; equivalent experience is never penalised to zero." value={field.value} onChange={field.onChange} />} />
        </section>

        <section className="panel p-5 md:p-6 grid gap-4" aria-labelledby="people">
          <h2 id="people">Hiring team and rules</h2>
          <Controller
            control={form.control}
            name="assignedHiringManagers"
            render={({ field }) => (
              <Field label="Hiring managers" help="Assigned managers see this vacancy, its applicants and can evaluate candidates.">
                {() => (
                  <div className="grid gap-1">
                    {managers.data?.data.length ? (
                      managers.data.data.map((m) => (
                        <label key={m.id} className="check">
                          <input type="checkbox" checked={field.value.includes(m.id)} onChange={(ev) => field.onChange(ev.target.checked ? [...field.value, m.id] : field.value.filter((x) => x !== m.id))} />
                          {m.name} <span className="muted">{m.title}</span>
                        </label>
                      ))
                    ) : (
                      <p className="text-sm muted">{managers.isPending ? 'Loading hiring managers…' : 'No hiring managers yet. Invite them from Team.'}</p>
                    )}
                  </div>
                )}
              </Field>
            )}
          />
          <label className="check">
            <input type="checkbox" {...form.register('allowReapplication')} /> Allow candidates who withdrew to apply again
          </label>
        </section>

        {save.isError && !(save.error instanceof ApiError && save.error.status === 422) && <ErrorState error={save.error} title="The vacancy was not saved" />}
        <div className="flex gap-2 justify-end flex-wrap pt-4 rule-t">
          <Button onClick={() => navigate(-1)}>Cancel</Button>
          <Button type="submit" variant="primary" loading={save.isPending}>{editing ? 'Save changes' : 'Save draft'}</Button>
        </div>
      </form>
    </>
  );
}
