import { z } from 'zod';
import { ROLES } from '../domain/constants.js';
import { paginationSchema } from '../utils/pagination.js';
import { email, name } from './common.js';

const staffRole = z.enum(['HR_ADMIN', 'RECRUITER', 'HIRING_MANAGER']);

export const listUsersSchema = paginationSchema.extend({
  role: z.enum(ROLES).optional(),
  q: z.string().trim().max(120).optional(),
  includeInactive: z.enum(['true', 'false']).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

export const updateUserSchema = z.object({
  name: name.optional(),
  title: z.string().trim().max(120).optional(),
  role: staffRole.optional(),
  isActive: z.boolean().optional(),
});

export const inviteSchema = z.object({ email, name, role: staffRole, title: z.string().trim().max(120).optional() });

export const timezone = z
  .string()
  .trim()
  .refine((tz) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, 'Choose a valid IANA timezone');

export const orgSettingsSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  timezone: timezone.optional(),
  settings: z.object({ blindScreening: z.boolean().optional(), allowEvaluationVisibilityBeforeSubmit: z.boolean().optional() }).optional(),
});
