import { Router } from 'express';
import { z } from 'zod';
import * as apps from '../controllers/application.controller.js';
import * as cands from '../controllers/candidate.controller.js';
import * as interviews from '../controllers/interview.controller.js';
import * as jobs from '../controllers/job.controller.js';
import * as misc from '../controllers/misc.controller.js';
import * as resumes from '../controllers/resume.controller.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { resumeUpload } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler as h } from '../utils/http.js';
import { paginationSchema } from '../utils/pagination.js';
import * as av from '../validators/application.validators.js';
import * as cv from '../validators/candidate.validators.js';
import * as iv from '../validators/interview.validators.js';
import * as jv from '../validators/job.validators.js';
import * as uv from '../validators/user.validators.js';

const STAFF = ['HR_ADMIN', 'RECRUITER', 'HIRING_MANAGER'] as const;

export const users = Router().use(authenticate);
users.get('/', requireRoles(...STAFF), validate(uv.listUsersSchema, 'query'), h(misc.listUsers));
users.get('/me', h(misc.me));
users.post('/invitations', requireRoles('HR_ADMIN'), validate(uv.inviteSchema), h(misc.invite));
users.get('/:id', h(misc.getUser));
users.patch('/:id', validate(uv.updateUserSchema), h(misc.updateUser));

export const organization = Router().use(authenticate, requireRoles(...STAFF));
organization.get('/', h(misc.getOrg));
organization.patch('/', requireRoles('HR_ADMIN'), validate(uv.orgSettingsSchema), h(misc.updateOrg));

export const jobRoutes = Router().use(authenticate);
jobRoutes.get('/', validate(jv.listJobsSchema, 'query'), h(jobs.list));
jobRoutes.get('/departments', requireRoles(...STAFF), h(jobs.departments));
jobRoutes.get('/:id', h(jobs.get));
jobRoutes.post('/', requireRoles('HR_ADMIN', 'RECRUITER'), validate(jv.createJobSchema), h(jobs.create));
jobRoutes.patch('/:id', requireRoles('HR_ADMIN', 'RECRUITER'), validate(jv.updateJobSchema), h(jobs.update));
jobRoutes.delete('/:id', requireRoles('HR_ADMIN', 'RECRUITER'), h(jobs.remove));
jobRoutes.post('/:id/publish', requireRoles('HR_ADMIN', 'RECRUITER'), h(jobs.publish));
jobRoutes.post('/:id/unpublish', requireRoles('HR_ADMIN', 'RECRUITER'), h(jobs.unpublish));
jobRoutes.post('/:id/archive', requireRoles('HR_ADMIN', 'RECRUITER'), h(jobs.archive));

export const applicationRoutes = Router().use(authenticate);
applicationRoutes.get('/', validate(av.listApplicationsSchema, 'query'), h(apps.list));
applicationRoutes.get('/:id', h(apps.get));
applicationRoutes.post('/', requireRoles('CANDIDATE'), validate(av.createApplicationSchema), h(apps.create));
applicationRoutes.patch('/:id/status', requireRoles(...STAFF), validate(av.changeStatusSchema), h(apps.changeStatus));
applicationRoutes.post('/:id/withdraw', requireRoles('CANDIDATE'), validate(av.withdrawSchema), h(apps.withdraw));
applicationRoutes.post('/:id/reveal-identity', requireRoles('HR_ADMIN', 'RECRUITER'), validate(av.revealSchema), h(apps.reveal));
applicationRoutes.post('/:id/screening/recompute', requireRoles('HR_ADMIN', 'RECRUITER'), h(apps.recompute));

export const candidateRoutes = Router().use(authenticate);
candidateRoutes.get('/', requireRoles(...STAFF), validate(cv.listCandidatesSchema, 'query'), h(cands.list));
candidateRoutes.get('/me', requireRoles('CANDIDATE'), h(cands.me));
candidateRoutes.patch('/me', requireRoles('CANDIDATE'), validate(cv.updateProfileSchema), h(cands.updateMe));
candidateRoutes.delete('/me', requireRoles('CANDIDATE'), h(cands.deleteMe));
candidateRoutes.get('/:id', h(cands.get));
candidateRoutes.get('/:id/resume', h(cands.resume));
candidateRoutes.patch('/:id', validate(cv.updateProfileSchema), h(cands.update));

export const resumeRoutes = Router().use(authenticate);
resumeRoutes.post('/upload', requireRoles('CANDIDATE'), resumeUpload, h(resumes.upload));
resumeRoutes.get('/mine', requireRoles('CANDIDATE'), h(resumes.mine));
resumeRoutes.get('/:id', h(resumes.get));
resumeRoutes.get('/:id/download', h(resumes.download));
resumeRoutes.delete('/:id', requireRoles('CANDIDATE'), h(resumes.remove));

export const interviewRoutes = Router().use(authenticate);
interviewRoutes.get('/', validate(iv.listInterviewsSchema, 'query'), h(interviews.list));
interviewRoutes.get('/:id', h(interviews.get));
interviewRoutes.post('/', requireRoles(...STAFF), validate(iv.createInterviewSchema), h(interviews.create));
interviewRoutes.patch('/:id', requireRoles(...STAFF), validate(iv.updateInterviewSchema), h(interviews.update));
interviewRoutes.delete('/:id', requireRoles(...STAFF), h(interviews.remove));

export const evaluationRoutes = Router().use(authenticate, requireRoles(...STAFF));
evaluationRoutes.get('/', validate(iv.listEvaluationsSchema, 'query'), h(interviews.listEvaluations));
evaluationRoutes.post('/', validate(iv.createEvaluationSchema), h(interviews.createEvaluation));
evaluationRoutes.get('/:id', h(interviews.getEvaluation));
evaluationRoutes.patch('/:id', validate(iv.updateEvaluationSchema), h(interviews.updateEvaluation));

export const analyticsRoutes = Router().use(authenticate, requireRoles(...STAFF));
analyticsRoutes.get('/overview', h(misc.overview));
analyticsRoutes.get('/recruitment-pipeline', h(misc.pipeline));
analyticsRoutes.get('/jobs', h(misc.jobs));
analyticsRoutes.get('/hiring', h(misc.hiring));
analyticsRoutes.get('/activity', h(misc.activity));

export const notificationRoutes = Router().use(authenticate);
notificationRoutes.get('/', validate(paginationSchema.extend({ unreadOnly: z.enum(['true', 'false']).optional() }), 'query'), h(misc.listNotifications));
notificationRoutes.post('/read-all', h(misc.markAllRead));
notificationRoutes.patch('/:id/read', h(misc.markRead));

export const auditRoutes = Router().use(authenticate, requireRoles('HR_ADMIN'));
auditRoutes.get(
  '/',
  validate(
    paginationSchema.extend({
      action: z.string().max(80).optional(),
      resourceType: z.string().max(40).optional(),
      resourceId: z.string().max(24).optional(),
      actorId: z.string().max(24).optional(),
      pageSize: z.coerce.number().int().min(1).max(200).default(50),
    }),
    'query',
  ),
  h(misc.listAudit),
);
