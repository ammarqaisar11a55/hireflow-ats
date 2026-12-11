import type { Request } from 'express';
import type { Types } from 'mongoose';
import { ActionToken } from '../models/ActionToken.js';
import { Application } from '../models/Application.js';
import { Job } from '../models/Job.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { AppError, conflict, notFound } from '../utils/errors.js';
import { escapeRegex, pageMeta, skip } from '../utils/pagination.js';
import { audit } from './audit.service.js';
import { assertNotInvitedElsewhere, inviteStaff, publicUser } from './auth.service.js';
import { changeBus } from './events.service.js';
import { revokeAllSessions } from './token.service.js';

/**
 * Platform administration: organizations and their HR admins. A platform admin never reads
 * recruitment data; every figure here is a count.
 */
type Actor = { userId: Types.ObjectId };

const ADMIN_FIELDS = 'name email role title isActive isVerified organizationId createdAt lastLoginAt';

function slugify(name: string): string {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return base || 'organization';
}

async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name);
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    if (!(await Organization.exists({ slug }))) return slug;
  }
  throw conflict('Could not find a free address for this organization. Try a different name.');
}

async function pendingInvitations(orgIds: Types.ObjectId[]) {
  return ActionToken.find({ purpose: 'INVITATION', role: 'HR_ADMIN', organizationId: { $in: orgIds }, usedAt: null })
    .sort({ createdAt: -1 })
    .populate('invitedBy', 'name')
    .lean();
}

function invitationView(t: Awaited<ReturnType<typeof pendingInvitations>>[number]) {
  const inviter = t.invitedBy as unknown as { name?: string } | null;
  return {
    id: String(t._id),
    email: t.email,
    name: t.name ?? null,
    invitedAt: t.createdAt,
    expiresAt: t.expiresAt,
    status: t.expiresAt > new Date() ? ('PENDING' as const) : ('EXPIRED' as const),
    invitedBy: inviter?.name ?? null,
  };
}

export async function listOrganizations(q: { q?: string; page: number; pageSize: number }) {
  const filter = q.q ? { name: new RegExp(escapeRegex(q.q), 'i') } : {};
  const [orgs, total] = await Promise.all([
    Organization.find(filter).sort({ name: 1 }).skip(skip(q)).limit(q.pageSize).lean(),
    Organization.countDocuments(filter),
  ]);
  const ids = orgs.map((o) => o._id);
  const [admins, staff, jobs, apps, invites] = await Promise.all([
    User.aggregate<{ _id: Types.ObjectId; active: number; inactive: number }>([
      { $match: { organizationId: { $in: ids }, role: 'HR_ADMIN', deletedAt: null } },
      { $group: { _id: '$organizationId', active: { $sum: { $cond: ['$isActive', 1, 0] } }, inactive: { $sum: { $cond: ['$isActive', 0, 1] } } } },
    ]),
    User.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { organizationId: { $in: ids }, role: { $in: ['RECRUITER', 'HIRING_MANAGER'] }, isActive: true, deletedAt: null } },
      { $group: { _id: '$organizationId', n: { $sum: 1 } } },
    ]),
    Job.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { organizationId: { $in: ids }, status: 'PUBLISHED' } }, { $group: { _id: '$organizationId', n: { $sum: 1 } } }]),
    Application.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { organizationId: { $in: ids } } }, { $group: { _id: '$organizationId', n: { $sum: 1 } } }]),
    pendingInvitations(ids),
  ]);
  const by = <T extends { _id: Types.ObjectId }>(rows: T[]) => new Map(rows.map((r) => [String(r._id), r]));
  const a = by(admins), s = by(staff), j = by(jobs), ap = by(apps);
  const now = new Date();
  return {
    data: orgs.map((o) => {
      const id = String(o._id);
      return {
        id,
        name: o.name,
        slug: o.slug,
        timezone: o.timezone,
        blindScreening: Boolean(o.settings?.blindScreening),
        createdAt: o.createdAt,
        hrAdmins: {
          active: a.get(id)?.active ?? 0,
          inactive: a.get(id)?.inactive ?? 0,
          pendingInvitations: invites.filter((t) => String(t.organizationId) === id && t.expiresAt > now).length,
        },
        otherStaff: s.get(id)?.n ?? 0,
        openVacancies: j.get(id)?.n ?? 0,
        applications: ap.get(id)?.n ?? 0,
      };
    }),
    meta: pageMeta(q, total),
  };
}

