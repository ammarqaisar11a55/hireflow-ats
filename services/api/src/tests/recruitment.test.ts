import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { Application } from '../models/Application.js';
import { AuditLog } from '../models/AuditLog.js';
import { app, bearer, createUser, publishedJob, staffSetup, tokenFor } from './helpers.js';

async function applyAs(candidateToken: string, jobId: string) {
  return request(app).post('/api/v1/applications').set(bearer(candidateToken)).send({ jobId });
}

describe('jobs and role-based access', () => {
  it('lets recruiters create, publish, unpublish and archive vacancies; candidates see only open ones', async () => {
    const s = await staffSetup();
    const cand = await createUser('CANDIDATE', null);
    const cToken = await tokenFor(cand.email);
    const create = await request(app)
      .post('/api/v1/jobs')
      .set(bearer(s.tokens.recruiter))
      .send({
        title: 'Data Analyst',
        description: 'Analyse recruitment and workforce data for decision makers.',
        requiredSkills: ['SQL', 'Excel', 'sql'],
        location: 'Karachi',
        employmentType: 'FULL_TIME',
        assignedHiringManagers: [String(s.manager._id)],
      });
    expect(create.status).toBe(201);
    expect(create.body.data.status).toBe('DRAFT');
    expect(create.body.data.requiredSkills).toEqual(['SQL', 'Excel']);
    const id = create.body.data.id;
    expect((await request(app).get(`/api/v1/jobs/${id}`).set(bearer(cToken))).status).toBe(404);
    expect((await request(app).post(`/api/v1/jobs/${id}/publish`).set(bearer(s.tokens.recruiter))).body.data.status).toBe('PUBLISHED');
    const list = await request(app).get('/api/v1/jobs?q=analyst').set(bearer(cToken));
    expect(list.body.data.map((j: { id: string }) => j.id)).toContain(id);
    expect((await request(app).post(`/api/v1/jobs/${id}/unpublish`).set(bearer(s.tokens.recruiter))).body.data.status).toBe('UNPUBLISHED');
    expect((await request(app).get('/api/v1/jobs').set(bearer(cToken))).body.data).toHaveLength(0);
    const del = await request(app).delete(`/api/v1/jobs/${id}`).set(bearer(s.tokens.recruiter));
    expect(del.body.data).toEqual({ deleted: false, archived: true });
    expect(await AuditLog.countDocuments({ resourceId: id })).toBeGreaterThanOrEqual(4);
  });

  it('enforces RBAC on the server, not only in the UI', async () => {
    const s = await staffSetup();
    const cand = await createUser('CANDIDATE', null);
    const cToken = await tokenFor(cand.email);
    const body = { title: 'X role', description: 'A description that is long enough.', location: 'Remote', employmentType: 'CONTRACT' };
    expect((await request(app).post('/api/v1/jobs').set(bearer(cToken)).send(body)).status).toBe(403);
    expect((await request(app).post('/api/v1/jobs').set(bearer(s.tokens.manager)).send(body)).status).toBe(403);
    expect((await request(app).get('/api/v1/audit').set(bearer(s.tokens.recruiter))).status).toBe(403);
    expect((await request(app).get('/api/v1/audit').set(bearer(s.tokens.admin))).status).toBe(200);
    expect((await request(app).get('/api/v1/analytics/overview').set(bearer(cToken))).status).toBe(403);
    expect((await request(app).get('/api/v1/candidates').set(bearer(cToken))).status).toBe(403);
  });

  it('isolates organizations from each other', async () => {
    const a = await staffSetup('Org A');
    const b = await staffSetup('Org B');
    const job = await publishedJob(a.org._id, a.recruiter._id);
    const cand = await createUser('CANDIDATE', null);
    const applied = await applyAs(await tokenFor(cand.email), String(job._id));
    const appId = applied.body.data.id;
    expect((await request(app).get(`/api/v1/jobs/${job._id}`).set(bearer(b.tokens.admin))).status).toBe(404);
    expect((await request(app).get(`/api/v1/applications/${appId}`).set(bearer(b.tokens.admin))).status).toBe(404);
    expect((await request(app).patch(`/api/v1/applications/${appId}/status`).set(bearer(b.tokens.recruiter)).send({ status: 'UNDER_REVIEW' })).status).toBe(404);
    expect((await request(app).get(`/api/v1/candidates/${cand._id}`).set(bearer(b.tokens.admin))).status).toBe(404);
    expect((await request(app).get('/api/v1/applications').set(bearer(b.tokens.admin))).body.data).toHaveLength(0);
    expect((await request(app).get('/api/v1/analytics/overview').set(bearer(b.tokens.admin))).body.data.totalApplications).toBe(0);
    expect((await request(app).get('/api/v1/analytics/overview').set(bearer(a.tokens.admin))).body.data.totalApplications).toBe(1);
  });

  it('limits hiring managers to vacancies they are assigned to', async () => {
    const s = await staffSetup();
    const assigned = await publishedJob(s.org._id, s.recruiter._id, [s.manager._id]);
    const other = await publishedJob(s.org._id, s.recruiter._id, [], { title: 'Other role' });
    const list = await request(app).get('/api/v1/jobs').set(bearer(s.tokens.manager));
    expect(list.body.data.map((j: { id: string }) => j.id)).toEqual([String(assigned._id)]);
    expect((await request(app).get(`/api/v1/jobs/${other._id}`).set(bearer(s.tokens.manager))).status).toBe(404);
  });
});

