import type { Request } from 'express';
import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { DECISION_STATUSES, SCREENING_ROLES, type ApplicationStatus } from '../domain/constants.js';
import * as pipeline from '../domain/pipeline.js';
import { STATUS_LABELS, WITHDRAWABLE, canTransition, roleMayMoveTo } from '../domain/pipeline.js';
import { Application, type ApplicationDoc } from '../models/Application.js';
import { CandidateProfile } from '../models/CandidateProfile.js';
import { Evaluation } from '../models/Evaluation.js';
import { Interview } from '../models/Interview.js';
import { Job } from '../models/Job.js';
import { Organization } from '../models/Organization.js';
import { Resume } from '../models/Resume.js';
import { User } from '../models/User.js';
import type { AuthContext } from '../types/express.js';
import { AppError, badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { escapeRegex, pageMeta, skip } from '../utils/pagination.js';
import { applicationScopeFilter, assertSameOrg, isAssignedManager } from './access.service.js';
import { audit } from './audit.service.js';
import { candidateView, ensureProfile, isBlind } from './candidate.service.js';
import { changeBus } from './events.service.js';
import { computeMatch } from './matching.service.js';
import { notify } from './notification.service.js';

type Staff = AuthContext & { organizationId: Types.ObjectId };

const ACTIVE_STATUSES: ApplicationStatus[] = ['APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED'];

function snapshotOf(profile: { headline?: string | null; summary?: string | null; skills?: string[]; education?: unknown[]; experience?: unknown[] }) {
  return {
    headline: profile.headline ?? null,
    summary: profile.summary ?? null,
    skills: profile.skills ?? [],
    education: JSON.parse(JSON.stringify(profile.education ?? [])),
    experience: JSON.parse(JSON.stringify(profile.experience ?? [])),
  };
}

async function staffRecipients(orgId: Types.ObjectId, job: { assignedHiringManagers?: unknown[] }): Promise<string[]> {
  const staff = await User.find({ organizationId: orgId, role: { $in: ['HR_ADMIN', 'RECRUITER'] }, isActive: true }).distinct('_id');
  return [...staff.map(String), ...(job.assignedHiringManagers ?? []).map(String)];
}

function publish(app: { _id: Types.ObjectId; organizationId: Types.ObjectId; candidateId: Types.ObjectId; jobId: Types.ObjectId }, type: string) {
  changeBus.publish({
    type,
    resource: 'application',
    resourceId: String(app._id),
    organizationId: String(app.organizationId),
    userIds: [String(app.candidateId)],
  });
}

export async function createApplication(
  auth: AuthContext,
  input: { jobId: string; resumeId?: string | null; coverLetter?: string; answers: { question: string; answer: string }[] },
  req: Request,
) {
  if (auth.role !== 'CANDIDATE') throw forbidden('Only candidates can apply for vacancies.');
  const user = await User.findById(auth.userId).lean();
  if (!user) throw notFound('User');
  if (env.REQUIRE_VERIFIED_EMAIL_TO_APPLY && !user.isVerified) {
    throw new AppError(403, 'EMAIL_NOT_VERIFIED', 'Confirm your email address before applying. Check your inbox or request a new link.');
  }
  const job = await Job.findById(input.jobId).lean();
  if (!job || job.status !== 'PUBLISHED') throw notFound('Job');
  if (job.deadline && job.deadline.getTime() < Date.now()) throw conflict('The application deadline for this vacancy has passed.', 'DEADLINE_PASSED');

  const previous = await Application.find({ jobId: job._id, candidateId: auth.userId }).sort({ attempt: -1 }).lean();
  if (previous.some((a) => a.status !== 'WITHDRAWN')) {
    throw conflict('You have already applied for this vacancy. Track it under My applications.', 'DUPLICATE_APPLICATION');
  }
  if (previous.length && !job.allowReapplication) {
    throw conflict('You withdrew from this vacancy earlier, and it does not accept repeat applications.', 'DUPLICATE_APPLICATION');
  }

  const profile = await ensureProfile(auth.userId);
  const resumeId = input.resumeId ?? (profile.resumeId ? String(profile.resumeId) : null);
  if (resumeId) {
    const owned = await Resume.exists({ _id: resumeId, candidateId: auth.userId, deletedAt: null });
    if (!owned) throw badRequest('Choose one of your uploaded resumes.');
  }
  const p = profile.toObject();
  const match = computeMatch({ skills: p.skills ?? [], experience: p.experience ?? [], education: p.education ?? [] }, job);
  const app = await Application.create({
    organizationId: job.organizationId,
    candidateId: auth.userId,
    jobId: job._id,
    resumeId,
    attempt: (previous[0]?.attempt ?? 0) + 1,
    status: 'APPLIED',
    coverLetter: input.coverLetter,
    answers: input.answers,
    profileSnapshot: snapshotOf(p),
    screeningData: match,
    statusHistory: [{ from: null, to: 'APPLIED', changedBy: auth.userId, changedByRole: 'CANDIDATE', at: new Date() }],
    appliedAt: new Date(),
  });
  await audit({ organizationId: job.organizationId, action: 'application.created', resourceType: 'Application', resourceId: app._id, newValues: { jobId: job._id, status: 'APPLIED' }, req });
  await notify({
    userIds: await staffRecipients(job.organizationId, job),
    title: 'New application',
    message: `A new application arrived for ${job.title}.`,
    type: 'APPLICATION_SUBMITTED',
    link: `/applications/${app._id}`,
    resourceType: 'Application',
    resourceId: app._id,
  });
  await notify({
    userIds: [auth.userId],
    title: 'Application received',
    message: `Your application for ${job.title} was received. You can follow its progress under My applications.`,
    type: 'APPLICATION_SUBMITTED',
    link: `/my/applications/${app._id}`,
    resourceType: 'Application',
    resourceId: app._id,
  });
  publish(app, 'application.created');
  changeBus.publish({ type: 'job.updated', resource: 'job', resourceId: String(job._id), organizationId: String(job.organizationId) });
  return getApplication(auth, app._id);
}

interface ListQuery {
  page: number;
  pageSize: number;
  jobId?: string;
  candidateId?: string;
  status?: string;
  q?: string;
  sort: 'newest' | 'oldest' | 'match' | 'updated';
}

const SORTS = {
  newest: { appliedAt: -1 },
  oldest: { appliedAt: 1 },
  match: { 'screeningData.score': -1, appliedAt: -1 },
  updated: { updatedAt: -1 },
} as const;

export async function listApplications(auth: AuthContext, q: ListQuery) {
  if (auth.role === 'CANDIDATE') return listMyApplications(auth.userId, q);
  const staff = auth as Staff;
  const filter: Record<string, unknown> = await applicationScopeFilter(staff);
  if (q.jobId) {
    const scoped = filter.jobId as { $in: Types.ObjectId[] } | undefined;
    if (scoped && !scoped.$in.some((id) => String(id) === q.jobId)) return { items: [], meta: pageMeta(q, 0) };
    filter.jobId = new Types.ObjectId(q.jobId);
  }
  if (q.candidateId) filter.candidateId = new Types.ObjectId(q.candidateId);
  if (q.status) filter.status = q.status.includes(',') ? { $in: q.status.split(',') } : q.status;
  const org = await Organization.findById(staff.organizationId).lean();

  let candidateFilter: Types.ObjectId[] | null = null;
  if (q.q) {
    // Search matches skills, headline and reference IDs; names and emails only where identity is visible.
    const re = new RegExp(escapeRegex(q.q), 'i');
    const [profiles, users] = await Promise.all([
      CandidateProfile.find({ $or: [{ referenceId: re }, { headline: re }, { skills: re }] }).distinct('userId'),
      User.find({ role: 'CANDIDATE', $or: [{ name: re }, { email: re }] }).distinct('_id'),
    ]);
    const jobIds = await Job.find({ organizationId: staff.organizationId, title: re }).distinct('_id');
    candidateFilter = [...profiles, ...users] as Types.ObjectId[];
    filter.$or = [{ candidateId: { $in: candidateFilter } }, { jobId: { $in: jobIds } }];
  }

  const [items, total] = await Promise.all([
    Application.find(filter).sort(SORTS[q.sort]).skip(skip(q)).limit(q.pageSize).populate('jobId', 'title department status').lean(),
    Application.countDocuments(filter),
  ]);
  const candidateIds = items.map((a) => a.candidateId);
  const [users, profiles, interviews] = await Promise.all([
    User.find({ _id: { $in: candidateIds } }).lean(),
    CandidateProfile.find({ userId: { $in: candidateIds } }).lean(),
    Interview.find({ applicationId: { $in: items.map((a) => a._id) }, status: 'SCHEDULED' }).select('applicationId scheduledAt').sort({ scheduledAt: 1 }).lean(),
  ]);
  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));
  const nextInterview = new Map<string, Date>();
  for (const i of interviews) if (!nextInterview.has(String(i.applicationId))) nextInterview.set(String(i.applicationId), i.scheduledAt);

  let rows = items.map((a) => {
    const blind = isBlind(org?.settings, a);
    const user = userMap.get(String(a.candidateId));
    const job = a.jobId as unknown as { _id: Types.ObjectId; title: string; department?: string; status: string };
    const cand = user ? candidateView(user, profileMap.get(String(a.candidateId)) ?? null, blind) : null;
    return {
      id: String(a._id),
      status: a.status,
      version: a.version,
      appliedAt: a.appliedAt,
      updatedAt: a.updatedAt,
      job: { id: String(job._id), title: job.title, department: job.department ?? null, status: job.status },
      candidate: cand
        ? { id: cand.id, referenceId: cand.referenceId, displayName: cand.displayName, name: cand.name, email: cand.email, headline: cand.headline, skills: cand.skills.slice(0, 8), blind }
        : null,
      matchScore: (a.screeningData as { score?: number })?.score ?? null,
      matchedSkills: (a.screeningData as { breakdown?: { skills?: { matched?: string[] } } })?.breakdown?.skills?.matched ?? [],
      nextInterviewAt: nextInterview.get(String(a._id)) ?? null,
      blind,
    };
  });
  // Name matches must not leak through blinded rows.
  if (q.q) {
    const re = new RegExp(escapeRegex(q.q), 'i');
    rows = rows.filter((r) => {
      if (!r.blind) return true;
      return re.test(r.job.title) || re.test(r.candidate?.referenceId ?? '') || re.test(r.candidate?.headline ?? '') || (r.candidate?.skills ?? []).some((s) => re.test(s));
    });
  }
  return { items: rows, meta: pageMeta(q, total) };
}

