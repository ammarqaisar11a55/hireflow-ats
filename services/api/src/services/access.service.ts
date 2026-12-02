import type { Types } from 'mongoose';
import { Interview } from '../models/Interview.js';
import { Job } from '../models/Job.js';
import type { AuthContext } from '../types/express.js';
import { forbidden, notFound } from '../utils/errors.js';
import { idEquals } from '../utils/objectId.js';

type Staff = AuthContext & { organizationId: Types.ObjectId };

/**
 * Organization scoping and role scoping in one place.
 * HR admins and recruiters see everything in their organization.
 * Hiring managers see jobs they are assigned to, plus jobs where they are an interviewer.
 */
export async function accessibleJobIds(auth: Staff): Promise<Types.ObjectId[] | null> {
  if (auth.role === 'HR_ADMIN' || auth.role === 'RECRUITER') return null; // all jobs in the organization
  const [assigned, interviewing] = await Promise.all([
    Job.find({ organizationId: auth.organizationId, assignedHiringManagers: auth.userId }).distinct('_id'),
    Interview.find({ organizationId: auth.organizationId, interviewers: auth.userId }).distinct('jobId'),
  ]);
  const map = new Map<string, Types.ObjectId>();
  for (const id of [...assigned, ...interviewing] as Types.ObjectId[]) map.set(String(id), id);
  return [...map.values()];
}

export async function jobScopeFilter(auth: Staff): Promise<Record<string, unknown>> {
  const ids = await accessibleJobIds(auth);
  return ids ? { organizationId: auth.organizationId, _id: { $in: ids } } : { organizationId: auth.organizationId };
}

export async function applicationScopeFilter(auth: Staff): Promise<Record<string, unknown>> {
  const ids = await accessibleJobIds(auth);
  return ids ? { organizationId: auth.organizationId, jobId: { $in: ids } } : { organizationId: auth.organizationId };
}

export function assertSameOrg(auth: Staff, resource: { organizationId?: unknown } | null, name: string): void {
  // Records from another organization are reported as missing, not forbidden, to avoid disclosure.
  if (!resource || !idEquals(resource.organizationId, auth.organizationId)) throw notFound(name);
}

export async function assertJobAccess(auth: Staff, job: { _id: Types.ObjectId; organizationId: unknown; assignedHiringManagers?: unknown[] } | null): Promise<void> {
  assertSameOrg(auth, job, 'Job');
  if (auth.role === 'HIRING_MANAGER') {
    const ids = await accessibleJobIds(auth);
    if (!ids?.some((id) => idEquals(id, job!._id))) throw notFound('Job');
  }
}

export function isAssignedManager(auth: AuthContext, job: { assignedHiringManagers?: unknown[] }): boolean {
  return (job.assignedHiringManagers ?? []).some((id) => idEquals(id, auth.userId));
}

export function assertCanManageJob(auth: Staff): void {
  if (auth.role !== 'HR_ADMIN' && auth.role !== 'RECRUITER') throw forbidden('Only HR admins and recruiters can manage vacancies.');
}
