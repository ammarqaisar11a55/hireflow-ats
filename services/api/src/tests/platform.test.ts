import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../models/AuditLog.js';
import { Organization } from '../models/Organization.js';
import { RefreshSession } from '../models/RefreshSession.js';
import { devOutbox } from '../services/mail.service.js';
import { app, bearer, createUser, staffSetup, tokenFor } from './helpers.js';

const latestInviteToken = (email: string) => devOutbox().find((m) => m.to === email && /invited/.test(m.subject))?.text.match(/token=([\w-]+)/)?.[1];

async function platformAdmin() {
  const user = await createUser('PLATFORM_ADMIN', null);
  return { user, token: await tokenFor(user.email) };
}

describe('platform administration', () => {
  it('is closed to everyone but platform admins', async () => {
    const s = await staffSetup();
    const candidate = await createUser('CANDIDATE', null);
    for (const token of [s.tokens.admin, s.tokens.recruiter, await tokenFor(candidate.email)]) {
      expect((await request(app).get('/api/v1/platform/organizations').set(bearer(token))).status).toBe(403);
    }
    expect((await request(app).get('/api/v1/platform/organizations')).status).toBe(401);
  });

  it('keeps platform admins out of every recruitment area (default deny)', async () => {
    const s = await staffSetup();
    const { token } = await platformAdmin();
    for (const path of ['/api/v1/applications', '/api/v1/jobs', '/api/v1/candidates', '/api/v1/interviews', '/api/v1/analytics/overview', '/api/v1/audit', '/api/v1/organization', '/api/v1/users', `/api/v1/users/${s.admin._id}`]) {
      const r = await request(app).get(path).set(bearer(token));
      expect(r.status, path).toBe(403);
    }
    const me = await request(app).get('/api/v1/users/me').set(bearer(token));
    expect(me.status).toBe(200);
    expect(me.body.data).toMatchObject({ role: 'PLATFORM_ADMIN', organization: null, home: '/platform' });
  });

  it('creates an organization and invites its first HR admin, who joins it', async () => {
    const { token } = await platformAdmin();
    const bad = await request(app).post('/api/v1/platform/organizations').set(bearer(token)).send({ name: 'Kite Logistics', timezone: 'Mars/Olympus', firstAdmin: { name: 'Nadia Q', email: 'nadia@kite.test' } });
    expect(bad.status).toBe(422);

    const created = await request(app)
      .post('/api/v1/platform/organizations')
      .set(bearer(token))
      .send({ name: 'Kite Logistics', timezone: 'Asia/Karachi', blindScreening: true, firstAdmin: { name: 'Nadia Q', email: 'nadia@kite.test', title: 'People Lead' } });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ name: 'Kite Logistics', slug: 'kite-logistics', timezone: 'Asia/Karachi', hrAdmins: [] });
    expect(created.body.data.invitations).toHaveLength(1);
    expect(created.body.data.invitations[0]).toMatchObject({ email: 'nadia@kite.test', status: 'PENDING' });

    const link = latestInviteToken('nadia@kite.test');
    const preview = await request(app).get(`/api/v1/auth/invitation?token=${link}`);
    expect(preview.body.data).toMatchObject({ email: 'nadia@kite.test', name: 'Nadia Q', role: 'HR_ADMIN', organizationName: 'Kite Logistics' });
    const accept = await request(app).post('/api/v1/auth/accept-invitation').send({ token: link, password: 'KiteAdm1nPass' });
    expect(accept.status).toBe(201);
    expect(accept.body.data.user.name).toBe('Nadia Q');
    expect((await request(app).get(`/api/v1/auth/invitation?token=${link}`)).body.error.code).toBe('INVALID_TOKEN');
    expect(accept.body.data.user).toMatchObject({ role: 'HR_ADMIN', organizationId: created.body.data.id });

    const detail = await request(app).get(`/api/v1/platform/organizations/${created.body.data.id}`).set(bearer(token));
    expect(detail.body.data.hrAdmins).toHaveLength(1);
    expect(detail.body.data.invitations).toHaveLength(0);
    const list = await request(app).get('/api/v1/platform/organizations?q=kite').set(bearer(token));
    expect(list.body.data[0]).toMatchObject({ name: 'Kite Logistics', hrAdmins: { active: 1, pendingInvitations: 0 } });

    const audited = await AuditLog.find({ organizationId: created.body.data.id }).lean();
    expect(audited.map((a) => a.action)).toEqual(expect.arrayContaining(['platform.organization_created', 'user.invited', 'user.invitation_accepted']));
  });

  it('refuses a first HR admin whose email is taken and leaves no organization behind', async () => {
    const s = await staffSetup();
    const { token } = await platformAdmin();
    const r = await request(app).post('/api/v1/platform/organizations').set(bearer(token)).send({ name: 'Ghost Co', timezone: 'UTC', firstAdmin: { name: 'Taken', email: s.admin.email } });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('EMAIL_TAKEN');
    expect(await Organization.exists({ name: 'Ghost Co' })).toBeNull();
  });

  it('revokes and resends HR admin invitations; a revoked link never works', async () => {
    const s = await staffSetup();
    const { token } = await platformAdmin();
    const invited = await request(app).post(`/api/v1/platform/organizations/${s.org._id}/hr-admins`).set(bearer(token)).send({ name: 'Second Admin', email: 'second@acme.test' });
    expect(invited.status).toBe(201);
    const firstLink = latestInviteToken('second@acme.test');
    const inviteId = invited.body.data.invitations[0].id;

    const resent = await request(app).post(`/api/v1/platform/invitations/${inviteId}/resend`).set(bearer(token));
    expect(resent.status).toBe(200);
    const secondLink = latestInviteToken('second@acme.test');
    expect(secondLink).not.toBe(firstLink);
    expect((await request(app).post('/api/v1/auth/accept-invitation').send({ token: firstLink, password: 'Sec0ndAdminPass' })).status).toBe(400);

    const newId = resent.body.data.invitations[0].id;
    const revoked = await request(app).delete(`/api/v1/platform/invitations/${newId}`).set(bearer(token));
    expect(revoked.status).toBe(200);
    expect(revoked.body.data.invitations).toHaveLength(0);
    const tryRevoked = await request(app).post('/api/v1/auth/accept-invitation').send({ token: secondLink, password: 'Sec0ndAdminPass' });
    expect(tryRevoked.status).toBe(400);
    expect(tryRevoked.body.error.code).toBe('INVALID_TOKEN');
  });

  it('never deactivates the last active HR admin, and signs out a deactivated one', async () => {
    const s = await staffSetup();
    const { token } = await platformAdmin();
    const last = await request(app).patch(`/api/v1/platform/hr-admins/${s.admin._id}`).set(bearer(token)).send({ isActive: false });
    expect(last.status).toBe(409);
    expect(last.body.error.code).toBe('LAST_HR_ADMIN');

    const second = await createUser('HR_ADMIN', s.org._id);
    const secondToken = await tokenFor(second.email);
    const off = await request(app).patch(`/api/v1/platform/hr-admins/${second._id}`).set(bearer(token)).send({ isActive: false });
    expect(off.status).toBe(200);
    expect(off.body.data.hrAdmins.find((u: { id: string }) => u.id === String(second._id)).isActive).toBe(false);
    expect((await request(app).get('/api/v1/users/me').set(bearer(secondToken))).status).toBe(401);
    expect(await RefreshSession.countDocuments({ userId: second._id, revokedAt: null })).toBe(0);

    // Only HR admins are managed here: a recruiter is not found.
    expect((await request(app).patch(`/api/v1/platform/hr-admins/${s.recruiter._id}`).set(bearer(token)).send({ isActive: false })).status).toBe(404);
  });
  it('never moves an open invitation from one organization to another', async () => {
    const { token } = await platformAdmin();
    const create = (name: string, email: string) =>
      request(app).post('/api/v1/platform/organizations').set(bearer(token)).send({ name, timezone: 'UTC', blindScreening: false, firstAdmin: { name: 'Sara Ali', email } });
    const first = await create('Harbour Foods', 'sara@harbour.test');
    expect(first.status).toBe(201);

    // Same email for a second organization: refused, and nothing is created.
    const before = await Organization.countDocuments();
    const second = await create('Dock Supplies', 'sara@harbour.test');
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('EMAIL_INVITED');
    expect(second.body.error.message).toContain('Harbour Foods');
    expect(await Organization.countDocuments()).toBe(before);

    // Inviting her as an extra HR admin of another organization is refused too.
    const other = await create('Dock Supplies', 'omar@dock.test');
    const invite = await request(app).post(`/api/v1/platform/organizations/${other.body.data.id}/hr-admins`).set(bearer(token)).send({ name: 'Sara Ali', email: 'sara@harbour.test' });
    expect(invite.status).toBe(409);
    expect(invite.body.error.code).toBe('EMAIL_INVITED');

    // The first organization still has its invitation, and Resend within it still works.
    const harbour = await request(app).get(`/api/v1/platform/organizations/${first.body.data.id}`).set(bearer(token));
    expect(harbour.body.data.invitations.map((i: { email: string }) => i.email)).toEqual(['sara@harbour.test']);
    const resend = await request(app).post(`/api/v1/platform/invitations/${harbour.body.data.invitations[0].id}/resend`).set(bearer(token));
    expect(resend.status).toBe(200);
    expect(resend.body.data.invitations).toHaveLength(1);
  });
});
