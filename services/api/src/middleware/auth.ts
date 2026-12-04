import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { env } from '../config/env.js';
import type { Role } from '../domain/constants.js';
import { User } from '../models/User.js';
import { AppError, forbidden, unauthorized } from '../utils/errors.js';
import type { AuthContext } from '../types/express.js';

interface AccessClaims {
  sub: string;
  role: Role;
  org: string | null;
  sid?: string;
}

export function signAccessToken(user: { _id: Types.ObjectId; role: Role; organizationId?: Types.ObjectId | null }, sessionId?: string): string {
  const claims: AccessClaims = { sub: String(user._id), role: user.role, org: user.organizationId ? String(user.organizationId) : null, sid: sessionId };
  return jwt.sign(claims, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    issuer: 'hireflow-api',
    audience: 'hireflow-clients',
  });
}

function readBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token;
}

/**
 * The only API areas a platform admin may use. Platform admins have no organization, and the
 * recruitment services assume that every non-candidate caller is staff of one, so everything else is
 * refused here, before any service runs (default deny).
 */
const PLATFORM_ALLOWED_PATHS = [/^\/api\/v1\/platform(\/|$)/, /^\/api\/v1\/auth\//, /^\/api\/v1\/users\/me$/, /^\/api\/v1\/notifications(\/|$)/, /^\/api\/v1\/events\/stream$/];

/** Verifies the access token and loads the current account state (deactivated users are rejected immediately). */
export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = readBearer(req);
    if (!token) throw unauthorized();
    let claims: AccessClaims;
    try {
      claims = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'hireflow-api', audience: 'hireflow-clients' }) as AccessClaims;
    } catch (err) {
      const expired = err instanceof jwt.TokenExpiredError;
      throw expired
        ? new AppError(401, 'TOKEN_EXPIRED', 'Your session has expired. Please sign in again.')
        : unauthorized('Invalid access token.');
    }
    const user = await User.findById(claims.sub).select('name email role organizationId isActive deletedAt passwordChangedAt').lean();
    if (!user || !user.isActive || user.deletedAt) throw unauthorized('This account is no longer active.');
    const ctx: AuthContext = {
      userId: user._id,
      role: user.role as Role,
      organizationId: (user.organizationId as Types.ObjectId | null) ?? null,
      email: user.email,
      name: user.name,
      sessionId: claims.sid,
    };
    if (ctx.role === 'PLATFORM_ADMIN') {
      const path = req.originalUrl.split('?')[0];
      if (!PLATFORM_ALLOWED_PATHS.some((re) => re.test(path))) throw forbidden('Platform admins manage organizations and their HR admins; recruitment data stays with each organization.');
    }
    req.auth = ctx;
    next();
  } catch (err) {
    next(err);
  }
}

/** Server-side role-based access control. */
export function requireRoles(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(unauthorized());
    if (!roles.includes(req.auth.role)) return next(forbidden());
    next();
  };
}

export function requireAuth(req: Request): AuthContext {
  if (!req.auth) throw unauthorized();
  return req.auth;
}

/** Staff context with a guaranteed organization scope. */
export function requireStaff(req: Request): AuthContext & { organizationId: Types.ObjectId } {
  const auth = requireAuth(req);
  if (auth.role === 'CANDIDATE' || !auth.organizationId) throw forbidden();
  return auth as AuthContext & { organizationId: Types.ObjectId };
}

/** Attaches auth context when a valid bearer token is present; never rejects. */
export async function optionalAuthenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!req.headers.authorization) return next();
  await authenticate(req, res, (err?: unknown) => {
    if (err) req.auth = undefined;
    next();
  });
}
