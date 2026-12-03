import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { ErrorState } from '@/components/ui/States';
import { INTERVIEW_TYPE_LABEL, STATUS_LABEL, zonedToUtc } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { ApiError, getPage, patch, post } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { ApplicationStatus, InterviewType, User } from '@/types/api';

const COPY: Partial<Record<ApplicationStatus, { title: string; body: string; cta: string }>> = {
  OFFERED: { title: 'Record an offer', body: 'This records that a person on the hiring team decided to make an offer. The candidate is notified by email and in the app.', cta: 'Record offer' },
  HIRED: { title: 'Confirm the hire', body: 'Confirm that the candidate accepted. This closes the application as hired and cancels any remaining interviews.', cta: 'Confirm hire' },
  REJECTED: { title: 'Decline this application', body: 'The candidate is told the team will not move forward. This is a human decision; the match score never declines anyone.', cta: 'Decline application' },
};

/** Explicit, human stage change. Final decisions require a written justification, saved to the history and audit trail. */
export function StatusChangeDialog({ open, onClose, applicationId, version, to, candidateName, onDone }: { open: boolean; onClose: () => void; applicationId: string; version?: number; to: ApplicationStatus | null; candidateName?: string; onDone?: () => void }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setReason('');
    setReasonError(undefined);
  }, [open, to]);
  const isDecision = to === 'REJECTED' || to === 'OFFERED' || to === 'HIRED';
  const submit = () => {
    if (isDecision && reason.trim().length < 5) {
      setReasonError('Write the evidence behind this decision (at least 5 characters)');
      reasonRef.current?.focus();
      return;
    }
    m.mutate();
  };
  const m = useMutation({
    mutationFn: () => patch(`/applications/${applicationId}/status`, { status: to, reason: reason.trim() || undefined, expectedVersion: version }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['applications'] });
      qc.invalidateQueries({ queryKey: qk.application(applicationId) });
      qc.invalidateQueries({ queryKey: ['analytics'] });
      onDone?.();
      onClose();
    },
  });
  if (!to) return null;
  const copy = COPY[to] ?? { title: `Move to ${STATUS_LABEL[to].toLowerCase()}`, body: 'The candidate sees the new stage in their applications.', cta: `Move to ${STATUS_LABEL[to].toLowerCase()}` };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={copy.title}
      description={candidateName ? `${candidateName}. ${copy.body}` : copy.body}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant={to === 'REJECTED' ? 'danger-solid' : 'primary'} loading={m.isPending} onClick={submit}>{copy.cta}</Button></>}
    >
      <div className="grid gap-3">
        <TextAreaField
          ref={reasonRef}
          label={isDecision ? 'Justification' : 'Note (optional)'}
          required={isDecision}
          error={reasonError}
          help="Write the evidence behind the decision. Kept in the internal history and audit log; never shown to the candidate."
          rows={4}
          maxLength={2000}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (reasonError && e.target.value.trim().length >= 5) setReasonError(undefined);
          }}
        />
        {m.isError && <ErrorState error={m.error} title={m.error instanceof ApiError && m.error.code === 'STALE_VERSION' ? 'Someone else changed this application' : 'The stage did not change'} />}
      </div>
    </Dialog>
  );
}

