import { z } from 'zod';
import { APPLICATION_STATUSES, EDUCATION_LEVELS } from '../domain/constants.js';
import { objectIdSchema } from '../utils/objectId.js';
import { paginationSchema } from '../utils/pagination.js';
import { skillList } from './common.js';

const year = z.coerce.number().int().min(1950).max(2100);

export const educationSchema = z.object({
  institution: z.string().trim().min(1, 'Enter the institution').max(200),
  degree: z.string().trim().max(200).optional(),
  fieldOfStudy: z.string().trim().max(200).optional(),
  level: z.enum(EDUCATION_LEVELS).default('BACHELOR'),
  startYear: year.optional().nullable(),
  endYear: year.optional().nullable(),
});

export const experienceSchema = z
  .object({
    company: z.string().trim().min(1, 'Enter the organization').max(200),
    title: z.string().trim().min(1, 'Enter the job title').max(200),
    location: z.string().trim().max(200).optional(),
    startDate: z.coerce.date().optional().nullable(),
    endDate: z.coerce.date().optional().nullable(),
    current: z.boolean().default(false),
    description: z.string().trim().max(4000).optional(),
  })
  .refine((e) => !e.startDate || !e.endDate || e.endDate >= e.startDate, { message: 'End date must be after the start date', path: ['endDate'] });

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  headline: z.string().trim().max(200).optional(),
  summary: z.string().trim().max(4000).optional(),
  education: z.array(educationSchema).max(20).optional(),
  experience: z.array(experienceSchema).max(40).optional(),
  skills: skillList.optional(),
  contactInformation: z
    .object({
      phone: z.string().trim().max(40).optional(),
      location: z.string().trim().max(200).optional(),
      linkedinUrl: z.string().trim().url('Enter a full URL').max(300).optional().or(z.literal('')),
      portfolioUrl: z.string().trim().url('Enter a full URL').max(300).optional().or(z.literal('')),
    })
    .optional(),
  resumeId: objectIdSchema.nullable().optional(),
});

export const listCandidatesSchema = paginationSchema.extend({
  q: z.string().trim().max(120).optional(),
  skill: z.string().trim().max(60).optional(),
  jobId: objectIdSchema.optional(),
  status: z.enum(APPLICATION_STATUSES).optional(),
});
