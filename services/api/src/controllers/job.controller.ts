import type { Request, Response } from 'express';
import { requireAuth, requireStaff } from '../middleware/auth.js';
import * as jobs from '../services/job.service.js';
import { sendData, sendPage } from '../utils/http.js';
import { toObjectId } from '../utils/objectId.js';

export async function list(req: Request, res: Response) {
  const auth = requireAuth(req);
  const q = req.query as unknown as jobs.ListJobsQuery;
  const result = auth.role === 'CANDIDATE' ? await jobs.listJobsForCandidate(auth.userId, q) : await jobs.listJobsForStaff(requireStaff(req), q);
  sendPage(res, result.items, result.meta);
}

export async function get(req: Request, res: Response) {
  sendData(res, await jobs.getJob(requireAuth(req), toObjectId(req.params.id, 'Job')));
}

export async function create(req: Request, res: Response) {
  sendData(res, await jobs.createJob(requireStaff(req), req.body, req), 201);
}

export async function update(req: Request, res: Response) {
  sendData(res, await jobs.updateJob(requireStaff(req), toObjectId(req.params.id, 'Job'), req.body, req));
}

export async function remove(req: Request, res: Response) {
  sendData(res, await jobs.deleteJob(requireStaff(req), toObjectId(req.params.id, 'Job'), req));
}

export const publish = async (req: Request, res: Response) =>
  sendData(res, await jobs.setJobStatus(requireStaff(req), toObjectId(req.params.id, 'Job'), 'PUBLISHED', req));
export const unpublish = async (req: Request, res: Response) =>
  sendData(res, await jobs.setJobStatus(requireStaff(req), toObjectId(req.params.id, 'Job'), 'UNPUBLISHED', req));
export const archive = async (req: Request, res: Response) =>
  sendData(res, await jobs.setJobStatus(requireStaff(req), toObjectId(req.params.id, 'Job'), 'ARCHIVED', req));

export async function departments(req: Request, res: Response) {
  sendData(res, await jobs.listDepartments(requireStaff(req).organizationId));
}
