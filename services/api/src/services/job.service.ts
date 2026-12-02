import type { Request } from 'express';
import type { Types } from 'mongoose';
import { Application } from '../models/Application.js';
import { Job, type JobAttrs } from '../models/Job.js';
import { User } from '../models/User.js';
import type { AuthContext } from '../types/express.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { escapeRegex, pageMeta, skip } from '../utils/pagination.js';
import { assertCanManageJob, assertJobAccess, jobScopeFilter } from './access.service.js';
import { audit } from './audit.service.js';
import { changeBus } from './events.service.js';
import { notify } from './notification.service.js';

type Staff = AuthContext & { organizationId: Types.ObjectId };

export interface ListJobsQuery {
  page: number;
  pageSize: number;
  q?: string;
  status?: string;
  employmentType?: string;
  workplaceType?: string;
  location?: string;
  department?: string;
  assignedToMe?: string;
  sort: 'newest' | 'deadline' | 'title';
}

export function publicJob(job: JobAttrs & { _id: Types.ObjectId; createdAt?: Date; updatedAt?: Date }, extra: Record<string, unknown> = {}) {
  return {
    id: String(job._id),
    organizationId: String(job.organizationId),
    title: job.title,
    department: job.department ?? null,
    description: job.description,
    requirements: job.requirements ?? [],
    requiredSkills: job.requiredSkills ?? [],
    niceToHaveSkills: job.niceToHaveSkills ?? [],
    experienceRequirements: job.experienceRequirements ?? { minYears: 0 },
    educationRequirements: job.educationRequirements ?? { minLevel: 'NONE', fieldsOfStudy: [] },
    location: job.location,
    workplaceType: job.workplaceType,
    employmentType: job.employmentType,
    salaryRange: job.salaryRange?.min || job.salaryRange?.max ? job.salaryRange : null,
    openings: job.openings,
    deadline: job.deadline ?? null,
    status: job.status,
    allowReapplication: job.allowReapplication,
    assignedHiringManagers: (job.assignedHiringManagers ?? []).map((m: unknown) =>
      m && typeof m === 'object' && 'name' in (m as object)
        ? { id: String((m as { _id: unknown })._id), name: (m as { name: string }).name, email: (m as { email: string }).email }
        : { id: String(m) },
    ),
    createdBy: job.createdBy ? String(job.createdBy) : null,
    publishedAt: job.publishedAt ?? null,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    isOpen: job.status === 'PUBLISHED' && (!job.deadline || new Date(job.deadline).getTime() > Date.now()),
    ...extra,
  };
}

function buildFilter(base: Record<string, unknown>, q: ListJobsQuery): Record<string, unknown> {
  const filter: Record<string, unknown> = { ...base };
  if (q.employmentType) filter.employmentType = q.employmentType;
  if (q.workplaceType) filter.workplaceType = q.workplaceType;
  if (q.location) filter.location = new RegExp(escapeRegex(q.location), 'i');
  if (q.department) filter.department = new RegExp(`^${escapeRegex(q.department)}$`, 'i');
  if (q.q) {
    const re = new RegExp(escapeRegex(q.q), 'i');
    filter.$or = [{ title: re }, { department: re }, { requiredSkills: re }, { location: re }, { description: re }];
  }
  return filter;
}

const SORTS = { newest: { createdAt: -1 }, deadline: { deadline: 1, createdAt: -1 }, title: { title: 1 } } as const;

async function validateManagers(orgId: Types.ObjectId, ids: string[] | undefined): Promise<void> {
  if (!ids?.length) return;
  const count = await User.countDocuments({ _id: { $in: ids }, organizationId: orgId, role: 'HIRING_MANAGER', isActive: true });
  if (count !== new Set(ids).size) throw badRequest('Assigned hiring managers must be active hiring managers in your organization.');
}

