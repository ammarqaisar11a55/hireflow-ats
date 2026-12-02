import type { Types } from 'mongoose';
import { Notification } from '../models/Notification.js';
import { notFound } from '../utils/errors.js';
import { pageMeta, skip } from '../utils/pagination.js';
import { changeBus } from './events.service.js';

export async function listNotifications(userId: Types.ObjectId, q: { page: number; pageSize: number; unreadOnly?: boolean }) {
  const filter: Record<string, unknown> = { userId };
  if (q.unreadOnly) filter.isRead = false;
  const [items, total, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip(q)).limit(q.pageSize).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId, isRead: false }),
  ]);
  return {
    items: items.map((n) => ({
      id: String(n._id),
      title: n.title,
      message: n.message,
      type: n.type,
      link: n.link ?? null,
      resourceType: n.resourceType ?? null,
      resourceId: n.resourceId ? String(n.resourceId) : null,
      isRead: n.isRead,
      createdAt: n.createdAt,
    })),
    meta: { ...pageMeta(q, total), unread },
  };
}

export async function markRead(userId: Types.ObjectId, id: Types.ObjectId) {
  const n = await Notification.findOneAndUpdate({ _id: id, userId }, { isRead: true, readAt: new Date() }, { new: true });
  if (!n) throw notFound('Notification');
  changeBus.publish({ type: 'notification.read', resource: 'notification', userIds: [String(userId)] });
  return { id: String(n._id), isRead: true };
}

export async function markAllRead(userId: Types.ObjectId) {
  const r = await Notification.updateMany({ userId, isRead: false }, { isRead: true, readAt: new Date() });
  changeBus.publish({ type: 'notification.read', resource: 'notification', userIds: [String(userId)] });
  return { updated: r.modifiedCount };
}
