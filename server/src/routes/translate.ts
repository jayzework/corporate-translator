import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { detectCorporate, translateToCorporate, translateToHuman } from '../ai/features.js';
import { get, run } from '../db.js';
import { me, requireAuth } from '../lib/auth.js';
import { normalizePhrase, PERSONALITIES, type Direction } from '../lib/constants.js';
import { serializeTranslation, type TranslationRow } from './history.js';

export const translateRouter = Router();
translateRouter.use(requireAuth);

export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: (req) => `u:${req.user?.id ?? 'anon'}`,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Whoa, that is a lot of synergy. You can make 20 AI requests per minute — try again shortly.', code: 'rate_limited' },
});

const inputText = z.string().trim().min(2, 'Enter some text to translate').max(2000, 'Keep it under 2,000 characters');

const translateSchema = z.discriminatedUnion('direction', [
  z.object({
    direction: z.literal('corporate_to_human'),
    text: inputText,
    personality: z.enum(PERSONALITIES).default('professional'),
    previous: z.string().max(2000).optional(),
  }),
  z.object({
    direction: z.literal('human_to_corporate'),
    text: inputText,
    intensity: z.coerce.number().int().min(1).max(10).default(7),
    previous: z.string().max(2000).optional(),
  }),
]);

type TranslateInput = z.infer<typeof translateSchema>;

async function performTranslation(userId: number, body: TranslateInput, detection?: unknown) {
  let row: {
    direction: Direction;
    personality: string | null;
    intensity: number | null;
    translated_text: string;
    explanation: string;
    hidden_meaning: string | null;
    category: string;
    humour_rating: number;
    jargon_score: number | null;
    details: Record<string, unknown>;
  };

  if (body.direction === 'corporate_to_human') {
    const r = await translateToHuman(body.text, body.personality, body.previous);
    row = {
      direction: body.direction,
      personality: body.personality,
      intensity: null,
      translated_text: r.translated_text,
      explanation: r.explanation,
      hidden_meaning: r.hidden_meaning,
      category: r.category,
      humour_rating: r.humour_rating,
      jargon_score: r.jargon_score,
      details: { jargon_terms: r.jargon_terms, detection, ensemble: r.ensemble },
    };
  } else {
    const r = await translateToCorporate(body.text, body.intensity, body.previous);
    row = {
      direction: body.direction,
      personality: null,
      intensity: body.intensity,
      translated_text: r.translated_text,
      explanation: r.explanation,
      hidden_meaning: r.hidden_meaning,
      category: r.category,
      humour_rating: r.humour_rating,
      jargon_score: null,
      details: { buzzwords: r.buzzwords, alternatives: r.alternatives, detection, ensemble: r.ensemble },
    };
  }

  // Only validated AI output reaches the database.
  const result = run(
    `INSERT INTO translations
      (user_id, direction, personality, intensity, input_text, input_normalized, translated_text, explanation,
       hidden_meaning, category, humour_rating, jargon_score, details_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    userId,
    row.direction,
    row.personality,
    row.intensity,
    body.text,
    normalizePhrase(body.text),
    row.translated_text,
    row.explanation,
    row.hidden_meaning,
    row.category,
    row.humour_rating,
    row.jargon_score,
    JSON.stringify(row.details),
  );

  const saved = get<TranslationRow>(
    `SELECT t.*, 0 AS is_favourite FROM translations t WHERE t.id = ?`,
    Number(result.lastInsertRowid),
  )!;
  return serializeTranslation(saved);
}

/** Translate in an explicit direction. Every successful translation is recorded in the user's history. */
translateRouter.post('/', aiLimiter, async (req, res) => {
  const body = translateSchema.parse(req.body);
  const translation = await performTranslation(me(req).id, body);
  res.json({ translation });
});

/** Corporate-language detection only. */
translateRouter.post('/detect', aiLimiter, async (req, res) => {
  const { text } = z.object({ text: inputText }).parse(req.body);
  res.json({ detection: await detectCorporate(text) });
});

/** Quick translate: AI detects which direction the text needs, then translates it. */
translateRouter.post('/auto', aiLimiter, async (req, res) => {
  const { text } = z.object({ text: inputText }).parse(req.body);
  const detection = await detectCorporate(text);
  const body: TranslateInput =
    detection.suggested_direction === 'corporate_to_human'
      ? { direction: 'corporate_to_human', text, personality: 'brutally_honest' }
      : { direction: 'human_to_corporate', text, intensity: 7 };
  const translation = await performTranslation(me(req).id, body, detection);
  res.json({ detection, translation });
});
