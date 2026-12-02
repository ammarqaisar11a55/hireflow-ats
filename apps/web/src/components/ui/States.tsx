import { AlertCircle, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { errorMessage } from '@/services/api';
import { Button } from './Button';

export function Skeleton({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={`skeleton ${className}`} style={style} aria-hidden />;
}

export function SkeletonRows({ rows = 5, height = 44 }: { rows?: number; height?: number }) {
  return (
    <div className="grid gap-2" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} style={{ height }} />
      ))}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-2 py-10 px-2">
      <h3>{title}</h3>
      <p className="muted text-sm prose-measure">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, title = 'This could not be loaded' }: { error: unknown; onRetry?: () => void; title?: string }) {
  return (
    <div className="banner banner--error" role="alert">
      <AlertCircle aria-hidden className="text-[var(--color-error)]" />
      <div className="grid gap-1 flex-1">
        <strong className="font-medium">{title}</strong>
        <span className="muted">{errorMessage(error)}</span>
      </div>
      {onRetry && (
        <Button size="sm" icon={<RotateCcw />} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** Renders the four states of a data region from a TanStack query. */
export function QueryState<T>({
  query,
  skeleton,
  empty,
  isEmpty,
  children,
}: {
  query: { data: T | undefined; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  skeleton?: ReactNode;
  empty?: ReactNode;
  isEmpty?: (d: T) => boolean;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <>{skeleton ?? <SkeletonRows />}</>;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  if (query.data === undefined) return null;
  if (isEmpty?.(query.data) && empty) return <>{empty}</>;
  return <>{children(query.data)}</>;
}
