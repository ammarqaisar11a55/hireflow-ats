import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CalendarClock, CheckCircle2, EyeOff, FileText, KanbanSquare, ListChecks, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { PasswordField } from '@/components/ui/PasswordField';
import { ErrorState } from '@/components/ui/States';
import { AuthLayout, type AuthPanel } from '@/layouts/AuthLayout';
import { ApiError, api, get, post } from '@/services/api';
import { useAuth } from '@/stores/auth';
import { ROLE_LABEL } from '@/lib/format';
import type { Me, Role, User } from '@/types/api';
import { homeFor } from '../session';
import { emailSchema, passwordSchema } from './schemas';

type Session = { user: User; accessToken: string };

/* Brand panels: real facts about the product, no invented figures or testimonials. */
const SIGN_IN_PANEL: AuthPanel = {
  heading: 'Pick up where your team left off.',
  facts: [
    { icon: KanbanSquare, text: 'The pipeline board, applications and interviews, exactly as your colleagues left them.' },
    { icon: EyeOff, text: 'Initial review hides names, so skills are read first.' },
    { icon: ShieldCheck, text: 'Every decision is made by a person and recorded with its reason.' },
  ],
  image: { src: '/landing/pipeline-screen.jpg', width: 2048, height: 1096, alt: 'The HireFlow pipeline board with applications in interview, offer and hired columns' },
};
const SIGN_UP_PANEL: AuthPanel = {
  heading: 'Follow every application, stage by stage.',
  facts: [
    { icon: ListChecks, text: 'See each stage as it changes, on the web and in the Android app.' },
    { icon: CalendarClock, text: 'Interview times, formats and links arrive with a notification and an email.' },
    { icon: FileText, text: 'Your resume stays private; teams you apply to open it through links that expire.' },
  ],
  image: { src: '/landing/candidate-phone.jpg', width: 780, height: 1688, alt: 'A candidate’s application on a phone showing progress through the interview stage' },
};
const ACCOUNT_PANEL: AuthPanel = {
  heading: 'Structured hiring, decided by people.',
  facts: [
    { icon: ShieldCheck, text: 'Reset links work once and expire after an hour.' },
    { icon: ListChecks, text: 'Changing your password signs out every other device, including Android.' },
  ],
};

async function completeSignIn(token: string) {
  useAuth.getState().setSession(token);
  const me = await get<Me>('/users/me');
  useAuth.getState().setSession(token, me);
  return me;
}

function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  return <ErrorState error={error} title={error instanceof ApiError && error.status === 401 ? 'Sign-in failed' : 'That did not work'} />;
}

const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password') });

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { status, user, sessionExpired } = useAuth();
  const form = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema), mode: 'onTouched' });
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof loginSchema>) => {
      const s = await post<Session>('/auth/login', v);
      return completeSignIn(s.accessToken);
    },
    onSuccess: (me) => {
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && !from.startsWith('/login') ? from : homeFor(me.role), { replace: true });
    },
  });
  if (status === 'authenticated' && user && !m.isPending) return <Navigate to={homeFor(user.role)} replace />;
  return (
    <AuthLayout
      title="Sign in"
      description="One account for HireFlow on the web and on Android."
      panel={SIGN_IN_PANEL}
      footer={
        <>
          <span>New candidate? <Link to="/register" className="link">Create an account</Link></span>
          <span>HR teams join by invitation from their administrator.</span>
        </>
      }
    >
      {sessionExpired && <p className="banner" role="status">Your session expired. Sign in again to pick up where you left off.</p>}
      <form className="grid gap-4" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v), () => form.setFocus(Object.keys(form.formState.errors)[0] as 'email'))}>
        <div className="auth__fields">
          <TextField label="Email" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} error={form.formState.errors.email?.message} {...form.register('email')} />
          <PasswordField label="Password" autoComplete="current-password" error={form.formState.errors.password?.message} {...form.register('password')} />
          <Link to="/forgot-password" className="link text-sm justify-self-start">Forgot your password?</Link>
        </div>
        <FormError error={m.error} />
        <Button type="submit" variant="primary" loading={m.isPending} className="w-full">Sign in</Button>
      </form>
    </AuthLayout>
  );
}

