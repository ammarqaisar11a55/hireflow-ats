import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { requireAuth, requireStaff } from '../middleware/auth.js';
import { AuditLog } from '../models/AuditLog.js';
import { User } from '../models/User.js';
import * as analytics from '../services/analytics.service.js';
import { publicUser, inviteStaff } from '../services/auth.service.js';
import { getCandidateRedirect } from './helpers.js';
import * as notifications from '../services/notificationQuery.service.js';
import * as orgs from '../services/organization.service.js';
import { notFound } from '../utils/errors.js';
import { sendData, sendPage } from '../utils/http.js';
import { toObjectId } from '../utils/objectId.js';
import { escapeRegex, pageMeta, skip } from '../utils/pagination.js';

// Users
export async function listUsers(req: Request, res: Response) {
  const staff = requireStaff(req);
  const r = await orgs.listUsers(staff.organizationId, req.query as never);
  sendPage(res, r.items, r.meta);
}
export async function me(req: Request, res: Response) {
  const auth = requireAuth(req);
  const user = await User.findById(auth.userId).lean();
  if (!user) throw notFound('User');
  const organization = auth.organizationId ? await orgs.getOrganization(auth.organizationId) : null;
  sendData(res, { ...publicUser(user as never), organization, home: getCandidateRedirect(auth.role) });
}
export async function getUser(req: Request, res: Response) {
  const auth = requireAuth(req);
  const id = toObjectId(req.params.id, 'User');
  if (auth.role === 'CANDIDATE' && String(id) !== String(auth.userId)) throw notFound('User');
  sendData(res, await orgs.getUser(auth.role === 'CANDIDATE' ? null : auth.organizationId, id));
}
export async function updateUser(req: Request, res: Response) {
  sendData(res, await orgs.updateUser(requireAuth(req), toObjectId(req.params.id, 'User'), req.body, req));
}
export async function invite(req: Request, res: Response) {
  const staff = requireStaff(req);
  sendData(res, await inviteStaff(req.body, staff, req), 201);
}

// Organization
export async function getOrg(req: Request, res: Response) {
  sendData(res, await orgs.getOrganization(requireStaff(req).organizationId));
}
export async function updateOrg(req: Request, res: Response) {
  sendData(res, await orgs.updateOrganization(requireStaff(req).organizationId, req.body, req));
}

// Analytics
const jobIdOf = (req: Request) => (typeof req.query.jobId === 'string' && /^[a-f\d]{24}$/i.test(req.query.jobId) ? req.query.jobId : undefined);
export const overview = async (req: Request, res: Response) => sendData(res, await analytics.overview(requireStaff(req), { jobId: jobIdOf(req) }));
export const pipeline = async (req: Request, res: Response) => sendData(res, await analytics.pipeline(requireStaff(req), { jobId: jobIdOf(req) }));
export const jobs = async (req: Request, res: Response) => sendData(res, await analytics.jobs(requireStaff(req)));
export const hiring = async (req: Request, res: Response) => sendData(res, await analytics.hiring(requireStaff(req), { jobId: jobIdOf(req) }));
export const activity = async (req: Request, res: Response) => sendData(res, await analytics.recentActivity(requireStaff(req)));

// Notifications
export async function listNotifications(req: Request, res: Response) {
  const auth = requireAuth(req);
  const q = req.query as unknown as { page: number; pageSize: number; unreadOnly?: string };
  const r = await notifications.listNotifications(auth.userId, { ...q, unreadOnly: q.unreadOnly === 'true' });
  sendPage(res, r.items, r.meta);
}
export async function markRead(req: Request, res: Response) {
  sendData(res, await notifications.markRead(requireAuth(req).userId, toObjectId(req.params.id, 'Notification')));
}
export async function markAllRead(req: Request, res: Response) {
  sendData(res, await notifications.markAllRead(requireAuth(req).userId));
}

// Audit
export async function listAudit(req: Request, res: Response) {
  const staff = requireStaff(req);
  const q = req.query as unknown as { page: number; pageSize: number; action?: string; resourceType?: string; resourceId?: string; actorId?: string; q?: string };
  const filter: Record<string, unknown> = { organizationId: staff.organizationId };
  if (q.action) filter.action = new RegExp(`^${escapeRegex(q.action)}`);
  if (q.resourceType) filter.resourceType = q.resourceType;
  if (q.resourceId && Types.ObjectId.isValid(q.resourceId)) filter.resourceId = new Types.ObjectId(q.resourceId);
  if (q.actorId && Types.ObjectId.isValid(q.actorId)) filter.actorId = new Types.ObjectId(q.actorId);
  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ timestamp: -1 }).skip(skip(q)).limit(q.pageSize).lean(),
    AuditLog.countDocuments(filter),
  ]);
  const actors = await User.find({ _id: { $in: items.map((i) => i.actorId).filter(Boolean) } }).select('name email role').lean();
  const map = new Map(actors.map((a) => [String(a._id), a]));
  sendPage(
    res,
    items.map((i) => {
      const a = i.actorId ? map.get(String(i.actorId)) : null;
      return {
        id: String(i._id),
        action: i.action,
        resourceType: i.resourceType,
        resourceId: i.resourceId ? String(i.resourceId) : null,
        actor: a ? { id: String(a._id), name: a.role === 'CANDIDATE' ? 'Candidate' : a.name, role: a.role } : null,
        actorRole: i.actorRole ?? null,
        previousValues: i.previousValues,
        newValues: i.newValues,
        metadata: i.metadata,
        ip: i.ip ?? null,
        timestamp: i.timestamp,
      };
    }),
    pageMeta(q, total),
  );
}