async function listMyApplications(candidateId: Types.ObjectId, q: ListQuery) {
  const filter: Record<string, unknown> = { candidateId };
  if (q.status) filter.status = q.status.includes(',') ? { $in: q.status.split(',') } : q.status;
  const [items, total] = await Promise.all([
    Application.find(filter)
      .sort({ appliedAt: -1 })
      .skip(skip(q))
      .limit(q.pageSize)
      .populate({ path: 'jobId', select: 'title location employmentType workplaceType status organizationId', populate: { path: 'organizationId', select: 'name timezone' } })
      .lean(),
    Application.countDocuments(filter),
  ]);
  const interviews = await Interview.find({ applicationId: { $in: items.map((a) => a._id) }, status: 'SCHEDULED', scheduledAt: { $gte: new Date(Date.now() - 3600_000) } })
    .sort({ scheduledAt: 1 })
    .lean();
  const next = new Map<string, (typeof interviews)[number]>();
  for (const i of interviews) if (!next.has(String(i.applicationId))) next.set(String(i.applicationId), i);
  return {
    items: items.map((a) => {
      const job = a.jobId as unknown as { _id: Types.ObjectId; title: string; location: string; employmentType: string; workplaceType: string; status: string; organizationId: { name: string; timezone: string } };
      const ni = next.get(String(a._id));
      return {
        id: String(a._id),
        status: a.status,
        statusLabel: STATUS_LABELS[a.status as ApplicationStatus],
        appliedAt: a.appliedAt,
        updatedAt: a.updatedAt,
        canWithdraw: WITHDRAWABLE.includes(a.status as ApplicationStatus),
        job: { id: String(job._id), title: job.title, location: job.location, employmentType: job.employmentType, workplaceType: job.workplaceType, status: job.status, organizationName: job.organizationId?.name },
        nextInterview: ni ? { id: String(ni._id), scheduledAt: ni.scheduledAt, duration: ni.duration, interviewType: ni.interviewType } : null,
      };
    }),
    meta: pageMeta(q, total),
  };
}

