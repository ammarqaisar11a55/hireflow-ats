import { pino } from 'pino';
import { env, isTest } from './env.js';

/**
 * Structured logger. Sensitive fields are redacted so that passwords,
 * tokens and cookies never reach log output.
 */
export const logger = pino({
  level: isTest && !process.env.TEST_LOG ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.refreshToken',
      '*.accessToken',
      'password',
      'token',
      'refreshToken',
      'accessToken',
    ],
    censor: '[redacted]',
  },
  base: { service: 'hireflow-api' },
});
