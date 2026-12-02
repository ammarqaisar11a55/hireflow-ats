import { z } from 'zod';
import { EDUCATION_LEVELS, EMPLOYMENT_TYPES, JOB_STATUSES, WORKPLACE_TYPES } from '../domain/constants.js';
import { objectIdSchema } from '../utils/objectId.js';
import { paginationSchema } from '../utils/pagination.js';
import { skillList } from './common.js';

const jobBase = z.object({
  title: z.string().trim().min(3, 'Enter a job title of at least 3 characters').max(160),
  department: z.string().trim().max(120).optional(),
  description: z.string().trim().min(20, 'Describe the role in at least 20 characters').max(20000),
  requirements: z.array(z.string().trim().min(1).max(500)).max(40).default([]),
  requiredSkills: skillList.default([]),
  niceToHaveSkills: skillList.default([]),
  experienceRequirements: z
    .object({ minYears: z.coerce.number().min(0).max(50).default(0), description: z.string().trim().max(1000).optional() })
    .default({ minYears: 0 }),
  educationRequirements: z
    .object({
      minLevel: z.enum(EDUCATION_LEVELS).default('NONE'),
      fieldsOfStudy: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
      description: z.string().trim().max(1000).optional(),
    })
    .default({ minLevel: 'NONE', fieldsOfStudy: [] }),
  location: z.string().trim().min(2, 'Enter a location').max(200),
  workplaceType: z.enum(WORKPLACE_TYPES).default('ONSITE'),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  salaryRange: z
    .object({ min: z.coerce.number().min(0).optional(), max: z.coerce.number().min(0).optional(), currency: z.string().length(3).toUpperCase().optional() })
    .optional(),
  openings: z.coerce.number().int().min(1).max(500).default(1),
  deadline: z.coerce.date().nullable().optional(),
  allowReapplication: z.boolean().default(false),
  assignedHiringManagers: z.array(objectIdSchema).max(20).default([]),
});

export const createJobSchema = jobBase;
export const updateJobSchema = jobBase.partial();

export const listJobsSchema = paginationSchema.extend({
  q: z.string().trim().max(120).optional(),
  status: z.enum(JOB_STATUSES).optional(),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
  workplaceType: z.enum(WORKPLACE_TYPES).optional(),
  location: z.string().trim().max(120).optional(),
  department: z.string().trim().max(120).optional(),
  assignedToMe: z.enum(['true', 'false']).optional(),
  sort: z.enum(['newest', 'deadline', 'title']).default('newest'),
});
