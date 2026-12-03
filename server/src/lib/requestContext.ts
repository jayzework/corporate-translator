import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

/** Per-request context, so deep helpers (like the AI client) know which user they are acting for. */
export const requestContext = new AsyncLocalStorage<{ userId?: number }>();

export function withRequestContext(req: Request, _res: Response, next: NextFunction) {
  requestContext.run({ userId: req.user?.id }, next);
}
