import type { Types } from 'mongoose';
import { APPLICATION_STATUSES, type ApplicationStatus } from '../domain/constants.js';
import { STATUS_LABELS } from '../domain/pipeline.js';
import { Application } from '../models/Application.js';
import { AuditLog } from '../models/AuditLog.js';
import { Interview } from '../models/Interview.js';
import { Job } from '../models/Job.js';
import { User } from '../models/User.js';
import type { AuthContext } from '../types/express.js';
import { applicationScopeFilter, jobScopeFilter } from './access.service.js';

type Staff = AuthContext & { organizationId: Types.ObjectId };

/** Every figure is computed from stored records at request time. Nothing is cached or hardcoded. */
const REACHED_SHORTLIST: ApplicationStatus[] = ['SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED'];

async function scopes(auth: Staff, jobId?: string) {
  const app = await applicationScopeFilter(auth);
  const job = await jobScopeFilter(auth);
  if (jobId) {
    const allowed = !app.jobId || (app.jobId as { $in: Types.ObjectId[] }).$in.some((j) => String(j) === jobId);
    const oid = (await Job.findOne({ _id: jobId, organizationId: auth.organizationId }).select('_id').lean())?._id;
    const target = allowed && oid ? oid : null;
    return { app: { ...app, jobId: target ?? { $in: [] } }, job: { ...job, _id: target ?? { $in: [] } } };
  }
  return { app, job };
}

