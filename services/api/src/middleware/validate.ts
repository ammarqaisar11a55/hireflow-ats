import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny, z } from 'zod';
import { validationError } from '../utils/errors.js';

type Part = 'body' | 'query' | 'params';

/** Validates and replaces a request part with its parsed (coerced, stripped) value. */
export function validate<T extends ZodTypeAny>(schema: T, part: Part = 'body') {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      return next(
        validationError(
          result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message, code: i.code })),
        ),
      );
    }
    if (part === 'query') {
      Object.defineProperty(req, 'query', { value: result.data, writable: true, configurable: true });
    } else {
      (req as unknown as Record<Part, unknown>)[part] = result.data;
    }
    next();
  };
}

export function parse<T extends ZodTypeAny>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw validationError(result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message, code: i.code })));
  }
  return result.data;
}