export async function getOrganization(id: Types.ObjectId) {
  const org = await Organization.findById(id).lean();
  if (!org) throw notFound('Organization');
  const [admins, invites, otherStaff, openVacancies, applications] = await Promise.all([
    User.find({ organizationId: id, role: 'HR_ADMIN', deletedAt: null }).select(ADMIN_FIELDS).sort({ isActive: -1, name: 1 }).lean(),
    pendingInvitations([id]),
    User.countDocuments({ organizationId: id, role: { $in: ['RECRUITER', 'HIRING_MANAGER'] }, isActive: true, deletedAt: null }),
    Job.countDocuments({ organizationId: id, status: 'PUBLISHED' }),
    Application.countDocuments({ organizationId: id }),
  ]);
  return {
    id: String(org._id),
    name: org.name,
    slug: org.slug,
    timezone: org.timezone,
    blindScreening: Boolean(org.settings?.blindScreening),
    createdAt: org.createdAt,
    hrAdmins: admins.map((u) => publicUser(u as never)),
    invitations: invites.map(invitationView),
    counts: { otherStaff, openVacancies, applications },
  };
}

export async function createOrganization(
  actor: Actor,
  input: { name: string; timezone: string; blindScreening: boolean; firstAdmin: { name: string; email: string; title?: string } },
  req: Request,
) {
  // Check the first admin before creating anything, so a taken email leaves no empty organization behind.
  if (await User.exists({ email: input.firstAdmin.email })) throw conflict('A user with this email already exists.', 'EMAIL_TAKEN');
  await assertNotInvitedElsewhere(input.firstAdmin.email);
  const org = await Organization.create({ name: input.name, slug: await uniqueSlug(input.name), timezone: input.timezone, settings: { blindScreening: input.blindScreening } });
  await audit({ organizationId: org._id, actorId: actor.userId, action: 'platform.organization_created', resourceType: 'Organization', resourceId: org._id, newValues: { name: org.name, timezone: org.timezone, blindScreening: input.blindScreening }, req });
  await inviteStaff({ ...input.firstAdmin, role: 'HR_ADMIN' }, { userId: actor.userId, organizationId: org._id }, req);
  return getOrganization(org._id);
}

export async function inviteHrAdmin(actor: Actor, orgId: Types.ObjectId, input: { name: string; email: string; title?: string }, req: Request) {
  if (!(await Organization.exists({ _id: orgId }))) throw notFound('Organization');
  await inviteStaff({ ...input, role: 'HR_ADMIN' }, { userId: actor.userId, organizationId: orgId }, req);
  return getOrganization(orgId);
}

async function findInvitation(id: Types.ObjectId) {
  const t = await ActionToken.findOne({ _id: id, purpose: 'INVITATION', role: 'HR_ADMIN', usedAt: null });
  if (!t || !t.organizationId || !t.email) throw notFound('Invitation');
  return t;
}

/** Sends a fresh link; inviteStaff withdraws the earlier one for the same email. */
export async function resendInvitation(actor: Actor, id: Types.ObjectId, req: Request) {
  const t = await findInvitation(id);
  await inviteStaff({ email: t.email!, name: t.name ?? t.email!, role: 'HR_ADMIN' }, { userId: actor.userId, organizationId: t.organizationId! }, req);
  return getOrganization(t.organizationId!);
}

export async function revokeInvitation(actor: Actor, id: Types.ObjectId, req: Request) {
  const t = await findInvitation(id);
  const now = new Date();
  t.usedAt = now;
  t.revokedAt = now;
  await t.save();
  await audit({ organizationId: t.organizationId, actorId: actor.userId, action: 'platform.invitation_revoked', resourceType: 'Invitation', resourceId: t._id, previousValues: { email: t.email, role: t.role }, req });
  return getOrganization(t.organizationId!);
}

/** Deactivates or reactivates an HR admin. An organization always keeps at least one active HR admin. */
export async function setHrAdminActive(actor: Actor, userId: Types.ObjectId, isActive: boolean, req: Request) {
  const user = await User.findOne({ _id: userId, role: 'HR_ADMIN', deletedAt: null });
  if (!user || !user.organizationId) throw notFound('HR admin');
  if (user.isActive === isActive) return getOrganization(user.organizationId);
  if (!isActive) {
    const others = await User.countDocuments({ organizationId: user.organizationId, role: 'HR_ADMIN', isActive: true, deletedAt: null, _id: { $ne: user._id } });
    if (others === 0) {
      throw new AppError(409, 'LAST_HR_ADMIN', 'This is the only active HR admin of the organization. Invite another HR admin and let them accept before deactivating this one.');
    }
  }
  const before = publicUser(user);
  user.isActive = isActive;
  await user.save();
  if (!isActive) await revokeAllSessions(user._id);
  await audit({ organizationId: user.organizationId, actorId: actor.userId, action: isActive ? 'platform.hr_admin_reactivated' : 'platform.hr_admin_deactivated', resourceType: 'User', resourceId: user._id, previousValues: before, newValues: publicUser(user), req });
  changeBus.publish({ type: 'user.updated', resource: 'user', resourceId: String(user._id), organizationId: String(user.organizationId), userIds: [String(user._id)] });
  return getOrganization(user.organizationId);
}