export async function listJobsForStaff(auth: Staff, q: ListJobsQuery) {
  const scope = await jobScopeFilter(auth);
  const filter = buildFilter(scope, q);
  if (q.status) filter.status = q.status;
  else filter.status = { $ne: 'ARCHIVED' };
  if (q.assignedToMe === 'true') filter.assignedHiringManagers = auth.userId;
  const [items, total] = await Promise.all([
    Job.find(filter).sort(SORTS[q.sort]).skip(skip(q)).limit(q.pageSize).populate('assignedHiringManagers', 'name email').lean(),
    Job.countDocuments(filter),
  ]);
  const counts = await Application.aggregate<{ _id: Types.ObjectId; total: number; active: number }>([
    { $match: { jobId: { $in: items.map((j) => j._id) } } },
    {
      $group: {
        _id: '$jobId',
        total: { $sum: 1 },
        active: { $sum: { $cond: [{ $in: ['$status', ['HIRED', 'REJECTED', 'WITHDRAWN']] }, 0, 1] } },
      },
    },
  ]);
  const byJob = new Map(counts.map((c) => [String(c._id), c]));
  return {
    items: items.map((j) =>
      publicJob(j as never, { applicationCount: byJob.get(String(j._id))?.total ?? 0, activeApplicationCount: byJob.get(String(j._id))?.active ?? 0 }),
    ),
    meta: pageMeta(q, total),
  };
}

/** Candidates browse published vacancies across organizations. */
export async function listJobsForCandidate(candidateId: Types.ObjectId, q: ListJobsQuery) {
  const filter = buildFilter({ status: 'PUBLISHED', $and: [{ $or: [{ deadline: null }, { deadline: { $gt: new Date() } }] }] }, q);
  if (filter.$or) {
    filter.$and = [...(filter.$and as unknown[]), { $or: filter.$or }];
    delete filter.$or;
  }
  const [items, total] = await Promise.all([
    Job.find(filter).sort(SORTS[q.sort]).skip(skip(q)).limit(q.pageSize).populate('organizationId', 'name').lean(),
    Job.countDocuments(filter),
  ]);
  const applied = await Application.find({ candidateId, jobId: { $in: items.map((j) => j._id) }, status: { $ne: 'WITHDRAWN' } })
    .select('jobId status')
    .lean();
  const appliedMap = new Map(applied.map((a) => [String(a.jobId), a]));
  return {
    items: items.map((j) => {
      const org = j.organizationId as unknown as { _id: Types.ObjectId; name: string };
      const a = appliedMap.get(String(j._id));
      return {
        ...publicJob({ ...j, organizationId: org._id } as never),
        organizationName: org.name,
        assignedHiringManagers: [],
        createdBy: null,
        myApplication: a ? { id: String(a._id), status: a.status } : null,
      };
    }),
    meta: pageMeta(q, total),
  };
}

