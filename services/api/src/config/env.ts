import { z } from 'zod';

const bool = z
  .union([z.boolean(), z.string()])
  .transform((v) => (typeof v === 'boolean' ? v : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase())));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/hireflow'),
  JWT_ACCESS_SECRET: z.string().min(32).default('dev-only-access-secret-change-me-0123456789'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(14),
  FILE_URL_SECRET: z.string().min(32).default('dev-only-file-url-secret-change-me-0123456'),
  FILE_URL_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  WEB_APP_URL: z.string().url().default('http://localhost:5173'),
  PUBLIC_API_URL: z.string().url().default('http://localhost:4000'),
  COOKIE_SECURE: bool.default(false),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** Where uploaded files are kept: a private directory, the MongoDB database itself, or S3. */
  STORAGE_DRIVER: z.enum(['local', 'mongodb', 's3']).default('local'),
  /** mongodb driver: refuse new files beyond this, so uploads can never fill the database (Atlas free tier: 512 MB). */
  STORAGE_DB_MAX_MB: z.coerce.number().positive().default(350),
  STORAGE_LOCAL_DIR: z.string().default('./storage'),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: bool.default(true),
  MAX_RESUME_BYTES: z.coerce.number().int().positive().default(5 * 1024 * 1024),
  /** A nodemailer well-known service name (gmail, outlook365, sendgrid, ...); sets host, port and TLS for you. */
  SMTP_SERVICE: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_SECURE: bool.default(false),
  MAIL_FROM: z.string().default('HireFlow ATS <no-reply@hireflow.local>'),
  REQUIRE_VERIFIED_EMAIL_TO_APPLY: bool.default(true),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(600),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
  RETENTION_DAYS: z.coerce.number().int().positive().default(365),
  ENABLE_SCHEDULER: bool.default(true),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  ENABLE_DEV_MAILBOX: bool.default(true),
});

export type Env = z.infer<typeof schema>;

function load(): Env {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  const env = parsed.data;
  // Vercel functions have no lasting disk: anything written there is gone when the instance stops.
  if (process.env.VERCEL && env.STORAGE_DRIVER === 'local') env.STORAGE_DRIVER = 'mongodb';
  if (env.NODE_ENV === 'production') {
    if (env.JWT_ACCESS_SECRET.startsWith('dev-only') || env.FILE_URL_SECRET.startsWith('dev-only')) {
      throw new Error('Production requires JWT_ACCESS_SECRET and FILE_URL_SECRET to be set to strong unique values.');
    }
  }
  return env;
}

export const env = load();
export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
export const corsOrigins = env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
