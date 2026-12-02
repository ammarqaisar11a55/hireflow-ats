import type { Request } from 'express';
import type { Types } from 'mongoose';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { escapeRegex, pageMeta, skip, type Pagination } from '../utils/pagination.js';
import { audit } from './audit.service.js';
import { publicUser } from './auth.service.js';
import { revokeAllSessions } from './token.service.js';
import { changeBus } from './events.service.js';

export function publicOrg(org: { _id: Types.ObjectId; name: string; slug: string; timezone: string; settings?: unknown }) {
  return { id: String(org._id), name: org.name, slug: org.slug, timezone: org.timezone, settings: org.settings };
}

export async function getOrganization(orgId: Types.ObjectId) {
  const org = await Organization.findById(orgId).lean();
  if (!org) throw notFound('Organization');
  return publicOrg(org);
}

export async function updateOrganization(
  orgId: Types.ObjectId,
  input: { name?: string; timezone?: string; settings?: { blindScreening?: boolean; allowEvaluationVisibilityBeforeSubmit?: boolean } },
  req: Request,
) {
  const org = await Organization.findById(orgId);
  if (!org) throw notFound('Organization');
  const before = publicOrg(org.toObject());
  if (input.name) org.name = input.name;
  if (input.timezone) org.timezone = input.timezone;
  if (input.settings) {
    if (input.settings.blindScreening !== undefined) org.set('settings.blindScreening', input.settings.blindScreening);
    if (input.settings.allowEvaluationVisibilityBeforeSubmit !== undefined)
      org.set('settings.allowEvaluationVisibilityBeforeSubmit', input.settings.allowEvaluationVisibilityBeforeSubmit);
  }
  await org.save();
  const after = publicOrg(org.toObject());
  await audit({ action: 'organization.updated', resourceType: 'Organization', resourceId: org._id, previousValues: before, newValues: after, req });
  changeBus.publish({ type: 'organization.updated', resource: 'organization', organizationId: String(org._id) });
  return after;
}

export async function listUsers(
  orgId: Types.ObjectId,
  q: Pagination & { role?: string; q?: string; includeInactive?: string },
) {
  const filter: Record<string, unknown> = { organizationId: orgId, deletedAt: null };
  if (q.role) filter.role = q.role;
  if (q.includeInactive !== 'true') filter.isActive = true;
  if (q.q) {
    const re = new RegExp(escapeRegex(q.q), 'i');
    filter.$or = [{ name: re }, { email: re }];
  }
  const [items, total] = await Promise.all([
    User.find(filter).sort({ name: 1 }).skip(skip(q)).limit(q.pageSize).lean(),
    User.countDocuments(filter),
  ]);
  return { items: items.map((u) => publicUser(u as never)), meta: pageMeta(q, total) };
}

export async function getUser(orgId: Types.ObjectId | null, id: Types.ObjectId) {
  const user = await User.findById(id).lean();
  if (!user || (orgId && String(user.organizationId) !== String(orgId))) throw notFound('User');
  return publicUser(user as never);
}

export async function updateUser(
  actor: { userId: Types.ObjectId; role: string; organizationId: Types.ObjectId | null },
  id: Types.ObjectId,
  input: { name?: string; title?: string; role?: 'HR_ADMIN' | 'RECRUITER' | 'HIRING_MANAGER'; isActive?: boolean },
  req: Request,
) {
  const user = await User.findById(id);
  if (!user) throw notFound('User');
  const isSelf = String(user._id) === String(actor.userId);
  const isAdmin = actor.role === 'HR_ADMIN' && actor.organizationId && String(user.organizationId) === String(actor.organizationId);
  if (!isSelf && !isAdmin) throw notFound('User');
  if (!isAdmin && (input.role !== undefined || input.isActive !== undefined)) throw badRequest('Only HR admins can change roles or account status.');
  if (isSelf && (input.role !== undefined || input.isActive === false)) throw conflict('You cannot change your own role or deactivate your own account.');
  if (user.role === 'CANDIDATE' && input.role) throw badRequest('Candidate accounts cannot be given staff roles.');
  const before = publicUser(user);
  if (input.name !== undefined) user.name = input.name;
  if (input.title !== undefined) user.title = input.title;
  if (input.role !== undefined) user.role = input.role;
  if (input.isActive !== undefined) user.isActive = input.isActive;
  await user.save();
  if (input.isActive === false || input.role !== undefined) await revokeAllSessions(user._id);
  const after = publicUser(user);
  await audit({ action: 'user.updated', resourceType: 'User', resourceId: user._id, previousValues: before, newValues: after, req });
  changeBus.publish({ type: 'user.updated', resource: 'user', resourceId: String(user._id), organizationId: user.organizationId ? String(user.organizationId) : null, userIds: [String(user._id)] });
  return after;
}
