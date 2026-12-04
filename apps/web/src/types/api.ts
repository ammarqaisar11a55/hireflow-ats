export type Role = 'PLATFORM_ADMIN' | 'HR_ADMIN' | 'RECRUITER' | 'HIRING_MANAGER' | 'CANDIDATE';
export type JobStatus = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED';
export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERNSHIP' | 'TEMPORARY';
export type WorkplaceType = 'ONSITE' | 'HYBRID' | 'REMOTE';
export type EducationLevel = 'NONE' | 'HIGH_SCHOOL' | 'DIPLOMA' | 'BACHELOR' | 'MASTER' | 'DOCTORATE';
export type ApplicationStatus =
  | 'APPLIED' | 'UNDER_REVIEW' | 'SHORTLISTED' | 'INTERVIEW_SCHEDULED' | 'INTERVIEW_COMPLETED'
  | 'OFFERED' | 'HIRED' | 'REJECTED' | 'WITHDRAWN';
export type InterviewStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
export type InterviewType = 'PHONE_SCREEN' | 'VIDEO' | 'ONSITE' | 'TECHNICAL' | 'PANEL' | 'HR';
export type Recommendation = 'ADVANCE' | 'HOLD' | 'DO_NOT_ADVANCE';

export interface PageMeta { page: number; pageSize: number; total: number; totalPages: number; unread?: number }
export interface Page<T> { data: T[]; meta: PageMeta }

export interface Organization { id: string; name: string; slug: string; timezone: string; settings: { blindScreening: boolean; allowEvaluationVisibilityBeforeSubmit?: boolean } }
export interface User { id: string; name: string; email: string; role: Role; organizationId: string | null; title: string | null; isVerified: boolean; isActive: boolean; createdAt?: string; lastLoginAt?: string | null }
export interface Me extends User { organization: Organization | null; home: string }

/** Platform administration: organizations and their HR admins (counts only, never recruitment data). */
export interface PlatformOrganization {
  id: string; name: string; slug: string; timezone: string; blindScreening: boolean; createdAt: string;
  hrAdmins: { active: number; inactive: number; pendingInvitations: number };
  otherStaff: number; openVacancies: number; applications: number;
}
export interface HrAdminInvitation { id: string; email: string; name: string | null; invitedAt: string; expiresAt: string; status: 'PENDING' | 'EXPIRED'; invitedBy: string | null }
export interface PlatformOrganizationDetail {
  id: string; name: string; slug: string; timezone: string; blindScreening: boolean; createdAt: string;
  hrAdmins: User[]; invitations: HrAdminInvitation[];
  counts: { otherStaff: number; openVacancies: number; applications: number };
}

export interface Job {
  id: string; organizationId: string; organizationName?: string; title: string; department: string | null; description: string;
  requirements: string[]; requiredSkills: string[]; niceToHaveSkills: string[];
  experienceRequirements: { minYears: number; description?: string };
  educationRequirements: { minLevel: EducationLevel; fieldsOfStudy: string[]; description?: string };
  location: string; workplaceType: WorkplaceType; employmentType: EmploymentType;
  salaryRange: { min?: number; max?: number; currency?: string } | null; openings: number; deadline: string | null;
  status: JobStatus; allowReapplication: boolean; assignedHiringManagers: { id: string; name?: string; email?: string }[];
  publishedAt: string | null; createdAt: string; updatedAt: string; isOpen: boolean;
  applicationCount?: number; activeApplicationCount?: number; pipeline?: Partial<Record<ApplicationStatus, number>>;
  myApplication?: { id: string; status: ApplicationStatus } | null;
}

export interface Education { id?: string; institution: string; degree?: string; fieldOfStudy?: string; level: EducationLevel; startYear?: number | null; endYear?: number | null }
export interface Experience { id?: string; company: string; title: string; location?: string; startDate?: string | null; endDate?: string | null; current: boolean; description?: string }

export interface ParsedResume {
  name?: string | null; email?: string | null; phone?: string | null; links?: string[]; skills?: string[];
  education?: { institution: string | null; degree: string | null; fieldOfStudy: string | null; level: EducationLevel | null; startYear: number | null; endYear: number | null; source: string }[];
  experience?: { title: string | null; company: string | null; startDate: string | null; endDate: string | null; current: boolean; source: string }[];
  organizations?: string[]; sectionsFound?: string[]; warnings?: string[];
}
export interface Resume { id: string; originalFilename: string; mimeType: string; fileSize: number; uploadedAt: string; parseStatus: 'PARSED' | 'FAILED'; parsedData: ParsedResume; isDefault?: boolean; parseError?: string | null }

