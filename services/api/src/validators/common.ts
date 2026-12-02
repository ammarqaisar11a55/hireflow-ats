import { z } from 'zod';

export const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
export const password = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128, 'Use at most 128 characters')
  .regex(/[a-z]/, 'Include a lowercase letter')
  .regex(/[A-Z]/, 'Include an uppercase letter')
  .regex(/\d/, 'Include a number');
export const name = z.string().trim().min(2, 'Enter at least 2 characters').max(120);
export const shortText = (max = 200) => z.string().trim().max(max);
export const optionalText = (max = 200) => z.string().trim().max(max).optional().or(z.literal('').transform(() => undefined));
export const skillList = z
  .array(z.string().trim().min(1).max(60))
  .max(80)
  .transform((arr) => arr.filter((s, i) => arr.findIndex((x) => x.toLowerCase() === s.toLowerCase()) === i));
export const isoDate = z.coerce.date();
export const boolQuery = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((v) => v === true || v === 'true' || v === '1');
