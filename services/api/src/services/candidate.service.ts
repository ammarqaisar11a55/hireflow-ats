import type { Request } from 'express';
import { Types } from 'mongoose';
import { BLIND_STAGES, type ApplicationStatus } from '../domain/constants.js';
import { Application } from '../models/Application.js';
import { CandidateProfile, type CandidateProfileAttrs } from '../models/CandidateProfile.js';
import { Interview } from '../models/Interview.js';
import { Organization } from '../models/Organization.js';
import { Resume } from '../models/Resume.js';
import { User } from '../models/User.js';
import type { AuthContext } from '../types/express.js';
import { candidateReference } from '../utils/crypto.js';
import { badRequest, notFound } from '../utils/errors.js';
import { escapeRegex, pageMeta, skip } from '../utils/pagination.js';
import { applicationScopeFilter } from './access.service.js';
import { audit } from './audit.service.js';
import { changeBus } from './events.service.js';
import { normalizeSkills } from './skills.js';
import { storage } from './storage.service.js';

type Staff = AuthContext & { organizationId: Types.ObjectId };

export async function ensureProfile(userId: Types.ObjectId) {
  let profile = await CandidateProfile.findOne({ userId });
  if (!profile) profile = await CandidateProfile.create({ userId, referenceId: candidateReference(), skills: [] });
  return profile;
}

export function isBlind(
  orgSettings: { blindScreening?: boolean | null } | null | undefined,
  app: { status: string; identityReveal?: { revealed?: boolean | null } | null },
): boolean {
  return Boolean(orgSettings?.blindScreening) && BLIND_STAGES.includes(app.status as ApplicationStatus) && !app.identityReveal?.revealed;
}

type ProfileLike = Partial<CandidateProfileAttrs> & { _id?: Types.ObjectId; referenceId: string; updatedAt?: Date };

/**
 * Serialises a candidate. In blind mode, direct identifiers (name, email,
 * phone, links, location, résumé file) are removed and only the reference ID
 * and job-relevant information remain.
 */
export function candidateView(
  user: { _id: Types.ObjectId; name: string; email: string; isVerified?: boolean; createdAt?: Date },
  profile: ProfileLike | null,
  blind: boolean,
) {
  const base = {
    id: String(user._id),
    referenceId: profile?.referenceId ?? null,
    blind,
    headline: profile?.headline ?? null,
    summary: profile?.summary ?? null,
    skills: profile?.skills ?? [],
    education: (profile?.education ?? []).map((e) => ({ ...e, _id: undefined, id: e._id ? String(e._id) : undefined })),
    experience: (profile?.experience ?? []).map((e) => ({ ...e, _id: undefined, id: e._id ? String(e._id) : undefined })),
    hasResume: Boolean(profile?.resumeId),
    updatedAt: profile?.updatedAt ?? null,
  };
  if (blind) {
    return { ...base, name: null, email: null, contactInformation: null, resumeId: null, isVerified: undefined, displayName: profile?.referenceId ?? 'Candidate' };
  }
  return {
    ...base,
    name: user.name,
    displayName: user.name,
    email: user.email,
    isVerified: user.isVerified,
    contactInformation: profile?.contactInformation ?? {},
    resumeId: profile?.resumeId ? String(profile.resumeId) : null,
    memberSince: user.createdAt,
  };
}

export async function getMyProfile(userId: Types.ObjectId) {
  const [user, profile] = await Promise.all([User.findById(userId).lean(), ensureProfile(userId)]);
  if (!user) throw notFound('User');
  const resume = profile.resumeId ? await Resume.findOne({ _id: profile.resumeId, deletedAt: null }).lean() : null;
  const completeness = profileCompleteness(profile.toObject(), Boolean(resume));
  return { ...candidateView(user, profile.toObject(), false), resume: resume ? resumeSummary(resume) : null, completeness };
}

export function resumeSummary(r: { _id: Types.ObjectId; originalFilename: string; mimeType: string; fileSize: number; uploadedAt?: Date | null; parseStatus?: string | null; parsedData?: unknown }) {
  return {
    id: String(r._id),
    originalFilename: r.originalFilename,
    mimeType: r.mimeType,
    fileSize: r.fileSize,
    uploadedAt: r.uploadedAt,
    parseStatus: r.parseStatus,
    parsedData: r.parsedData ?? {},
  };
}

export function profileCompleteness(p: Partial<CandidateProfileAttrs>, hasResume: boolean) {
  const checks = [
    { key: 'headline', label: 'Add a headline', done: Boolean(p.headline) },
    { key: 'summary', label: 'Write a short summary', done: Boolean(p.summary) },
    { key: 'skills', label: 'List at least three skills', done: (p.skills?.length ?? 0) >= 3 },
    { key: 'experience', label: 'Add your work experience', done: (p.experience?.length ?? 0) > 0 },
    { key: 'education', label: 'Add your education', done: (p.education?.length ?? 0) > 0 },
    { key: 'phone', label: 'Add a phone number', done: Boolean(p.contactInformation?.phone) },
    { key: 'resume', label: 'Upload a resume', done: hasResume },
  ];
  return { percent: Math.round((checks.filter((c) => c.done).length / checks.length) * 100), checks };
}

