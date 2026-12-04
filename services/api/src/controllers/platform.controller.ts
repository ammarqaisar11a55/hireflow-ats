import type { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as platform from '../services/platform.service.js';
import { sendData, sendPage } from '../utils/http.js';
import { toObjectId } from '../utils/objectId.js';

export async function listOrganizations(req: Request, res: Response) {
  const r = await platform.listOrganizations(req.query as never);
  sendPage(res, r.data, r.meta);
}
export async function getOrganization(req: Request, res: Response) {
  sendData(res, await platform.getOrganization(toObjectId(req.params.id, 'Organization')));
}
export async function createOrganization(req: Request, res: Response) {
  sendData(res, await platform.createOrganization(requireAuth(req), req.body, req), 201);
}
export async function inviteHrAdmin(req: Request, res: Response) {
  sendData(res, await platform.inviteHrAdmin(requireAuth(req), toObjectId(req.params.id, 'Organization'), req.body, req), 201);
}
export async function resendInvitation(req: Request, res: Response) {
  sendData(res, await platform.resendInvitation(requireAuth(req), toObjectId(req.params.id, 'Invitation'), req));
}
export async function revokeInvitation(req: Request, res: Response) {
  sendData(res, await platform.revokeInvitation(requireAuth(req), toObjectId(req.params.id, 'Invitation'), req));
}
export async function setHrAdminActive(req: Request, res: Response) {
  sendData(res, await platform.setHrAdminActive(requireAuth(req), toObjectId(req.params.id, 'User'), req.body.isActive, req));
}