export interface CandidateView {
  id: string; referenceId: string; blind: boolean; displayName: string; name: string | null; email: string | null;
  headline: string | null; summary: string | null; skills: string[]; education: Education[]; experience: Experience[];
  contactInformation: { phone?: string; location?: string; linkedinUrl?: string; portfolioUrl?: string } | null;
  resumeId: string | null; hasResume: boolean; isVerified?: boolean; updatedAt?: string | null;
}
export interface MyProfile extends CandidateView {
  resume: Resume | null;
  completeness: { percent: number; checks: { key: string; label: string; done: boolean }[] };
}
export interface CandidateListItem extends CandidateView { applicationCount: number; latestStatus: ApplicationStatus; lastActivity: string }
export interface CandidateDetail extends CandidateView {
  resume: Resume | null;
  applications: { id: string; job: { id: string; title: string; status: JobStatus; department: string | null }; status: ApplicationStatus; appliedAt: string; updatedAt: string; matchScore: number | null; statusHistory: { from: ApplicationStatus | null; to: ApplicationStatus; at: string; reason?: string | null; automatic?: boolean }[]; blind: boolean }[];
  interviews: { id: string; applicationId: string; round: number; title: string | null; scheduledAt: string; duration: number; interviewType: InterviewType; status: InterviewStatus; interviewers: { id: string; name: string }[] }[];
}

export interface MatchResult {
  version: number; score: number;
  breakdown: {
    skills: { weight: number; score: number; matched: string[]; missing: string[]; niceToHaveMatched: string[]; required: string[] };
    experience: { weight: number; score: number; candidateYears: number; requiredYears: number; relevantRoles: string[] };
    education: { weight: number; score: number; candidateLevel: EducationLevel; requiredLevel: EducationLevel; fieldMatch: boolean | null };
  };
  explanation: string[]; inputs: { candidateSkills: string[]; requiredSkills: string[]; niceToHaveSkills: string[] }; disclaimer: string; computedAt: string;
}

export interface ApplicationListItem {
  id: string; status: ApplicationStatus; version: number; appliedAt: string; updatedAt: string;
  job: { id: string; title: string; department: string | null; status: JobStatus };
  candidate: { id: string; referenceId: string; displayName: string; name: string | null; email: string | null; headline: string | null; skills: string[]; blind: boolean } | null;
  matchScore: number | null; matchedSkills: string[]; nextInterviewAt: string | null; blind: boolean;
}

export interface InterviewSummary {
  id: string; applicationId: string; job: { id: string; title: string }; candidateName?: string; round: number; title: string | null;
  scheduledAt: string; duration: number; interviewType: InterviewType; location: string | null; meetingUrl: string | null;
  status: InterviewStatus; interviewers: { id: string; name: string }[]; isInterviewer?: boolean;
  myEvaluationStatus?: 'DRAFT' | 'SUBMITTED' | null; submittedEvaluations?: number;
}

export interface StatusChange { from: ApplicationStatus | null; to: ApplicationStatus; at: string; reason: string | null; automatic: boolean; changedBy: { id: string | null; name: string; role: string } | null }

export interface ApplicationDetail {
  id: string; status: ApplicationStatus; statusLabel: string; version: number; appliedAt: string; updatedAt: string; attempt: number;
  blind: boolean; blindScreeningEnabled: boolean; identityReveal: { revealed: boolean; revealedAt?: string; revealedBy?: string | null; reason?: string };
  job: Pick<Job, 'id' | 'title' | 'department' | 'status' | 'requiredSkills' | 'niceToHaveSkills' | 'experienceRequirements' | 'educationRequirements'> & { assignedHiringManagers: { id: string; name: string }[]; timezone: string };
  candidate: CandidateView | null; coverLetter: string | null; answers: { question: string; answer: string }[];
  resumeId: string | null; resumeHidden: boolean; screening: MatchResult; statusHistory: StatusChange[];
  decision: { outcome: 'OFFERED' | 'HIRED' | 'REJECTED'; decidedAt: string; decidedBy: string | null; justification: string | null } | null;
  interviews: (Omit<InterviewSummary, 'job' | 'applicationId'> & { submittedEvaluations: number })[];
  allowedTransitions: ApplicationStatus[];
}

