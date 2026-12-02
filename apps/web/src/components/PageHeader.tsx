import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function PageHeader({ title, description, actions, back }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: { to: string; label: string } }) {
  return (
    <header className="grid gap-3 pb-6">
      {back && (
        <Link to={back.to} className="link inline-flex items-center gap-1.5 text-sm w-fit muted">
          <ArrowLeft className="w-4 h-4" aria-hidden /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1.5 min-w-0">
          <h1>{title}</h1>
          {description && <p className="muted text-sm prose-measure">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}
