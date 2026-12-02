import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextField } from '@/components/ui/Field';
import { EmptyState, ErrorState, QueryState, SkeletonRows } from '@/components/ui/States';
import { ROLE_LABEL, formatDate, relativeTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { ApiError, getPage, patch, post } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { User } from '@/types/api';

export function TeamPage() {
  const me = useAuth((s) => s.user);
  const isAdmin = me?.role === 'HR_ADMIN';
  const qc = useQueryClient();
  const [inactive, setInactive] = useState(false);
  const users = useQuery({ queryKey: qk.users({ inactive }), queryFn: () => getPage<User>('/users', { pageSize: 200, includeInactive: inactive ? 'true' : undefined }) });
  const [inviting, setInviting] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', role: 'RECRUITER', title: '' });
  const [sent, setSent] = useState<string | null>(null);
  const invite = useMutation({ mutationFn: () => post('/users/invitations', form), onSuccess: () => { setSent(form.email); setInviting(false); } });
  const update = useMutation({ mutationFn: ({ id, body }: { id: string; body: object }) => patch<User>(`/users/${id}`, body), onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }) });
  const fe = invite.error instanceof ApiError ? invite.error.fieldErrors() : {};
  return (
    <>
      <PageHeader title="Team" description="HR staff join by invitation only. Roles decide what each person can see and do, enforced by the server."
        actions={isAdmin && <Button variant="primary" icon={<UserPlus aria-hidden />} onClick={() => { setForm({ name: '', email: '', role: 'RECRUITER', title: '' }); invite.reset(); setInviting(true); }}>Invite</Button>} />
      {sent && <p className="banner mb-4" role="status">Invitation sent to {sent}. The link works for 7 days.</p>}
      {update.isError && <div className="mb-4"><ErrorState error={update.error} title="The change was not saved" /></div>}
      <label className="check mb-2"><input type="checkbox" checked={inactive} onChange={(e) => setInactive(e.target.checked)} /> Include deactivated accounts</label>
      <QueryState query={users} skeleton={<SkeletonRows rows={5} />} isEmpty={(r) => r.data.length === 0} empty={<EmptyState title="Just you so far" body="Invite recruiters and hiring managers to share the pipeline." />}>
        {(r) => (
          <div className="panel px-2 overflow-x-auto">
            <table className="table table--stack">
              <thead><tr><th>Name</th><th>Role</th><th>Last sign-in</th><th>Joined</th>{isAdmin && <th><span className="visually-hidden">Actions</span></th>}</tr></thead>
              <tbody>
                {r.data.map((u) => (
                  <tr key={u.id} className={u.isActive ? '' : 'opacity-60'}>
                    <td><div className="font-medium">{u.name}{u.id === me?.id && <span className="muted font-normal"> (you)</span>}</div><div className="text-xs muted">{u.email}{u.title ? `, ${u.title}` : ''}</div></td>
                    <td data-label="Role">
                      {isAdmin && u.id !== me?.id ? (
                        <select className="select !w-44" aria-label={`Role for ${u.name}`} value={u.role} disabled={update.isPending} onChange={(e) => update.mutate({ id: u.id, body: { role: e.target.value } })}>
                          {(['HR_ADMIN', 'RECRUITER', 'HIRING_MANAGER'] as const).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                        </select>
                      ) : ROLE_LABEL[u.role]}
                    </td>
                    <td data-label="Last sign-in" className="text-sm muted">{u.lastLoginAt ? relativeTime(u.lastLoginAt) : 'Never'}</td>
                    <td data-label="Joined" className="text-sm fig">{formatDate(u.createdAt)}</td>
                    {isAdmin && <td className="text-right">{u.id !== me?.id && <Button size="sm" variant={u.isActive ? 'quiet' : 'secondary'} onClick={() => update.mutate({ id: u.id, body: { isActive: !u.isActive } })}>{u.isActive ? 'Deactivate' : 'Reactivate'}</Button>}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>
      <Dialog open={inviting} onClose={() => setInviting(false)} title="Invite a team member" description="They receive an email link to set a password and join your organization."
        footer={<><Button onClick={() => setInviting(false)}>Cancel</Button><Button variant="primary" loading={invite.isPending} onClick={() => invite.mutate()}>Send invitation</Button></>}>
        <div className="grid gap-2">
          <TextField label="Full name" required value={form.name} error={fe.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField label="Work email" type="email" required value={form.email} error={fe.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <SelectField label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} options={[{ value: 'RECRUITER', label: 'Recruiter' }, { value: 'HIRING_MANAGER', label: 'Hiring manager' }, { value: 'HR_ADMIN', label: 'HR admin' }]} />
          <TextField label="Job title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          {invite.isError && !Object.keys(fe).length && <ErrorState error={invite.error} title="The invitation was not sent" />}
        </div>
      </Dialog>
    </>
  );
}