export async function getApplication(auth: AuthContext, id: Types.ObjectId) {
  const app = await Application.findById(id)
    .populate({ path: 'jobId', populate: [{ path: 'organizationId', select: 'name timezone settings' }, { path: 'assignedHiringManagers', select: 'name email' }] })
    .lean();
  if (!app) throw notFound('Application');
  const job = app.jobId as unknown as Record<string, unknown> & {
    _id: Types.ObjectId;
    title: string;
    organizationId: { _id: Types.ObjectId; name: string; timezone: string; settings: { blindScreening?: boolean } };
    assignedHiringManagers: { _id: Types.ObjectId; name: string }[];
  };
  const interviews = await Interview.find({ applicationId: app._id }).populate('interviewers', 'name email').sort({ round: 1, scheduledAt: 1 }).lean();

  if (auth.role === 'CANDIDATE') {
    if (String(app.candidateId) !== String(auth.userId)) throw notFound('Application');
    // Candidates see their status and history but not internal screening data, reasons or evaluations.
    return {
      id: String(app._id),
      status: app.status,
      statusLabel: STATUS_LABELS[app.status as ApplicationStatus],
      appliedAt: app.appliedAt,
      updatedAt: app.updatedAt,
      canWithdraw: WITHDRAWABLE.includes(app.status as ApplicationStatus),
      coverLetter: app.coverLetter ?? null,
      job: { id: String(job._id), title: job.title, location: job.location, employmentType: job.employmentType, workplaceType: job.workplaceType, organizationName: job.organizationId.name, timezone: job.organizationId.timezone },
      statusHistory: (app.statusHistory ?? []).map((h) => ({ from: h.from, to: h.to, at: h.at, label: STATUS_LABELS[h.to as ApplicationStatus] })),
      interviews: interviews
        .filter((i) => i.status !== 'CANCELLED' || i.updatedAt > new Date(Date.now() - 14 * 86400_000))
        .map((i) => ({
          id: String(i._id),
          round: i.round,
          title: i.title ?? null,
          scheduledAt: i.scheduledAt,
          duration: i.duration,
          interviewType: i.interviewType,
          location: i.location ?? null,
          meetingUrl: i.meetingUrl ?? null,
          status: i.status,
          interviewers: (i.interviewers as unknown as { name: string }[]).map((p) => ({ name: p.name })),
        })),
    };
  }

  const staff = auth as Staff;
  assertSameOrg(staff, { organizationId: app.organizationId }, 'Application');
  const scope = await applicationScopeFilter(staff);
  if (scope.jobId && !(scope.jobId as { $in: Types.ObjectId[] }).$in.some((jid) => String(jid) === String(job._id))) throw notFound('Application');

  const blind = isBlind(job.organizationId.settings, app);
  const [user, profile, evaluations] = await Promise.all([
    User.findById(app.candidateId).lean(),
    CandidateProfile.findOne({ userId: app.candidateId }).lean(),
    Evaluation.find({ applicationId: app._id, status: 'SUBMITTED' }).select('interviewId interviewerId overallScore recommendation submittedAt').lean(),
  ]);
  const decider = app.decision?.decidedBy ? await User.findById(app.decision.decidedBy).select('name').lean() : null;
  const actorIds = [...new Set((app.statusHistory ?? []).map((h) => String(h.changedBy)).filter((x) => x && x !== 'undefined'))];
  const actors = await User.find({ _id: { $in: actorIds } }).select('name role').lean();
  const actorMap = new Map(actors.map((a) => [String(a._id), a]));
  const revealer = app.identityReveal?.revealedBy ? await User.findById(app.identityReveal.revealedBy).select('name').lean() : null;
  const resumeAvailable = !blind && Boolean(app.resumeId);

  return {
    id: String(app._id),
    status: app.status,
    statusLabel: STATUS_LABELS[app.status as ApplicationStatus],
    version: app.version,
    appliedAt: app.appliedAt,
    updatedAt: app.updatedAt,
    attempt: app.attempt,
    blind,
    blindScreeningEnabled: Boolean(job.organizationId.settings?.blindScreening),
    identityReveal: app.identityReveal?.revealed
      ? { revealed: true, revealedAt: app.identityReveal.revealedAt, revealedBy: revealer?.name ?? null, reason: app.identityReveal.reason }
      : { revealed: false },
    job: {
      id: String(job._id),
      title: job.title,
      department: job.department ?? null,
      status: job.status,
      requiredSkills: job.requiredSkills,
      niceToHaveSkills: job.niceToHaveSkills,
      experienceRequirements: job.experienceRequirements,
      educationRequirements: job.educationRequirements,
      assignedHiringManagers: job.assignedHiringManagers.map((m) => ({ id: String(m._id), name: m.name })),
      timezone: job.organizationId.timezone,
    },
    candidate: user ? candidateView(user, profile, blind) : null,
    submitted: blind ? { ...(app.profileSnapshot as object), contact: undefined } : app.profileSnapshot,
    coverLetter: app.coverLetter ?? null,
    answers: app.answers ?? [],
    resumeId: resumeAvailable ? String(app.resumeId) : null,
    resumeHidden: blind && Boolean(app.resumeId),
    screening: app.screeningData,
    statusHistory: (app.statusHistory ?? []).map((h) => ({
      from: h.from,
      to: h.to,
      at: h.at,
      reason: h.reason ?? null,
      automatic: h.automatic,
      // Candidate-made changes never carry the candidate's name, so history cannot defeat blind screening.
      changedBy: h.changedBy
        ? h.changedByRole === 'CANDIDATE'
          ? { id: null, name: 'Candidate', role: 'CANDIDATE' }
          : { id: String(h.changedBy), name: actorMap.get(String(h.changedBy))?.name ?? 'Unknown', role: h.changedByRole }
        : null,
    })),
    decision: app.decision?.outcome
      ? { outcome: app.decision.outcome, decidedAt: app.decision.decidedAt, decidedBy: decider?.name ?? null, justification: app.decision.justification ?? null }
      : null,
    interviews: interviews.map((i) => ({
      id: String(i._id),
      round: i.round,
      title: i.title ?? null,
      scheduledAt: i.scheduledAt,
      duration: i.duration,
      interviewType: i.interviewType,
      location: i.location ?? null,
      meetingUrl: i.meetingUrl ?? null,
      status: i.status,
      interviewers: (i.interviewers as unknown as { _id: Types.ObjectId; name: string }[]).map((p) => ({ id: String(p._id), name: p.name })),
      submittedEvaluations: evaluations.filter((e) => String(e.interviewId) === String(i._id)).length,
    })),
    allowedTransitions: allowedTransitionsFor(staff, app.status as ApplicationStatus, job),
  };
}

