import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, QueryState, SkeletonRows } from '@/components/ui/States';
import { useUrlState } from '@/hooks/useUrlState';
import { relativeTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { getPage, post } from '@/services/api';
import type { Notification } from '@/types/api';

export function NotificationsPage() {
  const qc = useQueryClient();
  const [f, set] = useUrlState({ page: '1', unread: '' });
  const params = { page: f.page, pageSize: 20, unreadOnly: f.unread ? 'true' : undefined };
  const q = useQuery({ queryKey: qk.notifications(params), queryFn: () => getPage<Notification>('/notifications', params), placeholderData: (p) => p });
  const read = useMutation({ mutationFn: (id?: string) => (id ? post(`/notifications/${id}/read`) : post('/notifications/read-all')), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  return (
    <>
      <PageHeader title="Notifications" actions={(q.data?.meta.unread ?? 0) > 0 && <Button onClick={() => read.mutate(undefined)} loading={read.isPending && !read.variables}>Mark all read</Button>} />
      <label className="check mb-2"><input type="checkbox" checked={Boolean(f.unread)} onChange={(e) => set({ unread: e.target.checked ? '1' : '' })} /> Unread only</label>
      <QueryState query={q} skeleton={<SkeletonRows rows={6} height={56} />} isEmpty={(r) => r.data.length === 0} empty={<EmptyState title="You are up to date" body="Application updates, interview schedules and decisions arrive here and on your other devices." />}>
        {(r) => (
          <div className="panel px-4">
            <ul>
              {r.data.map((n) => (
                <li key={n.id} className="flex items-start justify-between gap-4 py-3 rule-b last:border-0">
                  <div className="grid gap-0.5 min-w-0">
                    <span className={n.isRead ? 'text-sm' : 'text-sm font-semibold'}>{n.link ? <Link className="no-underline hover:underline" to={n.link} onClick={() => !n.isRead && read.mutate(n.id)}>{n.title}</Link> : n.title}</span>
                    <span className="text-sm muted">{n.message}</span>
                    <time className="text-xs muted" dateTime={n.createdAt}>{relativeTime(n.createdAt)}</time>
                  </div>
                  {!n.isRead && <Button size="sm" variant="quiet" onClick={() => read.mutate(n.id)}>Mark read</Button>}
                </li>
              ))}
            </ul>
            <Pagination meta={r.meta} onPage={(p) => set({ page: String(p) })} />
          </div>
        )}
      </QueryState>
    </>
  );
}
