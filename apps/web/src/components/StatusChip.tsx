import type { ApplicationStatus, JobStatus } from '@/types/api';
import { JOB_STATUS_LABEL, STATUS_LABEL } from '@/lib/format';

/** Stage chips are text in an ink outline; hire is pressed in coral, closed states are quiet. */
export function StatusChip({ status }: { status: ApplicationStatus }) {
  if (status === 'HIRED') return <span className="stamp">Hired</span>;
  const quiet = status === 'REJECTED' || status === 'WITHDRAWN';
  const strong = status === 'OFFERED' || status === 'SHORTLISTED';
  return <span className={`chip ${quiet ? 'chip--quiet' : strong ? 'chip--strong' : ''}`}>{STATUS_LABEL[status]}</span>;
}

export function JobStatusChip({ status }: { status: JobStatus }) {
  return <span className={`chip ${status === 'PUBLISHED' ? 'chip--strong' : status === 'ARCHIVED' ? 'chip--quiet' : ''}`}>{JOB_STATUS_LABEL[status]}</span>;
}

/** SVG filter used by the pressed "Hired" stamp; rendered once in the app shell. */
export function PressFilter() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden focusable="false">
      <filter id="press">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="4" result="n" />
        <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 1.25" result="mask" />
        <feComposite in="SourceGraphic" in2="mask" operator="in" />
      </filter>
    </svg>
  );
}
