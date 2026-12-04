import { Router } from 'express';
import * as pc from '../controllers/platform.controller.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler as h } from '../utils/http.js';
import * as pv from '../validators/platform.validators.js';

/** Organizations and their HR admins. Platform admins only; HR admins manage the rest of their own team. */
export const platformRoutes = Router().use(authenticate, requireRoles('PLATFORM_ADMIN'));
platformRoutes.get('/organizations', validate(pv.listOrganizationsSchema, 'query'), h(pc.listOrganizations));
platformRoutes.post('/organizations', validate(pv.createOrganizationSchema), h(pc.createOrganization));
platformRoutes.get('/organizations/:id', h(pc.getOrganization));
platformRoutes.post('/organizations/:id/hr-admins', validate(pv.hrAdminInviteSchema), h(pc.inviteHrAdmin));
platformRoutes.post('/invitations/:id/resend', h(pc.resendInvitation));
platformRoutes.delete('/invitations/:id', h(pc.revokeInvitation));
platformRoutes.patch('/hr-admins/:id', validate(pv.setActiveSchema), h(pc.setHrAdminActive));
