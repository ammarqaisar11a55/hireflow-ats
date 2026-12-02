import type { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as apps from '../services/application.service.js';
import { sendData, sendPage } from '../utils/http.js';
import { toObjectId } from '../utils/objectId.js';

export async function list(req: Request, res: Response) {
  const r = await apps.listApplications(requireAuth(req), req.query as never);
  sendPage(res, r.items as unknown[], r.meta);
}
export async function get(req: Request, res: Response) {
  sendData(res, await apps.getApplication(requireAuth(req), toObjectId(req.params.id, 'Application')));
}
export async function create(req: Request, res: Response) {
  sendData(res, await apps.createApplication(requireAuth(req), req.body, req), 201);
}
export async function changeStatus(req: Request, res: Response) {
  sendData(res, await apps.changeStatus(requireAuth(req), toObjectId(req.params.id, 'Application'), req.body, req));
}
export async function withdraw(req: Request, res: Response) {
  sendData(res, await apps.withdraw(requireAuth(req), toObjectId(req.params.id, 'Application'), req.body.reason, req));
}
export async function reveal(req: Request, res: Response) {
  sendData(res, await apps.revealIdentity(requireAuth(req), toObjectId(req.params.id, 'Application'), req.body.reason, req));
}
export async function recompute(req: Request, res: Response) {
  sendData(res, await apps.recomputeScreening(requireAuth(req), toObjectId(req.params.id, 'Application'), req));
}
