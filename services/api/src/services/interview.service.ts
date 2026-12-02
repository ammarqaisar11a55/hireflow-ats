import type { Request } from 'express';
import { Types } from 'mongoose';
import { DEFAULT_RUBRIC, TERMINAL_STATUSES, type ApplicationStatus } from '../domain/constants.js';
import { Application } from '../models/Application.js';
import { Evaluation } from '../models/Evaluation.js';
import { Interview, type InterviewDoc } from '../models/Interview.js';
import { Job } from '../models/Job.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import type { AuthContext } from '../types/express.js';
import { AppError, badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { pageMeta, skip } from '../utils/pagination.js';
import { applicationScopeFilter, assertSameOrg, isAssignedManager } from './access.service.js';
import { systemAdvance } from './application.service.js';
import { audit } from './audit.service.js';
import { candidateView, isBlind } from './candidate.service.js';
import { CandidateProfile } from '../models/CandidateProfile.js';
import { changeBus } from './events.service.js';
import { notify } from './notification.service.js';

type Staff = AuthContext & { organizationId: Types.ObjectId };

const SCHEDULABLE: ApplicationStatus[] = ['SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED'];

function fmtWhen(d: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: tz, timeZoneName: 'short' }).format(d);
}

function publish(i: { _id: Types.ObjectId; organizationId: Types.ObjectId; candidateId: Types.ObjectId; applicationId: Types.ObjectId; interviewers?: unknown[] }, type: string) {
  changeBus.publish({
    type,
    resource: 'interview',
    resourceId: String(i._id),
    organizationId: String(i.organizationId),
    userIds: [String(i.candidateId), ...(i.interviewers ?? []).map(String)],
  });
  changeBus.publish({ type: 'application.updated', resource: 'application', resourceId: String(i.applicationId), organizationId: String(i.organizationId), userIds: [String(i.candidateId)] });
}

async function canScheduleFor(auth: Staff, job: { assignedHiringManagers?: unknown[] }): Promise<boolean> {
  if (auth.role === 'HR_ADMIN' || auth.role === 'RECRUITER') return true;
  return auth.role === 'HIRING_MANAGER' && isAssignedManager(auth, job);
}

async function validateInterviewers(orgId: Types.ObjectId, ids: string[]) {
  const count = await User.countDocuments({ _id: { $in: ids }, organizationId: orgId, role: { $in: ['HR_ADMIN', 'RECRUITER', 'HIRING_MANAGER'] }, isActive: true });
  if (count !== new Set(ids).size) throw badRequest('Interviewers must be active staff members of your organization.');
}

async function detectConflicts(interviewerIds: string[], start: Date, durationMin: number, excludeId?: Types.ObjectId) {
  const end = new Date(start.getTime() + durationMin * 60_000);
  const nearby = await Interview.find({
    interviewers: { $in: interviewerIds },
    status: 'SCHEDULED',
    scheduledAt: { $lt: end, $gt: new Date(start.getTime() - 8 * 3600_000) },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  })
    .select('scheduledAt duration interviewers')
    .lean();
  return nearby.filter((i) => new Date(i.scheduledAt.getTime() + i.duration * 60_000) > start);
}

