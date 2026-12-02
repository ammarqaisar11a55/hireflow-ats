import type { Request, Response } from 'express';
import type { Types } from 'mongoose';
import { env } from '../config/env.js';
import type { Role } from '../domain/constants.js';
import { signAccessToken } from '../middleware/auth.js';
import { RefreshSession } from '../models/RefreshSession.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { AppError, unauthorized } from '../utils/errors.js';

export const REFRESH_COOKIE = 'hf_refresh';
export type ClientType = 'web' | 'android';

export interface IssuedTokens {
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

interface SessionUser {
  _id: Types.ObjectId;
  role: Role;
  organizationId?: Types.ObjectId | null;
}

export function clientTypeOf(req: Request): ClientType {
  const header = String(req.get('x-client-type') ?? '').toLowerCase();
  return header === 'android' ? 'android' : 'web';
}

function deviceInfo(req: Request) {
  return {
    userAgent: req.get('user-agent')?.slice(0, 400),
    ip: req.ip,
    deviceName: req.get('x-device-name')?.slice(0, 120),
  };
}

async function createSession(user: SessionUser, req: Request, familyId: string): Promise<IssuedTokens> {
  const refreshToken = randomToken(48);
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 3600 * 1000);
  const session = await RefreshSession.create({
    userId: user._id,
    hashedToken: sha256(refreshToken),
    familyId,
    expiresAt,
    clientType: clientTypeOf(req),
    deviceInformation: deviceInfo(req),
    lastUsedAt: new Date(),
  });
  return {
    accessToken: signAccessToken(user, String(session._id)),
    accessTokenExpiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    refreshToken,
    refreshTokenExpiresAt: expiresAt,
  };
}

export async function issueSession(user: SessionUser, req: Request): Promise<IssuedTokens> {
  return createSession(user, req, randomToken(16));
}

/**
 * Rotates a refresh token. The presented token is revoked and replaced.
 * Presenting an already-rotated token is treated as theft: the whole
 * session family is revoked and the user must sign in again.
 */
export async function rotateSession(
  presented: string,
  req: Request,
  loadUser: (id: Types.ObjectId) => Promise<SessionUser | null>,
): Promise<{ tokens: IssuedTokens; userId: Types.ObjectId }> {
  const hashed = sha256(presented);
  const session = await RefreshSession.findOne({ hashedToken: hashed });
  if (!session) throw unauthorized('Your session is no longer valid. Please sign in again.');
  if (session.revokedAt) {
    await RefreshSession.updateMany({ familyId: session.familyId, revokedAt: null }, { revokedAt: new Date() });
    throw new AppError(401, 'SESSION_REUSED', 'This session was already used. For your security, please sign in again.');
  }
  if (session.expiresAt.getTime() < Date.now()) throw new AppError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
  const user = await loadUser(session.userId);
  if (!user) {
    session.revokedAt = new Date();
    await session.save();
    throw unauthorized('This account is no longer active.');
  }
  const tokens = await createSession(user, req, session.familyId);
  // Conditional update guards against two concurrent refreshes with the same token.
  const result = await RefreshSession.updateOne(
    { _id: session._id, revokedAt: null },
    { revokedAt: new Date(), replacedBy: sha256(tokens.refreshToken) },
  );
  if (result.modifiedCount === 0) {
    await RefreshSession.updateMany({ familyId: session.familyId, revokedAt: null }, { revokedAt: new Date() });
    throw new AppError(401, 'SESSION_REUSED', 'This session was already used. For your security, please sign in again.');
  }
  return { tokens, userId: session.userId };
}

export async function revokeSession(presented: string): Promise<void> {
  await RefreshSession.updateOne({ hashedToken: sha256(presented), revokedAt: null }, { revokedAt: new Date() });
}

export async function revokeAllSessions(userId: Types.ObjectId): Promise<void> {
  await RefreshSession.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() });
}

export function setRefreshCookie(res: Response, tokens: IssuedTokens): void {
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'strict',
    path: '/api/v1/auth',
    expires: tokens.refreshTokenExpiresAt,
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'strict', path: '/api/v1/auth' });
}

export function readPresentedRefreshToken(req: Request): string | null {
  const fromBody = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : null;
  const fromCookie = typeof req.cookies?.[REFRESH_COOKIE] === 'string' ? req.cookies[REFRESH_COOKIE] : null;
  return fromBody ?? fromCookie;
}
