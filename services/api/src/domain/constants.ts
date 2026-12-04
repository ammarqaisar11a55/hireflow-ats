/**
 * PLATFORM_ADMIN sits above every organization: it creates organizations and manages their HR admins,
 * and never sees recruitment data (see PLATFORM_ALLOWED_PATHS in middleware/auth.ts).
 */
export const ROLES = ['PLATFORM_ADMIN', 'HR_ADMIN', 'RECRUITER', 'HIRING_MANAGER', 'CANDIDATE'] as const;
export type Role = (typeof ROLES)[number];
export const STAFF_ROLES: Role[] = ['HR_ADMIN', 'RECRUITER', 'HIRING_MANAGER'];
export const SCREENING_ROLES: Role[] = ['HR_ADMIN', 'RECRUITER'];

export const JOB_STATUSES = ['DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'TEMPORARY'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const WORKPLACE_TYPES = ['ONSITE', 'HYBRID', 'REMOTE'] as const;

export const EDUCATION_LEVELS = ['NONE', 'HIGH_SCHOOL', 'DIPLOMA', 'BACHELOR', 'MASTER', 'DOCTORATE'] as const;
export type EducationLevel = (typeof EDUCATION_LEVELS)[number];
export const EDUCATION_RANK: Record<EducationLevel, number> = {
  NONE: 0,
  HIGH_SCHOOL: 1,
  DIPLOMA: 2,
  BACHELOR: 3,
  MASTER: 4,
  DOCTORATE: 5,
};

export const APPLICATION_STATUSES = [
  'APPLIED',
  'UNDER_REVIEW',
  'SHORTLISTED',
  'INTERVIEW_SCHEDULED',
  'INTERVIEW_COMPLETED',
  'OFFERED',
  'HIRED',
  'REJECTED',
  'WITHDRAWN',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Stages during which blind (de-identified) screening applies. */
export const BLIND_STAGES: ApplicationStatus[] = ['APPLIED', 'UNDER_REVIEW'];
/** Stages that represent a final, human-made hiring decision. */
export const DECISION_STATUSES: ApplicationStatus[] = ['OFFERED', 'HIRED', 'REJECTED'];
export const TERMINAL_STATUSES: ApplicationStatus[] = ['HIRED', 'REJECTED', 'WITHDRAWN'];

export const INTERVIEW_TYPES = ['PHONE_SCREEN', 'VIDEO', 'ONSITE', 'TECHNICAL', 'PANEL', 'HR'] as const;
export type InterviewType = (typeof INTERVIEW_TYPES)[number];
export const INTERVIEW_STATUSES = ['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

export const EVALUATION_STATUSES = ['DRAFT', 'SUBMITTED'] as const;
export const RECOMMENDATIONS = ['ADVANCE', 'HOLD', 'DO_NOT_ADVANCE'] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number];

export const DEFAULT_RUBRIC = [
  { key: 'technical_skills', label: 'Technical skills', description: 'Depth and accuracy of role-relevant technical knowledge, shown through concrete answers or work samples.' },
  { key: 'communication', label: 'Communication', description: 'Clarity and structure when explaining ideas, listening and responding to questions.' },
  { key: 'problem_solving', label: 'Problem solving', description: 'Approach to unfamiliar problems: breaking them down, reasoning about trade-offs, checking results.' },
  { key: 'relevant_experience', label: 'Relevant experience', description: 'Evidence that past work maps to the responsibilities of this role.' },
  { key: 'job_competency', label: 'Job-specific competency', description: 'The competency this role depends on most, as defined in the job requirements.' },
] as const;

export const SCORE_ANCHORS: Record<number, string> = {
  1: 'No evidence shown',
  2: 'Limited evidence, significant gaps',
  3: 'Meets the requirement with some gaps',
  4: 'Clearly meets the requirement',
  5: 'Exceeds the requirement with strong evidence',
};

export const NOTIFICATION_TYPES = [
  'APPLICATION_SUBMITTED',
  'APPLICATION_STATUS_CHANGED',
  'APPLICATION_WITHDRAWN',
  'INTERVIEW_SCHEDULED',
  'INTERVIEW_RESCHEDULED',
  'INTERVIEW_CANCELLED',
  'EVALUATION_SUBMITTED',
  'JOB_ASSIGNED',
  'SYSTEM',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