export function ScheduleInterviewDialog({ open, onClose, applicationId, candidateName, onDone }: { open: boolean; onClose: () => void; applicationId: string; candidateName?: string; onDone?: () => void }) {
  const qc = useQueryClient();
  const user = useAuth((s) => s.user);
  const tz = user?.organization?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const staff = useQuery({ queryKey: qk.users({ staff: true }), queryFn: () => getPage<User>('/users', { pageSize: 100 }), enabled: open });
  const [v, setV] = useState({ when: '', duration: '60', type: 'VIDEO' as InterviewType, interviewers: [] as string[], meetingUrl: '', location: '', notes: '', questions: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (open) {
      const d = new Date(Date.now() + 2 * 86400_000);
      d.setMinutes(0, 0, 0);
      const local = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
      setV({ when: `${local}T11:00`, duration: '60', type: 'VIDEO', interviewers: user ? [user.id] : [], meetingUrl: '', location: '', notes: '', questions: '' });
      setErrors({});
    }
  }, [open, tz, user]);
  const m = useMutation({
    mutationFn: () =>
      post('/interviews', {
        applicationId,
        scheduledAt: zonedToUtc(v.when, tz),
        duration: Number(v.duration),
        interviewType: v.type,
        interviewers: v.interviewers,
        meetingUrl: v.meetingUrl || undefined,
        location: v.location || undefined,
        notes: v.notes || undefined,
        questions: v.questions.split('\n').map((s) => s.trim()).filter(Boolean),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['applications'] });
      qc.invalidateQueries({ queryKey: qk.application(applicationId) });
      qc.invalidateQueries({ queryKey: ['interviews'] });
      onDone?.();
      onClose();
    },
  });
  const submit = () => {
    const e: Record<string, string> = {};
    if (!v.when) e.when = 'Choose a date and time';
    else if (new Date(zonedToUtc(v.when, tz)).getTime() < Date.now()) e.when = 'Choose a time in the future';
    if (!v.interviewers.length) e.interviewers = 'Choose at least one interviewer';
    if (v.meetingUrl && !/^https?:\/\//.test(v.meetingUrl)) e.meetingUrl = 'Enter a full link starting with https://';
    setErrors(e);
    if (!Object.keys(e).length) m.mutate();
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      wide
      title="Schedule a structured interview"
      description={`${candidateName ? `${candidateName}. ` : ''}Times are in the organization's timezone (${tz}) and stored in UTC. Every interviewer scores the same five criteria independently.`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={m.isPending} onClick={submit}>Schedule interview</Button></>}
    >
      <div className="grid md:grid-cols-2 gap-x-4 gap-y-2">
        <TextField label="Date and time" type="datetime-local" required value={v.when} error={errors.when} onChange={(e) => setV({ ...v, when: e.target.value })} />
        <SelectField label="Duration" value={v.duration} onChange={(x) => setV({ ...v, duration: x })} options={[30, 45, 60, 90, 120].map((n) => ({ value: String(n), label: `${n} minutes` }))} />
        <SelectField label="Interview type" value={v.type} onChange={(x) => setV({ ...v, type: x as InterviewType })} options={Object.entries(INTERVIEW_TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
        {v.type === 'ONSITE' || v.type === 'HR' || v.type === 'PANEL' ? (
          <TextField label="Location" value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} />
        ) : (
          <TextField label="Meeting link" type="url" placeholder="https://" value={v.meetingUrl} error={errors.meetingUrl} onChange={(e) => setV({ ...v, meetingUrl: e.target.value })} />
        )}
        <Field label="Interviewers" required error={errors.interviewers} className="md:col-span-2">
          {() => (
            <div className="grid sm:grid-cols-2 gap-x-4">
              {staff.data?.data.map((s) => (
                <label key={s.id} className="check">
                  <input type="checkbox" checked={v.interviewers.includes(s.id)} onChange={(e) => setV({ ...v, interviewers: e.target.checked ? [...v.interviewers, s.id] : v.interviewers.filter((x) => x !== s.id) })} />
                  {s.name} <span className="muted text-xs">{s.title}</span>
                </label>
              )) ?? <span className="text-sm muted">Loading staff…</span>}
            </div>
          )}
        </Field>
        <TextAreaField className="md:col-span-2" label="Standard questions" rows={4} help="One per line. Every candidate for this round gets the same questions." value={v.questions} onChange={(e) => setV({ ...v, questions: e.target.value })} />
        <TextAreaField className="md:col-span-2" label="Notes for the panel" rows={2} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
      </div>
      {m.isError && <ErrorState error={m.error} title="The interview was not scheduled" />}
    </Dialog>
  );
}
