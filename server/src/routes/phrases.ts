import { Router } from 'express';
import { z } from 'zod';
import { AIError } from '../ai/client.js';
import { categorisePhrase, checkDuplicate, generateDictionaryEntry, semanticSearch } from '../ai/features.js';
import { all, get, run, transaction } from '../db.js';
import { me, requireAuth } from '../lib/auth.js';
import { CATEGORIES, normalizePhrase } from '../lib/constants.js';
import { forbidden, HttpError, notFound, parseId } from '../lib/http.js';
import { aiLimiter } from './translate.js';

export const phrasesRouter = Router();

/* ------------------------------------------------------------------ */
/* Serialisation                                                       */
/* ------------------------------------------------------------------ */

export interface PhraseRow {
  id: number;
  phrase: string;
  plain_english: string;
  explanation: string;
  category: string;
  example_usage: string;
  humour_rating: number;
  user_id: number | null;
  is_community: number;
  ai_generated: number;
  created_at: string;
  updated_at: string;
  score: number;
  upvotes: number;
  downvotes: number;
  my_vote: number | null;
  author_name: string | null;
  author_color: string | null;
}

/** SELECT fragment returning PhraseRow columns. Bind the viewer's user id (or 0) once. */
export const PHRASE_SELECT = `
  SELECT p.*,
    COALESCE((SELECT SUM(value) FROM phrase_votes v WHERE v.phrase_id = p.id), 0) AS score,
    (SELECT COUNT(*) FROM phrase_votes v WHERE v.phrase_id = p.id AND v.value = 1) AS upvotes,
    (SELECT COUNT(*) FROM phrase_votes v WHERE v.phrase_id = p.id AND v.value = -1) AS downvotes,
    (SELECT value FROM phrase_votes v WHERE v.phrase_id = p.id AND v.user_id = ?) AS my_vote,
    u.display_name AS author_name, u.avatar_color AS author_color
  FROM corporate_phrases p
  LEFT JOIN users u ON u.id = p.user_id`;

export function serializePhrase(r: PhraseRow, viewerId?: number) {
  return {
    id: r.id,
    phrase: r.phrase,
    plain_english: r.plain_english,
    explanation: r.explanation,
    category: r.category,
    example_usage: r.example_usage,
    humour_rating: r.humour_rating,
    is_community: Boolean(r.is_community),
    ai_generated: Boolean(r.ai_generated),
    created_at: r.created_at,
    updated_at: r.updated_at,
    score: r.score,
    upvotes: r.upvotes,
    downvotes: r.downvotes,
    my_vote: r.my_vote ?? 0,
    is_mine: viewerId != null && r.user_id === viewerId,
    author: r.user_id ? { id: r.user_id, display_name: r.author_name ?? 'Former employee', avatar_color: r.author_color ?? 'violet' } : null,
  };
}

function loadPhrase(id: number, viewerId?: number) {
  const row = get<PhraseRow>(`${PHRASE_SELECT} WHERE p.id = ?`, viewerId ?? 0, id);
  return row ? serializePhrase(row, viewerId) : undefined;
}

/* ------------------------------------------------------------------ */
/* Duplicate detection (exact + AI semantic)                           */
/* ------------------------------------------------------------------ */

const STOP = new Set(['the', 'a', 'an', 'to', 'of', 'on', 'in', 'it', 'this', 'that', 'we', 'lets', "let's", 'let', 'us', 'our', 'is', 'and', 'for', 'with', 'i', 'you']);
function tokens(s: string) {
  return new Set(normalizePhrase(s).split(' ').filter((w) => w && !STOP.has(w)));
}
function similarity(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / Math.min(a.size, b.size);
}

type DuplicateResult = { duplicate: ReturnType<typeof serializePhrase>; reason: string; exact: boolean } | null;