export interface MyApplication {
  id: string; status: ApplicationStatus; statusLabel: string; appliedAt: string; updatedAt: string; canWithdraw: boolean;
  job: { id: string; title: string; location: string; employmentType: EmploymentType; workplaceType: WorkplaceType; status?: JobStatus; organizationName?: string; timezone?: string };
  nextInterview?: { id: string; scheduledAt: string; duration: number; interviewType: InterviewType } | null;
}
export interface MyApplicationDetail extends MyApplication {
  coverLetter: string | null;
  statusHistory: { from: ApplicationStatus | null; to: ApplicationStatus; at: string; label: string }[];
  interviews: { id: string; round: number; title: string | null; scheduledAt: string; duration: number; interviewType: InterviewType; location: string | null; meetingUrl: string | null; status: InterviewStatus; interviewers: { name: string }[] }[];
}

export interface Criterion { key: string; label: string; description?: string | null }
export interface InterviewDetail extends InterviewSummary {
  notes: string | null; questions: string[]; criteria: Criterion[]; rescheduleHistory: { from: string; to: string; reason?: string; at: string }[];
  cancellationReason: string | null; scheduledBy: string | null; applicationStatus: ApplicationStatus | null; candidate: CandidateView | null;
  isInterviewer: boolean; canManage: boolean; myEvaluation: { id: string; status: 'DRAFT' | 'SUBMITTED' } | null;
}

export interface Evaluation {
  id: string; interviewId: string; applicationId: string; interviewer: { id: string; name: string | null };
  criteria: { key: string; label: string }[]; scores: { criterionKey: string; score: number; comment?: string }[];
  comments: string | null; recommendation: Recommendation | null; status: 'DRAFT' | 'SUBMITTED'; overallScore: number | null; submittedAt: string | null; updatedAt: string;
}
export interface EvaluationGroup {
  interviewId: string; round: number; title: string | null; status: InterviewStatus; scheduledAt: string; canViewOthers: boolean; hiddenCount: number;
  mine: Evaluation | null; evaluations: Evaluation[]; criteria: Criterion[];
  summary: { submitted: number; averages: Record<string, number>; overall: number | null; recommendations: Partial<Record<Recommendation, number>> } | null;
}

export interface Notification { id: string; title: string; message: string; type: string; link: string | null; isRead: boolean; createdAt: string }

export interface Overview { activeJobs: number; totalApplications: number; awaitingReview: number; shortlisted: number; scheduledInterviews: number; upcomingInterviewsThisWeek: number; completedInterviews: number; offers: number; offersExtended: number; hired: number; rejected: number; withdrawn: number; generatedAt: string }
export interface PipelineStats { total: number; stages: { status: ApplicationStatus; label: string; count: number; share: number }[] }
export interface JobStats { jobId: string; title: string; department: string | null; status: JobStatus; openings: number; deadline: string | null; applications: number; byStatus: Record<ApplicationStatus, number>; inProgress: number; hired: number; shortlistingRate: number | null; fillRate: number | null }
export interface HiringStats {
  totals: { applications: number; reachedShortlist: number; reachedOffer: number; hired: number };
  rates: { shortlistingRate: number | null; offerRate: number | null; offerAcceptanceRate: number | null; interviewCompletionRate: number | null };
  interviews: { completed: number; noShow: number; overdue: number; cancelled: number };
  stageDurations: { from: ApplicationStatus; to: ApplicationStatus; label: string; averageDays: number | null; medianDays: number | null; sample: number }[];
  timeToHire: { averageDays: number | null; medianDays: number | null; sample: number };
  applicationsPerWeek: { week: string; count: number }[];
}
export interface Activity { id: string; action: string; label: string; actor: string; resourceType: string; resourceId: string | null; detail: string | null; timestamp: string }
export interface AuditEntry { id: string; action: string; resourceType: string; resourceId: string | null; actor: { id: string; name: string; role: string } | null; actorRole: string | null; previousValues: unknown; newValues: unknown; metadata: unknown; ip: string | null; timestamp: string }
