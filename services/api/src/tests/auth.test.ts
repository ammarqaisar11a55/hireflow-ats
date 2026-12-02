import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { RefreshSession } from '../models/RefreshSession.js';
import { User } from '../models/User.js';
import { devOutbox } from '../services/mail.service.js';
import { app, bearer, createOrg, createUser, PASSWORD, tokenFor } from './helpers.js';

const register = (email = 'new.candidate@test.local', client?: 'android') =>
  request(app)
    .post('/api/v1/auth/register')
    .set(client ? { 'X-Client-Type': client } : {})
    .send({ name: 'New Candidate', email, password: 'Val1dPassword' });

const tokenFromMail = (subject: RegExp) => {
  const msg = devOutbox().find((m) => subject.test(m.subject));
  return msg?.text.match(/token=([\w-]+)/)?.[1];
};

describe('authentication', () => {
  it('registers candidates only, sets an HttpOnly refresh cookie for web and hides the token', async () => {
    const res = await register();
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('CANDIDATE');
    expect(res.body.data.refreshToken).toBeUndefined();
    const cookie = res.headers['set-cookie'][0] as string;
    expect(cookie).toMatch(/hf_refresh=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    const stored = await User.findOne({ email: 'new.candidate@test.local' }).select('+passwordHash').lean();
    expect(stored!.passwordHash).not.toContain('Val1dPassword');
  });

  it('rejects weak passwords and duplicate emails', async () => {
    const weak = await request(app).post('/api/v1/auth/register').send({ name: 'X Y', email: 'a@test.local', password: 'short' });
    expect(weak.status).toBe(422);
    await register('dup@test.local');
    const dup = await register('dup@test.local');
    expect(dup.status).toBe(409);
  });

  it('ignores attempts to self-register as staff', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ name: 'Sneaky', email: 'sneaky@test.local', password: 'Val1dPassword', role: 'HR_ADMIN' });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('CANDIDATE');
  });

  it('returns the refresh token in the body for Android clients', async () => {
    const res = await register('android@test.local', 'android');
    expect(res.body.data.refreshToken).toBeTruthy();
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('rejects wrong credentials without revealing which part was wrong', async () => {
    const org = await createOrg();
    const u = await createUser('RECRUITER', org._id);
    const bad = await request(app).post('/api/v1/auth/login').send({ email: u.email, password: 'WrongPass123' });
    const missing = await request(app).post('/api/v1/auth/login').send({ email: 'nobody@test.local', password: 'WrongPass123' });
    expect(bad.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(bad.body.error.message).toBe(missing.body.error.message);
  });

  it('rotates refresh tokens and revokes the family when an old token is reused', async () => {
    const org = await createOrg();
    const u = await createUser('RECRUITER', org._id);
    const login = await request(app).post('/api/v1/auth/login').set('X-Client-Type', 'android').send({ email: u.email, password: PASSWORD });
    const first = login.body.data.refreshToken;
    const r1 = await request(app).post('/api/v1/auth/refresh').set('X-Client-Type', 'android').send({ refreshToken: first });
    expect(r1.status).toBe(200);
    const second = r1.body.data.refreshToken;
    expect(second).not.toBe(first);
    const reuse = await request(app).post('/api/v1/auth/refresh').set('X-Client-Type', 'android').send({ refreshToken: first });
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('SESSION_REUSED');
    const afterTheft = await request(app).post('/api/v1/auth/refresh').set('X-Client-Type', 'android').send({ refreshToken: second });
    expect(afterTheft.status).toBe(401);
    expect(await RefreshSession.countDocuments({ userId: u._id, revokedAt: null })).toBe(0);
  });

  it('refreshes web sessions from the cookie and logs out', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({ name: 'Web User', email: 'web@test.local', password: 'Val1dPassword' });
    const r = await agent.post('/api/v1/auth/refresh').send({});
    expect(r.status).toBe(200);
    expect(r.body.data.accessToken).toBeTruthy();
    const out = await agent.post('/api/v1/auth/logout').send({});
    expect(out.status).toBe(204);
    const again = await agent.post('/api/v1/auth/refresh').send({});
    expect(again.status).toBe(401);
  });

  it('verifies email with a single-use token', async () => {
    const res = await register('verify@test.local');
    expect(res.body.data.user.isVerified).toBe(false);
    const token = tokenFromMail(/Confirm your email/);
    expect(token).toBeTruthy();
    const ok = await request(app).post('/api/v1/auth/verify-email').send({ token });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.isVerified).toBe(true);
    const reuse = await request(app).post('/api/v1/auth/verify-email').send({ token });
    expect(reuse.status).toBe(400);
  });

  it('resets a password, revoking existing sessions, without disclosing unknown emails', async () => {
    const org = await createOrg();
    const u = await createUser('RECRUITER', org._id);
    const token = await tokenFor(u.email);
    const unknown = await request(app).post('/api/v1/auth/forgot-password').send({ email: 'ghost@test.local' });
    const known = await request(app).post('/api/v1/auth/forgot-password').send({ email: u.email });
    expect(unknown.status).toBe(202);
    expect(known.status).toBe(202);
    expect(unknown.body).toEqual(known.body);
    const reset = tokenFromMail(/Reset your HireFlow password/);
    const done = await request(app).post('/api/v1/auth/reset-password').send({ token: reset, password: 'BrandNewPass9' });
    expect(done.status).toBe(200);
    expect(await RefreshSession.countDocuments({ userId: u._id, revokedAt: null })).toBe(0);
    const oldLogin = await request(app).post('/api/v1/auth/login').send({ email: u.email, password: PASSWORD });
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(app).post('/api/v1/auth/login').send({ email: u.email, password: 'BrandNewPass9' });
    expect(newLogin.status).toBe(200);
    // Access tokens remain verifiable until expiry, but the account still resolves.
    expect((await request(app).get('/api/v1/users/me').set(bearer(token))).status).toBe(200);
  });

  it('lets HR admins invite staff, who join the inviting organization', async () => {
    const org = await createOrg();
    const admin = await createUser('HR_ADMIN', org._id);
    const recruiter = await createUser('RECRUITER', org._id);
    const forbidden = await request(app).post('/api/v1/users/invitations').set(bearer(await tokenFor(recruiter.email))).send({ email: 'hm@test.local', name: 'New Manager', role: 'HIRING_MANAGER' });
    expect(forbidden.status).toBe(403);
    const invite = await request(app).post('/api/v1/users/invitations').set(bearer(await tokenFor(admin.email))).send({ email: 'hm@test.local', name: 'New Manager', role: 'HIRING_MANAGER' });
    expect(invite.status).toBe(201);
    const token = tokenFromMail(/invited/);
    const accept = await request(app).post('/api/v1/auth/accept-invitation').send({ token, password: 'Manag3rPassword' });
    expect(accept.status).toBe(201);
    expect(accept.body.data.user).toMatchObject({ role: 'HIRING_MANAGER', organizationId: String(org._id) });
  });

  it('blocks deactivated accounts immediately', async () => {
    const org = await createOrg();
    const admin = await createUser('HR_ADMIN', org._id);
    const r = await createUser('RECRUITER', org._id);
    const rToken = await tokenFor(r.email);
    const res = await request(app).patch(`/api/v1/users/${r._id}`).set(bearer(await tokenFor(admin.email))).send({ isActive: false });
    expect(res.status).toBe(200);
    expect((await request(app).get('/api/v1/users/me').set(bearer(rToken))).status).toBe(401);
  });

  it('requires a valid bearer token', async () => {
    expect((await request(app).get('/api/v1/users/me')).status).toBe(401);
    expect((await request(app).get('/api/v1/users/me').set(bearer('not-a-jwt'))).status).toBe(401);
  });
});