async function findDuplicate(phrase: string, viewerId: number, excludeId?: number, useAI = true): Promise<DuplicateResult> {
  const normalized = normalizePhrase(phrase);
  const exact = get<{ id: number }>('SELECT id FROM corporate_phrases WHERE phrase_normalized = ? AND id IS NOT ?', normalized, excludeId ?? null);
  if (exact) return { duplicate: loadPhrase(exact.id, viewerId)!, reason: 'This exact phrase is already in the dictionary.', exact: true };
  if (!useAI) return null;

  const mine = tokens(phrase);
  const candidates = all<{ id: number; phrase: string; plain_english: string }>('SELECT id, phrase, plain_english FROM corporate_phrases')
    .filter((c) => c.id !== excludeId)
    .map((c) => ({ ...c, sim: similarity(mine, tokens(c.phrase)) }))
    .filter((c) => c.sim >= 0.34)
    .sort((a, b) => b.sim - a.sim)
    .slice(0, 12);
  if (!candidates.length) return null;

  try {
    const verdict = await checkDuplicate(phrase, candidates);
    if (verdict.is_duplicate && verdict.confidence >= 0.7 && verdict.duplicate_of_id && candidates.some((c) => c.id === verdict.duplicate_of_id)) {
      return { duplicate: loadPhrase(verdict.duplicate_of_id, viewerId)!, reason: verdict.reason, exact: false };
    }
  } catch (err) {
    // Exact-match protection still applies; semantic check is best effort.
    if (!(err instanceof AIError)) throw err;
    console.warn('[phrases] AI duplicate check skipped:', err.message);
  }
  return null;
}

function duplicateError(d: NonNullable<DuplicateResult>) {
  return new HttpError(409, `Looks like a duplicate of “${d.duplicate.phrase}”. ${d.reason}`, {
    duplicate: d.duplicate,
    exact: d.exact,
  });
}

/* ------------------------------------------------------------------ */
/* Browse / search                                                     */
/* ------------------------------------------------------------------ */

