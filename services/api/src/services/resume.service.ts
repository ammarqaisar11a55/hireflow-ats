import path from 'node:path';
import type { Request } from 'express';
import type { Types } from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Application } from '../models/Application.js';
import { CandidateProfile } from '../models/CandidateProfile.js';
import { Organization } from '../models/Organization.js';
import { Resume } from '../models/Resume.js';
import type { AuthContext } from '../types/express.js';
import { sha256 } from '../utils/crypto.js';
import { AppError, conflict, forbidden, notFound, tooLarge, unsupported } from '../utils/errors.js';
import { applicationScopeFilter } from './access.service.js';
import { audit } from './audit.service.js';
import { ensureProfile, isBlind, resumeSummary } from './candidate.service.js';
import { changeBus } from './events.service.js';
import { DOCX_MIME, PDF_MIME, extractText, parseResumeText, sniffResumeType } from './resumeParser.service.js';
import { newStorageKey, storage } from './storage.service.js';

const MAX_RESUMES = 5;

export async function uploadResume(
  candidateId: Types.ObjectId,
  file: { buffer: Buffer; originalname: string; size: number } | undefined,
  options: { makeDefault: boolean },
  req: Request,
) {
  if (!file) throw new AppError(400, 'FILE_REQUIRED', 'Choose a PDF or DOCX file to upload.');
  if (file.size > env.MAX_RESUME_BYTES) throw tooLarge('The file is larger than the 5 MB limit.');
  const type = sniffResumeType(file.buffer);
  if (!type) throw unsupported('Only PDF and DOCX files are accepted. The file content did not match either format.');
  const count = await Resume.countDocuments({ candidateId, deletedAt: null });
  if (count >= MAX_RESUMES) throw conflict(`You can keep up to ${MAX_RESUMES} resumes. Delete one to upload another.`, 'RESUME_LIMIT');

  let extractedText = '';
  let parseStatus: 'PARSED' | 'FAILED' = 'PARSED';
  let parseError: string | undefined;
  try {
    extractedText = (await extractText(file.buffer, type)).slice(0, 200_000);
  } catch (err) {
    parseStatus = 'FAILED';
    parseError = 'The text could not be read from this file. It is stored, but nothing was extracted.';
    logger.warn({ err }, 'Resume text extraction failed');
  }
  const parsedData = extractedText.trim() ? parseResumeText(extractedText) : { warnings: ['No readable text was found (scanned documents are not supported).'] };
  if (!extractedText.trim() && parseStatus === 'PARSED') {
    parseStatus = 'FAILED';
    parseError = 'No readable text was found. Scanned documents are not supported.';
  }

  const ext = type === 'pdf' ? '.pdf' : '.docx';
  const mimeType = type === 'pdf' ? PDF_MIME : DOCX_MIME;
  const storageKey = newStorageKey('resumes', ext);
  await storage.put(storageKey, file.buffer, mimeType);
  const safeName = path.basename(file.originalname).replace(/[^\w.\- ()]/g, '_').slice(0, 200) || `resume${ext}`;
  const resume = await Resume.create({
    candidateId,
    storageKey,
    originalFilename: safeName.toLowerCase().endsWith(ext) ? safeName : `${safeName}${ext}`,
    mimeType,
    fileSize: file.size,
    sha256: sha256(file.buffer),
    extractedText,
    parsedData,
    parseStatus,
    parseError,
    uploadedAt: new Date(),
  });
  const profile = await ensureProfile(candidateId);
  if (options.makeDefault || !profile.resumeId) {
    profile.resumeId = resume._id;
    await profile.save();
  }
  await audit({ action: 'resume.uploaded', resourceType: 'Resume', resourceId: resume._id, newValues: { filename: resume.originalFilename, size: resume.fileSize, parseStatus }, req });
  changeBus.publish({ type: 'candidate.updated', resource: 'candidate', resourceId: String(candidateId), userIds: [String(candidateId)] });
  return { ...resumeSummary(resume), parseError: parseError ?? null, isDefault: String(profile.resumeId) === String(resume._id) };
}

export async function listMyResumes(candidateId: Types.ObjectId) {
  const [resumes, profile] = await Promise.all([
    Resume.find({ candidateId, deletedAt: null }).sort({ uploadedAt: -1 }).lean(),
    CandidateProfile.findOne({ userId: candidateId }).lean(),
  ]);
  return resumes.map((r) => ({ ...resumeSummary(r), isDefault: String(profile?.resumeId) === String(r._id) }));
}

/** Resolves whether the caller may read a résumé, applying ownership, organization scope and blind screening. */
async function authorizeResumeRead(auth: AuthContext, resumeId: Types.ObjectId) {
  const resume = await Resume.findOne({ _id: resumeId, deletedAt: null }).select('+storageKey');
  if (!resume) throw notFound('Resume');
  if (auth.role === 'CANDIDATE') {
    if (String(resume.candidateId) !== String(auth.userId)) throw notFound('Resume');
    return resume;
  }
  if (!auth.organizationId) throw forbidden();
  const scope = await applicationScopeFilter(auth as AuthContext & { organizationId: Types.ObjectId });
  const apps = await Application.find({ ...scope, candidateId: resume.candidateId }).select('status identityReveal resumeId').lean();
  if (!apps.length) throw notFound('Resume');
  const org = await Organization.findById(auth.organizationId).lean();
  const visible = apps.some((a) => !isBlind(org?.settings, a));
  if (!visible) throw new AppError(403, 'BLIND_SCREENING', 'Resumes are hidden during blind screening. Reveal the candidate identity to open the file.');
  return resume;
}

export async function getResume(auth: AuthContext, resumeId: Types.ObjectId) {
  const resume = await authorizeResumeRead(auth, resumeId);
  return resumeSummary(resume);
}

export async function resumeDownloadUrl(auth: AuthContext, resumeId: Types.ObjectId, req: Request) {
  const resume = await authorizeResumeRead(auth, resumeId);
  const url = await storage.signedUrl(resume.storageKey, { filename: resume.originalFilename, contentType: resume.mimeType, ttlSeconds: env.FILE_URL_TTL_SECONDS });
  if (auth.role !== 'CANDIDATE') {
    await audit({ action: 'resume.accessed', resourceType: 'Resume', resourceId: resume._id, metadata: { candidateId: resume.candidateId }, req });
  }
  return { url, expiresIn: env.FILE_URL_TTL_SECONDS, filename: resume.originalFilename, mimeType: resume.mimeType };
}

export async function deleteResume(candidateId: Types.ObjectId, resumeId: Types.ObjectId, req: Request) {
  const resume = await Resume.findOne({ _id: resumeId, candidateId, deletedAt: null }).select('+storageKey');
  if (!resume) throw notFound('Resume');
  const inUse = await Application.exists({ resumeId: resume._id, status: { $nin: ['HIRED', 'REJECTED', 'WITHDRAWN'] } });
  if (inUse) throw conflict('This resume is attached to an active application. Withdraw the application or wait for a decision before deleting it.', 'RESUME_IN_USE');
  await storage.remove(resume.storageKey).catch((err) => logger.warn({ err }, 'Failed to remove resume object'));
  resume.deletedAt = new Date();
  resume.set('extractedText', undefined);
  resume.parsedData = {};
  await resume.save();
  await CandidateProfile.updateOne({ userId: candidateId, resumeId: resume._id }, { resumeId: null });
  await audit({ action: 'resume.deleted', resourceType: 'Resume', resourceId: resume._id, req });
  changeBus.publish({ type: 'candidate.updated', resource: 'candidate', resourceId: String(candidateId), userIds: [String(candidateId)] });
}