const registerSchema = z.object({ name: z.string().trim().min(2, 'Enter your full name'), email: emailSchema, password: passwordSchema });

export function RegisterPage() {
  const navigate = useNavigate();
  const form = useForm<z.infer<typeof registerSchema>>({ resolver: zodResolver(registerSchema), mode: 'onTouched', defaultValues: { name: '', email: '', password: '' } });
  const password = form.watch('password');
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof registerSchema>) => completeSignIn((await post<Session>('/auth/register', v)).accessToken),
    onSuccess: () => navigate('/my/profile?welcome=1', { replace: true }),
  });
  const e = form.formState.errors;
  return (
    <AuthLayout
      title="Create your candidate account"
      description="Apply for vacancies and follow each application on the web and on Android."
      panel={SIGN_UP_PANEL}
      footer={
        <>
          <span>Already have an account? <Link to="/login" className="link">Sign in</Link></span>
          <span>HR staff join by invitation from their organization.</span>
        </>
      }
    >
      <form className="grid gap-4" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v), (errs) => form.setFocus(Object.keys(errs)[0] as 'name'))}>
        <p className="auth__note">All fields are required.</p>
        <div className="auth__fields">
          <TextField label="Full name" autoComplete="name" error={e.name?.message} {...form.register('name')} />
          <TextField label="Email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} error={e.email?.message} {...form.register('email')} />
          <PasswordField label="Password" autoComplete="new-password" rules value={password} error={e.password ? 'Your password does not meet every requirement yet' : undefined} {...form.register('password')} />
        </div>
        <FormError error={m.error} />
        <Button type="submit" variant="primary" loading={m.isPending} className="w-full">Create account</Button>
        <p className="auth__note">We keep your profile and resume private and share them only with organizations you apply to.</p>
      </form>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  const form = useForm<{ email: string }>({ resolver: zodResolver(z.object({ email: emailSchema })), mode: 'onTouched' });
  const m = useMutation({ mutationFn: (v: { email: string }) => post<{ message: string }>('/auth/forgot-password', v) });
  return (
    <AuthLayout panel={ACCOUNT_PANEL} title="Reset your password" description="Enter the email you sign in with. If it has an account, we send a link that works for one hour." footer={<Link to="/login" className="link">Back to sign in</Link>}>
      {m.isSuccess ? (
        <p className="banner" role="status"><CheckCircle2 aria-hidden className="text-[var(--color-success)]" /> {m.data.message}</p>
      ) : (
        <form className="grid gap-3" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
          <TextField label="Email" type="email" autoComplete="email" error={form.formState.errors.email?.message} {...form.register('email')} />
          <FormError error={m.error} />
          <Button type="submit" variant="primary" loading={m.isPending} className="w-full">Send reset link</Button>
        </form>
      )}
    </AuthLayout>
  );
}