const listSchema = z.object({
  q: z.string().trim().max(200).optional(),
  category: z.enum(CATEGORIES).optional(),
  scope: z.enum(['all', 'community', 'mine']).default('all'),
  sort: z.enum(['popular', 'newest', 'funniest', 'alpha']).default('popular'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(24),
});

const ORDER: Record<string, string> = {
  popular: 'score DESC, humour_rating DESC, id DESC',
  newest: 'created_at DESC, id DESC',
  funniest: 'humour_rating DESC, score DESC, id DESC',
  alpha: 'phrase COLLATE NOCASE ASC',
};

phrasesRouter.get('/', (req, res) => {
  const q = listSchema.parse(req.query);
  const viewerId = req.user?.id;
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (q.q) {
    where.push('(p.phrase LIKE ? OR p.plain_english LIKE ? OR p.explanation LIKE ?)');
    params.push(`%${q.q}%`, `%${q.q}%`, `%${q.q}%`);
  }
  if (q.category) {
    where.push('p.category = ?');
    params.push(q.category);
  }
  if (q.scope === 'community') where.push('p.is_community = 1');
  if (q.scope === 'mine') {
    if (!viewerId) throw new HttpError(401, 'Please log in to continue.');
    where.push('p.user_id = ?');
    params.push(viewerId);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = get<{ n: number }>(`SELECT COUNT(*) AS n FROM corporate_phrases p ${whereSql}`, ...params)!.n;
  const rows = all<PhraseRow>(
    `SELECT * FROM (${PHRASE_SELECT} ${whereSql}) ORDER BY ${ORDER[q.sort]} LIMIT ? OFFSET ?`,
    viewerId ?? 0,
    ...params,
    q.limit,
    (q.page - 1) * q.limit,
  );
  res.json({ items: rows.map((r) => serializePhrase(r, viewerId)), total, page: q.page, pages: Math.max(1, Math.ceil(total / q.limit)) });
});

phrasesRouter.get('/categories', (_req, res) => {
  const counts = all<{ category: string; n: number }>('SELECT category, COUNT(*) AS n FROM corporate_phrases GROUP BY category');
  res.json({ categories: CATEGORIES.map((c) => ({ name: c, count: counts.find((x) => x.category === c)?.n ?? 0 })) });
});

/** AI-powered semantic search: describe what you want to say, get matching phrases. */
phrasesRouter.post('/semantic-search', requireAuth, aiLimiter, async (req, res) => {
  const { query } = z.object({ query: z.string().trim().min(3, 'Describe what you want to say').max(300) }).parse(req.body);
  const viewerId = me(req).id;

  // Keep the prompt bounded: the whole dictionary when small, else keyword-relevant + most popular entries.
  const everything = all<{ id: number; phrase: string; plain_english: string; category: string; score: number }>(
    `SELECT p.id, p.phrase, p.plain_english, p.category,
       COALESCE((SELECT SUM(value) FROM phrase_votes v WHERE v.phrase_id = p.id), 0) AS score
     FROM corporate_phrases p ORDER BY score DESC, p.id`,
  );
  let catalogue = everything;
  if (everything.length > 250) {
    const qt = tokens(query);
    const ranked = everything
      .map((p) => ({ p, sim: similarity(qt, tokens(`${p.phrase} ${p.plain_english} ${p.category}`)) }))
      .sort((a, b) => b.sim - a.sim);
    const picked = new Map<number, (typeof everything)[number]>();
    for (const { p } of ranked.slice(0, 150)) picked.set(p.id, p);
    for (const p of everything.slice(0, 100)) picked.set(p.id, p);
    catalogue = [...picked.values()];
  }

  const result = await semanticSearch(query, catalogue);
  // Validate: drop any ids the model invented, de-duplicate, keep best-first.
  const valid = new Set(catalogue.map((c) => c.id));
  const seen = new Set<number>();
  const matches = result.matches
    .filter((m) => valid.has(m.id) && !seen.has(m.id) && seen.add(m.id))
    .sort((a, b) => b.relevance - a.relevance)
    .map((m) => ({ relevance: m.relevance, why: m.why, phrase: loadPhrase(m.id, viewerId)! }));

  res.json({ interpreted_intent: result.interpreted_intent, matches, suggestions: result.suggestions });
});

phrasesRouter.get('/:id', (req, res) => {
  const phrase = loadPhrase(parseId(req.params.id), req.user?.id);
  if (!phrase) throw notFound('Phrase');
  res.json({ phrase });
});

/* ------------------------------------------------------------------ */
/* Create / edit / delete                                              */
/* ------------------------------------------------------------------ */

const phraseText = z.string().trim().min(2, 'Phrase is too short').max(200, 'Keep the phrase under 200 characters');

/** AI draft: checks duplicates and generates a full entry, without saving. */
phrasesRouter.post('/draft', requireAuth, aiLimiter, async (req, res) => {
  const { phrase } = z.object({ phrase: phraseText }).parse(req.body);
  const viewerId = me(req).id;
  const dup = await findDuplicate(phrase, viewerId);
  if (dup) throw duplicateError(dup);
  const entry = await generateDictionaryEntry(phrase);
  if (!entry.is_corporate_phrase) {
    throw new HttpError(422, entry.rejection_reason ?? 'That does not look like corporate jargon.');
  }
  res.json({ draft: { ...entry, phrase } });
});

const optionalText = (max: number) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.string().trim().max(max).optional());

const createSchema = z.object({
  phrase: phraseText,
  plain_english: optionalText(500),
  explanation: optionalText(1000),
  category: z.preprocess((v) => (v === '' ? undefined : v), z.enum(CATEGORIES).optional()),
  example_usage: optionalText(500),
  humour_rating: z.preprocess((v) => (v === '' || v == null ? undefined : v), z.coerce.number().int().min(1).max(10).optional()),
  ignore_similar: z.boolean().optional(),
});

phrasesRouter.post('/', requireAuth, aiLimiter, async (req, res) => {
  const body = createSchema.parse(req.body);
  const viewerId = me(req).id;

  const dup = await findDuplicate(body.phrase, viewerId, undefined, !body.ignore_similar);
  if (dup) throw duplicateError(dup);

  let aiGenerated = false;
  let entry = {
    plain_english: body.plain_english,
    explanation: body.explanation,
    category: body.category as string | undefined,
    example_usage: body.example_usage,
    humour_rating: body.humour_rating,
  };

  const missingContent = !entry.plain_english || !entry.explanation || !entry.example_usage || !entry.humour_rating;
  if (missingContent) {
    // Let the AI write whatever the user left blank.
    const gen = await generateDictionaryEntry(body.phrase);
    if (!gen.is_corporate_phrase) throw new HttpError(422, gen.rejection_reason ?? 'That does not look like corporate jargon.');
    aiGenerated = true;
    entry = {
      plain_english: entry.plain_english ?? gen.plain_english,
      explanation: entry.explanation ?? gen.explanation,
      category: entry.category ?? gen.category,
      example_usage: entry.example_usage ?? gen.example_usage,
      humour_rating: entry.humour_rating ?? gen.humour_rating,
    };
  } else if (!entry.category) {
    entry.category = await categorisePhrase(body.phrase, entry.plain_english!);
  }

  const result = transaction(() => {
    const r = run(
      `INSERT INTO corporate_phrases
        (phrase, phrase_normalized, plain_english, explanation, category, example_usage, humour_rating, user_id, is_community, ai_generated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      body.phrase,
      normalizePhrase(body.phrase),
      entry.plain_english!,
      entry.explanation!,
      entry.category!,
      entry.example_usage!,
      entry.humour_rating!,
      viewerId,
      aiGenerated ? 1 : 0,
    );
    const id = Number(r.lastInsertRowid);
    // Authors upvote their own submission by default.
    run('INSERT INTO phrase_votes (user_id, phrase_id, value) VALUES (?, ?, 1)', viewerId, id);
    return id;
  });
  res.status(201).json({ phrase: loadPhrase(result, viewerId) });
});

const updateSchema = z.object({
  phrase: phraseText,
  plain_english: z.string().trim().min(1, 'Plain English is required').max(500),
  explanation: z.string().trim().min(1, 'Explanation is required').max(1000),
  category: z.enum(CATEGORIES),
  example_usage: z.string().trim().min(1, 'Example usage is required').max(500),
  humour_rating: z.coerce.number().int().min(1).max(10),
});

function ownedPhrase(id: number, userId: number) {
  const row = get<{ id: number; user_id: number | null; phrase: string }>('SELECT id, user_id, phrase FROM corporate_phrases WHERE id = ?', id);
  if (!row) throw notFound('Phrase');
  if (row.user_id !== userId) throw forbidden('You can only edit or delete phrases you submitted.');
  return row;
}

phrasesRouter.put('/:id', requireAuth, async (req, res) => {
  const viewerId = me(req).id;
  const id = parseId(req.params.id);
  const existing = ownedPhrase(id, viewerId);
  const body = updateSchema.parse(req.body);
  if (normalizePhrase(body.phrase) !== normalizePhrase(existing.phrase)) {
    const dup = await findDuplicate(body.phrase, viewerId, id, false);
    if (dup) throw duplicateError(dup);
  }
  run(
    `UPDATE corporate_phrases SET phrase = ?, phrase_normalized = ?, plain_english = ?, explanation = ?, category = ?,
       example_usage = ?, humour_rating = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`,
    body.phrase,
    normalizePhrase(body.phrase),
    body.plain_english,
    body.explanation,
    body.category,
    body.example_usage,
    body.humour_rating,
    id,
    viewerId,
  );
  res.json({ phrase: loadPhrase(id, viewerId) });
});

phrasesRouter.delete('/:id', requireAuth, (req, res) => {
  const viewerId = me(req).id;
  const id = parseId(req.params.id);
  ownedPhrase(id, viewerId);
  run('DELETE FROM corporate_phrases WHERE id = ? AND user_id = ?', id, viewerId);
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Voting                                                              */
/* ------------------------------------------------------------------ */

phrasesRouter.post('/:id/vote', requireAuth, (req, res) => {
  const viewerId = me(req).id;
  const id = parseId(req.params.id);
  const { value } = z.object({ value: z.union([z.literal(1), z.literal(-1), z.literal(0)]) }).parse(req.body);
  if (!get('SELECT id FROM corporate_phrases WHERE id = ?', id)) throw notFound('Phrase');
  if (value === 0) {
    run('DELETE FROM phrase_votes WHERE user_id = ? AND phrase_id = ?', viewerId, id);
  } else {
    run(
      `INSERT INTO phrase_votes (user_id, phrase_id, value) VALUES (?, ?, ?)
       ON CONFLICT(user_id, phrase_id) DO UPDATE SET value = excluded.value, created_at = datetime('now')`,
      viewerId,
      id,
      value,
    );
  }
  res.json({ phrase: loadPhrase(id, viewerId) });
});