function allowedTransitionsFor(auth: Staff, status: ApplicationStatus, job: { assignedHiringManagers?: unknown[] }): ApplicationStatus[] {
  const managerOk = auth.role !== 'HIRING_MANAGER' || isAssignedManager(auth, { assignedHiringManagers: (job.assignedHiringManagers ?? []).map((m) => (m as { _id?: unknown })._id ?? m) });
  if (!managerOk) return [];
  const { TRANSITIONS } = pipeline;
  return TRANSITIONS[status].filter((to) => roleMayMoveTo(auth.role, to));
}


/** Applies a validated status change and its side effects. Used by people and by interview workflow automation. */
async function applyTransition(
  app: ApplicationDoc,
  to: ApplicationStatus,
  actor: { userId: Types.ObjectId | null; role: string; name?: string },
  opts: { reason?: string; automatic?: boolean; req?: Request },
) {
  const from = app.status as ApplicationStatus;
  app.statusHistory.push({ from, to, changedBy: actor.userId ?? undefined, changedByRole: actor.role, reason: opts.reason, automatic: Boolean(opts.automatic), at: new Date() });
  app.status = to;
  app.version = (app.version ?? 0) + 1;
  if (DECISION_STATUSES.includes(to)) {
    app.decision = { outcome: to as 'OFFERED' | 'HIRED' | 'REJECTED', decidedBy: actor.userId ?? undefined, decidedAt: new Date(), justification: opts.reason };
  }
  await app.save();
  const job = await Job.findById(app.jobId).select('title').lean();
  await audit({
    organizationId: app.organizationId,
    actorId: actor.userId,
    actorRole: actor.role,
    action: DECISION_STATUSES.includes(to) ? 'application.decision_recorded' : 'application.status_changed',
    resourceType: 'Application',
    resourceId: app._id,
    previousValues: { status: from },
    newValues: { status: to, reason: opts.reason ?? null },
    metadata: { automatic: Boolean(opts.automatic), humanDecision: !opts.automatic },
    req: opts.req,
  });
  const candidateMessages: Partial<Record<ApplicationStatus, string>> = {
    UNDER_REVIEW: `Your application for ${job?.title} is being reviewed.`,
    SHORTLISTED: `Good news: you have been shortlisted for ${job?.title}.`,
    INTERVIEW_COMPLETED: `Thank you for interviewing for ${job?.title}. The team is reviewing the outcome.`,
    OFFERED: `You have received an offer for ${job?.title}. The hiring team will contact you with details.`,
    HIRED: `Congratulations, your hiring for ${job?.title} is confirmed.`,
    REJECTED: `Thank you for your interest in ${job?.title}. The team has decided not to move forward with your application.`,
  };
  const msg = candidateMessages[to];
  if (msg) {
    await notify({
      userIds: [app.candidateId],
      title: `Application update: ${STATUS_LABELS[to]}`,
      message: msg,
      type: 'APPLICATION_STATUS_CHANGED',
      link: `/my/applications/${app._id}`,
      resourceType: 'Application',
      resourceId: app._id,
      email: DECISION_STATUSES.includes(to) || to === 'SHORTLISTED',
    });
  }
  publish(app, 'application.status_changed');
}

