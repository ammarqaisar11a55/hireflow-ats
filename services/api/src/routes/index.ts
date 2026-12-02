import { Router } from 'express';
import { authRoutes } from './auth.routes.js';
import * as r from './resource.routes.js';
import { systemRoutes } from './system.routes.js';

export const apiRouter = Router();
apiRouter.use(systemRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/users', r.users);
apiRouter.use('/organization', r.organization);
apiRouter.use('/jobs', r.jobRoutes);
apiRouter.use('/applications', r.applicationRoutes);
apiRouter.use('/candidates', r.candidateRoutes);
apiRouter.use('/resumes', r.resumeRoutes);
apiRouter.use('/interviews', r.interviewRoutes);
apiRouter.use('/evaluations', r.evaluationRoutes);
apiRouter.use('/analytics', r.analyticsRoutes);
apiRouter.use('/notifications', r.notificationRoutes);
apiRouter.use('/audit', r.auditRoutes);
