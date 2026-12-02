import { Types } from 'mongoose';
import { z } from 'zod';
import { notFound } from './errors.js';

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid identifier');

export function toObjectId(id: string, resource = 'Resource'): Types.ObjectId {
  if (!Types.ObjectId.isValid(id) || !/^[a-f\d]{24}$/i.test(id)) throw notFound(resource);
  return new Types.ObjectId(id);
}

export function idEquals(a: unknown, b: unknown): boolean {
  if (a == null || b == null) return false;
  return String(a) === String(b);
}
