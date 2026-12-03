import { z } from 'zod';
import { CATEGORIES, type Category, type Personality } from '../lib/constants.js';
import { aiJSON } from './client.js';
import { ensembleJSON, type EnsembleReport } from './ensemble.js';
import { personalityGuide, renderPrompt } from './skill.js';

/* ------------------------------------------------------------------ */
/* Shared schema pieces                                                */
/* ------------------------------------------------------------------ */

const categoryField = z.preprocess((v) => {
  if (typeof v !== 'string') return v;
  const hit = CATEGORIES.find((c) => c.toLowerCase() === v.trim().toLowerCase());
  return hit ?? v;
}, z.enum(CATEGORIES));

const rating = z.preprocess((v) => (typeof v === 'string' ? Number(v) : typeof v === 'number' ? Math.round(v) : v), z.number().int().min(1).max(10));
const score100 = z.preprocess((v) => (typeof v === 'string' ? Number(v) : typeof v === 'number' ? Math.round(v) : v), z.number().int().min(0).max(100));
const text = (max: number) => z.string().trim().min(1).max(max);
const nullableText = (max: number) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : v), z.string().trim().max(max).nullable());

// House rules, from the skill's prompts/safety.md. A getter, so prompt edits apply without a restart in dev.
const safety = () => `\n${renderPrompt('safety')}`;

const CATEGORY_LIST = CATEGORIES.join(', ');

function tag(s: string) {
  return `<input>\n${s.replace(/<\/?input>/gi, '')}\n</input>`;
}

/* ------------------------------------------------------------------ */
/* 1. Corporate language detection                                     */
/* ------------------------------------------------------------------ */

export const detectionSchema = z.object({
  is_corporate: z.boolean(),
  jargon_score: score100,
  suggested_direction: z.enum(['corporate_to_human', 'human_to_corporate']),
  detected_terms: z.array(text(80)).max(15),
  reason: text(300),
});
export type Detection = z.infer<typeof detectionSchema>;

export function detectCorporate(input: string): Promise<Detection> {
  return aiJSON({
    task: 'detect',
    temperature: 0.1,
    schema: detectionSchema,
    system: `You are a corporate-jargon detector. Measure how much corporate jargon / business-speak a text contains.
jargon_score: 0 = plain everyday speech, 100 = pure buzzword soup.
If the text is mostly jargon (score >= 35) suggest "corporate_to_human" (translate it into plain English),
otherwise suggest "human_to_corporate" (dress plain speech up in corporate language).
JSON shape: {"is_corporate": boolean, "jargon_score": 0-100, "suggested_direction": "corporate_to_human"|"human_to_corporate", "detected_terms": string[] (jargon words/phrases found, verbatim, may be empty), "reason": string (one short sentence)}
${safety()}`,
    user: tag(input),
  });
}

/* ------------------------------------------------------------------ */
/* 2 + 4 + 5. Corporate → Human with personality + hidden meaning      */
/* ------------------------------------------------------------------ */

export const toHumanSchema = z.object({
  translated_text: text(1500),
  hidden_meaning: nullableText(600),
  explanation: text(1200),
  category: categoryField,
  humour_rating: rating,
  jargon_score: score100,
  jargon_terms: z
    .array(z.object({ term: text(80), meaning: text(240) }))
    .max(12),
});
export type ToHuman = z.infer<typeof toHumanSchema>;

/** The winning translation, plus every model's answer when the multi-model ensemble is on. */
export type WithEnsemble<R> = R & { ensemble?: EnsembleReport };

export async function translateToHuman(input: string, personality: Personality, previous?: string): Promise<WithEnsemble<ToHuman>> {
  const p = personalityGuide(personality);
  const { result, report } = await ensembleJSON({
    task: `to_human:${personality}`,
    temperature: previous ? 1.0 : 0.8,
    schema: toHumanSchema,
    system: renderPrompt('to-human', {
      personality_label: p.label,
      personality_voice: p.voice,
      categories: CATEGORY_LIST,
      safety: renderPrompt('safety'),
    }),
    user: previous
      ? `${tag(input)}\nGive a fresh, different take from this previous translation (do not repeat it): "${previous.slice(0, 600)}"`
      : tag(input),
    input,
    previous,
    brief: `Translate corporate jargon into plain human language, in the "${p.label}" personality (${p.voice}).`,
  });
  return { ...result, ensemble: report };
}

