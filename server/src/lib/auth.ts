import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { get } from '../db.js';
import { HttpError } from './http.js';

export const COOKIE_NAME = 'ct_session';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface PublicUser {
  id: number;
  email: string;
  display_name: string;
  job_title: string | null;
  bio: string | null;
  avatar_color: string;
  created_at: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export function issueSession(res: Response, userId: number) {
  const token = jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: '7d' });
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    maxAge: MAX_AGE_MS,
    path: '/',
  });
}

export function clearSession(res: Response) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

export function loadUser(id: number): PublicUser | undefined {
  return get<PublicUser>(
    'SELECT id, email, display_name, job_title, bio, avatar_color, created_at FROM users WHERE id = ?',
    id,
  );
}

/** Attaches req.user when a valid session cookie is present. Never rejects. */
export function attachUser(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    try {
      const payload = jwt.verify(token, config.jwtSecret) as { sub: string };
      const user = loadUser(Number(payload.sub));
      if (user) req.user = user;
    } catch {
      /* invalid or expired token: treat as anonymous */
    }
  }
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, 'Please log in to continue.'));
  next();
}

/** For handlers behind requireAuth. */
export function me(req: Request): PublicUser {
  if (!req.user) throw new HttpError(401, 'Please log in to continue.');
  return req.user;
}