export async function changeStatus(auth: AuthContext, id: Types.ObjectId, input: { status: ApplicationStatus; reason?: string; expectedVersion?: number }, req: Request) {
  if (auth.role === 'CANDIDATE') throw forbidden('Candidates cannot change application status. Use withdraw instead.');
  const staff = auth as Staff;
  const app = await Application.findById(id);
  assertSameOrg(staff, app, 'Application');
  const job = await Job.findById(app!.jobId).lean();
  if (!job) throw notFound('Job');
  const scope = await applicationScopeFilter(staff);
  if (scope.jobId && !(scope.jobId as { $in: Types.ObjectId[] }).$in.some((jid) => String(jid) === String(job._id))) throw notFound('Application');
  if (staff.role === 'HIRING_MANAGER' && !isAssignedManager(staff, job)) {
    throw forbidden('Only hiring managers assigned to this vacancy can change its applications.');
  }
  if (input.status === 'WITHDRAWN') throw badRequest('Only the candidate can withdraw an application.');
  if (!roleMayMoveTo(staff.role, input.status)) throw forbidden(`Your role cannot move applications to ${STATUS_LABELS[input.status]}.`);
  if (input.expectedVersion !== undefined && input.expectedVersion !== app!.version) {
    throw new AppError(409, 'STALE_VERSION', 'This application was changed by someone else. Refresh to see the latest status.', { currentStatus: app!.status, currentVersion: app!.version });
  }
  const from = app!.status as ApplicationStatus;
  if (from === input.status) return getApplication(auth, app!._id);
  if (!canTransition(from, input.status)) {
    throw new AppError(409, 'INVALID_TRANSITION', `An application cannot move from ${STATUS_LABELS[from]} to ${STATUS_LABELS[input.status]}.`, {
      from,
      to: input.status,
      allowed: pipeline.TRANSITIONS[from],
    });
  }
  // A final decision is a person's, and it is recorded with the evidence behind it.
  if (DECISION_STATUSES.includes(input.status) && (input.reason?.trim().length ?? 0) < 5) {
    throw new AppError(422, 'REASON_REQUIRED', `Write a short justification (at least 5 characters) for ${STATUS_LABELS[input.status].toLowerCase()}. It stays in the internal history and audit log.`);
  }
  if (input.status === 'INTERVIEW_SCHEDULED' && !(await Interview.exists({ applicationId: app!._id, status: 'SCHEDULED' }))) {
    throw new AppError(409, 'INTERVIEW_REQUIRED', 'Schedule an interview first; the application moves to this stage when the interview is booked.');
  }
  if (input.status === 'INTERVIEW_COMPLETED' && !(await Interview.exists({ applicationId: app!._id, status: 'COMPLETED' }))) {
    throw new AppError(409, 'INTERVIEW_REQUIRED', 'Mark an interview as completed first.');
  }
  // Optimistic lock: only update if nobody changed the record since it was read.
  const locked = await Application.findOneAndUpdate({ _id: app!._id, version: app!.version }, { $set: { updatedAt: new Date() } });
  if (!locked) throw new AppError(409, 'STALE_VERSION', 'This application was changed by someone else. Refresh to see the latest status.');
  await applyTransition(app!, input.status, { userId: staff.userId, role: staff.role, name: staff.name }, { reason: input.reason, req });
  if (input.status === 'REJECTED' || input.status === 'HIRED') {
    await Interview.updateMany({ applicationId: app!._id, status: 'SCHEDULED' }, { status: 'CANCELLED', cancellationReason: `Application ${STATUS_LABELS[input.status].toLowerCase()}` });
  }
  return getApplication(auth, app!._id);
}

