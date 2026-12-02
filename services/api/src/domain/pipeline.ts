import type { ApplicationStatus, Role } from './constants.js';

/**
 * The recruitment pipeline state machine. Every status change is validated
 * against this table on the server; clients cannot jump stages arbitrarily.
 * WITHDRAWN is only reachable through the candidate-initiated withdraw action.
 */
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

export const WITHDRAWABLE: ApplicationStatus[] = [
  'APPLIED',
  'UNDER_REVIEW',
  'SHORTLISTED',
  'INTERVIEW_SCHEDULED',
  'INTERVIEW_COMPLETED',
  'OFFERED',
];

export function canTransition(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Which staff roles may move an application into a given status.
 * Hiring managers act only on jobs they are assigned to (checked in the service).
 */
export function roleMayMoveTo(role: Role, to: ApplicationStatus): boolean {
  if (role === 'HR_ADMIN' || role === 'RECRUITER') return to !== 'WITHDRAWN';
  if (role === 'HIRING_MANAGER') {
    return ['SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED'].includes(to);
  }
  return false;
}

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  APPLIED: 'Applied',
  UNDER_REVIEW: 'Under review',
  SHORTLISTED: 'Shortlisted',
  INTERVIEW_SCHEDULED: 'Interview scheduled',
  INTERVIEW_COMPLETED: 'Interview completed',
  OFFERED: 'Offered',
  HIRED: 'Hired',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};
