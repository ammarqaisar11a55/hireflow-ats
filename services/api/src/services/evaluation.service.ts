import type { Request } from 'express';
import { Types } from 'mongoose';
import { Application } from '../models/Application.js';
import { Evaluation, type EvaluationDoc } from '../models/Evaluation.js';
import { Interview } from '../models/Interview.js';
import { Job } from '../models/Job.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import type { AuthContext } from '../types/express.js';
import { AppError, badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { applicationScopeFilter, assertSameOrg, isAssignedManager } from './access.service.js';
import { audit } from './audit.service.js';
import { changeBus } from './events.service.js';
import { notify } from './notification.service.js';

type Staff = AuthContext & { organizationId: Types.ObjectId };
type ScoreInput = { criterionKey: string; score: number; comment?: string };

const MIN_EVIDENCE = 20;

function serialize(e: EvaluationDoc | (Record<string, unknown> & { _id: Types.ObjectId }), interviewerName?: string) {
  const x = e as unknown as {
    _id: Types.ObjectId; interviewId: Types.ObjectId; applicationId: Types.ObjectId; interviewerId: Types.ObjectId;
    criteria: { key: string; label: string }[]; scores: ScoreInput[]; comments?: string; recommendation?: string | null;
    status: string; overallScore?: number; submittedAt?: Date; createdAt?: Date; updatedAt?: Date;
  };
  return {
    id: String(x._id),
    interviewId: String(x.interviewId),
    applicationId: String(x.applicationId),
    interviewer: { id: String(x.interviewerId), name: interviewerName ?? null },
    criteria: x.criteria,
    scores: x.scores,
    comments: x.comments ?? null,
    recommendation: x.recommendation ?? null,
    status: x.status,
    overallScore: x.overallScore ?? null,
    submittedAt: x.submittedAt ?? null,
    updatedAt: x.updatedAt,
  };
}

function validateScores(criteria: { key: string }[], scores: ScoreInput[], submitting: boolean, comments?: string) {
  const keys = new Set(criteria.map((c) => c.key));
  for (const s of scores) if (!keys.has(s.criterionKey)) throw badRequest(`Unknown criterion: ${s.criterionKey}`);
  if (new Set(scores.map((s) => s.criterionKey)).size !== scores.length) throw badRequest('Each criterion can be scored once.');
  if (!submitting) return;
  const missing = criteria.filter((c) => !scores.some((s) => s.criterionKey === c.key));
  if (missing.length) throw new AppError(422, 'INCOMPLETE_EVALUATION', 'Score every criterion before submitting.', { missing: missing.map((m) => m.key) });
  const unsupported = scores.filter((s) => !s.comment || s.comment.trim().length < 10);
  if (unsupported.length) {
    throw new AppError(422, 'EVIDENCE_REQUIRED', 'Add an observation of at least 10 characters for every score: what did the candidate say or do?', {
      criteria: unsupported.map((s) => s.criterionKey),
    });
  }
  if (!comments || comments.trim().length < MIN_EVIDENCE) {
    throw new AppError(422, 'EVIDENCE_REQUIRED', `Summarise the evidence behind your evaluation in at least ${MIN_EVIDENCE} characters.`);
  }
}

const average = (scores: ScoreInput[]) => (scores.length ? Math.round((scores.reduce((s, x) => s + x.score, 0) / scores.length) * 100) / 100 : undefined);

async function loadInterviewForEvaluator(auth: Staff, interviewId: string | Types.ObjectId) {
  const interview = await Interview.findById(interviewId).lean();
  assertSameOrg(auth, interview, 'Interview');
  if (!interview!.interviewers.some((i) => String(i) === String(auth.userId))) {
    throw forbidden('Only interviewers assigned to this interview can evaluate it.');
  }
  if (interview!.status === 'CANCELLED') throw conflict('This interview was cancelled.');
  return interview!;
}

async function afterSubmit(auth: Staff, evaluation: EvaluationDoc, interview: { _id: Types.ObjectId; applicationId: Types.ObjectId; jobId: Types.ObjectId; candidateId: Types.ObjectId; organizationId: Types.ObjectId; interviewers: Types.ObjectId[] }, req: Request) {
  await audit({ action: 'evaluation.submitted', resourceType: 'Evaluation', resourceId: evaluation._id, newValues: { overallScore: evaluation.overallScore, recommendation: evaluation.recommendation, interviewId: interview._id }, req });
  const job = await Job.findById(interview.jobId).select('title assignedHiringManagers').lean();
  const recruiters = await User.find({ organizationId: auth.organizationId, role: { $in: ['HR_ADMIN', 'RECRUITER'] }, isActive: true }).distinct('_id');
  await notify({
    userIds: [...recruiters.map(String), ...(job?.assignedHiringManagers ?? []).map(String)].filter((id) => id !== String(auth.userId)),
    title: 'Evaluation submitted',
    message: `${auth.name} submitted an interview evaluation for ${job?.title ?? 'a vacancy'}.`,
    type: 'EVALUATION_SUBMITTED',
    link: `/applications/${interview.applicationId}`,
    resourceType: 'Evaluation',
    resourceId: evaluation._id,
  });
  changeBus.publish({
    type: 'evaluation.submitted',
    resource: 'evaluation',
    resourceId: String(evaluation._id),
    organizationId: String(auth.organizationId),
    userIds: interview.interviewers.map(String),
  });
}

export async function createEvaluation(auth: Staff, input: { interviewId: string; scores: ScoreInput[]; comments?: string; recommendation?: string | null; submit: boolean }, req: Request) {
  const interview = await loadInterviewForEvaluator(auth, input.interviewId);
  if (input.submit && interview.status !== 'COMPLETED' && interview.scheduledAt.getTime() > Date.now()) {
    throw conflict('Evaluations can be submitted once the interview has taken place.');
  }
  const existing = await Evaluation.findOne({ interviewId: interview._id, interviewerId: auth.userId });
  if (existing) return updateEvaluation(auth, existing._id, input, req);
  validateScores(interview.criteria, input.scores, input.submit, input.comments);
  const evaluation = await Evaluation.create({
    organizationId: auth.organizationId,
    interviewId: interview._id,
    applicationId: interview.applicationId,
    interviewerId: auth.userId,
    criteria: interview.criteria.map((c) => ({ key: c.key, label: c.label })),
    scores: input.scores,
    comments: input.comments,
    recommendation: input.recommendation ?? null,
    status: input.submit ? 'SUBMITTED' : 'DRAFT',
    overallScore: average(input.scores),
    submittedAt: input.submit ? new Date() : undefined,
  });
  if (input.submit) await afterSubmit(auth, evaluation, interview, req);
  else await audit({ action: 'evaluation.draft_saved', resourceType: 'Evaluation', resourceId: evaluation._id, req });
  return serialize(evaluation, auth.name);
}

export async function updateEvaluation(auth: Staff, id: Types.ObjectId, input: { scores?: ScoreInput[]; comments?: string; recommendation?: string | null; submit: boolean }, req: Request) {
  const evaluation = await Evaluation.findById(id);
  assertSameOrg(auth, evaluation, 'Evaluation');
  if (String(evaluation!.interviewerId) !== String(auth.userId)) throw forbidden('You can only edit your own evaluation.');
  if (evaluation!.status === 'SUBMITTED') {
    throw conflict('Submitted evaluations are locked to keep the record reliable. Ask HR to add a note if something needs correcting.', 'EVALUATION_LOCKED');
  }
  const interview = await loadInterviewForEvaluator(auth, evaluation!.interviewId);
  const scores = input.scores ?? (evaluation!.scores as unknown as ScoreInput[]);
  const comments = input.comments ?? evaluation!.comments ?? undefined;
  if (input.submit && interview.status !== 'COMPLETED' && interview.scheduledAt.getTime() > Date.now()) {
    throw conflict('Evaluations can be submitted once the interview has taken place.');
  }
  validateScores(interview.criteria, scores, input.submit, comments);
  evaluation!.set({ scores, comments, overallScore: average(scores) });
  if (input.recommendation !== undefined) evaluation!.recommendation = input.recommendation as EvaluationDoc['recommendation'];
  if (input.submit) {
    evaluation!.status = 'SUBMITTED';
    evaluation!.submittedAt = new Date();
  }
  await evaluation!.save();
  if (input.submit) await afterSubmit(auth, evaluation!, interview, req);
  return serialize(evaluation!, auth.name);
}

/**
 * Independence rule: an interviewer who has not yet submitted their own
 * evaluation for an interview cannot read colleagues' ratings for it.
 * HR admins and recruiters who are not on the panel can always read.
 */
async function canReadOthers(auth: Staff, interview: { _id: Types.ObjectId; interviewers: Types.ObjectId[]; jobId: Types.ObjectId }) {
  const onPanel = interview.interviewers.some((i) => String(i) === String(auth.userId));
  if (onPanel) {
    const org = await Organization.findById(auth.organizationId).select('settings').lean();
    if (org?.settings?.allowEvaluationVisibilityBeforeSubmit) return true;
    return Boolean(await Evaluation.exists({ interviewId: interview._id, interviewerId: auth.userId, status: 'SUBMITTED' }));
  }
  if (auth.role === 'HR_ADMIN' || auth.role === 'RECRUITER') return true;
  if (auth.role === 'HIRING_MANAGER') {
    const job = await Job.findById(interview.jobId).select('assignedHiringManagers').lean();
    return Boolean(job && isAssignedManager(auth, job));
  }
  return false;
}

export async function getEvaluation(auth: Staff, id: Types.ObjectId) {
  const evaluation = await Evaluation.findById(id).lean();
  assertSameOrg(auth, evaluation, 'Evaluation');
  const own = String(evaluation!.interviewerId) === String(auth.userId);
  if (!own) {
    const interview = await Interview.findById(evaluation!.interviewId).lean();
    if (!interview || evaluation!.status !== 'SUBMITTED' || !(await canReadOthers(auth, interview))) throw notFound('Evaluation');
  }
  const user = await User.findById(evaluation!.interviewerId).select('name').lean();
  return serialize(evaluation!, user?.name);
}

export async function listEvaluations(auth: Staff, q: { interviewId?: string; applicationId?: string }) {
  if (!q.interviewId && !q.applicationId) throw badRequest('Filter by interviewId or applicationId.');
  const interviews = q.interviewId
    ? await Interview.find({ _id: new Types.ObjectId(q.interviewId), organizationId: auth.organizationId }).lean()
    : await Interview.find({ applicationId: new Types.ObjectId(q.applicationId!), organizationId: auth.organizationId }).lean();
  if (q.applicationId) {
    const app = await Application.findById(q.applicationId).lean();
    assertSameOrg(auth, app, 'Application');
    const scope = await applicationScopeFilter(auth);
    const onAnyPanel = interviews.some((i) => i.interviewers.some((x) => String(x) === String(auth.userId)));
    if (scope.jobId && !onAnyPanel && !(scope.jobId as { $in: Types.ObjectId[] }).$in.some((j) => String(j) === String(app!.jobId))) throw notFound('Application');
  }
  const result: {
    interviewId: string; round: number; title: string | null; status: string; scheduledAt: Date;
    canViewOthers: boolean; hiddenCount: number; mine: ReturnType<typeof serialize> | null; evaluations: ReturnType<typeof serialize>[];
    summary: { submitted: number; averages: Record<string, number>; overall: number | null; recommendations: Record<string, number> } | null;
    criteria: { key: string; label: string; description?: string | null }[];
  }[] = [];
  for (const interview of interviews) {
    const all = await Evaluation.find({ interviewId: interview._id }).lean();
    const names = new Map((await User.find({ _id: { $in: all.map((e) => e.interviewerId) } }).select('name').lean()).map((u) => [String(u._id), u.name]));
    const mine = all.find((e) => String(e.interviewerId) === String(auth.userId));
    const canView = await canReadOthers(auth, interview);
    const submitted = all.filter((e) => e.status === 'SUBMITTED');
    const visible = canView ? submitted.filter((e) => String(e.interviewerId) !== String(auth.userId)) : [];
    const averages: Record<string, number> = {};
    for (const c of interview.criteria) {
      const vals = submitted.flatMap((e) => e.scores.filter((s) => s.criterionKey === c.key).map((s) => s.score));
      if (vals.length) averages[c.key] = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
    }
    const recommendations: Record<string, number> = {};
    for (const e of submitted) if (e.recommendation) recommendations[e.recommendation] = (recommendations[e.recommendation] ?? 0) + 1;
    const overallVals = submitted.map((e) => e.overallScore).filter((v): v is number => typeof v === 'number');
    result.push({
      interviewId: String(interview._id),
      round: interview.round,
      title: interview.title ?? null,
      status: interview.status,
      scheduledAt: interview.scheduledAt,
      canViewOthers: canView,
      hiddenCount: canView ? 0 : submitted.filter((e) => String(e.interviewerId) !== String(auth.userId)).length,
      mine: mine ? serialize(mine, names.get(String(mine.interviewerId))) : null,
      evaluations: visible.map((e) => serialize(e, names.get(String(e.interviewerId)))),
      summary: canView
        ? { submitted: submitted.length, averages, overall: overallVals.length ? Math.round((overallVals.reduce((a, b) => a + b, 0) / overallVals.length) * 100) / 100 : null, recommendations }
        : null,
      criteria: interview.criteria,
    });
  }
  return result;
}
