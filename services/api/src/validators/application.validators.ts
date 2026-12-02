import { z } from 'zod';
import { APPLICATION_STATUSES } from '../domain/constants.js';
import { objectIdSchema } from '../utils/objectId.js';
import { paginationSchema } from '../utils/pagination.js';

export const createApplicationSchema = z.object({
  jobId: objectIdSchema,
  resumeId: objectIdSchema.optional().nullable(),
  coverLetter: z.string().trim().max(8000).optional(),
  answers: z.array(z.object({ question: z.string().trim().max(500), answer: z.string().trim().max(4000) })).max(20).default([]),
});

export const changeStatusSchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
  reason: z.string().trim().max(2000).optional(),
  /** The version the client last saw; stale updates are rejected with 409. */
  expectedVersion: z.coerce.number().int().min(0).optional(),
});

export const withdrawSchema = z.object({ reason: z.string().trim().max(2000).optional() });
export const revealSchema = z.object({ reason: z.string().trim().min(5, 'Give a short reason for revealing identity').max(1000) });

export const listApplicationsSchema = paginationSchema.extend({
  jobId: objectIdSchema.optional(),
  candidateId: objectIdSchema.optional(),
  status: z.union([z.enum(APPLICATION_STATUSES), z.string().regex(/^[A-Z_,]+$/)]).optional(),
  q: z.string().trim().max(120).optional(),
  sort: z.enum(['newest', 'oldest', 'match', 'updated']).default('newest'),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
});