/** Workflow automation driven by interview events. Never produces a decision status. */
export async function systemAdvance(applicationId: Types.ObjectId, to: 'INTERVIEW_SCHEDULED' | 'INTERVIEW_COMPLETED' | 'SHORTLISTED', actor: { userId: Types.ObjectId; role: string }, reason: string, req?: Request) {
  const app = await Application.findById(applicationId);
  if (!app || app.status === to || !canTransition(app.status as ApplicationStatus, to)) return;
  await applyTransition(app, to, actor, { reason, automatic: true, req });
}

export async function withdraw(auth: AuthContext, id: Types.ObjectId, reason: string | undefined, req: Request) {
  const app = await Application.findById(id);
  if (!app || String(app.candidateId) !== String(auth.userId)) throw notFound('Application');
  if (!WITHDRAWABLE.includes(app.status as ApplicationStatus)) {
    throw conflict(`An application that is ${STATUS_LABELS[app.status as ApplicationStatus].toLowerCase()} can no longer be withdrawn.`, 'INVALID_TRANSITION');
  }
  const from = app.status;
  app.statusHistory.push({ from, to: 'WITHDRAWN', changedBy: auth.userId, changedByRole: 'CANDIDATE', reason, at: new Date() });
  app.status = 'WITHDRAWN';
  app.withdrawnAt = new Date();
  app.version += 1;
  await app.save();
  await Interview.updateMany({ applicationId: app._id, status: 'SCHEDULED' }, { status: 'CANCELLED', cancellationReason: 'Candidate withdrew the application' });
  const job = await Job.findById(app.jobId).lean();
  await audit({ organizationId: app.organizationId, action: 'application.withdrawn', resourceType: 'Application', resourceId: app._id, previousValues: { status: from }, newValues: { status: 'WITHDRAWN' }, req });
  if (job) {
    await notify({
      userIds: await staffRecipients(app.organizationId, job),
      title: 'Application withdrawn',
      message: `A candidate withdrew their application for ${job.title}.`,
      type: 'APPLICATION_WITHDRAWN',
      link: `/applications/${app._id}`,
      resourceType: 'Application',
      resourceId: app._id,
    });
  }
  publish(app, 'application.withdrawn');
  return getApplication(auth, app._id);
}

