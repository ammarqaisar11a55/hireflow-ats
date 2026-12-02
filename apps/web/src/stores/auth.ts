import { create } from 'zustand';
import type { Me } from '@/types/api';

/**
 * The access token lives in memory only. The refresh token is an HttpOnly
 * cookie the browser sends to /api/v1/auth, so scripts never see it.
 */
interface AuthState {
  user: Me | null;
  accessToken: string | null;
  status: 'unknown' | 'authenticated' | 'anonymous';
  sessionExpired: boolean;
  setSession: (token: string, user?: Me | null) => void;
  setUser: (user: Me) => void;
  clear: (expired?: boolean) => void;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  status: 'unknown',
  sessionExpired: false,
  setSession: (accessToken, user) => set((s) => ({ accessToken, user: user ?? s.user, status: 'authenticated', sessionExpired: false })),
  setUser: (user) => set({ user }),
  clear: (expired = false) => set({ user: null, accessToken: null, status: 'anonymous', sessionExpired: expired }),
}));

export const isStaff = (role?: string | null) => role === 'HR_ADMIN' || role === 'RECRUITER' || role === 'HIRING_MANAGER';
