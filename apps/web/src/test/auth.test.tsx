import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from '@/features/auth/AuthPages';
import { RequireAuth } from '@/features/session';
import { useAuth } from '@/stores/auth';

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<RequireAuth roles={['RECRUITER']}><h1>Recruiter dashboard</h1></RequireAuth>} />
          <Route path="/my" element={<RequireAuth roles={['CANDIDATE']}><h1>Candidate home</h1></RequireAuth>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const me = { id: 'u1', name: 'Demo Recruiter', email: 'recruiter@example.com', role: 'RECRUITER', organizationId: 'o1', title: null, isVerified: true, isActive: true, organization: null, home: '/dashboard' };

describe('authentication screens', () => {
  beforeEach(() => useAuth.getState().clear(false));
  afterEach(() => vi.unstubAllGlobals());

  it('explains invalid fields instead of submitting', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderAt('/login');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/Enter your email address/)).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('signs in and redirects by role', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/auth/login')) return new Response(JSON.stringify({ data: { user: me, accessToken: 'tok' } }), { status: 200 });
        if (url.endsWith('/users/me')) return new Response(JSON.stringify({ data: me }), { status: 200 });
        return new Response('{}', { status: 404 });
      }),
    );
    const user = userEvent.setup();
    renderAt('/login');
    await user.type(screen.getByLabelText('Email'), 'recruiter@example.com');
    await user.type(screen.getByLabelText('Password'), 'Secret123456');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'Recruiter dashboard' })).toBeInTheDocument();
    expect(useAuth.getState().accessToken).toBe('tok');
  });

  it('shows the server message on wrong credentials', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { code: 'INVALID_CREDENTIALS', message: 'The email or password is incorrect.' } }), { status: 401 })));
    const user = userEvent.setup();
    renderAt('/login');
    await user.type(screen.getByLabelText('Email'), 'x@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('The email or password is incorrect.')).toBeInTheDocument();
  });

  it('keeps anonymous visitors out of staff routes and other roles out of each other', async () => {
    renderAt('/dashboard');
    useAuth.getState().clear(false);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument());
  });

  it('redirects a candidate away from a recruiter route', async () => {
    useAuth.getState().setSession('tok', { ...me, role: 'CANDIDATE', organizationId: null, home: '/my' } as never);
    renderAt('/dashboard');
    expect(await screen.findByRole('heading', { name: 'Candidate home' })).toBeInTheDocument();
  });
});
