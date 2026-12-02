import { useAuth } from '@/stores/auth';
import { refreshSession } from './api';

export interface ChangeEvent { type: string; resource: string; resourceId?: string; organizationId?: string | null; at: string }

/**
 * Consumes the API's Server-Sent Events change feed with fetch streaming, so
 * the bearer token travels in a header rather than a URL. Reconnects with
 * backoff and reports connection state for the UI.
 */
export function connectChangeStream(onEvent: (e: ChangeEvent) => void, onState: (s: 'live' | 'reconnecting' | 'offline') => void): () => void {
  let stopped = false;
  let controller: AbortController | null = null;
  let attempt = 0;

  const run = async () => {
    while (!stopped) {
      controller = new AbortController();
      try {
        const token = useAuth.getState().accessToken;
        if (!token) return;
        const res = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/api/v1/events/stream`, { headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' }, signal: controller.signal });
        if (res.status === 401) {
          if (!(await refreshSession())) return;
          continue;
        }
        if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
        attempt = 0;
        onState('live');
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          let idx;
          while ((idx = buffer.indexOf('\n\n')) >= 0) {
            const chunk = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            const event = /^event: (.+)$/m.exec(chunk)?.[1];
            const data = /^data: (.+)$/m.exec(chunk)?.[1];
            if (event === 'change' && data) {
              try {
                onEvent(JSON.parse(data));
              } catch {
                /* ignore malformed */
              }
            }
          }
        }
      } catch {
        if (stopped) return;
      }
      if (stopped) return;
      onState(navigator.onLine ? 'reconnecting' : 'offline');
      attempt++;
      await new Promise((r) => setTimeout(r, Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5))));
    }
  };
  void run();
  return () => {
    stopped = true;
    controller?.abort();
  };
}
