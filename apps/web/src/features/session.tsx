import { useQuery } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { SkeletonRows } from '@/components/ui/States';
import { qk } from '@/lib/queryKeys';
import { get, refreshSession } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { Me, Role } from '@/types/api';

/** Restores the session from the HttpOnly refresh cookie on first load. */
export function useBootstrapSession() {
  const status = useAuth((s) => s.status);
  useEffect(() => {
    if (status !== 'unknown') return;
    refreshSession().then(async (ok) => {
      if (!ok) return useAuth.getState().clear(false);
      try {
        useAuth.getState().setUser(await get<Me>('/users/me'));
      } catch {
        useAuth.getState().clear(false);
      }
    });
  }, [status]);
}

export function useMe() {
  const status = useAuth((s) => s.status);
  return useQuery({
    queryKey: qk.me,
    queryFn: async () => {
      const me = await get<Me>('/users/me');
      useAuth.getState().setUser(me);
      return me;
    },
    enabled: status === 'authenticated',
    initialData: useAuth.getState().user ?? undefined,
  });
}

export function homeFor(role?: Role) {
  if (role === 'PLATFORM_ADMIN') return '/platform';
  return role === 'CANDIDATE' ? '/my' : '/dashboard';
}

export function RequireAuth({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'unknown' || (status === 'authenticated' && !user)) {
    return (
      <div className="container py-16" aria-busy>
        <SkeletonRows rows={4} />
      </div>
    );
  }
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && user && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return <>{children}</>;
}