export async function updateMyProfile(userId: Types.ObjectId, input: Record<string, unknown>, req: Request) {
  const profile = await ensureProfile(userId);
  const before = profile.toObject();
  if (typeof input.name === 'string') await User.updateOne({ _id: userId }, { name: input.name });
  if (input.resumeId !== undefined) {
    if (input.resumeId) {
      const owned = await Resume.exists({ _id: input.resumeId, candidateId: userId, deletedAt: null });
      if (!owned) throw badRequest('Choose one of your uploaded resumes.');
    }
    profile.resumeId = (input.resumeId as Types.ObjectId | null) ?? null;
  }
  for (const key of ['headline', 'summary', 'education', 'experience'] as const) {
    if (input[key] !== undefined) profile.set(key, input[key]);
  }
  // Field by field: a client that does not know a contact field (older Android apps have no LinkedIn
  // or portfolio) must not erase it. An empty string clears a field.
  const contact = (input.contactInformation ?? {}) as Record<string, unknown>;
  for (const key of ['phone', 'location', 'linkedinUrl', 'portfolioUrl'] as const) {
    if (contact[key] !== undefined) profile.set(`contactInformation.${key}`, contact[key]);
  }
  if (Array.isArray(input.skills)) profile.skills = normalizeSkillsForDisplay(input.skills as string[]);
  await profile.save();
  await audit({
    action: 'candidate.profile_updated',
    resourceType: 'CandidateProfile',
    resourceId: profile._id,
    previousValues: { skills: before.skills, headline: before.headline },
    newValues: { skills: profile.skills, headline: profile.headline, fields: Object.keys(input) },
    req,
  });
  // Staff dashboards that show this candidate refresh.
  const orgs = await Application.distinct('organizationId', { candidateId: userId });
  for (const org of orgs) changeBus.publish({ type: 'candidate.updated', resource: 'candidate', resourceId: String(userId), organizationId: String(org), userIds: [String(userId)] });
  if (!orgs.length) changeBus.publish({ type: 'candidate.updated', resource: 'candidate', resourceId: String(userId), userIds: [String(userId)] });
  return getMyProfile(userId);
}

/** Keeps the candidate's own wording but removes duplicates that normalise to the same skill. */
function normalizeSkillsForDisplay(skills: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of skills) {
    const key = normalizeSkills([s])[0];
    if (key && !seen.has(key)) {
      seen.add(key);
      out.push(s.trim());
    }
  }
  return out.slice(0, 80);
}