export async function createInterview(auth: Staff, input: {
  applicationId: string; title?: string; interviewers: string[]; scheduledAt: Date; duration: number; interviewType: string;
  location?: string; meetingUrl?: string; notes?: string; questions: string[]; criteria?: { key: string; label: string; description?: string }[];
}, req: Request) {
  const app = await Application.findById(input.applicationId);
  assertSameOrg(auth, app, 'Application');
  const job = await Job.findById(app!.jobId).lean();
  if (!job) throw notFound('Job');
  if (!(await canScheduleFor(auth, job))) throw forbidden('Only recruiters, HR admins or the vacancy’s hiring managers can schedule interviews.');
  if (!SCHEDULABLE.includes(app!.status as ApplicationStatus)) {
    throw conflict('Shortlist the candidate before scheduling an interview.', 'INVALID_STAGE');
  }
  if (input.scheduledAt.getTime() < Date.now() - 5 * 60_000) throw badRequest('Choose a time in the future.');
  await validateInterviewers(auth.organizationId, input.interviewers);
  const clashes = await detectConflicts(input.interviewers, input.scheduledAt, input.duration);
  if (clashes.length) throw new AppError(409, 'SCHEDULE_CONFLICT', 'One or more interviewers already have an interview at that time.', { conflicts: clashes.map((c) => ({ id: String(c._id), scheduledAt: c.scheduledAt })) });
  const round = (await Interview.countDocuments({ applicationId: app!._id, status: { $ne: 'CANCELLED' } })) + 1;
  const interview = await Interview.create({
    organizationId: auth.organizationId,
    applicationId: app!._id,
    jobId: job._id,
    candidateId: app!.candidateId,
    round,
    title: input.title || `Round ${round}`,
    interviewers: input.interviewers,
    scheduledAt: input.scheduledAt,
    duration: input.duration,
    interviewType: input.interviewType,
    location: input.location,
    meetingUrl: input.meetingUrl || undefined,
    notes: input.notes,
    questions: input.questions,
    criteria: input.criteria?.length ? input.criteria : DEFAULT_RUBRIC.map((c) => ({ ...c })),
    scheduledBy: auth.userId,
    status: 'SCHEDULED',
  });
  await audit({ action: 'interview.scheduled', resourceType: 'Interview', resourceId: interview._id, newValues: { applicationId: app!._id, scheduledAt: interview.scheduledAt, round }, req });
  await systemAdvance(app!._id, 'INTERVIEW_SCHEDULED', { userId: auth.userId, role: auth.role }, `Interview round ${round} scheduled`, req);
  const org = await Organization.findById(auth.organizationId).lean();
  const tz = org?.timezone ?? 'UTC';
  await notify({
    userIds: [app!.candidateId],
    title: 'Interview scheduled',
    message: `Your interview for ${job.title} is on ${fmtWhen(interview.scheduledAt, tz)} (${interview.duration} minutes).`,
    type: 'INTERVIEW_SCHEDULED',
    link: `/my/applications/${app!._id}`,
    resourceType: 'Interview',
    resourceId: interview._id,
    email: true,
  });
  await notify({
    userIds: input.interviewers.filter((id) => id !== String(auth.userId)),
    title: 'You are on an interview panel',
    message: `${job.title}: round ${round} on ${fmtWhen(interview.scheduledAt, tz)}. Submit your evaluation independently after the interview.`,
    type: 'INTERVIEW_SCHEDULED',
    link: `/interviews/${interview._id}`,
    resourceType: 'Interview',
    resourceId: interview._id,
    email: true,
  });
  publish(interview, 'interview.scheduled');
  return getInterview(auth, interview._id);
}

