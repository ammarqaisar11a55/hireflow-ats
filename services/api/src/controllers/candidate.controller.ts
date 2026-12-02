import type { Request, Response } from 'express';
import { requireAuth, requireStaff } from '../middleware/auth.js';
import * as candidates from '../services/candidate.service.js';
import * as resumes from '../services/resume.service.js';
import { CandidateProfile } from '../models/CandidateProfile.js';
import { forbidden, notFound } from '../utils/errors.js';
import { sendData, sendPage } from '../utils/http.js';
import { toObjectId } from '../utils/objectId.js';

export async function list(req: Request, res: Response) {
  const r = await candidates.listCandidates(requireStaff(req), req.query as never);
  sendPage(res, r.items, r.meta);
}

export async function me(req: Request, res: Response) {
  const auth = requireAuth(req);
  if (auth.role !== 'CANDIDATE') throw forbidden('Only candidates have a candidate profile.');
  sendData(res, await candidates.getMyProfile(auth.userId));
}

export async function updateMe(req: Request, res: Response) {
  const auth = requireAuth(req);
  if (auth.role !== 'CANDIDATE') throw forbidden();
  sendData(res, await candidates.updateMyProfile(auth.userId, req.body, req));
}

export async function deleteMe(req: Request, res: Response) {
  const auth = requireAuth(req);
  if (auth.role !== 'CANDIDATE') throw forbidden();
  await candidates.deleteMyAccount(auth.userId, req);
  res.status(204).end();
}

export async function get(req: Request, res: Response) {
  const auth = requireAuth(req);
  const id = toObjectId(req.params.id, 'Candidate');
  if (auth.role === 'CANDIDATE') {
    if (String(id) !== String(auth.userId)) throw notFound('Candidate');
    return sendData(res, await candidates.getMyProfile(auth.userId));
  }
  sendData(res, await candidates.getCandidateForStaff(requireStaff(req), id));
}

/** Candidates update their own profile through PATCH /candidates/:id with their own ID (or /me). */
export async function update(req: Request, res: Response) {
  const auth = requireAuth(req);
  const id = toObjectId(req.params.id, 'Candidate');
  if (auth.role !== 'CANDIDATE' || String(id) !== String(auth.userId)) throw forbidden('Candidate profiles are edited by the candidate. Staff can annotate through evaluations.');
  sendData(res, await candidates.updateMyProfile(auth.userId, req.body, req));
}

export async function resume(req: Request, res: Response) {
  const auth = requireAuth(req);
  const id = toObjectId(req.params.id, 'Candidate');
  const profile = await CandidateProfile.findOne({ userId: id }).lean();
  if (!profile?.resumeId) throw notFound('Resume');
  const summary = await resumes.getResume(auth, profile.resumeId);
  const download = await resumes.resumeDownloadUrl(auth, profile.resumeId, req);
  sendData(res, { ...summary, download });
}