export async function overview(auth: Staff, opts: { jobId?: string } = {}) {
  const s = await scopes(auth, opts.jobId);
  const now = new Date();
  const interviewScope: Record<string, unknown> = { organizationId: auth.organizationId };
  if (s.app.jobId) interviewScope.jobId = s.app.jobId;
  const [activeJobs, statusCounts, scheduledInterviews, completedInterviews, upcoming] = await Promise.all([
    Job.countDocuments({ ...s.job, status: 'PUBLISHED' }),
    Application.aggregate<{ _id: ApplicationStatus; n: number }>([{ $match: s.app }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Interview.countDocuments({ ...interviewScope, status: 'SCHEDULED' }),
    Interview.countDocuments({ ...interviewScope, status: 'COMPLETED' }),
    Interview.countDocuments({ ...interviewScope, status: 'SCHEDULED', scheduledAt: { $gte: now, $lte: new Date(now.getTime() + 7 * 86400_000) } }),
  ]);
  const count = (st: ApplicationStatus) => statusCounts.find((c) => c._id === st)?.n ?? 0;
  const totalApplications = statusCounts.reduce((a, c) => a + c.n, 0);
  const everOffered = await Application.countDocuments({ ...s.app, 'statusHistory.to': 'OFFERED' });
  return {
    activeJobs,
    totalApplications,
    awaitingReview: count('APPLIED') + count('UNDER_REVIEW'),
    shortlisted: count('SHORTLISTED'),
    scheduledInterviews,
    upcomingInterviewsThisWeek: upcoming,
    completedInterviews,
    offers: count('OFFERED'),
    offersExtended: everOffered,
    hired: count('HIRED'),
    rejected: count('REJECTED'),
    withdrawn: count('WITHDRAWN'),
    generatedAt: now.toISOString(),
  };
}

export async function pipeline(auth: Staff, opts: { jobId?: string } = {}) {
  const s = await scopes(auth, opts.jobId);
  const rows = await Application.aggregate<{ _id: ApplicationStatus; n: number }>([{ $match: s.app }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  const total = rows.reduce((a, r) => a + r.n, 0);
  return {
    total,
    stages: APPLICATION_STATUSES.map((status) => {
      const n = rows.find((r) => r._id === status)?.n ?? 0;
      return { status, label: STATUS_LABELS[status], count: n, share: total ? Math.round((n / total) * 1000) / 10 : 0 };
    }),
  };
}

export async function jobs(auth: Staff) {
  const s = await scopes(auth);
  const jobsList = await Job.find({ ...s.job, status: { $ne: 'ARCHIVED' } }).select('title status department openings createdAt publishedAt deadline').sort({ createdAt: -1 }).lean();
  const rows = await Application.aggregate<{ _id: { job: Types.ObjectId; status: ApplicationStatus }; n: number }>([
    { $match: { ...s.app, jobId: { $in: jobsList.map((j) => j._id) } } },
    { $group: { _id: { job: '$jobId', status: '$status' }, n: { $sum: 1 } } },
  ]);
  return jobsList.map((j) => {
    const mine = rows.filter((r) => String(r._id.job) === String(j._id));
    const byStatus = Object.fromEntries(APPLICATION_STATUSES.map((st) => [st, mine.find((r) => r._id.status === st)?.n ?? 0])) as Record<ApplicationStatus, number>;
    const total = mine.reduce((a, r) => a + r.n, 0);
    const reached = REACHED_SHORTLIST.reduce((a, st) => a + byStatus[st], 0);
    return {
      jobId: String(j._id),
      title: j.title,
      department: j.department ?? null,
      status: j.status,
      openings: j.openings,
      deadline: j.deadline ?? null,
      applications: total,
      byStatus,
      inProgress: total - byStatus.HIRED - byStatus.REJECTED - byStatus.WITHDRAWN,
      hired: byStatus.HIRED,
      shortlistingRate: total ? Math.round((reached / total) * 1000) / 10 : null,
      fillRate: j.openings ? Math.round((byStatus.HIRED / j.openings) * 1000) / 10 : null,
    };
  });
}

/** Funnel rates and time-in-stage computed from each application's status history. */
export async function hiring(auth: Staff, opts: { jobId?: string } = {}) {
  const s = await scopes(auth, opts.jobId);
  const apps = await Application.find(s.app).select('status statusHistory appliedAt').lean();
  const total = apps.length;
  const reachedShortlist = apps.filter((a) => a.statusHistory.some((h) => REACHED_SHORTLIST.includes(h.to as ApplicationStatus))).length;
  const reachedOffer = apps.filter((a) => a.statusHistory.some((h) => h.to === 'OFFERED')).length;
  const hired = apps.filter((a) => a.status === 'HIRED').length;
  const interviewScope: Record<string, unknown> = { organizationId: auth.organizationId, scheduledAt: { $lte: new Date() } };
  if (s.app.jobId) interviewScope.jobId = s.app.jobId;
  const pastInterviews = await Interview.aggregate<{ _id: string; n: number }>([{ $match: interviewScope }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  const ic = (st: string) => pastInterviews.find((r) => r._id === st)?.n ?? 0;
  const interviewDenominator = ic('COMPLETED') + ic('NO_SHOW') + ic('SCHEDULED');

  // Average days between consecutive stage entries.
  const transitions = new Map<string, number[]>();
  const firstEntry = (a: (typeof apps)[number], st: ApplicationStatus) => a.statusHistory.find((h) => h.to === st)?.at;
  const pairs: [ApplicationStatus, ApplicationStatus][] = [
    ['APPLIED', 'UNDER_REVIEW'],
    ['UNDER_REVIEW', 'SHORTLISTED'],
    ['SHORTLISTED', 'INTERVIEW_SCHEDULED'],
    ['INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED'],
    ['INTERVIEW_COMPLETED', 'OFFERED'],
    ['OFFERED', 'HIRED'],
  ];
  for (const a of apps) {
    for (const [from, to] of pairs) {
      const f = firstEntry(a, from) ?? (from === 'APPLIED' ? a.appliedAt : undefined);
      const t = firstEntry(a, to);
      if (f && t && t >= f) {
        const key = `${from}->${to}`;
        const arr = transitions.get(key) ?? [];
        arr.push((new Date(t).getTime() - new Date(f).getTime()) / 86400_000);
        transitions.set(key, arr);
      }
    }
  }
  const hireDurations = apps
    .filter((a) => a.status === 'HIRED')
    .map((a) => {
      const h = firstEntry(a, 'HIRED');
      return h ? (new Date(h).getTime() - new Date(a.appliedAt).getTime()) / 86400_000 : null;
    })
    .filter((x): x is number => x !== null);
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((p, c) => p + c, 0) / xs.length) * 10) / 10 : null);
  const median = (xs: number[]) => {
    if (!xs.length) return null;
    const sorted = [...xs].sort((a, b) => a - b);
    const m = Math.floor(sorted.length / 2);
    return Math.round((sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2) * 10) / 10;
  };

  // Applications received per week for the last 12 weeks.
  const since = new Date(Date.now() - 12 * 7 * 86400_000);
  const weekly = await Application.aggregate<{ _id: string; n: number }>([
    { $match: { ...s.app, appliedAt: { $gte: since } } },
    { $group: { _id: { $dateToString: { format: '%G-W%V', date: '$appliedAt' } }, n: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  return {
    totals: { applications: total, reachedShortlist, reachedOffer, hired },
    rates: {
      shortlistingRate: total ? Math.round((reachedShortlist / total) * 1000) / 10 : null,
      offerRate: total ? Math.round((reachedOffer / total) * 1000) / 10 : null,
      offerAcceptanceRate: reachedOffer ? Math.round((hired / reachedOffer) * 1000) / 10 : null,
      interviewCompletionRate: interviewDenominator ? Math.round((ic('COMPLETED') / interviewDenominator) * 1000) / 10 : null,
    },
    interviews: { completed: ic('COMPLETED'), noShow: ic('NO_SHOW'), overdue: ic('SCHEDULED'), cancelled: ic('CANCELLED') },
    stageDurations: pairs.map(([from, to]) => {
      const xs = transitions.get(`${from}->${to}`) ?? [];
      return { from, to, label: `${STATUS_LABELS[from]} to ${STATUS_LABELS[to].toLowerCase()}`, averageDays: avg(xs), medianDays: median(xs), sample: xs.length };
    }),
    timeToHire: { averageDays: avg(hireDurations), medianDays: median(hireDurations), sample: hireDurations.length },
    applicationsPerWeek: weekly.map((w) => ({ week: w._id, count: w.n })),
  };
}

const ACTIVITY_LABELS: Record<string, string> = {
  'application.created': 'New application',
  'application.status_changed': 'Stage changed',
  'application.decision_recorded': 'Decision recorded',
  'application.withdrawn': 'Application withdrawn',
  'application.identity_revealed': 'Identity revealed',
  'interview.scheduled': 'Interview scheduled',
  'interview.rescheduled': 'Interview rescheduled',
  'interview.cancelled': 'Interview cancelled',
  'interview.completed': 'Interview completed',
  'evaluation.submitted': 'Evaluation submitted',
  'job.created': 'Vacancy created',
  'job.published': 'Vacancy published',
  'job.unpublished': 'Vacancy unpublished',
  'job.archived': 'Vacancy archived',
};

export async function recentActivity(auth: Staff, limit = 12) {
  const logs = await AuditLog.find({ organizationId: auth.organizationId, action: { $in: Object.keys(ACTIVITY_LABELS) } })
    .sort({ timestamp: -1 })
    .limit(limit)
    .lean();
  const actors = await User.find({ _id: { $in: logs.map((l) => l.actorId).filter(Boolean) } }).select('name role').lean();
  const actorMap = new Map(actors.map((a) => [String(a._id), a]));
  return logs.map((l) => {
    const actor = l.actorId ? actorMap.get(String(l.actorId)) : null;
    const nv = (l.newValues ?? {}) as Record<string, unknown>;
    return {
      id: String(l._id),
      action: l.action,
      label: ACTIVITY_LABELS[l.action] ?? l.action,
      // Candidate actors are shown generically so the feed does not bypass blind screening.
      actor: actor ? (actor.role === 'CANDIDATE' ? 'A candidate' : actor.name) : 'System',
      resourceType: l.resourceType,
      resourceId: l.resourceId ? String(l.resourceId) : null,
      detail: typeof nv.status === 'string' ? STATUS_LABELS[nv.status as ApplicationStatus] ?? nv.status : null,
      timestamp: l.timestamp,
    };
  });
}