/* ------------------------------------------------------------------ */
/* 3. Human → Corporate with intensity                                 */
/* ------------------------------------------------------------------ */

export const toCorporateSchema = z.object({
  translated_text: text(1500),
  hidden_meaning: nullableText(600),
  explanation: text(1200),
  buzzwords: z.array(text(60)).max(15),
  category: categoryField,
  humour_rating: rating,
  alternatives: z
    .array(z.object({ intensity: rating, text: text(1000) }))
    .max(4),
});
export type ToCorporate = z.infer<typeof toCorporateSchema>;

export async function translateToCorporate(input: string, intensity: number, previous?: string): Promise<WithEnsemble<ToCorporate>> {
  const scale = renderPrompt('intensity-scale');
  const { result, report } = await ensembleJSON({
    task: `to_corporate:${intensity}`,
    temperature: previous ? 1.0 : 0.85,
    schema: toCorporateSchema,
    system: renderPrompt('to-corporate', {
      intensity,
      intensity_scale: scale,
      categories: CATEGORY_LIST,
      safety: renderPrompt('safety'),
    }),
    user: previous
      ? `${tag(input)}\nWrite a fresh, different version from this previous one: "${previous.slice(0, 600)}"`
      : tag(input),
    input,
    previous,
    brief: `Rewrite plain human text into corporate language at intensity ${intensity}/10, keeping its meaning, plus alternatives at intensities 2, 6 and 10.\n${scale}`,
  });
  return { ...result, ensemble: report };
}

/* ------------------------------------------------------------------ */
/* 6 + 7. Automatic dictionary entry generation & categorisation       */
/* ------------------------------------------------------------------ */

export const entrySchema = z.object({
  is_corporate_phrase: z.boolean(),
  rejection_reason: nullableText(300),
  phrase: text(200),
  plain_english: text(500),
  explanation: text(1000),
  category: categoryField,
  example_usage: text(500),
  humour_rating: rating,
});
export type GeneratedEntry = z.infer<typeof entrySchema>;

export function generateDictionaryEntry(phrase: string): Promise<GeneratedEntry> {
  return aiJSON({
    task: 'dictionary_entry',
    temperature: 0.7,
    schema: entrySchema,
    system: `You write entries for a humorous but genuinely useful dictionary of corporate jargon.
Given a submitted phrase, produce a dictionary entry.
- "is_corporate_phrase": true if this is plausibly corporate/office jargon or business-speak (be generous; reject only gibberish, spam, offensive content or things unrelated to work).
- "rejection_reason": null if accepted, otherwise a short friendly reason.
- "phrase": the phrase with tidy capitalisation/punctuation (do not change the wording).
- "plain_english": what it actually means, short and punchy (max ~20 words), with a dash of wit.
- "explanation": 1-3 sentences explaining when and why people say it.
- "category": exactly one of: ${CATEGORY_LIST}.
- "example_usage": a realistic one-sentence example of someone saying it at work (in quotes is fine).
- "humour_rating": integer 1-10, how absurd the phrase is.
${safety()}`,
    user: tag(phrase),
  });
}

export const categorySchema = z.object({ category: categoryField, confidence: z.number().min(0).max(1) });

export async function categorisePhrase(phrase: string, meaning: string): Promise<Category> {
  const result = await aiJSON({
    task: 'categorise',
    temperature: 0,
    schema: categorySchema,
    system: `Classify a corporate phrase into exactly one category from: ${CATEGORY_LIST}.
JSON: {"category": string, "confidence": number 0-1}
${safety()}`,
    user: tag(`Phrase: ${phrase}\nMeaning: ${meaning}`),
  });
  return result.category;
}

/* ------------------------------------------------------------------ */
/* 8. Duplicate detection                                              */
/* ------------------------------------------------------------------ */

export const duplicateSchema = z.object({
  is_duplicate: z.boolean(),
  duplicate_of_id: z.number().int().nullable(),
  confidence: z.number().min(0).max(1),
  reason: text(300),
});
export type DuplicateCheck = z.infer<typeof duplicateSchema>;

