import { z } from 'zod';
import { paginationSchema } from '../utils/pagination.js';
import { email, name } from './common.js';
import { timezone } from './user.validators.js';

export const hrAdminInviteSchema = z.object({ name, email, title: z.string().trim().max(120).optional() });

export const listOrganizationsSchema = paginationSchema.extend({ q: z.string().trim().max(120).optional() });

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, 'Enter at least 2 characters').max(160),
  timezone,
  blindScreening: z.boolean().default(true),
  firstAdmin: hrAdminInviteSchema,
});

export const setActiveSchema = z.object({ isActive: z.boolean() });