export async function updateInterview(auth: Staff, id: Types.ObjectId, input: Record<string, unknown> & { status?: string; reason?: string; scheduledAt?: Date; interviewers?: string[]; duration?: number }, req: Request) {
  const interview = await Interview.findById(id);
  assertSameOrg(auth, interview, 'Interview');
  const job = await Job.findById(interview!.jobId).lean();
  if (!job) throw notFound('Job');
  const isInterviewer = interview!.interviewers.some((i) => String(i) === String(auth.userId));
  const manage = await canScheduleFor(auth, job);
  // Interviewers may only mark their interview complete or no-show; scheduling changes need scheduling rights.
  const onlyStatus = Object.keys(input).every((k) => k === 'status' || k === 'reason' || k === 'notes');
  if (!manage && !(isInterviewer && onlyStatus && input.status !== 'CANCELLED')) throw forbidden();
  if (interview!.status !== 'SCHEDULED' && (input.scheduledAt || input.interviewers || input.status === 'CANCELLED')) {
    throw conflict('Only scheduled interviews can be rescheduled or cancelled.');
  }
  const before = { scheduledAt: interview!.scheduledAt, status: interview!.status, interviewers: interview!.interviewers.map(String), duration: interview!.duration };
  if (input.interviewers) await validateInterviewers(auth.organizationId, input.interviewers);
  const rescheduled = input.scheduledAt && input.scheduledAt.getTime() !== interview!.scheduledAt.getTime();
  if (rescheduled || input.interviewers || input.duration) {
    const start = (input.scheduledAt as Date) ?? interview!.scheduledAt;
    if (rescheduled && start.getTime() < Date.now() - 5 * 60_000) throw badRequest('Choose a time in the future.');
    const clashes = await detectConflicts(input.interviewers ?? interview!.interviewers.map(String), start, input.duration ?? interview!.duration, interview!._id);
    if (clashes.length) throw new AppError(409, 'SCHEDULE_CONFLICT', 'One or more interviewers already have an interview at that time.');
  }
  if (rescheduled) interview!.rescheduleHistory.push({ from: interview!.scheduledAt, to: input.scheduledAt, by: auth.userId, reason: input.reason, at: new Date() });
  for (const k of ['title', 'interviewers', 'scheduledAt', 'duration', 'interviewType', 'location', 'meetingUrl', 'notes', 'questions'] as const) {
    if (input[k] !== undefined) interview!.set(k, input[k] === '' ? undefined : input[k]);
  }
  if (input.status && input.status !== interview!.status) {
    if (input.status === 'COMPLETED') {
      if (interview!.scheduledAt.getTime() > Date.now() + 15 * 60_000) throw conflict('An interview cannot be completed before it starts.');
      interview!.completedAt = new Date();
    }
    if (input.status === 'CANCELLED') interview!.cancellationReason = input.reason;
    interview!.status = input.status as InterviewDoc['status'];
  }
  await interview!.save();
  const action = input.status === 'CANCELLED' ? 'interview.cancelled' : input.status === 'COMPLETED' ? 'interview.completed' : rescheduled ? 'interview.rescheduled' : 'interview.updated';
  await audit({ action, resourceType: 'Interview', resourceId: interview!._id, previousValues: before, newValues: { scheduledAt: interview!.scheduledAt, status: interview!.status, interviewers: interview!.interviewers.map(String), reason: input.reason }, req });

  const org = await Organization.findById(auth.organizationId).lean();
  const tz = org?.timezone ?? 'UTC';
  const app = await Application.findById(interview!.applicationId);
  if (input.status === 'COMPLETED' && app) {
    const pending = await Interview.exists({ applicationId: app._id, status: 'SCHEDULED' });
    if (!pending) await systemAdvance(app._id, 'INTERVIEW_COMPLETED', { userId: auth.userId, role: auth.role }, `Interview round ${interview!.round} completed`, req);
  }
  if (input.status === 'CANCELLED' && app && !TERMINAL_STATUSES.includes(app.status as ApplicationStatus)) {
    const pending = await Interview.exists({ applicationId: app._id, status: 'SCHEDULED' });
    const completed = await Interview.exists({ applicationId: app._id, status: 'COMPLETED' });
    if (!pending && app.status === 'INTERVIEW_SCHEDULED') {
      await systemAdvance(app._id, completed ? 'INTERVIEW_COMPLETED' : 'SHORTLISTED', { userId: auth.userId, role: auth.role }, 'Interview cancelled', req);
    }
    await notify({
      userIds: [interview!.candidateId, ...interview!.interviewers.filter((i) => String(i) !== String(auth.userId))],
      title: 'Interview cancelled',
      message: `The ${job.title} interview on ${fmtWhen(before.scheduledAt, tz)} was cancelled.${input.reason ? ` Reason: ${input.reason}` : ''}`,
      type: 'INTERVIEW_CANCELLED',
      link: `/interviews/${interview!._id}`,
      resourceType: 'Interview',
      resourceId: interview!._id,
      email: true,
    });
  } else if (rescheduled) {
    await notify({
      userIds: [interview!.candidateId, ...interview!.interviewers.filter((i) => String(i) !== String(auth.userId))],
      title: 'Interview rescheduled',
      message: `The ${job.title} interview moved from ${fmtWhen(before.scheduledAt, tz)} to ${fmtWhen(interview!.scheduledAt, tz)}.`,
      type: 'INTERVIEW_RESCHEDULED',
      link: `/interviews/${interview!._id}`,
      resourceType: 'Interview',
      resourceId: interview!._id,
      email: true,
    });
  }
  publish(interview!, action);
  return getInterview(auth, interview!._id);
}

