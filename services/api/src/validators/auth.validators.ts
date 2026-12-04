import { z } from 'zod';
import { email, name, password } from './common.js';

export const registerSchema = z.object({ name, email, password });
export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password').max(128) });
export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200).optional() });
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ token: z.string().min(20).max(200), password });
export const verifyEmailSchema = z.object({ token: z.string().min(20).max(200) });
export const invitationPreviewSchema = z.object({ token: z.string().min(20).max(200) });
export const acceptInvitationSchema = z.object({ token: z.string().min(20).max(200), name: name.optional(), password });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: password });