export async function revealIdentity(auth: AuthContext, id: Types.ObjectId, reason: string, req: Request) {
  if (!SCREENING_ROLES.includes(auth.role)) throw forbidden('Only HR admins and recruiters can reveal candidate identity.');
  const staff = auth as Staff;
  const app = await Application.findById(id);
  assertSameOrg(staff, app, 'Application');
  if (app!.identityReveal?.revealed) return getApplication(auth, app!._id);
  app!.identityReveal = { revealed: true, revealedBy: staff.userId, revealedAt: new Date(), reason };
  await app!.save();
  await audit({ action: 'application.identity_revealed', resourceType: 'Application', resourceId: app!._id, newValues: { reason }, metadata: { stage: app!.status }, req });
  publish(app!, 'application.updated');
  return getApplication(auth, app!._id);
}

export async function recomputeScreening(auth: AuthContext, id: Types.ObjectId, req: Request) {
  const staff = auth as Staff;
  const app = await Application.findById(id);
  assertSameOrg(staff, app, 'Application');
  const [job, profile] = await Promise.all([Job.findById(app!.jobId).lean(), CandidateProfile.findOne({ userId: app!.candidateId }).lean()]);
  if (!job || !profile) throw notFound('Application');
  app!.screeningData = computeMatch({ skills: profile.skills ?? [], experience: profile.experience ?? [], education: profile.education ?? [] }, job);
  app!.markModified('screeningData');
  await app!.save();
  await audit({ action: 'application.screening_recomputed', resourceType: 'Application', resourceId: app!._id, newValues: { score: (app!.screeningData as { score: number }).score }, req });
  publish(app!, 'application.updated');
  return getApplication(auth, app!._id);
}

export { ACTIVE_STATUSES };
