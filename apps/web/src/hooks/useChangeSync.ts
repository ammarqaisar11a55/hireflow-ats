import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { keysForEvent } from '@/lib/queryKeys';
import { connectChangeStream } from '@/services/events';
import { useAuth } from '@/stores/auth';

/**
 * Keeps every open screen in step with the shared backend: server change
 * events invalidate the affected TanStack Query caches, which refetch. When the
 * stream is down, queries still refetch on focus and reconnect.
 */
export function useChangeSync() {
  const qc = useQueryClient();
  const status = useAuth((s) => s.status);
  const [state, setState] = useState<'live' | 'reconnecting' | 'offline' | 'idle'>('idle');
  useEffect(() => {
    if (status !== 'authenticated') return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const pending = new Set<string>();
    const stop = connectChangeStream(
      (event) => {
        keysForEvent(event.resource).forEach((k) => pending.add(JSON.stringify(k)));
        // Batch bursts of events into one refetch round.
        timer ??= setTimeout(() => {
          pending.forEach((k) => qc.invalidateQueries({ queryKey: JSON.parse(k) }));
          pending.clear();
          timer = null;
        }, 150);
      },
      (s) => {
        setState(s);
        if (s === 'live') qc.invalidateQueries();
      },
    );
    const goOnline = () => setState((s) => (s === 'offline' ? 'reconnecting' : s));
    const goOffline = () => setState('offline');
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      stop();
      if (timer) clearTimeout(timer);
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [status, qc]);
  return state;
}
