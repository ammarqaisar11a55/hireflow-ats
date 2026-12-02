import { Router } from 'express';
import * as c from '../controllers/auth.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/http.js';
import * as v from '../validators/auth.validators.js';

export const authRoutes = Router();
authRoutes.post('/register', authLimiter, validate(v.registerSchema), asyncHandler(c.register));
authRoutes.post('/login', authLimiter, validate(v.loginSchema), asyncHandler(c.login));
authRoutes.post('/refresh', validate(v.refreshSchema), asyncHandler(c.refresh));
authRoutes.post('/logout', optionalAuthenticate, asyncHandler(c.logout));
authRoutes.post('/forgot-password', authLimiter, validate(v.forgotPasswordSchema), asyncHandler(c.forgotPassword));
authRoutes.post('/reset-password', authLimiter, validate(v.resetPasswordSchema), asyncHandler(c.resetPassword));
authRoutes.post('/verify-email', validate(v.verifyEmailSchema), asyncHandler(c.verifyEmail));
authRoutes.post('/resend-verification', authenticate, asyncHandler(c.resendVerification));
authRoutes.post('/accept-invitation', authLimiter, validate(v.acceptInvitationSchema), asyncHandler(c.acceptInvitation));
authRoutes.post('/change-password', authenticate, authLimiter, validate(v.changePasswordSchema), asyncHandler(c.changePassword));
