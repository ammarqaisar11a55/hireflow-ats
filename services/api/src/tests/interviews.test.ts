import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { Interview } from '../models/Interview.js';
import { Notification } from '../models/Notification.js';
import { app, bearer, createUser, publishedJob, staffSetup, tokenFor } from './helpers.js';

async function shortlistedApplication() {
  const s = await staffSetup();
  const job = await publishedJob(s.org._id, s.recruiter._id, [s.manager._id]);
  const cand = await createUser('CANDIDATE', null);
  const cToken = await tokenFor(cand.email);
  const appId = (await request(app).post('/api/v1/applications').set(bearer(cToken)).send({ jobId: String(job._id) })).body.data.id;
  await request(app).patch(`/api/v1/applications/${appId}/status`).set(bearer(s.tokens.recruiter)).send({ status: 'SHORTLISTED' });
  return { s, job, cand, cToken, appId };
}

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

const fullScores = (n = 4) =>
  ['technical_skills', 'communication', 'problem_solving', 'relevant_experience', 'job_competency'].map((k) => ({
    criterionKey: k,
    score: n,
    comment: `Observed evidence for ${k} during the exercise.`,
  }));

describe('structured interviews', () => {
  it('schedules an interview, moves the pipeline and notifies the candidate', async () => {
    const { s, appId, cand, cToken } = await shortlistedApplication();
    const res = await request(app)
      .post('/api/v1/interviews')
      .set(bearer(s.tokens.manager))
      .send({ applicationId: appId, interviewers: [String(s.manager._id), String(s.recruiter._id)], scheduledAt: inHours(48), duration: 60, interviewType: 'VIDEO', questions: ['Walk us through an API you designed.'] });
    expect(res.status).toBe(201);
    expect(res.body.data.criteria).toHaveLength(5);
    const appView = await request(app).get(`/api/v1/applications/${appId}`).set(bearer(cToken));
    expect(appView.body.data.status).toBe('INTERVIEW_SCHEDULED');
    expect(appView.body.data.interviews).toHaveLength(1);
    expect(await Notification.countDocuments({ userId: cand._id, type: 'INTERVIEW_SCHEDULED' })).toBe(1);
    const mine = await request(app).get('/api/v1/interviews').set(bearer(cToken));
    expect(mine.body.data).toHaveLength(1);
  });

  it('detects interviewer double-booking and supports reschedule and cancel', async () => {
    const { s, appId } = await shortlistedApplication();
    const body = { applicationId: appId, interviewers: [String(s.manager._id)], scheduledAt: inHours(24), duration: 60, interviewType: 'ONSITE' };
    const first = await request(app).post('/api/v1/interviews').set(bearer(s.tokens.recruiter)).send(body);
    const clash = await request(app).post('/api/v1/interviews').set(bearer(s.tokens.recruiter)).send({ ...body, scheduledAt: inHours(24.5) });
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('SCHEDULE_CONFLICT');
    const moved = await request(app).patch(`/api/v1/interviews/${first.body.data.id}`).set(bearer(s.tokens.recruiter)).send({ scheduledAt: inHours(30), reason: 'Panel conflict' });
    expect(moved.status).toBe(200);
    expect(moved.body.data.rescheduleHistory).toHaveLength(1);
    const cancel = await request(app).delete(`/api/v1/interviews/${first.body.data.id}`).set(bearer(s.tokens.recruiter)).send({ reason: 'Role on hold' });
    expect(cancel.body.data.status).toBe('CANCELLED');
    const appView = await request(app).get(`/api/v1/applications/${appId}`).set(bearer(s.tokens.recruiter));
    expect(appView.body.data.status).toBe('SHORTLISTED');
  });

  it('keeps evaluations independent until an interviewer submits their own', async () => {
    const { s, appId } = await shortlistedApplication();
    const created = await request(app)
      .post('/api/v1/interviews')
      .set(bearer(s.tokens.recruiter))
      .send({ applicationId: appId, interviewers: [String(s.manager._id), String(s.recruiter._id)], scheduledAt: inHours(1), duration: 45, interviewType: 'TECHNICAL' });
    const interviewId = created.body.data.id;
    await Interview.updateOne({ _id: interviewId }, { scheduledAt: new Date(Date.now() - 3600_000) });
    await request(app).patch(`/api/v1/interviews/${interviewId}`).set(bearer(s.tokens.manager)).send({ status: 'COMPLETED' });

    // Incomplete or evidence-free submissions are rejected.
    const incomplete = await request(app).post('/api/v1/evaluations').set(bearer(s.tokens.manager)).send({ interviewId, scores: fullScores().slice(0, 2), comments: 'x', submit: true });
    expect(incomplete.status).toBe(422);
    const noEvidence = await request(app)
      .post('/api/v1/evaluations')
      .set(bearer(s.tokens.manager))
      .send({ interviewId, scores: fullScores().map((x) => ({ ...x, comment: '' })), comments: 'Solid overall performance in the exercise.', submit: true });
    expect(noEvidence.body.error.code).toBe('EVIDENCE_REQUIRED');

    const managerEval = await request(app)
      .post('/api/v1/evaluations')
      .set(bearer(s.tokens.manager))
      .send({ interviewId, scores: fullScores(4), comments: 'Explained trade-offs clearly with concrete examples.', recommendation: 'ADVANCE', submit: true });
    expect(managerEval.status).toBe(201);
    expect(managerEval.body.data.overallScore).toBe(4);

    // The recruiter is on the panel and has not submitted: colleagues' scores stay hidden.
    const hidden = await request(app).get(`/api/v1/evaluations?interviewId=${interviewId}`).set(bearer(s.tokens.recruiter));
    expect(hidden.body.data[0].canViewOthers).toBe(false);
    expect(hidden.body.data[0].evaluations).toHaveLength(0);
    expect(hidden.body.data[0].hiddenCount).toBe(1);
    expect((await request(app).get(`/api/v1/evaluations/${managerEval.body.data.id}`).set(bearer(s.tokens.recruiter))).status).toBe(404);

    const draft = await request(app).post('/api/v1/evaluations').set(bearer(s.tokens.recruiter)).send({ interviewId, scores: fullScores(3).slice(0, 1), submit: false });
    expect(draft.body.data.status).toBe('DRAFT');
    const submit = await request(app)
      .patch(`/api/v1/evaluations/${draft.body.data.id}`)
      .set(bearer(s.tokens.recruiter))
      .send({ scores: fullScores(3), comments: 'Communicated well but needed prompts on testing.', recommendation: 'HOLD', submit: true });
    expect(submit.status).toBe(200);
    const visible = await request(app).get(`/api/v1/evaluations?interviewId=${interviewId}`).set(bearer(s.tokens.recruiter));
    expect(visible.body.data[0].canViewOthers).toBe(true);
    expect(visible.body.data[0].evaluations).toHaveLength(1);
    expect(visible.body.data[0].summary.overall).toBe(3.5);

    // Submitted evaluations are locked; only panel members can evaluate.
    expect((await request(app).patch(`/api/v1/evaluations/${submit.body.data.id}`).set(bearer(s.tokens.recruiter)).send({ comments: 'changed', submit: false })).status).toBe(409);
    expect((await request(app).post('/api/v1/evaluations').set(bearer(s.tokens.admin)).send({ interviewId, scores: fullScores(), submit: false })).status).toBe(403);

    // HR admin (not on the panel) can read everything for the application.
    const adminView = await request(app).get(`/api/v1/evaluations?applicationId=${appId}`).set(bearer(s.tokens.admin));
    expect(adminView.body.data[0].evaluations).toHaveLength(2);

    const appView = await request(app).get(`/api/v1/applications/${appId}`).set(bearer(s.tokens.admin));
    expect(appView.body.data.status).toBe('INTERVIEW_COMPLETED');
  });

  it('computes analytics from stored records', async () => {
    const { s } = await shortlistedApplication();
    const overview = await request(app).get('/api/v1/analytics/overview').set(bearer(s.tokens.admin));
    expect(overview.body.data).toMatchObject({ activeJobs: 1, totalApplications: 1, shortlisted: 1, awaitingReview: 0 });
    const pipeline = await request(app).get('/api/v1/analytics/recruitment-pipeline').set(bearer(s.tokens.admin));
    expect(pipeline.body.data.stages.find((x: { status: string }) => x.status === 'SHORTLISTED').count).toBe(1);
    const hiring = await request(app).get('/api/v1/analytics/hiring').set(bearer(s.tokens.admin));
    expect(hiring.body.data.rates.shortlistingRate).toBe(100);
    const jobs = await request(app).get('/api/v1/analytics/jobs').set(bearer(s.tokens.admin));
    expect(jobs.body.data[0].applications).toBe(1);
    const activity = await request(app).get('/api/v1/analytics/activity').set(bearer(s.tokens.admin));
    expect(activity.body.data.length).toBeGreaterThan(0);
  });
});
