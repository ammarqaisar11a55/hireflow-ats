import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../models/AuditLog.js';
import { app, bearer, createUser, makeDocx, makePdf, publishedJob, SAMPLE_RESUME, staffSetup, tokenFor } from './helpers.js';

const upload = (token: string, buf: Buffer, name: string) =>
  request(app).post('/api/v1/resumes/upload').set(bearer(token)).attach('file', buf, { filename: name, contentType: 'application/octet-stream' });

describe('resume storage and privacy', () => {
  it('uploads and parses PDF and DOCX resumes, storing them privately', async () => {
    const cand = await createUser('CANDIDATE', null);
    const token = await tokenFor(cand.email);
    const pdf = await upload(token, makePdf(SAMPLE_RESUME), 'cv.pdf');
    expect(pdf.status).toBe(201);
    expect(pdf.body.data.parsedData.skills).toContain('typescript');
    expect(pdf.body.data.isDefault).toBe(true);
    const docx = await upload(token, await makeDocx(SAMPLE_RESUME), 'cv.docx');
    expect(docx.status).toBe(201);
    expect(docx.body.data.parsedData.experience.length).toBe(2);
    expect(JSON.stringify(pdf.body)).not.toContain('storageKey');
    const mine = await request(app).get('/api/v1/resumes/mine').set(bearer(token));
    expect(mine.body.data).toHaveLength(2);
  });

  it('rejects files that are not really PDF or DOCX', async () => {
    const cand = await createUser('CANDIDATE', null);
    const token = await tokenFor(cand.email);
    const fake = await upload(token, Buffer.from('#!/bin/sh\necho not a resume'), 'resume.pdf');
    expect(fake.status).toBe(415);
    const none = await request(app).post('/api/v1/resumes/upload').set(bearer(token));
    expect(none.status).toBe(400);
  });

  it('serves resumes only through short-lived signed links after an access check', async () => {
    const s = await staffSetup('Privacy Org', { blindScreening: true });
    const job = await publishedJob(s.org._id, s.recruiter._id);
    const cand = await createUser('CANDIDATE', null);
    const cToken = await tokenFor(cand.email);
    const resumeId = (await upload(cToken, makePdf(SAMPLE_RESUME), 'cv.pdf')).body.data.id;
    const other = await createUser('CANDIDATE', null);
    expect((await request(app).get(`/api/v1/resumes/${resumeId}/download`).set(bearer(await tokenFor(other.email)))).status).toBe(404);
    // Staff cannot see resumes of people who have not applied to their organization.
    expect((await request(app).get(`/api/v1/resumes/${resumeId}/download`).set(bearer(s.tokens.recruiter))).status).toBe(404);

    const appId = (await request(app).post('/api/v1/applications').set(bearer(cToken)).send({ jobId: String(job._id) })).body.data.id;
    const blind = await request(app).get(`/api/v1/resumes/${resumeId}/download`).set(bearer(s.tokens.recruiter));
    expect(blind.status).toBe(403);
    expect(blind.body.error.code).toBe('BLIND_SCREENING');

    await request(app).post(`/api/v1/applications/${appId}/reveal-identity`).set(bearer(s.tokens.recruiter)).send({ reason: 'Verify employment history' });
    const link = await request(app).get(`/api/v1/resumes/${resumeId}/download`).set(bearer(s.tokens.recruiter));
    expect(link.status).toBe(200);
    const path = new URL(link.body.data.url).pathname;
    const file = await request(app).get(path);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('application/pdf');
    expect(file.headers['cache-control']).toContain('no-store');
    const tampered = await request(app).get(path.replace(/.$/, (c) => (c === 'a' ? 'b' : 'a')));
    expect(tampered.status).toBe(403);
    expect(await AuditLog.countDocuments({ action: 'resume.accessed' })).toBe(1);
  });

  it('prevents deleting a resume attached to an active application', async () => {
    const s = await staffSetup();
    const job = await publishedJob(s.org._id, s.recruiter._id);
    const cand = await createUser('CANDIDATE', null);
    const token = await tokenFor(cand.email);
    const resumeId = (await upload(token, makePdf(SAMPLE_RESUME), 'cv.pdf')).body.data.id;
    await request(app).post('/api/v1/applications').set(bearer(token)).send({ jobId: String(job._id) });
    const del = await request(app).delete(`/api/v1/resumes/${resumeId}`).set(bearer(token));
    expect(del.status).toBe(409);
  });

  it('keeps contact details a client does not send, and clears the ones sent empty', async () => {
    const cand = await createUser('CANDIDATE', null);
    const token = await tokenFor(cand.email);
    const save = (contactInformation: Record<string, string>) => request(app).patch('/api/v1/candidates/me').set(bearer(token)).send({ contactInformation });
    // The website saves all four; Android 1.4.0 and earlier knew only phone and location.
    await save({ phone: '0300 1234567', location: 'Lahore', linkedinUrl: 'https://linkedin.com/in/demo', portfolioUrl: 'https://demo.example' });
    const fromPhone = await save({ phone: '0300 7654321', location: 'Karachi' });
    expect(fromPhone.status).toBe(200);
    expect(fromPhone.body.data.contactInformation).toMatchObject({ phone: '0300 7654321', location: 'Karachi', linkedinUrl: 'https://linkedin.com/in/demo', portfolioUrl: 'https://demo.example' });
    const cleared = await save({ linkedinUrl: '' });
    expect(cleared.body.data.contactInformation.linkedinUrl || null).toBeNull();
    expect(cleared.body.data.contactInformation.portfolioUrl).toBe('https://demo.example');
  });

  it('lets candidates erase their account and data', async () => {
    const cand = await createUser('CANDIDATE', null);
    const token = await tokenFor(cand.email);
    await upload(token, makePdf(SAMPLE_RESUME), 'cv.pdf');
    expect((await request(app).delete('/api/v1/candidates/me').set(bearer(token))).status).toBe(204);
    expect((await request(app).get('/api/v1/users/me').set(bearer(token))).status).toBe(401);
  });
});
