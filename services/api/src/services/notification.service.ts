import type { Types } from 'mongoose';
import { env } from '../config/env.js';
import type { NotificationType } from '../domain/constants.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { changeBus } from './events.service.js';
import { mailTemplates, sendMail } from './mail.service.js';

export interface NotifyInput {
  userIds: (Types.ObjectId | string)[];
  title: string;
  message: string;
  type: NotificationType;
  link?: string;
  resourceType?: string;
  resourceId?: Types.ObjectId;
  email?: boolean;
}

/** Creates in-app notifications, pushes a change event and optionally emails recipients. */
export async function notify(input: NotifyInput): Promise<void> {
  const unique = [...new Set(input.userIds.map(String))];
  if (unique.length === 0) return;
  await Notification.insertMany(
    unique.map((userId) => ({
      userId,
      title: input.title,
      message: input.message,
      type: input.type,
      link: input.link,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
    })),
  );
  changeBus.publish({ type: 'notification.created', resource: 'notification', userIds: unique });
  if (input.email) {
    const users = await User.find({ _id: { $in: unique }, isActive: true }).select('email').lean();
    const link = input.link ? `${env.WEB_APP_URL}${input.link}` : undefined;
    await Promise.all(users.map((u) => sendMail({ to: u.email, ...mailTemplates.notification(input.title, input.message, link) })));
  }
}
