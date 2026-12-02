import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { ErrorState } from '@/components/ui/States';
import { AuthLayout } from '@/layouts/AuthLayout';
import { ApiError, api, get, post } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { Me, User } from '@/types/api';
import { homeFor } from '../session';
import { emailSchema, passwordSchema } from './schemas';

type Session = { user: User; accessToken: string };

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
      title="Sign in to HireFlow"
      description="One account for the web and the Android app."
      footer={<>New candidate? <Link to="/register" className="link">Create an account</Link></>}
    >
      {sessionExpired && <p className="banner" role="status">Your session expired. Sign in again to pick up where you left off.</p>}
      <form className="grid gap-3" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v), () => form.setFocus(Object.keys(form.formState.errors)[0] as 'email'))}>
        <TextField label="Email" type="email" autoComplete="email" inputMode="email" error={form.formState.errors.email?.message} {...form.register('email')} />
        <TextField label="Password" type="password" autoComplete="current-password" error={form.formState.errors.password?.message} {...form.register('password')} />
        <FormError error={m.error} />
        <Button type="submit" variant="primary" loading={m.isPending} className="w-full mt-1">Sign in</Button>
        <Link to="/forgot-password" className="link text-sm justify-self-center">Forgot your password?</Link>
      </form>
    </AuthLayout>
  );
}

const registerSchema = z.object({ name: z.string().trim().min(2, 'Enter your full name'), email: emailSchema, password: passwordSchema });

export function RegisterPage() {
  const navigate = useNavigate();
  const form = useForm<z.infer<typeof registerSchema>>({ resolver: zodResolver(registerSchema), mode: 'onTouched' });
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof registerSchema>) => completeSignIn((await post<Session>('/auth/register', v)).accessToken),
    onSuccess: () => navigate('/my/profile?welcome=1', { replace: true }),
  });
  return (
    <AuthLayout
      title="Create your candidate account"
      description="Apply for vacancies and follow every application in one place. HR staff join by invitation from their organization."
      footer={<>Already have an account? <Link to="/login" className="link">Sign in</Link></>}
    >
      <form className="grid gap-3" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <TextField label="Full name" autoComplete="name" required error={form.formState.errors.name?.message} {...form.register('name')} />
        <TextField label="Email" type="email" autoComplete="email" required error={form.formState.errors.email?.message} {...form.register('email')} />
        <TextField label="Password" type="password" autoComplete="new-password" required help="At least 10 characters with upper and lower case letters and a number." error={form.formState.errors.password?.message} {...form.register('password')} />
        <FormError error={m.error} />
        <Button type="submit" variant="primary" loading={m.isPending} className="w-full mt-1">Create account</Button>
        <p className="text-xs muted">We store your profile and resume privately and share them only with organizations you apply to.</p>
      </form>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  const form = useForm<{ email: string }>({ resolver: zodResolver(z.object({ email: emailSchema })), mode: 'onTouched' });
  const m = useMutation({ mutationFn: (v: { email: string }) => post<{ message: string }>('/auth/forgot-password', v) });
  return (
    <AuthLayout title="Reset your password" description="Enter the email you sign in with. If it has an account, we send a link that works for one hour." footer={<Link to="/login" className="link">Back to sign in</Link>}>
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
    <AuthLayout title="Choose a new password" description="Signing in again on your other devices will be required." footer={<Link to="/login" className="link">Back to sign in</Link>}>
      {!token ? (
        <p className="banner banner--error" role="alert">This link is missing its token. Request a new reset link.</p>
      ) : m.isSuccess ? (
        <div className="grid gap-3">
          <p className="banner" role="status"><CheckCircle2 aria-hidden className="text-[var(--color-success)]" /> {m.data.message}</p>
          <Link to="/login" className="btn btn--primary">Sign in</Link>
        </div>
      ) : (
        <form className="grid gap-3" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
          <TextField label="New password" type="password" autoComplete="new-password" error={form.formState.errors.password?.message} help="At least 10 characters with upper and lower case letters and a number." {...form.register('password')} />
          <TextField label="Confirm new password" type="password" autoComplete="new-password" error={form.formState.errors.confirm?.message} {...form.register('confirm')} />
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
    <AuthLayout title="Confirm your email" footer={<Link to="/" className="link">Continue to HireFlow</Link>}>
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
  const form = useForm<z.infer<typeof inviteSchema>>({ resolver: zodResolver(inviteSchema), mode: 'onTouched' });
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof inviteSchema>) => completeSignIn((await post<Session>('/auth/accept-invitation', { token, ...v })).accessToken),
    onSuccess: (me) => navigate(homeFor(me.role), { replace: true }),
  });
  return (
    <AuthLayout title="Join your HR team" description="Set your name and a password to accept the invitation.">
      <form className="grid gap-3" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <TextField label="Full name" autoComplete="name" error={form.formState.errors.name?.message} {...form.register('name')} />
        <TextField label="Password" type="password" autoComplete="new-password" help="At least 10 characters with upper and lower case letters and a number." error={form.formState.errors.password?.message} {...form.register('password')} />
        <FormError error={m.error} />
        <Button type="submit" variant="primary" loading={m.isPending} className="w-full">Accept invitation</Button>
      </form>
    </AuthLayout>
  );
}

export async function resendVerification() {
  return api('/auth/resend-verification', { method: 'POST', body: {} });
}