export async function deleteInterview(auth: Staff, id: Types.ObjectId, reason: string | undefined, req: Request) {
  // Interviews are never hard-deleted once scheduled: deletion cancels, preserving the record.
  return updateInterview(auth, id, { status: 'CANCELLED', reason: reason ?? 'Cancelled' }, req);
}

export async function listInterviews(auth: AuthContext, q: { page: number; pageSize: number; applicationId?: string; jobId?: string; status?: string; mine?: string; from?: Date; to?: Date }) {
  const filter: Record<string, unknown> = {};
  if (auth.role === 'CANDIDATE') {
    filter.candidateId = auth.userId;
  } else {
    const staff = auth as Staff;
    const scope = await applicationScopeFilter(staff);
    filter.organizationId = staff.organizationId;
    if (scope.jobId) filter.$or = [{ jobId: scope.jobId }, { interviewers: staff.userId }];
    if (q.mine === 'true') filter.interviewers = staff.userId;
  }
  if (q.applicationId) filter.applicationId = new Types.ObjectId(q.applicationId);
  if (q.jobId) filter.jobId = new Types.ObjectId(q.jobId);
  if (q.status) filter.status = q.status;
  if (q.from || q.to) filter.scheduledAt = { ...(q.from ? { $gte: q.from } : {}), ...(q.to ? { $lte: q.to } : {}) };
  const sort = q.status === 'SCHEDULED' || q.from ? { scheduledAt: 1 } : { scheduledAt: -1 };
  const [items, total] = await Promise.all([
    Interview.find(filter).sort(sort as Record<string, 1 | -1>).skip(skip(q)).limit(q.pageSize).populate('interviewers', 'name').populate('jobId', 'title organizationId').lean(),
    Interview.countDocuments(filter),
  ]);
  const evals = auth.role === 'CANDIDATE' ? [] : await Evaluation.find({ interviewId: { $in: items.map((i) => i._id) } }).select('interviewId interviewerId status').lean();
  let candidateNames = new Map<string, string>();
  if (auth.role !== 'CANDIDATE') {
    const apps = await Application.find({ _id: { $in: items.map((i) => i.applicationId) } }).select('status identityReveal candidateId').lean();
    const org = await Organization.findById(auth.organizationId).lean();
    const users = await User.find({ _id: { $in: apps.map((a) => a.candidateId) } }).select('name').lean();
    const profiles = await CandidateProfile.find({ userId: { $in: apps.map((a) => a.candidateId) } }).select('userId referenceId').lean();
    const uMap = new Map(users.map((u) => [String(u._id), u.name]));
    const pMap = new Map(profiles.map((p) => [String(p.userId), p.referenceId]));
    candidateNames = new Map(apps.map((a) => [String(a._id), isBlind(org?.settings, a) ? pMap.get(String(a.candidateId)) ?? 'Candidate' : uMap.get(String(a.candidateId)) ?? 'Candidate']));
  }
  return {
    items: items.map((i) => {
      const job = i.jobId as unknown as { _id: Types.ObjectId; title: string };
      const mine = evals.find((e) => String(e.interviewId) === String(i._id) && String(e.interviewerId) === String(auth.userId));
      return {
        id: String(i._id),
        applicationId: String(i.applicationId),
        job: { id: String(job._id), title: job.title },
        candidateName: auth.role === 'CANDIDATE' ? undefined : candidateNames.get(String(i.applicationId)),
        round: i.round,
        title: i.title ?? null,
        scheduledAt: i.scheduledAt,
        duration: i.duration,
        interviewType: i.interviewType,
        location: i.location ?? null,
        meetingUrl: i.meetingUrl ?? null,
        status: i.status,
        interviewers: (i.interviewers as unknown as { _id: Types.ObjectId; name: string }[]).map((p) => ({ id: String(p._id), name: p.name })),
        isInterviewer: (i.interviewers as unknown as { _id: Types.ObjectId }[]).some((p) => String(p._id) === String(auth.userId)),
        myEvaluationStatus: mine?.status ?? null,
        submittedEvaluations: evals.filter((e) => String(e.interviewId) === String(i._id) && e.status === 'SUBMITTED').length,
      };
    }),
    meta: pageMeta(q, total),
  };
}

