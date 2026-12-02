import type { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as resumes from '../services/resume.service.js';
import { forbidden } from '../utils/errors.js';
import { sendData } from '../utils/http.js';
import { toObjectId } from '../utils/objectId.js';

export async function upload(req: Request, res: Response) {
  const auth = requireAuth(req);
  if (auth.role !== 'CANDIDATE') throw forbidden('Only candidates upload resumes.');
  const makeDefault = String(req.body?.makeDefault ?? 'true') !== 'false';
  sendData(res, await resumes.uploadResume(auth.userId, req.file, { makeDefault }, req), 201);
}

export async function mine(req: Request, res: Response) {
  const auth = requireAuth(req);
  if (auth.role !== 'CANDIDATE') throw forbidden();
  sendData(res, await resumes.listMyResumes(auth.userId));
}

export async function get(req: Request, res: Response) {
  sendData(res, await resumes.getResume(requireAuth(req), toObjectId(req.params.id, 'Resume')));
}

export async function download(req: Request, res: Response) {
  sendData(res, await resumes.resumeDownloadUrl(requireAuth(req), toObjectId(req.params.id, 'Resume'), req));
}

export async function remove(req: Request, res: Response) {
  const auth = requireAuth(req);
  if (auth.role !== 'CANDIDATE') throw forbidden();
  await resumes.deleteResume(auth.userId, toObjectId(req.params.id, 'Resume'), req);
  res.status(204).end();
}
