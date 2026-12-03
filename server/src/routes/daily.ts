import { Router } from 'express';
import { AIError, aiConfigured } from '../ai/client.js';
import { generateDailyPhrase } from '../ai/features.js';
import { all, get, run } from '../db.js';
import { normalizePhrase } from '../lib/constants.js';

export const dailyRouter = Router();

export interface DailyRow {
  id: number;
  day: string;
  phrase_id: number | null;
  phrase: string;
  translation: string;
  explanation: string;
  category: string;
  humour_rating: number;
  source: 'ai' | 'dictionary';
  created_at: string;
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function pickFromDictionary(day: string): DailyRow | undefined {
  // Prefer phrases that have not been featured recently; choose deterministically per day.
  const pool = all<{ id: number; phrase: string; plain_english: string; explanation: string; category: string; humour_rating: number }>(
    `SELECT id, phrase, plain_english, explanation, category, humour_rating FROM corporate_phrases
     WHERE id NOT IN (SELECT phrase_id FROM daily_phrases WHERE phrase_id IS NOT NULL AND day >= date(?, '-60 days'))
     ORDER BY id`,
    day,
  );
  const fallback = pool.length ? pool : all<(typeof pool)[number]>('SELECT id, phrase, plain_english, explanation, category, humour_rating FROM corporate_phrases ORDER BY id');
  if (!fallback.length) return undefined;
  const seed = [...day].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const p = fallback[seed % fallback.length];
  run(
    `INSERT OR IGNORE INTO daily_phrases (day, phrase_id, phrase, translation, explanation, category, humour_rating, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'dictionary')`,
    day, p.id, p.phrase, p.plain_english, p.explanation, p.category, p.humour_rating,
  );
  return get<DailyRow>('SELECT * FROM daily_phrases WHERE day = ?', day);
}

async function createDaily(day: string): Promise<DailyRow | undefined> {
  if (aiConfigured()) {
    try {
      const avoid = all<{ phrase: string }>('SELECT phrase FROM daily_phrases ORDER BY day DESC LIMIT 60')
        .concat(all<{ phrase: string }>('SELECT phrase FROM corporate_phrases ORDER BY id DESC LIMIT 90'))
        .map((r) => r.phrase);
      const gen = await generateDailyPhrase(avoid, day);
      const normalized = normalizePhrase(gen.phrase);
      // Add the AI's pick to the dictionary (or link to the existing entry if we already have it).
      let phraseId = get<{ id: number }>('SELECT id FROM corporate_phrases WHERE phrase_normalized = ?', normalized)?.id;
      if (!phraseId) {
        phraseId = Number(
          run(
            `INSERT INTO corporate_phrases (phrase, phrase_normalized, plain_english, explanation, category, example_usage, humour_rating, ai_generated)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
            gen.phrase, normalized, gen.plain_english, gen.explanation, gen.category, gen.example_usage, gen.humour_rating,
          ).lastInsertRowid,
        );
      }
      run(
        `INSERT OR IGNORE INTO daily_phrases (day, phrase_id, phrase, translation, explanation, category, humour_rating, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'ai')`,
        day, phraseId, gen.phrase, gen.plain_english, gen.explanation, gen.category, gen.humour_rating,
      );
      return get<DailyRow>('SELECT * FROM daily_phrases WHERE day = ?', day);
    } catch (err) {
      if (!(err instanceof AIError)) throw err;
      console.warn('[daily] AI generation failed, selecting from dictionary instead:', err.message);
    }
  }
  return pickFromDictionary(day);
}

let inFlight: Promise<DailyRow | undefined> | null = null;

/** Returns today's phrase, generating it once per day (concurrent callers share one generation). */
export async function ensureDaily(): Promise<DailyRow | undefined> {
  const day = today();
  const existing = get<DailyRow>('SELECT * FROM daily_phrases WHERE day = ?', day);
  if (existing) return existing;
  if (!inFlight) inFlight = createDaily(day).finally(() => (inFlight = null));
  return inFlight;
}

dailyRouter.get('/', async (_req, res) => {
  const daily = await ensureDaily();
  const recent = all<DailyRow>('SELECT * FROM daily_phrases WHERE day < ? ORDER BY day DESC LIMIT 5', today());
  res.json({ daily: daily ?? null, recent });
});
