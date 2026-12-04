import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Building2, MailPlus, Search, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextField } from '@/components/ui/Field';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState, QueryState, SkeletonRows } from '@/components/ui/States';
import { PasswordSection } from '@/features/settings/SettingsPage';
import { BROWSER_TIME_ZONE, ROLE_LABEL, TIME_ZONES, formatDate, relativeTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { ApiError, del, get, getPage, patch, post } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { HrAdminInvitation, PlatformOrganization, PlatformOrganizationDetail, User } from '@/types/api';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ------------------------------------------------------------------ Organizations */

export function OrganizationsPage() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const orgs = useQuery({
    queryKey: qk.platformOrgs({ q, page }),
    queryFn: () => getPage<PlatformOrganization>('/platform/organizations', { q: q || undefined, page, pageSize: 50 }),
    placeholderData: keepPreviousData,
  });
  const rows = orgs.data?.data ?? [];
  const admins = rows.reduce((n, o) => n + o.hrAdmins.active, 0);
  const pending = rows.reduce((n, o) => n + o.hrAdmins.pendingInvitations, 0);
  return (
    <>
      <PageHeader
        title="Organizations"
        description="Every organization on HireFlow and the HR admins who run it. You set organizations up and look after their HR admins; recruitment data stays inside each organization."
        actions={<Button variant="primary" icon={<Building2 aria-hidden />} onClick={() => setCreating(true)}>New organization</Button>}
      />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pb-4">
        <label className="relative flex-1 basis-55 min-w-0 max-w-md">
          <span className="visually-hidden">Search organizations</span>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 muted" aria-hidden />
          <input className="input !pl-9" type="search" placeholder="Search by name" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        </label>
        {orgs.data && (
          <p className="text-sm muted" role="status">
            {plural(orgs.data.meta.total, 'organization')}, {plural(admins, 'active HR admin')}{pending ? `, ${plural(pending, 'invitation')} waiting` : ''}
          </p>
        )}
      </div>
      <QueryState
        query={orgs}
        skeleton={<SkeletonRows rows={4} />}
        isEmpty={(r) => r.data.length === 0}
        empty={q
          ? <EmptyState title="No organization matches" body={`Nothing is called "${q}". Check the spelling or clear the search.`} />
          : <EmptyState title="No organizations yet" body="Create the first organization and invite its HR admin. They set up the team, vacancies and settings from there." action={<Button variant="primary" onClick={() => setCreating(true)}>New organization</Button>} />}
      >
        {(r) => (
          <>
            <div className="panel px-2 overflow-x-auto">
              <table className="table table--stack">
                <thead>
                  <tr><th>Organization</th><th>HR admins</th><th className="num">Other staff</th><th className="num">Open vacancies</th><th className="num">Applications</th><th>Created</th></tr>
                </thead>
                <tbody>
                  {r.data.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link to={`/platform/organizations/${o.id}`} className="link font-medium">{o.name}</Link>
                        <div className="text-xs muted">{o.timezone}{o.blindScreening ? ', blind screening on' : ''}</div>
                      </td>
                      <td data-label="HR admins"><AdminHealth o={o} /></td>
                      <td data-label="Other staff" className="num fig">{o.otherStaff}</td>
                      <td data-label="Open vacancies" className="num fig">{o.openVacancies}</td>
                      <td data-label="Applications" className="num fig">{o.applications}</td>
                      <td data-label="Created" className="text-sm fig">{formatDate(o.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={r.meta} onPage={setPage} />
          </>
        )}
      </QueryState>
      <NewOrganizationDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

/** An organization with nobody able to administer it is the one thing an operator must not miss. */
function AdminHealth({ o }: { o: PlatformOrganization }) {
  const { active, pendingInvitations } = o.hrAdmins;
  if (active === 0) {
    return (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="chip chip--strong inline-flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" aria-hidden />No active HR admin</span>
        {pendingInvitations > 0 && <span className="muted">{plural(pendingInvitations, 'invitation')} waiting</span>}
      </span>
    );
  }
  return (
    <span className="text-sm">
      <span className="fig">{active}</span> active
      {pendingInvitations > 0 && <span className="muted">, {plural(pendingInvitations, 'invitation')} waiting</span>}
    </span>
  );
}

function NewOrganizationDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const blank = { name: '', timezone: TIME_ZONES.includes(BROWSER_TIME_ZONE) ? BROWSER_TIME_ZONE : 'UTC', blindScreening: true, admin: { name: '', email: '', title: '' } };
  const [f, setF] = useState(blank);
  const create = useMutation({
    mutationFn: () => post<PlatformOrganizationDetail>('/platform/organizations', {
      name: f.name, timezone: f.timezone, blindScreening: f.blindScreening,
      firstAdmin: { name: f.admin.name, email: f.admin.email, title: f.admin.title || undefined },
    }),
    onSuccess: (org) => {
      qc.invalidateQueries({ queryKey: ['platform'] });
      onClose();
      setF(blank);
      navigate(`/platform/organizations/${org.id}`, { state: { invited: f.admin.email } });
    },
  });
  const fe = create.error instanceof ApiError ? create.error.fieldErrors() : {};
  const emailTaken = create.error instanceof ApiError && create.error.code === 'EMAIL_TAKEN';
  return (
    <Dialog
      open={open}
      onClose={() => { onClose(); create.reset(); }}
      title="New organization"
      description="Creates the organization and emails its first HR admin a link to set a password. The link works for 7 days."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={create.isPending} onClick={() => create.mutate()}>Create and send invitation</Button></>}
    >
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        <fieldset className="grid gap-3">
          <legend className="font-medium pb-1">Organization</legend>
          <TextField label="Name" required autoComplete="organization" value={f.name} error={fe.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <SelectField label="Timezone" help="Interview times are shown in this zone. The HR admin can change it later." value={f.timezone} onChange={(v) => setF({ ...f, timezone: v })} options={TIME_ZONES.map((z) => ({ value: z, label: z }))} />
          <label className="check"><input type="checkbox" checked={f.blindScreening} onChange={(e) => setF({ ...f, blindScreening: e.target.checked })} /> Start with blind screening on (recommended)</label>
        </fieldset>
        <fieldset className="grid gap-3">
          <legend className="font-medium pb-1">First HR admin</legend>
          <TextField label="Full name" required autoComplete="off" value={f.admin.name} error={fe['firstAdmin.name']} onChange={(e) => setF({ ...f, admin: { ...f.admin, name: e.target.value } })} />
          <TextField label="Work email" type="email" required autoComplete="off" value={f.admin.email} error={fe['firstAdmin.email'] ?? (emailTaken ? 'An account already uses this email. Use their work email for this organization.' : undefined)} onChange={(e) => setF({ ...f, admin: { ...f.admin, email: e.target.value } })} />
          <TextField label="Job title (optional)" value={f.admin.title} onChange={(e) => setF({ ...f, admin: { ...f.admin, title: e.target.value } })} />
        </fieldset>
        {create.isError && !Object.keys(fe).length && !emailTaken && <ErrorState error={create.error} title="The organization was not created" />}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ One organization */

export function OrganizationDetailPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const invited = (useLocation().state as { invited?: string } | null)?.invited;
  const [notice, setNotice] = useState<string | null>(invited ? `Organization created. Invitation sent to ${invited}. The link works for 7 days.` : null);
  const [inviting, setInviting] = useState(false);
  const [confirm, setConfirm] = useState<{ kind: 'deactivate'; user: User } | { kind: 'revoke'; invite: HrAdminInvitation } | null>(null);
  const org = useQuery({ queryKey: qk.platformOrg(id), queryFn: () => get<PlatformOrganizationDetail>(`/platform/organizations/${id}`) });
  const done = (msg: string) => (data: PlatformOrganizationDetail) => {
    qc.setQueryData(qk.platformOrg(id), data);
    qc.invalidateQueries({ queryKey: ['platform', 'organizations'] });
    setNotice(msg);
    setConfirm(null);
  };
  const setActive = useMutation({ mutationFn: (v: { user: User; isActive: boolean }) => patch<PlatformOrganizationDetail>(`/platform/hr-admins/${v.user.id}`, { isActive: v.isActive }), onSuccess: (d, v) => done(v.isActive ? `${v.user.name} can sign in again.` : `${v.user.name} is deactivated and signed out everywhere.`)(d) });
  const resend = useMutation({ mutationFn: (i: HrAdminInvitation) => post<PlatformOrganizationDetail>(`/platform/invitations/${i.id}/resend`), onSuccess: (d, i) => done(`A new link was sent to ${i.email}. The earlier link no longer works.`)(d) });
  const revoke = useMutation({ mutationFn: (i: HrAdminInvitation) => del<PlatformOrganizationDetail>(`/platform/invitations/${i.id}`), onSuccess: (d, i) => done(`The invitation to ${i.email} is revoked.`)(d!) });
  const failed = [setActive, resend, revoke].find((m) => m.isError);

  return (
    <QueryState query={org} skeleton={<SkeletonRows rows={6} />}>
      {(o) => {
        const active = o.hrAdmins.filter((u) => u.isActive);
        return (
          <>
            <PageHeader
              back={{ to: '/platform/organizations', label: 'Organizations' }}
              title={o.name}
              description={`${o.timezone} timezone, blind screening ${o.blindScreening ? 'on' : 'off'}, created ${formatDate(o.createdAt)}.`}
              actions={<Button variant="primary" icon={<UserPlus aria-hidden />} onClick={() => setInviting(true)}>Add HR admin</Button>}
            />
            {notice && <p className="banner mb-4" role="status">{notice}</p>}
            {failed && <div className="mb-4"><ErrorState error={failed.error} title="The change was not made" /></div>}
            {active.length === 0 && (
              <p className="banner mb-4"><AlertTriangle aria-hidden />Nobody can administer this organization yet. {o.invitations.some((i) => i.status === 'PENDING') ? 'An invitation is waiting to be accepted.' : 'Add an HR admin.'}</p>
            )}

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px] items-start">
              <div className="grid gap-6 min-w-0">
                <section className="panel" aria-labelledby="admins-h">
                  <div className="p-5 pb-2 grid gap-1">
                    <h2 id="admins-h">HR admins</h2>
                    <p className="text-sm muted">They run the organization: its team, vacancies, settings and audit log. An organization always keeps at least one active HR admin.</p>
                  </div>
                  {o.hrAdmins.length === 0 ? (
                    <p className="px-5 pb-5 text-sm muted">No HR admin has joined yet.</p>
                  ) : (
                    <div className="px-2 overflow-x-auto">
                      <table className="table table--stack">
                        <thead><tr><th>Name</th><th>Status</th><th>Last sign-in</th><th>Joined</th><th><span className="visually-hidden">Actions</span></th></tr></thead>
                        <tbody>
                          {o.hrAdmins.map((u) => {
                            const onlyOne = u.isActive && active.length === 1;
                            return (
                              <tr key={u.id}>
                                <td><div className="font-medium">{u.name}</div><div className="text-xs muted">{u.email}{u.title ? `, ${u.title}` : ''}</div></td>
                                <td data-label="Status"><span className={u.isActive ? 'chip' : 'chip chip--quiet'}>{u.isActive ? 'Active' : 'Deactivated'}</span></td>
                                <td data-label="Last sign-in" className="text-sm muted">{u.lastLoginAt ? relativeTime(u.lastLoginAt) : 'Never'}</td>
                                <td data-label="Joined" className="text-sm fig">{formatDate(u.createdAt)}</td>
                                <td className="text-right">
                                  {u.isActive ? (
                                    <Button size="sm" variant="danger" disabled={onlyOne} title={onlyOne ? 'The only active HR admin cannot be deactivated' : undefined} onClick={() => setConfirm({ kind: 'deactivate', user: u })}>Deactivate</Button>
                                  ) : (
                                    <Button size="sm" loading={setActive.isPending && setActive.variables?.user.id === u.id} onClick={() => setActive.mutate({ user: u, isActive: true })}>Reactivate</Button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      {active.length === 1 && <p className="px-3 pt-3 pb-4 text-xs muted rule-t">The only active HR admin cannot be deactivated. Add another HR admin first.</p>}
                    </div>
                  )}
                </section>

                <section className="panel p-5 grid gap-3" aria-labelledby="inv-h">
                  <div className="grid gap-1">
                    <h2 id="inv-h">Invitations</h2>
                    <p className="text-sm muted">Links that have not been accepted. Resending sends a fresh link and cancels the earlier one.</p>
                  </div>
                  {o.invitations.length === 0 ? (
                    <p className="text-sm muted">No open invitations.</p>
                  ) : (
                    <ul className="grid">
                      {o.invitations.map((i) => (
                        <li key={i.id} className="rule-b last:border-0 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                          <div className="min-w-0">
                            <div className="font-medium">{i.name ?? i.email}</div>
                            <div className="text-xs muted">
                              {i.email}, invited {relativeTime(i.invitedAt)}{i.invitedBy ? ` by ${i.invitedBy}` : ''}.{' '}
                              {i.status === 'PENDING' ? `Link expires ${relativeTime(i.expiresAt)}.` : <strong className="font-medium text-ink-2">Link expired {relativeTime(i.expiresAt)}.</strong>}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" icon={<MailPlus aria-hidden />} loading={resend.isPending && resend.variables?.id === i.id} onClick={() => resend.mutate(i)}>Resend</Button>
                            <Button size="sm" variant="danger" onClick={() => setConfirm({ kind: 'revoke', invite: i })}>Revoke</Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              <aside className="panel p-5 grid gap-3 xl:sticky xl:top-[calc(var(--topbar-h)+var(--space-lg))]" aria-labelledby="facts-h">
                <h2 id="facts-h">At a glance</h2>
                <dl className="dl">
                  <dt>Address</dt><dd className="fig">{o.slug}</dd>
                  <dt>Other staff</dt><dd className="fig">{o.counts.otherStaff}</dd>
                  <dt>Open vacancies</dt><dd className="fig">{o.counts.openVacancies}</dd>
                  <dt>Applications</dt><dd className="fig">{o.counts.applications}</dd>
                </dl>
                <p className="text-xs muted">Counts only. Candidates, applications and evaluations are visible to the organization's own staff, never on the platform.</p>
              </aside>
            </div>

            <InviteHrAdminDialog orgId={o.id} orgName={o.name} open={inviting} onClose={() => setInviting(false)} onSent={(email, d) => { qc.setQueryData(qk.platformOrg(o.id), d); qc.invalidateQueries({ queryKey: ['platform', 'organizations'] }); setNotice(`Invitation sent to ${email}. The link works for 7 days.`); }} />
            <Dialog
              open={confirm?.kind === 'deactivate'}
              onClose={() => setConfirm(null)}
              title="Deactivate this HR admin?"
              description={confirm?.kind === 'deactivate' ? `${confirm.user.name} is signed out on every device, including Android, and cannot sign in until reactivated. Their records and decisions stay in the organization.` : undefined}
              footer={<><Button onClick={() => setConfirm(null)}>Cancel</Button><Button variant="danger-solid" loading={setActive.isPending} onClick={() => confirm?.kind === 'deactivate' && setActive.mutate({ user: confirm.user, isActive: false })}>Deactivate</Button></>}
            >
              {setActive.isError && <ErrorState error={setActive.error} title="Not deactivated" />}
            </Dialog>
            <Dialog
              open={confirm?.kind === 'revoke'}
              onClose={() => setConfirm(null)}
              title="Revoke this invitation?"
              description={confirm?.kind === 'revoke' ? `The link sent to ${confirm.invite.email} stops working at once. You can invite them again later.` : undefined}
              footer={<><Button onClick={() => setConfirm(null)}>Cancel</Button><Button variant="danger-solid" loading={revoke.isPending} onClick={() => confirm?.kind === 'revoke' && revoke.mutate(confirm.invite)}>Revoke invitation</Button></>}
            >
              {revoke.isError && <ErrorState error={revoke.error} title="Not revoked" />}
            </Dialog>
          </>
        );
      }}
    </QueryState>
  );
}

function InviteHrAdminDialog({ orgId, orgName, open, onClose, onSent }: { orgId: string; orgName: string; open: boolean; onClose: () => void; onSent: (email: string, d: PlatformOrganizationDetail) => void }) {
  const [f, setF] = useState({ name: '', email: '', title: '' });
  const invite = useMutation({
    mutationFn: () => post<PlatformOrganizationDetail>(`/platform/organizations/${orgId}/hr-admins`, { name: f.name, email: f.email, title: f.title || undefined }),
    onSuccess: (d) => { onSent(f.email, d); setF({ name: '', email: '', title: '' }); onClose(); },
  });
  const fe = invite.error instanceof ApiError ? invite.error.fieldErrors() : {};
  const emailTaken = invite.error instanceof ApiError && invite.error.code === 'EMAIL_TAKEN';
  return (
    <Dialog
      open={open}
      onClose={() => { onClose(); invite.reset(); }}
      title="Add an HR admin"
      description={`They receive an email link to set a password and join ${orgName} as an HR admin, with full control of its team, vacancies and settings.`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={invite.isPending} onClick={() => invite.mutate()}>Send invitation</Button></>}
    >
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); invite.mutate(); }}>
        <TextField label="Full name" required autoComplete="off" value={f.name} error={fe.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <TextField label="Work email" type="email" required autoComplete="off" value={f.email} error={fe.email ?? (emailTaken ? 'An account already uses this email.' : undefined)} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <TextField label="Job title (optional)" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        {invite.isError && !Object.keys(fe).length && !emailTaken && <ErrorState error={invite.error} title="The invitation was not sent" />}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ Account */

export function PlatformAccountPage() {
  const user = useAuth((s) => s.user);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const changePw = useMutation({ mutationFn: () => post('/auth/change-password', pw), onSuccess: () => setPw({ currentPassword: '', newPassword: '' }) });
  return (
    <>
      <PageHeader title="Account" description="Platform administrators sit above every organization and are created by the people who run HireFlow, not by invitation." />
      <div className="grid gap-6 max-w-190">
        <section className="panel p-5 md:p-6 grid gap-3" aria-labelledby="acc-h">
          <h2 id="acc-h">You</h2>
          <dl className="dl">
            <dt>Name</dt><dd>{user?.name}</dd>
            <dt>Email</dt><dd>{user?.email}</dd>
            <dt>Role</dt><dd>{user ? ROLE_LABEL[user.role] : ''}</dd>
          </dl>
        </section>
        <PasswordSection pw={pw} setPw={setPw} m={changePw} />
      </div>
    </>
  );
}
