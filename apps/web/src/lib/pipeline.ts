import type { ApplicationStatus, Role } from '@/types/api';

/** Mirror of the server's transition table, used only to guide the UI. The server enforces it. */
export const TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  APPLIED: ['UNDER_REVIEW', 'SHORTLISTED', 'REJECTED'],
  UNDER_REVIEW: ['SHORTLISTED', 'REJECTED', 'APPLIED'],
  SHORTLISTED: ['INTERVIEW_SCHEDULED', 'UNDER_REVIEW', 'OFFERED', 'REJECTED'],
  INTERVIEW_SCHEDULED: ['INTERVIEW_COMPLETED', 'SHORTLISTED', 'REJECTED'],
  INTERVIEW_COMPLETED: ['INTERVIEW_SCHEDULED', 'OFFERED', 'REJECTED'],
  OFFERED: ['HIRED', 'REJECTED'],
  HIRED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

export function canMove(role: Role | undefined, from: ApplicationStatus, to: ApplicationStatus): boolean {
  if (!role || role === 'CANDIDATE' || to === 'WITHDRAWN') return false;
  if (!TRANSITIONS[from].includes(to)) return false;
  if (role === 'HIRING_MANAGER') return ['SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED'].includes(to);
  return true;
}

export const DECISIONS: ApplicationStatus[] = ['OFFERED', 'HIRED', 'REJECTED'];
