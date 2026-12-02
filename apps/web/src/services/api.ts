import { useAuth } from '@/stores/auth';

const BASE = `${import.meta.env.VITE_API_URL ?? ''}/api/v1`;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
  fieldErrors(): Record<string, string> {
    if (!Array.isArray(this.details)) return {};
    return Object.fromEntries((this.details as { path: string; message: string }[]).map((d) => [d.path, d.message]));
  }
}

let refreshing: Promise<boolean> | null = null;

/** Rotates the refresh cookie once, shared by concurrent callers. */
export async function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (!res.ok) return false;
      const body = await res.json();
      useAuth.getState().setSession(body.data.accessToken);
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

type Options = Omit<RequestInit, 'body'> & { body?: unknown; query?: Record<string, string | number | boolean | undefined | null>; retry?: boolean };

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const { body, query, retry = true, headers, ...rest } = opts;
  const qs = query
    ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)])).toString()
    : '';
  const token = useAuth.getState().accessToken;
  const isForm = body instanceof FormData;
  const res = await fetch(`${BASE}${path}${qs === '?' ? '' : qs}`, {
    ...rest,
    credentials: 'include',
    headers: {
      ...(isForm || body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refreshSession()) return api<T>(path, { ...opts, retry: false });
    useAuth.getState().clear(true);
  }
  if (res.status === 204) return undefined as T;
  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    if (!res.ok) throw new ApiError(res.status, 'NETWORK', 'The server returned an unexpected response.');
  }
  if (!res.ok) {
    const err = (payload as { error?: { code: string; message: string; details?: unknown } })?.error;
    throw new ApiError(res.status, err?.code ?? 'UNKNOWN', err?.message ?? 'Request failed.', err?.details);
  }
  return payload as T;
}

export const get = <T>(path: string, query?: Options['query']) => api<{ data: T }>(path, { query }).then((r) => r.data);
export const getPage = <T>(path: string, query?: Options['query']) => api<{ data: T[]; meta: import('@/types/api').PageMeta }>(path, { query });
export const post = <T>(path: string, body?: unknown) => api<{ data: T }>(path, { method: 'POST', body: body ?? {} }).then((r) => r?.data);
export const patch = <T>(path: string, body: unknown) => api<{ data: T }>(path, { method: 'PATCH', body }).then((r) => r.data);
export const del = <T>(path: string, body?: unknown) => api<{ data: T } | undefined>(path, { method: 'DELETE', body }).then((r) => r?.data);

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof TypeError) return 'Cannot reach the HireFlow server. Check your connection and try again.';
  return 'Something went wrong. Please try again.';
}