const resetSchema = z.object({ password: passwordSchema, confirm: z.string() }).refine((v) => v.password === v.confirm, { message: 'The passwords do not match', path: ['confirm'] });

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const form = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema), mode: 'onTouched' });
  const m = useMutation({ mutationFn: (v: z.infer<typeof resetSchema>) => post<{ message: string }>('/auth/reset-password', { token, password: v.password }) });
  return (
    <AuthLayout panel={ACCOUNT_PANEL} title="Choose a new password" description="Signing in again on your other devices will be required." footer={<Link to="/login" className="link">Back to sign in</Link>}>
      {!token ? (
        <p className="banner banner--error" role="alert">This link is missing its token. Request a new reset link.</p>
      ) : m.isSuccess ? (
        <div className="grid gap-3">
          <p className="banner" role="status"><CheckCircle2 aria-hidden className="text-[var(--color-success)]" /> {m.data.message}</p>
          <Link to="/login" className="btn btn--primary">Sign in</Link>
        </div>
      ) : (
        <form className="grid gap-3" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
          <PasswordField label="New password" autoComplete="new-password" rules value={form.watch('password') ?? ''} error={form.formState.errors.password ? 'Your password does not meet every requirement yet' : undefined} {...form.register('password')} />
          <PasswordField label="Confirm new password" autoComplete="new-password" error={form.formState.errors.confirm?.message} {...form.register('confirm')} />
          <FormError error={m.error} />
          <Button type="submit" variant="primary" loading={m.isPending} className="w-full">Change password</Button>
        </form>
      )}
    </AuthLayout>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<'pending' | 'ok' | 'error'>('pending');
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    if (!token) return;
    post('/auth/verify-email', { token })
      .then(() => {
        setState('ok');
        const u = useAuth.getState().user;
        if (u) useAuth.getState().setUser({ ...u, isVerified: true });
      })
      .catch((e) => {
        setError(e);
        setState('error');
      });
  }, [token]);
  return (
    <AuthLayout panel={SIGN_UP_PANEL} title="Confirm your email" footer={<Link to="/" className="link">Continue to HireFlow</Link>}>
      {!token && <p className="banner banner--error" role="alert">This link is missing its token. Request a new confirmation email from your profile.</p>}
      {token && state === 'pending' && <p role="status" className="inline-flex items-center gap-2 muted"><span className="spinner" aria-hidden /> Confirming…</p>}
      {state === 'ok' && <p className="banner" role="status"><CheckCircle2 aria-hidden className="text-[var(--color-success)]" /> Your email address is confirmed. You can now apply for vacancies.</p>}
      {state === 'error' && <ErrorState error={error} title="This link did not work" />}
    </AuthLayout>
  );
}

const inviteSchema = z.object({ name: z.string().trim().min(2, 'Enter your full name'), password: passwordSchema });

export function AcceptInvitationPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';
  const preview = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => get<{ email: string; name: string | null; role: Role; organizationName: string | null }>('/auth/invitation', { token }),
    enabled: token.length >= 20,
    retry: false,
  });
  const form = useForm<z.infer<typeof inviteSchema>>({ resolver: zodResolver(inviteSchema), mode: 'onTouched', defaultValues: { name: '', password: '' } });
  useEffect(() => {
    if (preview.data?.name && !form.getValues('name')) form.setValue('name', preview.data.name);
  }, [preview.data, form]);
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof inviteSchema>) => completeSignIn((await post<Session>('/auth/accept-invitation', { token, ...v })).accessToken),
    onSuccess: (me) => navigate(homeFor(me.role), { replace: true }),
  });
  const invite = preview.data;
  if (!token || preview.isError) {
    return (
      <AuthLayout panel={SIGN_IN_PANEL} title="This invitation link does not work" description="It may have expired, been replaced by a newer link, or already been used. Invitation links work for 7 days.">
        <p className="text-sm muted">Ask the person who invited you to send a new link. If you have already joined, sign in instead.</p>
        <Link to="/login" className="btn btn--primary w-full">Go to sign in</Link>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout
      panel={SIGN_IN_PANEL}
      title={invite?.organizationName ? `Join ${invite.organizationName}` : 'Join your HR team'}
      description={invite ? `You are invited as ${ROLE_LABEL[invite.role].toLowerCase()} with ${invite.email}. Check your name and choose a password.` : 'Checking your invitation.'}
    >
      <form className="grid gap-4" noValidate aria-busy={preview.isPending || undefined} onSubmit={form.handleSubmit((v) => m.mutate(v), (errs) => form.setFocus(Object.keys(errs)[0] as 'name'))}>
        <div className="auth__fields">
          <TextField label="Full name" autoComplete="name" error={form.formState.errors.name?.message} {...form.register('name')} />
          <PasswordField label="Password" autoComplete="new-password" rules value={form.watch('password') ?? ''} error={form.formState.errors.password ? 'Your password does not meet every requirement yet' : undefined} {...form.register('password')} />
        </div>
        <FormError error={m.error} />
        <Button type="submit" variant="primary" loading={m.isPending} disabled={preview.isPending} className="w-full">Accept invitation</Button>
      </form>
    </AuthLayout>
  );
}

export async function resendVerification() {
  return api('/auth/resend-verification', { method: 'POST', body: {} });
}