export async function getInterview(auth: AuthContext, id: Types.ObjectId) {
  const i = await Interview.findById(id).populate('interviewers', 'name email title').populate('jobId', 'title assignedHiringManagers requiredSkills').lean();
  if (!i) throw notFound('Interview');
  const job = i.jobId as unknown as { _id: Types.ObjectId; title: string; assignedHiringManagers: Types.ObjectId[]; requiredSkills: string[] };
  const base = {
    id: String(i._id),
    applicationId: String(i.applicationId),
    job: { id: String(job._id), title: job.title, requiredSkills: job.requiredSkills },
    round: i.round,
    title: i.title ?? null,
    scheduledAt: i.scheduledAt,
    duration: i.duration,
    interviewType: i.interviewType,
    location: i.location ?? null,
    meetingUrl: i.meetingUrl ?? null,
    status: i.status,
    interviewers: (i.interviewers as unknown as { _id: Types.ObjectId; name: string; title?: string }[]).map((p) => ({ id: String(p._id), name: p.name, title: p.title ?? null })),
  };
  if (auth.role === 'CANDIDATE') {
    if (String(i.candidateId) !== String(auth.userId)) throw notFound('Interview');
    return base;
  }
  const staff = auth as Staff;
  assertSameOrg(staff, i, 'Interview');
  const isInterviewer = base.interviewers.some((p) => p.id === String(staff.userId));
  const scope = await applicationScopeFilter(staff);
  if (scope.jobId && !isInterviewer && !(scope.jobId as { $in: Types.ObjectId[] }).$in.some((j) => String(j) === String(job._id))) throw notFound('Interview');
  const [app, org, myEval, submittedCount] = await Promise.all([
    Application.findById(i.applicationId).lean(),
    Organization.findById(staff.organizationId).lean(),
    Evaluation.findOne({ interviewId: i._id, interviewerId: staff.userId }).lean(),
    Evaluation.countDocuments({ interviewId: i._id, status: 'SUBMITTED' }),
  ]);
  const blind = app ? isBlind(org?.settings, app) : true;
  const [user, profile] = app ? await Promise.all([User.findById(app.candidateId).lean(), CandidateProfile.findOne({ userId: app.candidateId }).lean()]) : [null, null];
  const scheduledBy = i.scheduledBy ? await User.findById(i.scheduledBy).select('name').lean() : null;
  return {
    ...base,
    notes: i.notes ?? null,
    questions: i.questions ?? [],
    criteria: i.criteria ?? [],
    rescheduleHistory: i.rescheduleHistory ?? [],
    cancellationReason: i.cancellationReason ?? null,
    scheduledBy: scheduledBy?.name ?? null,
    applicationStatus: app?.status ?? null,
    candidate: user ? candidateView(user, profile, blind) : null,
    isInterviewer,
    canManage: await canScheduleFor(staff, job),
    myEvaluation: myEval ? { id: String(myEval._id), status: myEval.status } : null,
    submittedEvaluations: submittedCount,
  };
}
