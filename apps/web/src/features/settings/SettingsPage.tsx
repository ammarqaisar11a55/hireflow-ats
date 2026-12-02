import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Field';
import { ErrorState, SkeletonRows } from '@/components/ui/States';
import { qk } from '@/lib/queryKeys';
import { get, patch, post } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { Organization, User } from '@/types/api';

const ZONES = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? ['UTC', 'Asia/Karachi', 'Europe/London', 'America/New_York'];

export function SettingsPage() {
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const isAdmin = user?.role === 'HR_ADMIN';
  const org = useQuery({ queryKey: qk.org, queryFn: () => get<Organization>('/organization') });
  const [o, setO] = useState<Organization | null>(null);
  useEffect(() => { if (org.data) setO(org.data); }, [org.data]);
  const saveOrg = useMutation({ mutationFn: () => patch<Organization>('/organization', { name: o!.name, timezone: o!.timezone, settings: o!.settings }), onSuccess: (d) => { qc.setQueryData(qk.org, d); qc.invalidateQueries({ queryKey: qk.me }); } });
  const [profile, setProfile] = useState({ name: user?.name ?? '', title: user?.title ?? '' });
  const saveProfile = useMutation({ mutationFn: () => patch<User>(`/users/${user!.id}`, profile), onSuccess: () => qc.invalidateQueries({ queryKey: qk.me }) });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const changePw = useMutation({ mutationFn: () => post('/auth/change-password', pw), onSuccess: () => setPw({ currentPassword: '', newPassword: '' }) });
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-6 max-w-[760px]">
        <section className="panel p-5 md:p-6 grid gap-4" aria-labelledby="org-h">
          <div className="grid gap-1"><h2 id="org-h">Organization</h2>{!isAdmin && <p className="text-sm muted">Only HR admins can change these settings.</p>}</div>
          {!o ? <SkeletonRows rows={3} /> : (
            <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); saveOrg.mutate(); }}>
              <TextField label="Name" value={o.name} disabled={!isAdmin} onChange={(e) => setO({ ...o, name: e.target.value })} />
              <SelectField label="Timezone" help="Interview times are shown and entered in this zone; everything is stored in UTC." value={o.timezone} disabled={!isAdmin} onChange={(e) => setO({ ...o, timezone: e.target.value })} options={ZONES.map((z) => ({ value: z, label: z }))} />
              <label className="check"><input type="checkbox" disabled={!isAdmin} checked={o.settings.blindScreening} onChange={(e) => setO({ ...o, settings: { ...o.settings, blindScreening: e.target.checked } })} /> Blind screening: hide names, contact details and resumes while applications are in initial review</label>
              <label className="check"><input type="checkbox" disabled={!isAdmin} checked={Boolean(o.settings.allowEvaluationVisibilityBeforeSubmit)} onChange={(e) => setO({ ...o, settings: { ...o.settings, allowEvaluationVisibilityBeforeSubmit: e.target.checked } })} /> Let interviewers see colleagues' ratings before submitting their own (not recommended)</label>
              {saveOrg.isError && <ErrorState error={saveOrg.error} />}
              {saveOrg.isSuccess && <p className="text-sm text-[var(--color-success)]" role="status">Organization settings saved.</p>}
              {isAdmin && <div><Button type="submit" variant="primary" loading={saveOrg.isPending}>Save organization</Button></div>}
            </form>
          )}
        </section>
        <section className="panel p-5 md:p-6 grid gap-4" aria-labelledby="me-h">
          <h2 id="me-h">Your profile</h2>
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); saveProfile.mutate(); }}>
            <TextField label="Name" autoComplete="name" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
            <TextField label="Job title" value={profile.title} onChange={(e) => setProfile({ ...profile, title: e.target.value })} />
            {saveProfile.isError && <ErrorState error={saveProfile.error} />}
            {saveProfile.isSuccess && <p className="text-sm text-[var(--color-success)]" role="status">Profile saved.</p>}
            <div><Button type="submit" loading={saveProfile.isPending}>Save profile</Button></div>
          </form>
        </section>
        <PasswordSection pw={pw} setPw={setPw} m={changePw} />
      </div>
    </>
  );
}

export function PasswordSection({ pw, setPw, m }: { pw: { currentPassword: string; newPassword: string }; setPw: (v: { currentPassword: string; newPassword: string }) => void; m: { mutate: () => void; isPending: boolean; isError: boolean; isSuccess: boolean; error: unknown } }) {
  return (
    <section className="panel p-5 md:p-6 grid gap-4" aria-labelledby="pw-h">
      <div className="grid gap-1"><h2 id="pw-h">Password</h2><p className="text-sm muted">Changing it signs you out of every other device, including the Android app.</p></div>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <TextField label="Current password" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
        <TextField label="New password" type="password" autoComplete="new-password" help="At least 10 characters with upper and lower case letters and a number." value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
        {m.isError && <ErrorState error={m.error} title="The password was not changed" />}
        {m.isSuccess && <p className="text-sm text-[var(--color-success)]" role="status">Password changed.</p>}
        <div><Button type="submit" loading={m.isPending}>Change password</Button></div>
      </form>
    </section>
  );
}
