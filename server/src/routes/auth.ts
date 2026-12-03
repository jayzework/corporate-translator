import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { get, run } from '../db.js';
import { clearSession, issueSession, loadUser, me, requireAuth } from '../lib/auth.js';
import { HttpError } from '../lib/http.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please take this offline for a few minutes.' },
});

export const AVATAR_COLORS = ['violet', 'indigo', 'sky', 'emerald', 'amber', 'orange', 'rose', 'fuchsia'] as const;

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Password must contain letters and numbers');

const registerSchema = z.object({
  email,
  password,
  display_name: z.string().trim().min(1, 'Name is required').max(60),
  job_title: z.string().trim().max(80).optional().nullable(),
});

const loginSchema = z.object({ email, password: z.string().min(1, 'Password is required').max(128) });

// Used to keep login timing similar whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-1', 10);

authRouter.post('/register', authLimiter, async (req, res) => {
  const body = registerSchema.parse(req.body);
  if (get('SELECT id FROM users WHERE email = ?', body.email)) {
    throw new HttpError(409, 'An account with that email already exists.');
  }
  const hash = await bcrypt.hash(body.password, 12);
  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  const result = run(
    'INSERT INTO users (email, password_hash, display_name, job_title, avatar_color) VALUES (?, ?, ?, ?, ?)',
    body.email,
    hash,
    body.display_name,
    body.job_title || null,
    color,
  );
  const id = Number(result.lastInsertRowid);
  issueSession(res, id);
  res.status(201).json({ user: loadUser(id) });
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const body = loginSchema.parse(req.body);
  const row = get<{ id: number; password_hash: string }>('SELECT id, password_hash FROM users WHERE email = ?', body.email);
  const ok = await bcrypt.compare(body.password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !ok) throw new HttpError(401, 'Incorrect email or password.');
  issueSession(res, row.id);
  res.json({ user: loadUser(row.id) });
});

authRouter.post('/logout', (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

authRouter.get('/me', (req, res) => {
  res.json({ user: req.user ?? null });
});

const profileSchema = z.object({
  display_name: z.string().trim().min(1, 'Name is required').max(60),
  job_title: z.string().trim().max(80).nullable().optional(),
  bio: z.string().trim().max(280).nullable().optional(),
  avatar_color: z.enum(AVATAR_COLORS).optional(),
});

authRouter.patch('/profile', requireAuth, (req, res) => {
  const user = me(req);
  const body = profileSchema.parse(req.body);
  run(
    `UPDATE users SET display_name = ?, job_title = ?, bio = ?, avatar_color = COALESCE(?, avatar_color), updated_at = datetime('now') WHERE id = ?`,
    body.display_name,
    body.job_title || null,
    body.bio || null,
    body.avatar_color ?? null,
    user.id,
  );
  res.json({ user: loadUser(user.id) });
});

authRouter.post('/password', requireAuth, authLimiter, async (req, res) => {
  const user = me(req);
  const body = z.object({ current_password: z.string().min(1), new_password: password }).parse(req.body);
  const row = get<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', user.id)!;
  if (!(await bcrypt.compare(body.current_password, row.password_hash))) {
    throw new HttpError(400, 'Your current password is incorrect.');
  }
  run(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`, await bcrypt.hash(body.new_password, 12), user.id);
  res.json({ ok: true });
});

authRouter.delete('/account', requireAuth, authLimiter, async (req, res) => {
  const user = me(req);
  const body = z.object({ password: z.string().min(1, 'Password is required') }).parse(req.body);
  const row = get<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', user.id)!;
  if (!(await bcrypt.compare(body.password, row.password_hash))) {
    throw new HttpError(400, 'Password is incorrect.');
  }
  run('DELETE FROM users WHERE id = ?', user.id);
  clearSession(res);
  res.json({ ok: true });
});
