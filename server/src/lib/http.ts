import type { NextFunction, Request, Response } from 'express';
import { z, ZodError } from 'zod';
import { AIError } from '../ai/client.js';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = 'Resource') => new HttpError(404, `${what} not found`);
export const forbidden = (msg = 'You can only change things you own.') => new HttpError(403, msg);

export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  return schema.parse(data);
}

export function parseId(raw: unknown): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid id');
  return id;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    const field = first?.path.join('.');
    return res.status(400).json({
      error: field ? `${field}: ${first.message}` : (first?.message ?? 'Invalid request'),
      issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  if (err instanceof AIError) {
    console.warn(`[ai] request failed (${err.code}, HTTP ${err.status}): ${err.message}`);
    return res.status(err.status).json({ error: err.message, code: err.code, retryable: err.retryable });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON body' });
  }
  console.error('[unhandled]', err);
  res.status(500).json({ error: 'Something went wrong on our side. Let’s circle back shortly.' });
}
