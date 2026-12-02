import { z } from 'zod';
import { INTERVIEW_STATUSES, INTERVIEW_TYPES, RECOMMENDATIONS } from '../domain/constants.js';
import { objectIdSchema } from '../utils/objectId.js';
import { paginationSchema } from '../utils/pagination.js';

const criterion = z.object({
  key: z.string().trim().min(1).max(60).regex(/^[a-z0-9_]+$/, 'Use lowercase letters, digits and underscores'),
  label: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
});

export const createInterviewSchema = z.object({
  applicationId: objectIdSchema,
  title: z.string().trim().max(160).optional(),
  interviewers: z.array(objectIdSchema).min(1, 'Assign at least one interviewer').max(10),
  scheduledAt: z.coerce.date(),
  duration: z.coerce.number().int().min(10).max(480),
  interviewType: z.enum(INTERVIEW_TYPES),
  location: z.string().trim().max(300).optional(),
  meetingUrl: z.string().trim().url().max(500).optional().or(z.literal('')),
  notes: z.string().trim().max(4000).optional(),
  questions: z.array(z.string().trim().min(1).max(500)).max(30).default([]),
  criteria: z.array(criterion).max(12).optional(),
});

export const updateInterviewSchema = z.object({
  title: z.string().trim().max(160).optional(),
  interviewers: z.array(objectIdSchema).min(1).max(10).optional(),
  scheduledAt: z.coerce.date().optional(),
  duration: z.coerce.number().int().min(10).max(480).optional(),
  interviewType: z.enum(INTERVIEW_TYPES).optional(),
  location: z.string().trim().max(300).optional(),
  meetingUrl: z.string().trim().url().max(500).optional().or(z.literal('')),
  notes: z.string().trim().max(4000).optional(),
  questions: z.array(z.string().trim().min(1).max(500)).max(30).optional(),
  status: z.enum(INTERVIEW_STATUSES).optional(),
  reason: z.string().trim().max(1000).optional(),
});

export const listInterviewsSchema = paginationSchema.extend({
  applicationId: objectIdSchema.optional(),
  jobId: objectIdSchema.optional(),
  status: z.enum(INTERVIEW_STATUSES).optional(),
  mine: z.enum(['true', 'false']).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

const score = z.object({
  criterionKey: z.string().trim().min(1).max(60),
  score: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
});

export const createEvaluationSchema = z.object({
  interviewId: objectIdSchema,
  scores: z.array(score).max(12).default([]),
  comments: z.string().trim().max(6000).optional(),
  recommendation: z.enum(RECOMMENDATIONS).nullable().optional(),
  submit: z.boolean().default(false),
});

export const updateEvaluationSchema = z.object({
  scores: z.array(score).max(12).optional(),
  comments: z.string().trim().max(6000).optional(),
  recommendation: z.enum(RECOMMENDATIONS).nullable().optional(),
  submit: z.boolean().default(false),
});

export const listEvaluationsSchema = z.object({
  interviewId: objectIdSchema.optional(),
  applicationId: objectIdSchema.optional(),
});
