import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import type { Types } from 'mongoose';
import { env } from '../config/env.js';
import type { Role } from '../domain/constants.js';
import { ActionToken } from '../models/ActionToken.js';
import { CandidateProfile } from '../models/CandidateProfile.js';
import { Organization } from '../models/Organization.js';
import { User, type UserDoc } from '../models/User.js';
import { candidateReference, randomToken, sha256 } from '../utils/crypto.js';
import { AppError, badRequest, conflict, unauthorized } from '../utils/errors.js';
import { audit } from './audit.service.js';
import { mailTemplates, sendMail } from './mail.service.js';
import { issueSession, revokeAllSessions, rotateSession, type IssuedTokens } from './token.service.js';

const BCRYPT_ROUNDS = env.NODE_ENV === 'test' ? 4 : 12;
// Constant-time defence: compare against a dummy hash when the user does not exist.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 4);

export async function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, BCRYPT_ROUNDS);
}

export function publicUser(user: Pick<UserDoc, '_id' | 'name' | 'email' | 'role' | 'organizationId' | 'isVerified' | 'isActive'> & { title?: string | null; createdAt?: Date; lastLoginAt?: Date | null }) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId ? String(user.organizationId) : null,
    title: user.title ?? null,
    isVerified: user.isVerified,
    isActive: user.isActive,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt ?? null,
  };
}

async function createActionToken(input: {
  purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET' | 'INVITATION';
  ttlMs: number;
  userId?: Types.ObjectId;
  email?: string;
  organizationId?: Types.ObjectId;
  role?: string;
  name?: string;
  invitedBy?: Types.ObjectId;
}): Promise<string> {
  const token = randomToken(32);
  await ActionToken.create({ ...input, hashedToken: sha256(token), expiresAt: new Date(Date.now() + input.ttlMs) });
  return token;
}

async function consumeActionToken(token: string, purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET' | 'INVITATION') {
  const doc = await ActionToken.findOneAndUpdate(
    { hashedToken: sha256(token), purpose, usedAt: null, expiresAt: { $gt: new Date() } },
    { usedAt: new Date() },
    { new: true },
  );
  if (!doc) throw new AppError(400, 'INVALID_TOKEN', 'This link is invalid or has expired. Request a new one.');
  return doc;
}

export async function sendVerificationEmail(user: { _id: Types.ObjectId; name: string; email: string }): Promise<void> {
  const token = await createActionToken({ purpose: 'EMAIL_VERIFICATION', ttlMs: 48 * 3600 * 1000, userId: user._id });
  await sendMail({ to: user.email, ...mailTemplates.verifyEmail(user.name, `${env.WEB_APP_URL}/verify-email?token=${token}`) });
}

/** Public registration creates candidate accounts only. Staff join by invitation. */
export async function registerCandidate(input: { name: string; email: string; password: string }, req: Request) {
  const existing = await User.exists({ email: input.email });
  if (existing) throw conflict('An account with this email already exists. Sign in or reset your password.', 'EMAIL_TAKEN');
  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash: await hashPassword(input.password),
    role: 'CANDIDATE',
    organizationId: null,
    isVerified: false,
  });
  await CandidateProfile.create({ userId: user._id, referenceId: candidateReference(), skills: [] });
  await sendVerificationEmail(user);
  await audit({ actorId: user._id, actorRole: 'CANDIDATE', action: 'auth.register', resourceType: 'User', resourceId: user._id, req });
  const tokens = await issueSession(user, req);
  return { user: publicUser(user), tokens };
}

export async function login(input: { email: string; password: string }, req: Request): Promise<{ user: ReturnType<typeof publicUser>; tokens: IssuedTokens }> {
  const user = await User.findOne({ email: input.email, deletedAt: null }).select('+passwordHash');
  const ok = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) {
    await audit({ action: 'auth.login_failed', resourceType: 'User', resourceId: user?._id ?? null, organizationId: user?.organizationId ?? null, metadata: { email: input.email }, req });
    throw new AppError(401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.');
  }
  if (!user.isActive) throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been deactivated. Contact your HR administrator.');
  user.lastLoginAt = new Date();
  await user.save();
  const tokens = await issueSession(user, req);
  await audit({ actorId: user._id, actorRole: user.role, organizationId: user.organizationId, action: 'auth.login', resourceType: 'User', resourceId: user._id, req });
  return { user: publicUser(user), tokens };
}

export async function refresh(presented: string, req: Request) {
  const { tokens, userId } = await rotateSession(presented, req, async (id) => {
    const u = await User.findOne({ _id: id, isActive: true, deletedAt: null }).select('role organizationId').lean();
    return u ? { _id: u._id, role: u.role as Role, organizationId: u.organizationId ?? null } : null;
  });
  const user = await User.findById(userId);
  if (!user) throw unauthorized();
  return { user: publicUser(user), tokens };
}

export async function forgotPassword(emailAddr: string, req: Request): Promise<void> {
  const user = await User.findOne({ email: emailAddr, isActive: true, deletedAt: null });
  // Always respond the same way so that account existence is not disclosed.
  if (!user) return;
  const token = await createActionToken({ purpose: 'PASSWORD_RESET', ttlMs: 3600 * 1000, userId: user._id });
  await sendMail({ to: user.email, ...mailTemplates.resetPassword(user.name, `${env.WEB_APP_URL}/reset-password?token=${token}`) });
  await audit({ actorId: user._id, actorRole: user.role, organizationId: user.organizationId, action: 'auth.password_reset_requested', resourceType: 'User', resourceId: user._id, req });
}

