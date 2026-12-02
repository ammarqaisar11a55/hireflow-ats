import type { Request, Response } from 'express';
import { requireAuth, requireStaff } from '../middleware/auth.js';
import * as evaluations from '../services/evaluation.service.js';
import * as interviews from '../services/interview.service.js';
import { sendData, sendPage } from '../utils/http.js';
import { toObjectId } from '../utils/objectId.js';

export async function list(req: Request, res: Response) {
  const r = await interviews.listInterviews(requireAuth(req), req.query as never);
  sendPage(res, r.items, r.meta);
}
export async function get(req: Request, res: Response) {
  sendData(res, await interviews.getInterview(requireAuth(req), toObjectId(req.params.id, 'Interview')));
}
export async function create(req: Request, res: Response) {
  sendData(res, await interviews.createInterview(requireStaff(req), req.body, req), 201);
}
export async function update(req: Request, res: Response) {
  sendData(res, await interviews.updateInterview(requireStaff(req), toObjectId(req.params.id, 'Interview'), req.body, req));
}
export async function remove(req: Request, res: Response) {
  sendData(res, await interviews.deleteInterview(requireStaff(req), toObjectId(req.params.id, 'Interview'), req.body?.reason, req));
}

export async function listEvaluations(req: Request, res: Response) {
  sendData(res, await evaluations.listEvaluations(requireStaff(req), req.query as never));
}
export async function getEvaluation(req: Request, res: Response) {
  sendData(res, await evaluations.getEvaluation(requireStaff(req), toObjectId(req.params.id, 'Evaluation')));
}
export async function createEvaluation(req: Request, res: Response) {
  sendData(res, await evaluations.createEvaluation(requireStaff(req), req.body, req), 201);
}
export async function updateEvaluation(req: Request, res: Response) {
  sendData(res, await evaluations.updateEvaluation(requireStaff(req), toObjectId(req.params.id, 'Evaluation'), req.body, req));
}