describe('applications and the pipeline', () => {
  it('accepts an application, scores it for screening support and blocks duplicates', async () => {
    const s = await staffSetup();
    const job = await publishedJob(s.org._id, s.recruiter._id, [s.manager._id]);
    const cand = await createUser('CANDIDATE', null);
    const token = await tokenFor(cand.email);
    const res = await applyAs(token, String(job._id));
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('APPLIED');
    const dup = await applyAs(token, String(job._id));
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE_APPLICATION');
    const staffView = await request(app).get(`/api/v1/applications/${res.body.data.id}`).set(bearer(s.tokens.recruiter));
    expect(staffView.body.data.screening.score).toBeGreaterThan(0);
    expect(staffView.body.data.screening.breakdown.skills.missing).toContain('docker');
    // The candidate never sees internal screening data.
    expect(res.body.data.screening).toBeUndefined();
  });

  it('never rejects automatically, even with a very low match score', async () => {
    const s = await staffSetup();
    const job = await publishedJob(s.org._id, s.recruiter._id, [], { requiredSkills: ['Rust', 'Haskell', 'Erlang', 'Elixir'], experienceRequirements: { minYears: 20 }, educationRequirements: { minLevel: 'DOCTORATE' } });
    const cand = await createUser('CANDIDATE', null);
    const res = await applyAs(await tokenFor(cand.email), String(job._id));
    const stored = await Application.findById(res.body.data.id).lean();
    expect((stored!.screeningData as { score: number }).score).toBeLessThan(30);
    expect(stored!.status).toBe('APPLIED');
    expect(stored!.statusHistory).toHaveLength(1);
  });

  it('requires a verified email before applying', async () => {
    const s = await staffSetup();
    const job = await publishedJob(s.org._id, s.recruiter._id);
    const cand = await createUser('CANDIDATE', null, { isVerified: false });
    const res = await applyAs(await tokenFor(cand.email), String(job._id));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('enforces valid transitions, records history and human decisions with justification', async () => {
    const s = await staffSetup();
    const job = await publishedJob(s.org._id, s.recruiter._id, [s.manager._id]);
    const cand = await createUser('CANDIDATE', null);
    const cToken = await tokenFor(cand.email);
    const id = (await applyAs(cToken, String(job._id))).body.data.id;
    const move = (token: string, status: string, extra: Record<string, unknown> = {}) =>
      request(app).patch(`/api/v1/applications/${id}/status`).set(bearer(token)).send({ status, ...extra });

    const skip = await move(s.tokens.recruiter, 'HIRED');
    expect(skip.status).toBe(409);
    expect(skip.body.error.code).toBe('INVALID_TRANSITION');
    expect((await move(s.tokens.recruiter, 'UNDER_REVIEW')).status).toBe(200);
    // Hiring managers cannot move applications back into screening stages.
    expect((await move(s.tokens.manager, 'APPLIED')).status).toBe(403);
    expect((await move(s.tokens.otherManager, 'SHORTLISTED')).status).toBe(404);
    const shortlisted = await move(s.tokens.manager, 'SHORTLISTED', { reason: 'Strong API design examples in the portfolio' });
    expect(shortlisted.status).toBe(200);
    const stale = await move(s.tokens.recruiter, 'REJECTED', { expectedVersion: 0 });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('STALE_VERSION');
    const needsInterview = await move(s.tokens.recruiter, 'INTERVIEW_SCHEDULED');
    expect(needsInterview.body.error.code).toBe('INTERVIEW_REQUIRED');
    // A final decision without its justification is refused and changes nothing.
    const unexplained = await move(s.tokens.manager, 'OFFERED', { reason: '  ' });
    expect(unexplained.status).toBe(422);
    expect(unexplained.body.error.code).toBe('REASON_REQUIRED');
    const offered = await move(s.tokens.manager, 'OFFERED', { reason: 'Panel agreed after reviewing the work sample' });
    expect(offered.status).toBe(200);
    expect(offered.body.data.decision).toMatchObject({ outcome: 'OFFERED', justification: 'Panel agreed after reviewing the work sample' });
    const hired = await move(s.tokens.manager, 'HIRED', { reason: 'Candidate accepted the written offer' });
    expect(hired.body.data.statusHistory.map((h: { to: string }) => h.to)).toEqual(['APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'OFFERED', 'HIRED']);
    expect(hired.body.data.statusHistory.every((h: { automatic: boolean }, i: number) => i === 0 || h.automatic === false)).toBe(true);
    const decisions = await AuditLog.find({ action: 'application.decision_recorded', resourceId: id }).lean();
    expect(decisions).toHaveLength(2);
    expect(decisions[0].metadata).toMatchObject({ humanDecision: true });
    const candView = await request(app).get(`/api/v1/applications/${id}`).set(bearer(cToken));
    expect(candView.body.data.status).toBe('HIRED');
    expect(JSON.stringify(candView.body.data)).not.toContain('Panel agreed');
  });

  it('lets candidates withdraw, and only candidates', async () => {
    const s = await staffSetup();
    const job = await publishedJob(s.org._id, s.recruiter._id);
    const cand = await createUser('CANDIDATE', null);
    const cToken = await tokenFor(cand.email);
    const id = (await applyAs(cToken, String(job._id))).body.data.id;
    expect((await request(app).patch(`/api/v1/applications/${id}/status`).set(bearer(s.tokens.recruiter)).send({ status: 'WITHDRAWN' })).status).toBe(400);
    const other = await createUser('CANDIDATE', null);
    expect((await request(app).post(`/api/v1/applications/${id}/withdraw`).set(bearer(await tokenFor(other.email))).send({})).status).toBe(404);
    const w = await request(app).post(`/api/v1/applications/${id}/withdraw`).set(bearer(cToken)).send({ reason: 'Accepted another offer' });
    expect(w.body.data.status).toBe('WITHDRAWN');
    // Re-applying after withdrawal is blocked unless the job allows it.
    expect((await applyAs(cToken, String(job._id))).status).toBe(409);
  });

  it('hides identity during blind screening and audits authorised reveals', async () => {
    const s = await staffSetup('Blind Org', { blindScreening: true });
    const job = await publishedJob(s.org._id, s.recruiter._id, [s.manager._id]);
    const cand = await createUser('CANDIDATE', null, { name: 'Identifiable Person' });
    const id = (await applyAs(await tokenFor(cand.email), String(job._id))).body.data.id;
    const view = await request(app).get(`/api/v1/applications/${id}`).set(bearer(s.tokens.recruiter));
    expect(view.body.data.blind).toBe(true);
    expect(view.body.data.candidate.name).toBeNull();
    expect(view.body.data.candidate.email).toBeNull();
    expect(view.body.data.candidate.referenceId).toMatch(/^CAND-/);
    expect(JSON.stringify(view.body.data)).not.toContain('Identifiable Person');
    const list = await request(app).get('/api/v1/applications?q=Identifiable').set(bearer(s.tokens.recruiter));
    expect(list.body.data).toHaveLength(0);
    expect((await request(app).post(`/api/v1/applications/${id}/reveal-identity`).set(bearer(s.tokens.manager)).send({ reason: 'Need to check references' })).status).toBe(403);
    const reveal = await request(app).post(`/api/v1/applications/${id}/reveal-identity`).set(bearer(s.tokens.recruiter)).send({ reason: 'Scheduling requires contact details' });
    expect(reveal.body.data.candidate.name).toBe('Identifiable Person');
    expect(await AuditLog.countDocuments({ action: 'application.identity_revealed', resourceId: id })).toBe(1);
  });

  it('shows identity once a candidate is past initial screening', async () => {
    const s = await staffSetup('Blind Org 2', { blindScreening: true });
    const job = await publishedJob(s.org._id, s.recruiter._id);
    const cand = await createUser('CANDIDATE', null, { name: 'Later Visible' });
    const id = (await applyAs(await tokenFor(cand.email), String(job._id))).body.data.id;
    await request(app).patch(`/api/v1/applications/${id}/status`).set(bearer(s.tokens.recruiter)).send({ status: 'SHORTLISTED' });
    const view = await request(app).get(`/api/v1/applications/${id}`).set(bearer(s.tokens.recruiter));
    expect(view.body.data.blind).toBe(false);
    expect(view.body.data.candidate.name).toBe('Later Visible');
  });
});