/** Candidates visible to staff are those who applied to a job the staff member can access. */
export async function listCandidates(auth: Staff, q: { page: number; pageSize: number; q?: string; skill?: string; jobId?: string; status?: string }) {
  const scope = await applicationScopeFilter(auth);
  const match: Record<string, unknown> = { ...scope };
  if (q.jobId) match.jobId = q.jobId;
  if (q.status) match.status = q.status;
  const appGroups = await Application.aggregate<{ _id: Types.ObjectId; applications: { status: string; revealed: boolean; jobId: Types.ObjectId; updatedAt: Date }[]; lastActivity: Date }>([
    { $match: castIds(match) },
    { $sort: { updatedAt: -1 } },
    {
      $group: {
        _id: '$candidateId',
        applications: { $push: { status: '$status', revealed: '$identityReveal.revealed', jobId: '$jobId', updatedAt: '$updatedAt' } },
        lastActivity: { $max: '$updatedAt' },
      },
    },
    { $sort: { lastActivity: -1 } },
  ]);
  const candidateIds = appGroups.map((g) => g._id);
  const org = await Organization.findById(auth.organizationId).lean();
  const [users, profiles] = await Promise.all([
    User.find({ _id: { $in: candidateIds } }).lean(),
    CandidateProfile.find({ userId: { $in: candidateIds } }).lean(),
  ]);
  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));
  let rows = appGroups
    .map((g) => {
      const user = userMap.get(String(g._id));
      if (!user) return null;
      const profile = profileMap.get(String(g._id)) ?? null;
      const blind = g.applications.every((a) => isBlind(org?.settings, { status: a.status, identityReveal: { revealed: a.revealed } }));
      return {
        ...candidateView(user, profile, blind),
        applicationCount: g.applications.length,
        latestStatus: g.applications[0]?.status,
        lastActivity: g.lastActivity,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);
  if (q.skill) {
    const wanted = normalizeSkills([q.skill])[0];
    rows = rows.filter((r) => normalizeSkills(r.skills).includes(wanted));
  }
  if (q.q) {
    const re = new RegExp(escapeRegex(q.q), 'i');
    rows = rows.filter(
      (r) => re.test(r.referenceId ?? '') || re.test(r.headline ?? '') || r.skills.some((s) => re.test(s)) || (!r.blind && (re.test(r.name ?? '') || re.test(r.email ?? ''))),
    );
  }
  const total = rows.length;
  return { items: rows.slice(skip(q), skip(q) + q.pageSize), meta: pageMeta(q, total) };
}

function castIds(match: Record<string, unknown>): Record<string, unknown> {
  // Aggregation does not cast strings to ObjectIds automatically.
  const out = { ...match };
  if (typeof out.jobId === 'string') out.jobId = new Types.ObjectId(out.jobId);
  return out;
}

export async function getCandidateForStaff(auth: Staff, candidateId: Types.ObjectId) {
  const scope = await applicationScopeFilter(auth);
  const apps = await Application.find({ ...scope, candidateId }).populate('jobId', 'title status department').sort({ appliedAt: -1 }).lean();
  if (!apps.length) throw notFound('Candidate');
  const [user, profile, org] = await Promise.all([
    User.findById(candidateId).lean(),
    CandidateProfile.findOne({ userId: candidateId }).lean(),
    Organization.findById(auth.organizationId).lean(),
  ]);
  if (!user) throw notFound('Candidate');
  const blind = apps.every((a) => isBlind(org?.settings, a));
  const interviews = await Interview.find({ applicationId: { $in: apps.map((a) => a._id) } })
    .populate('interviewers', 'name')
    .sort({ scheduledAt: -1 })
    .lean();
  const resume = !blind && profile?.resumeId ? await Resume.findOne({ _id: profile.resumeId, deletedAt: null }).lean() : null;
  return {
    ...candidateView(user, profile, blind),
    resume: resume ? resumeSummary(resume) : null,
    applications: apps.map((a) => {
      const job = a.jobId as unknown as { _id: Types.ObjectId; title: string; status: string; department?: string };
      return {
        id: String(a._id),
        job: { id: String(job._id), title: job.title, status: job.status, department: job.department ?? null },
        status: a.status,
        appliedAt: a.appliedAt,
        updatedAt: a.updatedAt,
        matchScore: (a.screeningData as { score?: number })?.score ?? null,
        statusHistory: (a.statusHistory ?? []).map((h) => ({ from: h.from, to: h.to, at: h.at, reason: h.reason, automatic: h.automatic })),
        blind: isBlind(org?.settings, a),
      };
    }),
    interviews: interviews.map((i) => ({
      id: String(i._id),
      applicationId: String(i.applicationId),
      round: i.round,
      title: i.title,
      scheduledAt: i.scheduledAt,
      duration: i.duration,
      interviewType: i.interviewType,
      status: i.status,
      interviewers: (i.interviewers as unknown as { _id: Types.ObjectId; name: string }[]).map((p) => ({ id: String(p._id), name: p.name })),
    })),
  };
}

/** Right to erasure: removes résumé files, anonymises the profile and closes the account. */
export async function deleteMyAccount(userId: Types.ObjectId, req: Request) {
  const resumes = await Resume.find({ candidateId: userId, deletedAt: null }).select('+storageKey');
  for (const r of resumes) {
    await storage.remove(r.storageKey).catch(() => undefined);
    r.deletedAt = new Date();
    r.set('extractedText', undefined);
    r.parsedData = {};
    await r.save();
  }
  const active = await Application.find({ candidateId: userId, status: { $nin: ['HIRED', 'REJECTED', 'WITHDRAWN'] } });
  for (const app of active) {
    app.statusHistory.push({ from: app.status, to: 'WITHDRAWN', changedBy: userId, changedByRole: 'CANDIDATE', reason: 'Account deleted by candidate', at: new Date() });
    app.status = 'WITHDRAWN';
    app.withdrawnAt = new Date();
    await app.save();
    await Interview.updateMany({ applicationId: app._id, status: 'SCHEDULED' }, { status: 'CANCELLED', cancellationReason: 'Candidate withdrew' });
  }
  await Application.updateMany({ candidateId: userId }, { $set: { profileSnapshot: { redacted: true }, coverLetter: null, answers: [] } });
  await CandidateProfile.updateOne(
    { userId },
    { $set: { headline: null, summary: null, education: [], experience: [], skills: [], resumeId: null, contactInformation: {} } },
  );
  const deletedEmail = `deleted+${String(userId)}@hireflow.invalid`;
  await User.updateOne({ _id: userId }, { name: 'Deleted candidate', email: deletedEmail, isActive: false, deletedAt: new Date() });
  await audit({ action: 'candidate.account_deleted', resourceType: 'User', resourceId: userId, req });
  for (const org of await Application.distinct('organizationId', { candidateId: userId })) {
    changeBus.publish({ type: 'candidate.deleted', resource: 'candidate', resourceId: String(userId), organizationId: String(org) });
  }
}
