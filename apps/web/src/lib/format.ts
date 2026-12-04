import type { ApplicationStatus, EducationLevel, EmploymentType, InterviewType, JobStatus, Role, WorkplaceType } from '@/types/api';

export const STATUS_LABEL: Record<ApplicationStatus, string> = {
  APPLIED: 'Applied', UNDER_REVIEW: 'Under review', SHORTLISTED: 'Shortlisted', INTERVIEW_SCHEDULED: 'Interview scheduled',
  INTERVIEW_COMPLETED: 'Interview completed', OFFERED: 'Offered', HIRED: 'Hired', REJECTED: 'Rejected', WITHDRAWN: 'Withdrawn',
};
export const PIPELINE: ApplicationStatus[] = ['APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN'];
export const JOB_STATUS_LABEL: Record<JobStatus, string> = { DRAFT: 'Draft', PUBLISHED: 'Published', UNPUBLISHED: 'Unpublished', ARCHIVED: 'Archived' };
export const EMPLOYMENT_LABEL: Record<EmploymentType, string> = { FULL_TIME: 'Full time', PART_TIME: 'Part time', CONTRACT: 'Contract', INTERNSHIP: 'Internship', TEMPORARY: 'Temporary' };
export const WORKPLACE_LABEL: Record<WorkplaceType, string> = { ONSITE: 'On site', HYBRID: 'Hybrid', REMOTE: 'Remote' };
export const EDUCATION_LABEL: Record<EducationLevel, string> = { NONE: 'No minimum', HIGH_SCHOOL: 'High school', DIPLOMA: 'Diploma', BACHELOR: "Bachelor's", MASTER: "Master's", DOCTORATE: 'Doctorate' };
export const INTERVIEW_TYPE_LABEL: Record<InterviewType, string> = { PHONE_SCREEN: 'Phone screen', VIDEO: 'Video', ONSITE: 'On site', TECHNICAL: 'Technical', PANEL: 'Panel', HR: 'HR / competency' };
export const ROLE_LABEL: Record<Role, string> = { PLATFORM_ADMIN: 'Platform admin', HR_ADMIN: 'HR admin', RECRUITER: 'Recruiter', HIRING_MANAGER: 'Hiring manager', CANDIDATE: 'Candidate' };
export const RECOMMENDATION_LABEL = { ADVANCE: 'Advance to next stage', HOLD: 'Hold for comparison', DO_NOT_ADVANCE: 'Do not advance' } as const;

const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Every IANA timezone the browser knows, for organization settings. */
export const TIME_ZONES: string[] = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? ['UTC', 'Asia/Karachi', 'Europe/London', 'America/New_York'];
export const BROWSER_TIME_ZONE = browserTz;

export function formatDate(iso: string | null | undefined, tz?: string): string {
  if (!iso) return 'Not set';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: tz ?? browserTz }).format(new Date(iso));
}
export function formatDateTime(iso: string | null | undefined, tz?: string, withZone = true): string {
  if (!iso) return 'Not set';
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz ?? browserTz, ...(withZone ? { timeZoneName: 'short' } : {}) }).format(new Date(iso));
}
export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [['day', 86400_000], ['hour', 3600_000], ['minute', 60_000]];
  for (const [unit, ms] of units) if (abs >= ms) return rtf.format(-Math.round(diff / ms), unit);
  return 'just now';
}
export const fileSize = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');

/** Converts a wall-clock time in the organization's timezone to a UTC ISO instant. */
export function zonedToUtc(local: string, tz: string): string {
  const [date, time] = local.split('T');
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const offset = tzOffset(new Date(guess), tz);
  const first = guess - offset;
  const corrected = guess - tzOffset(new Date(first), tz);
  return new Date(corrected).toISOString();
}
/** UTC instant to a datetime-local value in the given timezone. */
export function utcToZonedInput(iso: string, tz: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso));
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${g('year')}-${g('month')}-${g('day')}T${g('hour')}:${g('minute')}`;
}
function tzOffset(date: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(date);
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** A whole-word excerpt, so nothing is clipped mid-line (the full text stays one click away). */
export function excerpt(text: string, max = 140): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,.;:]$/, '')}…`;
}
