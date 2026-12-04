import type { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { User } from '../models/User.js';
import * as auth from '../services/auth.service.js';
import {
  clearRefreshCookie,
  clientTypeOf,
  readPresentedRefreshToken,
  revokeSession,
  setRefreshCookie,
  type IssuedTokens,
} from '../services/token.service.js';
import { audit } from '../services/audit.service.js';
import { unauthorized } from '../utils/errors.js';
import { sendData } from '../utils/http.js';

/**
 * Web clients receive the refresh token only as an HttpOnly cookie.
 * Android clients (X-Client-Type: android) receive it in the body so it can be
 * stored in Keystore-backed encrypted storage.
 */
function sessionPayload(req: Request, res: Response, user: unknown, tokens: IssuedTokens) {
  const base = { user, accessToken: tokens.accessToken, accessTokenExpiresIn: tokens.accessTokenExpiresIn };
  if (clientTypeOf(req) === 'android') {
    return { ...base, refreshToken: tokens.refreshToken, refreshTokenExpiresAt: tokens.refreshTokenExpiresAt };
  }
  setRefreshCookie(res, tokens);
  return base;
}

export async function register(req: Request, res: Response) {
  const { user, tokens } = await auth.registerCandidate(req.body, req);
  sendData(res, sessionPayload(req, res, user, tokens), 201);
}

export async function login(req: Request, res: Response) {
  const { user, tokens } = await auth.login(req.body, req);
  sendData(res, sessionPayload(req, res, user, tokens));
}

export async function refresh(req: Request, res: Response) {
  const presented = readPresentedRefreshToken(req);
  if (!presented) throw unauthorized('No session to refresh. Please sign in.');
  try {
    const { user, tokens } = await auth.refresh(presented, req);
    sendData(res, sessionPayload(req, res, user, tokens));
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
}

export async function logout(req: Request, res: Response) {
  const presented = readPresentedRefreshToken(req);
  if (presented) await revokeSession(presented);
  clearRefreshCookie(res);
  if (req.auth) await audit({ action: 'auth.logout', resourceType: 'User', resourceId: req.auth.userId, req });
  res.status(204).end();
}

export async function forgotPassword(req: Request, res: Response) {
  await auth.forgotPassword(req.body.email, req);
  sendData(res, { message: 'If an account exists for that email, a reset link is on its way.' }, 202);
}

export async function resetPassword(req: Request, res: Response) {
  await auth.resetPassword(req.body, req);
  clearRefreshCookie(res);
  sendData(res, { message: 'Your password has been changed. Sign in with the new password.' });
}

export async function verifyEmail(req: Request, res: Response) {
  const user = await auth.verifyEmail(req.body.token, req);
  sendData(res, { user, message: 'Your email address is confirmed.' });
}

export async function resendVerification(req: Request, res: Response) {
  const ctx = requireAuth(req);
  const user = await User.findById(ctx.userId);
  if (user && !user.isVerified) await auth.sendVerificationEmail(user);
  sendData(res, { message: 'A new confirmation link has been sent.' }, 202);
}

export async function previewInvitation(req: Request, res: Response) {
  sendData(res, await auth.previewInvitation(String(req.query.token)));
}

export async function acceptInvitation(req: Request, res: Response) {
  const { user, tokens } = await auth.acceptInvitation(req.body, req);
  sendData(res, sessionPayload(req, res, user, tokens), 201);
}

export async function changePassword(req: Request, res: Response) {
  const ctx = requireAuth(req);
  await auth.changePassword(ctx.userId, req.body, req);
  clearRefreshCookie(res);
  sendData(res, { message: 'Password changed. Other sessions have been signed out.' });
}
