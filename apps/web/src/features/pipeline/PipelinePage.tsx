import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, GripVertical, MoreHorizontal, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { StatusChip } from '@/components/StatusChip';
import { Menu } from '@/components/ui/Menu';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { useDebounced } from '@/hooks/useDebounced';
import { useUrlState } from '@/hooks/useUrlState';
import { PIPELINE, STATUS_LABEL, formatDateTime, relativeTime } from '@/lib/format';
import { DECISIONS, canMove } from '@/lib/pipeline';
import { qk } from '@/lib/queryKeys';
import { ApiError, errorMessage, getPage, patch } from '@/services/api';
import { useAuth } from '@/stores/auth';
import type { ApplicationListItem, ApplicationStatus, Job, Page } from '@/types/api';
import { ScheduleInterviewDialog, StatusChangeDialog } from '../applications/dialogs';

const OPEN_LANES: ApplicationStatus[] = PIPELINE.slice(0, 7);

export function PipelinePage() {
  const user = useAuth((s) => s.user);
  const tz = user?.organization?.timezone;
  const qc = useQueryClient();
  const [f, set] = useUrlState({ jobId: '', q: '', closed: '' });
  const [search, setSearch] = useState(f.q);
  const q = useDebounced(search, 300);
  useEffect(() => {
    if (q !== f.q) set({ q });
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const jobs = useQuery({ queryKey: qk.jobs({ board: true }), queryFn: () => getPage<Job>('/jobs', { pageSize: 100 }) });
  const params = { jobId: f.jobId || undefined, q: f.q || undefined, pageSize: 200, sort: 'updated' };
  const key = qk.applications({ ...params, board: true });
  const apps = useQuery({ queryKey: key, queryFn: () => getPage<ApplicationListItem>('/applications', params) });
  const lanes = f.closed ? PIPELINE : [...OPEN_LANES, 'REJECTED' as ApplicationStatus];

  const [dragging, setDragging] = useState<ApplicationListItem | null>(null);
  const [overLane, setOverLane] = useState<ApplicationStatus | null>(null);
  const [decision, setDecision] = useState<{ app: ApplicationListItem; to: ApplicationStatus } | null>(null);
  const [schedule, setSchedule] = useState<ApplicationListItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const move = useMutation({
    mutationFn: ({ app, to }: { app: ApplicationListItem; to: ApplicationStatus }) => patch(`/applications/${app.id}/status`, { status: to, expectedVersion: app.version }),
    onMutate: async ({ app, to }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<Page<ApplicationListItem>>(key);
      qc.setQueryData<Page<ApplicationListItem>>(key, (old) => old && { ...old, data: old.data.map((a) => (a.id === app.id ? { ...a, status: to, version: a.version + 1 } : a)) });
      return { prev };
    },
    onError: (err, { app }, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      setNotice(err instanceof ApiError && err.code === 'STALE_VERSION' ? `${app.candidate?.displayName} was moved by someone else. The board has been refreshed.` : `${app.candidate?.displayName} could not be moved: ${errorMessage(err)}`);
    },
    onSuccess: (_d, { app, to }) => setNotice(`${app.candidate?.displayName} moved to ${STATUS_LABEL[to].toLowerCase()}.`),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['applications'] });
      qc.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  const request = (app: ApplicationListItem, to: ApplicationStatus) => {
    if (app.status === to) return;
    if (!canMove(user?.role, app.status, to)) {
      setNotice(`${app.candidate?.displayName} cannot move from ${STATUS_LABEL[app.status].toLowerCase()} to ${STATUS_LABEL[to].toLowerCase()}.`);
      return;
    }
    if (to === 'INTERVIEW_SCHEDULED') return setSchedule(app);
    if (DECISIONS.includes(to)) return setDecision({ app, to });
    move.mutate({ app, to });
  };

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const grouped = useMemo(() => {
    const g = Object.fromEntries(PIPELINE.map((s) => [s, [] as ApplicationListItem[]])) as Record<ApplicationStatus, ApplicationListItem[]>;
    apps.data?.data.forEach((a) => g[a.status].push(a));
    return g;
  }, [apps.data]);

  const onStart = (e: DragStartEvent) => setDragging(apps.data?.data.find((a) => a.id === e.active.id) ?? null);
  const onEnd = (e: DragEndEvent) => {
    const app = apps.data?.data.find((a) => a.id === e.active.id);
    setDragging(null);
    setOverLane(null);
    if (app && e.over) request(app, e.over.id as ApplicationStatus);
  };

  return (
    <>
      <PageHeader title="Pipeline" description="Drag a card to move an application, or use its menu. Every move is a person's decision, checked by the server and recorded in the history." />
      <div className="flex flex-wrap items-center gap-3 pb-4">
        <label className="w-full sm:w-72">
          <span className="visually-hidden">Vacancy</span>
          <select className="select" value={f.jobId} onChange={(e) => set({ jobId: e.target.value })}>
            <option value="">All vacancies</option>
            {jobs.data?.data.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
          </select>
        </label>
        <label className="relative flex-1 min-w-[200px] max-w-sm">
          <span className="visually-hidden">Search applications</span>
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 muted" aria-hidden />
          <input className="input !pl-9" type="search" placeholder="Skill, reference or vacancy" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={Boolean(f.closed)} onChange={(e) => set({ closed: e.target.checked ? '1' : '' })} /> Show hired and withdrawn
        </label>
      </div>
      <p className="visually-hidden" role="status" aria-live="polite">{notice}</p>
      {notice && (
        <div className="banner mb-3" role="status">
          <span className="flex-1">{notice}</span>
          <button type="button" className="link text-sm" onClick={() => setNotice(null)}>Dismiss</button>
        </div>
      )}
      {apps.isError ? (
        <ErrorState error={apps.error} onRetry={() => apps.refetch()} />
      ) : (
        <DndContext sensors={sensors} onDragStart={onStart} onDragEnd={onEnd} onDragOver={(e) => setOverLane((e.over?.id as ApplicationStatus) ?? null)} onDragCancel={() => { setDragging(null); setOverLane(null); }}>
          <div className="board desk" aria-label="Recruitment pipeline board">
            {lanes.map((status) => (
              <Lane
                key={status}
                status={status}
                items={grouped[status]}
                loading={apps.isPending}
                over={overLane === status}
                blocked={Boolean(dragging) && dragging!.status !== status && !canMove(user?.role, dragging!.status, status)}
                render={(a) => <AppCard key={a.id} app={a} tz={tz} onMove={(to) => request(a, to)} role={user?.role} />}
              />
            ))}
          </div>
          <DragOverlay dropAnimation={null}>{dragging && <CardBody app={dragging} tz={tz} overlay />}</DragOverlay>
        </DndContext>
      )}
      <StatusChangeDialog open={Boolean(decision)} onClose={() => setDecision(null)} applicationId={decision?.app.id ?? ''} version={decision?.app.version} to={decision?.to ?? null} candidateName={decision?.app.candidate?.displayName} onDone={() => setNotice(`${decision?.app.candidate?.displayName}: decision recorded.`)} />
      <ScheduleInterviewDialog open={Boolean(schedule)} onClose={() => setSchedule(null)} applicationId={schedule?.id ?? ''} candidateName={schedule?.candidate?.displayName} onDone={() => setNotice(`Interview scheduled for ${schedule?.candidate?.displayName}.`)} />
    </>
  );
}

function Lane({ status, items, render, loading, over, blocked }: { status: ApplicationStatus; items: ApplicationListItem[]; render: (a: ApplicationListItem) => React.ReactNode; loading: boolean; over: boolean; blocked: boolean }) {
  const { setNodeRef } = useDroppable({ id: status, disabled: blocked });
  return (
    <section ref={setNodeRef} className="lane p-1" data-over={over && !blocked} data-blocked={blocked} aria-labelledby={`lane-${status}`}>
      <header className="flex items-baseline justify-between px-2 pt-1 pb-3">
        <h2 id={`lane-${status}`} className="!text-[0.95rem]">{STATUS_LABEL[status]}</h2>
        <span className="fig text-sm muted">{loading ? '' : items.length}</span>
      </header>
      <ol className="grid gap-2.5 content-start min-h-24 pb-2">
        {loading ? [0, 1].map((i) => <li key={i}><Skeleton className="h-[104px]" /></li>) : items.length ? items.map(render) : <li className="text-xs muted px-2 py-6 text-center border border-dashed border-rule-2 rounded-md">No applications</li>}
      </ol>
    </section>
  );
}

function AppCard({ app, tz, onMove, role }: { app: ApplicationListItem; tz?: string; onMove: (to: ApplicationStatus) => void; role?: string }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: app.id, disabled: app.status === 'HIRED' || app.status === 'REJECTED' || app.status === 'WITHDRAWN' });
  const targets = PIPELINE.filter((s) => canMove(role as never, app.status, s));
  return (
    <li ref={setNodeRef} data-dragging={isDragging || undefined} className="index-card">
      <div className="flex items-start gap-1">
        {targets.length > 0 && (
          <button type="button" className="drag-handle -ml-1.5 mt-0.5 inline-grid place-items-center w-6 h-7 rounded muted hover:bg-paper-2" aria-label={`Drag ${app.candidate?.displayName}`} {...listeners} {...attributes}>
            <GripVertical className="w-4 h-4" aria-hidden />
          </button>
        )}
        <div className="grid min-w-0 flex-1 gap-0.5">
          <Link to={`/applications/${app.id}`} className="font-medium text-[0.95rem] leading-snug no-underline hover:underline truncate">{app.candidate?.displayName}</Link>
          <span className="text-xs muted truncate">{app.job.title}</span>
        </div>
        {targets.length > 0 && (
          <Menu trigger={(p) => <button type="button" className="btn btn--quiet btn--icon btn--sm -mr-1.5" aria-label={`Move ${app.candidate?.displayName}`} {...p}><MoreHorizontal /></button>}>
            {(close) => (
              <>
                <p className="label px-2.5 pt-1 pb-1.5">Move to</p>
                {targets.map((t) => <button key={t} type="button" role="menuitem" className="menu__item" onClick={() => { close(); onMove(t); }}>{STATUS_LABEL[t]}</button>)}
              </>
            )}
          </Menu>
        )}
      </div>
      <CardMeta app={app} tz={tz} />
    </li>
  );
}

function CardMeta({ app, tz }: { app: ApplicationListItem; tz?: string }) {
  return (
    <>
      {app.candidate?.headline && <p className="text-xs text-ink-2 line-clamp-2">{app.candidate.headline}</p>}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        {app.status === 'HIRED' ? <StatusChip status="HIRED" /> : <span className="text-xs muted">{relativeTime(app.updatedAt)}</span>}
        {app.matchScore !== null && <span className="text-xs muted">match <span className="fig text-ink">{app.matchScore}</span></span>}
      </div>
      {app.nextInterviewAt && (
        <p className="text-xs inline-flex items-center gap-1.5 text-ink-2"><CalendarClock className="w-3.5 h-3.5" aria-hidden />{formatDateTime(app.nextInterviewAt, tz, false)}</p>
      )}
    </>
  );
}

function CardBody({ app, tz, overlay }: { app: ApplicationListItem; tz?: string; overlay?: boolean }) {
  return (
    <div className={`index-card ${overlay ? 'index-card--overlay' : ''} w-[260px]`}>
      <div className="grid gap-0.5">
        <span className="font-medium text-[0.95rem]">{app.candidate?.displayName}</span>
        <span className="text-xs muted">{app.job.title}</span>
      </div>
      <CardMeta app={app} tz={tz} />
    </div>
  );
}