export function checkDuplicate(
  phrase: string,
  candidates: { id: number; phrase: string; plain_english: string }[],
): Promise<DuplicateCheck> {
  const list = candidates.map((c) => `#${c.id}: "${c.phrase}" — ${c.plain_english}`).join('\n');
  return aiJSON({
    task: 'duplicate_check',
    temperature: 0,
    schema: duplicateSchema,
    system: `You moderate a corporate-jargon dictionary and prevent duplicate entries.
A NEW phrase is a duplicate if an EXISTING entry is the same expression with trivial variation
(tense, articles, punctuation, word order, "let's"/"we should", singular/plural, synonyms of one filler word).
Different phrases that merely share a meaning are NOT duplicates (e.g. "circle back" vs "touch base" are distinct entries).
JSON: {"is_duplicate": boolean, "duplicate_of_id": number|null (the #id of the existing entry), "confidence": 0-1, "reason": short sentence}
${safety()}`,
    user: `NEW phrase: ${tag(phrase)}\n\nEXISTING entries:\n${list}`,
  });
}

/* ------------------------------------------------------------------ */
/* 9. Daily corporate phrase generation                                */
/* ------------------------------------------------------------------ */

export const dailySchema = z.object({
  phrase: text(200),
  plain_english: text(500),
  explanation: text(1000),
  category: categoryField,
  example_usage: text(500),
  humour_rating: rating,
});
export type DailyPhrase = z.infer<typeof dailySchema>;

export function generateDailyPhrase(avoid: string[], day: string): Promise<DailyPhrase> {
  return aiJSON({
    task: 'daily_phrase',
    temperature: 1.0,
    schema: dailySchema,
    system: `You pick the "Corporate Phrase of the Day" for a comedy-meets-utility corporate jargon app.
Choose a REAL, widely used corporate phrase (something people genuinely hear at work) that is NOT in the avoid list.
Fields: "phrase", "plain_english" (punchy, witty, what it really means), "explanation" (1-3 sentences),
"category" (one of: ${CATEGORY_LIST}), "example_usage" (one realistic sentence), "humour_rating" (1-10).
${safety()}`,
    user: `Today is ${day}. Avoid these phrases (already used):\n${avoid.slice(0, 150).join(' | ')}`,
  });
}

/* ------------------------------------------------------------------ */
/* Semantic search: intent → ranked dictionary entries                 */
/* ------------------------------------------------------------------ */

export const semanticSchema = z.object({
  interpreted_intent: text(300),
  matches: z
    .array(
      z.object({
        id: z.number().int(),
        relevance: score100,
        why: text(240),
      }),
    )
    .max(12),
  suggestions: z.array(z.object({ phrase: text(200), plain_english: text(300) })).max(4),
});
export type SemanticResult = z.infer<typeof semanticSchema>;

export function semanticSearch(
  query: string,
  catalogue: { id: number; phrase: string; plain_english: string; category: string }[],
): Promise<SemanticResult> {
  const list = catalogue.map((c) => `#${c.id} [${c.category}] "${c.phrase}" = ${c.plain_english}`).join('\n');
  return aiJSON({
    task: 'semantic_search',
    temperature: 0.2,
    schema: semanticSchema,
    system: `You are the semantic search engine of a corporate-phrase dictionary.
The user describes a SITUATION or what they WANT TO EXPRESS (e.g. "politely say no", "blame someone without blaming them").
1. Work out the communicative intent behind their query.
2. From the catalogue, pick the entries a person could actually SAY (or would hear) to express that intent — match by meaning and use, not by shared keywords.
3. Rank them, best first. Include only genuinely useful matches (relevance >= 40), up to 8. It's fine to return few or none.
4. Also suggest up to 3 NEW corporate phrases (not in the catalogue) that fit the intent, each with its plain-English meaning.

JSON: {
  "interpreted_intent": "one sentence describing what the user wants to communicate",
  "matches": [{"id": catalogue #id as a number, "relevance": 0-100, "why": "one short sentence on how to use it for this intent"}],
  "suggestions": [{"phrase": "...", "plain_english": "..."}]
}
${safety()}`,
    user: `Search query: ${tag(query)}\n\nCatalogue:\n${list}`,
  });
}
