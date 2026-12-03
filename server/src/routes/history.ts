import { Router } from 'express';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { me, requireAuth } from '../lib/auth.js';
import { DIRECTIONS, PERSONALITIES } from '../lib/constants.js';
import { notFound, parseId } from '../lib/http.js';

export const historyRouter = Router();
historyRouter.use(requireAuth);

export interface TranslationRow {
  id: number;
  user_id: number;
  direction: string;
  personality: string | null;
  intensity: number | null;
  input_text: string;
  translated_text: string;
  explanation: string;
  hidden_meaning: string | null;
  category: string | null;
  humour_rating: number | null;
  jargon_score: number | null;
  details_json: string;
  is_favourite: number;
  created_at: string;
}

export function serializeTranslation(r: TranslationRow) {
  let details: Record<string, unknown> = {};
  try {
    details = JSON.parse(r.details_json);
  } catch {
    /* keep empty */
  }
  const { details_json: _omit, user_id: _u, input_normalized: _n, ...rest } = r as TranslationRow & { input_normalized?: string };
  return { ...rest, is_favourite: Boolean(r.is_favourite), details };
}

const listSchema = z.object({
  q: z.string().trim().max(200).optional(),
  direction: z.enum(DIRECTIONS).optional(),
  personality: z.enum(PERSONALITIES).optional(),
  favourites: z.enum(['1', 'true']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

historyRouter.get('/', (req, res) => {
  const userId = me(req).id;
  const q = listSchema.parse(req.query);
  const where: string[] = ['t.user_id = ?'];
  const params: (string | number)[] = [userId];
  if (q.q) {
    where.push('(t.input_text LIKE ? OR t.translated_text LIKE ?)');
    params.push(`%${q.q}%`, `%${q.q}%`);
  }
  if (q.direction) {
    where.push('t.direction = ?');
    params.push(q.direction);
  }
  if (q.personality) {
    where.push('t.personality = ?');
    params.push(q.personality);
  }
  if (q.favourites) where.push('f.translation_id IS NOT NULL');

  const from = `FROM translations t LEFT JOIN favourites f ON f.translation_id = t.id AND f.user_id = ? WHERE ${where.join(' AND ')}`;
  const total = get<{ n: number }>(`SELECT COUNT(*) AS n ${from}`, userId, ...params)!.n;
  const rows = all<TranslationRow>(
    `SELECT t.*, (f.translation_id IS NOT NULL) AS is_favourite ${from} ORDER BY t.created_at DESC, t.id DESC LIMIT ? OFFSET ?`,
    userId,
    ...params,
    q.limit,
    (q.page - 1) * q.limit,
  );
  res.json({ items: rows.map(serializeTranslation), total, page: q.page, pages: Math.max(1, Math.ceil(total / q.limit)) });
});

function ownedTranslation(userId: number, id: number) {
  const row = get<{ id: number }>('SELECT id FROM translations WHERE id = ? AND user_id = ?', id, userId);
  if (!row) throw notFound('Translation');
  return row;
}

historyRouter.get('/:id', (req, res) => {
  const userId = me(req).id;
  const id = parseId(req.params.id);
  const row = get<TranslationRow>(
    `SELECT t.*, (f.translation_id IS NOT NULL) AS is_favourite FROM translations t
     LEFT JOIN favourites f ON f.translation_id = t.id AND f.user_id = ?
     WHERE t.id = ? AND t.user_id = ?`,
    userId,
    id,
    userId,
  );
  if (!row) throw notFound('Translation');
  res.json({ translation: serializeTranslation(row) });
});

historyRouter.delete('/:id', (req, res) => {
  const userId = me(req).id;
  const id = parseId(req.params.id);
  ownedTranslation(userId, id);
  run('DELETE FROM translations WHERE id = ? AND user_id = ?', id, userId);
  res.json({ ok: true });
});

historyRouter.put('/:id/favourite', (req, res) => {
  const userId = me(req).id;
  const id = parseId(req.params.id);
  ownedTranslation(userId, id);
  run('INSERT OR IGNORE INTO favourites (user_id, translation_id) VALUES (?, ?)', userId, id);
  res.json({ is_favourite: true });
});

historyRouter.delete('/:id/favourite', (req, res) => {
  const userId = me(req).id;
  const id = parseId(req.params.id);
  ownedTranslation(userId, id);
  run('DELETE FROM favourites WHERE user_id = ? AND translation_id = ?', userId, id);
  res.json({ is_favourite: false });
});