export async function resetPassword(input: { token: string; password: string }, req: Request): Promise<void> {
  const record = await consumeActionToken(input.token, 'PASSWORD_RESET');
  const user = await User.findById(record.userId);
  if (!user || !user.isActive) throw badRequest('This account cannot be reset.');
  user.passwordHash = await hashPassword(input.password);
  user.passwordChangedAt = new Date();
  user.isVerified = true; // proving control of the mailbox also verifies it
  await user.save();
  await revokeAllSessions(user._id);
  await audit({ actorId: user._id, actorRole: user.role, organizationId: user.organizationId, action: 'auth.password_reset', resourceType: 'User', resourceId: user._id, req });
}

export async function changePassword(userId: Types.ObjectId, input: { currentPassword: string; newPassword: string }, req: Request) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw unauthorized();
  if (!(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
    throw new AppError(400, 'INVALID_CREDENTIALS', 'The current password is incorrect.');
  }
  user.passwordHash = await hashPassword(input.newPassword);
  user.passwordChangedAt = new Date();
  await user.save();
  await revokeAllSessions(user._id);
  await audit({ action: 'auth.password_changed', resourceType: 'User', resourceId: user._id, req });
}

export async function verifyEmail(token: string, req: Request) {
  const record = await consumeActionToken(token, 'EMAIL_VERIFICATION');
  const user = await User.findByIdAndUpdate(record.userId, { isVerified: true }, { new: true });
  if (!user) throw badRequest('This account no longer exists.');
  await audit({ actorId: user._id, actorRole: user.role, organizationId: user.organizationId, action: 'auth.email_verified', resourceType: 'User', resourceId: user._id, req });
  return publicUser(user);
}

/**
 * One person, one open invitation. Re-inviting within the same organization replaces the earlier link
 * (that is how Resend works), but an open invitation to another organization is never silently
 * withdrawn: the caller is told where it is, so it can be revoked there on purpose.
 */
export async function assertNotInvitedElsewhere(email: string, organizationId?: Types.ObjectId) {
  const open = await ActionToken.findOne({
    purpose: 'INVITATION', email, usedAt: null, expiresAt: { $gt: new Date() },
    ...(organizationId ? { organizationId: { $ne: organizationId } } : {}),
  }).lean();
  if (!open) return;
  const org = open.organizationId ? await Organization.findById(open.organizationId).select('name').lean() : null;
  throw conflict(
    `This email already has an open invitation to ${org?.name ?? 'another organization'}. Revoke that invitation first, or use a different email.`,
    'EMAIL_INVITED',
  );
}

export async function inviteStaff(
  input: { email: string; name: string; role: 'HR_ADMIN' | 'RECRUITER' | 'HIRING_MANAGER'; title?: string },
  inviter: { userId: Types.ObjectId; organizationId: Types.ObjectId },
  req: Request,
) {
  if (await User.exists({ email: input.email })) throw conflict('A user with this email already exists.', 'EMAIL_TAKEN');
  const org = await Organization.findById(inviter.organizationId);
  if (!org) throw badRequest('Organization not found.');
  await assertNotInvitedElsewhere(input.email, org._id);
  await ActionToken.updateMany({ purpose: 'INVITATION', email: input.email, usedAt: null }, { usedAt: new Date() });
  const token = await createActionToken({
    purpose: 'INVITATION',
    ttlMs: 7 * 24 * 3600 * 1000,
    email: input.email,
    organizationId: org._id,
    role: input.role,
    name: input.name,
    invitedBy: inviter.userId,
  });
  await sendMail({ to: input.email, ...mailTemplates.invitation(org.name, input.role.replace('_', ' ').toLowerCase(), `${env.WEB_APP_URL}/accept-invitation?token=${token}`) });
  await audit({ organizationId: org._id, action: 'user.invited', resourceType: 'Invitation', newValues: { email: input.email, role: input.role }, req });
  return { email: input.email, role: input.role, name: input.name };
}

/** What an invitation link is for, so the acceptance page can greet and prefill. Never reveals anything beyond the invitee's own details. */
export async function previewInvitation(token: string) {
  const record = await ActionToken.findOne({ hashedToken: sha256(token), purpose: 'INVITATION', usedAt: null, expiresAt: { $gt: new Date() } }).lean();
  if (!record) throw new AppError(400, 'INVALID_TOKEN', 'This invitation link is invalid, was replaced by a newer one, or has expired. Ask the person who invited you for a new link.');
  const org = record.organizationId ? await Organization.findById(record.organizationId).select('name').lean() : null;
  return { email: record.email, name: record.name ?? null, role: record.role, organizationName: org?.name ?? null, expiresAt: record.expiresAt };
}

export async function acceptInvitation(input: { token: string; name?: string; password: string }, req: Request) {
  const record = await consumeActionToken(input.token, 'INVITATION');
  if (await User.exists({ email: record.email })) throw conflict('An account with this email already exists.', 'EMAIL_TAKEN');
  const user = await User.create({
    name: input.name ?? record.name ?? record.email,
    email: record.email,
    passwordHash: await hashPassword(input.password),
    role: record.role,
    organizationId: record.organizationId,
    isVerified: true,
    lastLoginAt: new Date(), // accepting signs them in
  });
  await audit({ actorId: user._id, actorRole: user.role, organizationId: user.organizationId, action: 'user.invitation_accepted', resourceType: 'User', resourceId: user._id, metadata: { invitedBy: record.invitedBy }, req });
  const tokens = await issueSession(user, req);
  return { user: publicUser(user), tokens };
}