export async function getJob(auth: AuthContext, id: Types.ObjectId) {
  const job = await Job.findById(id).populate('assignedHiringManagers', 'name email').populate('organizationId', 'name').lean();
  if (!job) throw notFound('Job');
  const org = job.organizationId as unknown as { _id: Types.ObjectId; name: string };
  if (auth.role === 'CANDIDATE') {
    if (job.status !== 'PUBLISHED') {
      // Candidates may still view a job they applied to after it closes.
      const applied = await Application.exists({ jobId: job._id, candidateId: auth.userId });
      if (!applied) throw notFound('Job');
    }
    const a = await Application.findOne({ jobId: job._id, candidateId: auth.userId, status: { $ne: 'WITHDRAWN' } }).select('status').lean();
    return {
      ...publicJob({ ...job, organizationId: org._id } as never),
      organizationName: org.name,
      assignedHiringManagers: [],
      createdBy: null,
      myApplication: a ? { id: String(a._id), status: a.status } : null,
    };
  }
  await assertJobAccess(auth as Staff, { ...job, organizationId: org._id } as never);
  const stats = await Application.aggregate<{ _id: string; n: number }>([{ $match: { jobId: job._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  return {
    ...publicJob({ ...job, organizationId: org._id } as never),
    organizationName: org.name,
    pipeline: Object.fromEntries(stats.map((s) => [s._id, s.n])),
    applicationCount: stats.reduce((sum, s) => sum + s.n, 0),
  };
}

export async function createJob(auth: Staff, input: Record<string, unknown>, req: Request) {
  assertCanManageJob(auth);
  await validateManagers(auth.organizationId, input.assignedHiringManagers as string[] | undefined);
  const job = await Job.create({ ...input, organizationId: auth.organizationId, createdBy: auth.userId, status: 'DRAFT' });
  await audit({ action: 'job.created', resourceType: 'Job', resourceId: job._id, newValues: { title: job.title, status: job.status }, req });
  changeBus.publish({ type: 'job.created', resource: 'job', resourceId: String(job._id), organizationId: String(auth.organizationId) });
  await notifyNewManagers(job, [], auth);
  return getJob(auth, job._id);
}

async function notifyNewManagers(job: { _id: Types.ObjectId; title: string; assignedHiringManagers?: unknown[] }, previous: string[], auth: Staff) {
  const added = (job.assignedHiringManagers ?? []).map(String).filter((id) => !previous.includes(id) && id !== String(auth.userId));
  if (added.length) {
    await notify({
      userIds: added,
      title: 'You were assigned to a vacancy',
      message: `${auth.name} assigned you as hiring manager for ${job.title}.`,
      type: 'JOB_ASSIGNED',
      link: `/jobs/${job._id}`,
      resourceType: 'Job',
      resourceId: job._id,
    });
  }
}

export async function updateJob(auth: Staff, id: Types.ObjectId, input: Record<string, unknown>, req: Request) {
  assertCanManageJob(auth);
  const job = await Job.findById(id);
  await assertJobAccess(auth, job);
  if (job!.status === 'ARCHIVED') throw conflict('Archived vacancies cannot be edited. Restore a copy instead.');
  await validateManagers(auth.organizationId, input.assignedHiringManagers as string[] | undefined);
  const prevManagers = (job!.assignedHiringManagers ?? []).map(String);
  const before = job!.toObject();
  job!.set(input);
  await job!.save();
  await audit({
    action: 'job.updated',
    resourceType: 'Job',
    resourceId: job!._id,
    previousValues: pick(before, Object.keys(input)),
    newValues: pick(job!.toObject(), Object.keys(input)),
    req,
  });
  changeBus.publish({ type: 'job.updated', resource: 'job', resourceId: String(job!._id), organizationId: String(auth.organizationId), broadcastCandidates: job!.status === 'PUBLISHED' });
  await notifyNewManagers(job!, prevManagers, auth);
  return getJob(auth, job!._id);
}

function pick(obj: Record<string, unknown>, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, obj[k]]));
}

export async function setJobStatus(auth: Staff, id: Types.ObjectId, status: 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED', req: Request) {
  assertCanManageJob(auth);
  const job = await Job.findById(id);
  await assertJobAccess(auth, job);
  const from = job!.status;
  const allowed: Record<string, string[]> = {
    PUBLISHED: ['DRAFT', 'UNPUBLISHED'],
    UNPUBLISHED: ['PUBLISHED'],
    ARCHIVED: ['DRAFT', 'PUBLISHED', 'UNPUBLISHED'],
  };
  if (!allowed[status].includes(from)) throw conflict(`A ${from.toLowerCase()} vacancy cannot be moved to ${status.toLowerCase()}.`, 'INVALID_JOB_TRANSITION');
  if (status === 'PUBLISHED') {
    if (job!.deadline && job!.deadline.getTime() < Date.now()) throw badRequest('The application deadline has passed. Set a future deadline before publishing.');
    job!.publishedAt = new Date();
  }
  if (status === 'ARCHIVED') job!.archivedAt = new Date();
  job!.status = status;
  await job!.save();
  await audit({ action: `job.${status.toLowerCase()}`, resourceType: 'Job', resourceId: job!._id, previousValues: { status: from }, newValues: { status }, req });
  changeBus.publish({ type: 'job.status_changed', resource: 'job', resourceId: String(job!._id), organizationId: String(auth.organizationId), broadcastCandidates: true });
  return getJob(auth, job!._id);
}

/** Deletes a draft with no applications; anything with history is archived instead to keep records intact. */
export async function deleteJob(auth: Staff, id: Types.ObjectId, req: Request): Promise<{ deleted: boolean; archived: boolean }> {
  assertCanManageJob(auth);
  const job = await Job.findById(id);
  await assertJobAccess(auth, job);
  const hasApplications = await Application.exists({ jobId: job!._id });
  if (job!.status === 'DRAFT' && !hasApplications) {
    await job!.deleteOne();
    await audit({ action: 'job.deleted', resourceType: 'Job', resourceId: job!._id, previousValues: { title: job!.title }, req });
    changeBus.publish({ type: 'job.deleted', resource: 'job', resourceId: String(job!._id), organizationId: String(auth.organizationId) });
    return { deleted: true, archived: false };
  }
  if (job!.status !== 'ARCHIVED') await setJobStatus(auth, id, 'ARCHIVED', req);
  return { deleted: false, archived: true };
}

export async function listDepartments(orgId: Types.ObjectId): Promise<string[]> {
  const values = (await Job.distinct('department', { organizationId: orgId })) as (string | null)[];
  return values.filter((d): d is string => Boolean(d)).sort();
}
