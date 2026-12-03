import { z } from 'zod';
import { config } from '../config.js';
import { AIError, aiJSON } from './client.js';
import { renderPrompt } from './skill.js';

/**
 * Multi-model ensemble: send the same prompt to several models in parallel, ask a judge model
 * which answer is the most accurate, and return only that one.
 *
 * Failure handling, from best to worst:
 *  - several valid answers → the judge picks one
 *  - judge fails, answers nonsense or misses OPENCODE_JUDGE_TIMEOUT_MS → first valid answer,
 *    in OPENCODE_ENSEMBLE_MODELS order
 *  - one valid answer → returned without judging
 *  - none → the first model's error is thrown, as a single call would
 * Models still running when the grace period ends are cancelled, retries included, so a slow
 * model doesn't keep using quota after the answer has been sent.
 */

/**
 * Only `winner` is required. Scores and reason are best effort: a null note or an "8/10" score
 * must not throw away a clear verdict (and burn the judge's time budget on a repair round-trip).
 */
export const judgeSchema = z.object({
  winner: z.coerce.string().trim().min(1),
  scores: z.array(z.unknown()).nullish().catch(undefined),
  reason: z.string().nullish().catch(undefined),
});

export const scoreSchema = z.object({
  id: z.coerce.string(),
  accuracy: z.preprocess((v) => {
    if (typeof v === 'number') return v;
    const m = typeof v === 'string' ? v.match(/\d+(\.\d+)?/) : null; // "8", "8/10", "8 out of 10"
    return m ? Number(m[0]) : undefined;
  }, z.number().finite()),
  note: z.string().nullish().catch(undefined),
});

/** Escapes "<" so user-supplied text can't open or close the judge's <input>/<candidate>/<previous> tags. */
const escapeTags = (text: string) => text.replace(/</g, '&lt;');

/** For spotting a regenerated answer that just repeats the rejected one. */
const sameText = (a: string, b: string) => {
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return norm(a) === norm(b);
};

interface Candidate<R> {
  model: string;
  result: R;
}

/** Settles each promise, but stops waiting `graceMs` after the first one fulfils. */
function settleWithGrace<R>(promises: Promise<R>[], graceMs: number): Promise<PromiseSettledResult<R>[]> {
  return new Promise((resolve) => {
    const results: (PromiseSettledResult<R> | undefined)[] = promises.map(() => undefined);
    let pending = promises.length;
    let timer: NodeJS.Timeout | undefined;
    const finish = () => {
      clearTimeout(timer);
      resolve(results.filter((r): r is PromiseSettledResult<R> => r !== undefined));
    };
    promises.forEach((p, i) => {
      p.then(
        (value) => {
          results[i] = { status: 'fulfilled', value };
          if (!timer && pending > 1) timer = setTimeout(finish, graceMs);
        },
        (reason) => {
          results[i] = { status: 'rejected', reason };
        },
      ).finally(() => {
        if (--pending === 0) finish();
      });
    });
  });
}

/** The candidate id the judge named: "B", "b", "Candidate B" and "B." all give "B". */
export function parseWinner(winner: string, ids: string[]): string | undefined {
  const up = winner.trim().toUpperCase();
  if (ids.includes(up)) return up;
  const letters = up.match(/\b[A-Z]\b/g) ?? [];
  const named = [...new Set(letters.filter((l) => ids.includes(l)))];
  return named.length === 1 ? named[0] : undefined;
}

/** JSON for the judge, with "<" escaped so text the model echoed can't close or open a tag. */
function candidateJSON(result: unknown): string {
  return JSON.stringify(result, null, 2).replace(/</g, '\\u003c');
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** What each model answered and how the judge scored it, for the app's "compare models" section. */
export interface EnsembleReport {
  /** judged: the judge picked the winner. fallback: the judge couldn't pick, so the first valid answer was used. single: only one model returned a valid answer. */
  outcome: 'judged' | 'fallback' | 'single';
  /** Why the judge couldn't pick (outcome 'fallback' only). */
  fallback_reason: 'timeout' | 'error' | 'unclear' | null;
  judge_model: string | null;
  reason: string | null;
  candidates: {
    model: string;
    winner: boolean;
    translated_text: string;
    hidden_meaning: string | null;
    accuracy: number | null;
    note: string | null;
  }[];
  /** Models that failed or didn't answer within the grace period. */
  missed: string[];
  /** On regenerate: models whose answer just repeated the rejected one, so it was left out. */
  repeated: string[];
}

function textField(result: unknown, key: string): string | null {
  const v = (result as Record<string, unknown> | null)?.[key];
  return typeof v === 'string' ? v : null;
}

/**
 * Runs the prompt on every OPENCODE_ENSEMBLE_MODELS model and returns the winning answer, plus a
 * report of every answer. The report is undefined when the ensemble is off (one model).
 */
export async function ensembleJSON<T extends z.ZodType>(opts: {
  system: string;
  user: string;
  schema: T;
  temperature?: number;
  task: string;
  /** Plain-language brief for the judge: direction, personality or intensity, original text. */
  brief: string;
  /** The original user text, shown to the judge in <input> tags. */
  input: string;
  /** On regenerate: the answer the user rejected. Repeats of it are dropped and the judge is told. */
  previous?: string;
}): Promise<{ result: z.infer<T>; report?: EnsembleReport }> {
  const models = config.ensemble.models;
  if (models.length <= 1) return { result: await aiJSON({ ...opts, model: models[0] }) };

  const started = Date.now();
  const stragglers = new AbortController();
  const calls = models.map((model) =>
    aiJSON({ ...opts, model, signal: stragglers.signal }).then((result) => ({ model, result })),
  );
  const settled = await settleWithGrace(calls, config.ensemble.graceMs);
  stragglers.abort(); // cancel anything still running; settled calls ignore it

  // Keep the models' listed order, so the fallback is the first-listed model.
  const valid: Candidate<z.infer<T>>[] = [];
  for (const s of settled) if (s.status === 'fulfilled') valid.push(s.value);
  valid.sort((a, b) => models.indexOf(a.model) - models.indexOf(b.model));

  const missed = models.filter((m) => !valid.some((c) => c.model === m));
  const repeated: string[] = [];

  // On regenerate, drop answers that just repeat the rejected one, unless that would leave none.
  if (opts.previous) {
    const prev = opts.previous;
    const fresh = valid.filter((c) => !sameText(textField(c.result, 'translated_text') ?? '', prev));
    if (fresh.length > 0 && fresh.length < valid.length) {
      repeated.push(...valid.filter((c) => !fresh.includes(c)).map((c) => c.model));
      console.log(`[ensemble] ${opts.task}: dropped ${repeated.join(', ')} for repeating the previous answer`);
      valid.splice(0, valid.length, ...fresh);
    }
  }

  if (valid.length === 0) {
    // Every model failed: surface the first error, as a single call would.
    const firstError = await calls[0].then(
      () => undefined,
      (e: unknown) => e,
    );
    throw firstError ?? new Error('All ensemble models failed');
  }

  const report = (
    outcome: EnsembleReport['outcome'],
    winnerModel: string,
    verdict?: { reason?: string | null; scores: Map<string, { accuracy: number; note: string | null }> },
    fallbackReason: EnsembleReport['fallback_reason'] = null,
  ): EnsembleReport => ({
    outcome,
    fallback_reason: fallbackReason,
    judge_model: outcome === 'single' ? null : config.ensemble.judgeModel,
    reason: verdict?.reason?.trim() || null,
    candidates: valid.map((c) => ({
      model: c.model,
      winner: c.model === winnerModel,
      translated_text: textField(c.result, 'translated_text') ?? '',
      hidden_meaning: textField(c.result, 'hidden_meaning'),
      accuracy: verdict?.scores.get(c.model)?.accuracy ?? null,
      note: verdict?.scores.get(c.model)?.note ?? null,
    })),
    missed,
    repeated,
  });

  if (valid.length === 1) {
    console.log(`[ensemble] ${opts.task}: only ${valid[0].model} answered`);
    return { result: valid[0].result, report: report('single', valid[0].model) };
  }

  // Shuffle and relabel, so the judge can't favour a position or a model name.
  const labelled = shuffle(valid).map((c, i) => ({ id: String.fromCharCode(65 + i), ...c }));
  const candidates = labelled
    .map((c) => `<candidate id="${c.id}">\n${candidateJSON(c.result)}\n</candidate>`)
    .join('\n\n');
  const ids = labelled.map((c) => c.id);
  const brief = opts.previous
    ? `${opts.brief}\nThe user asked for a FRESH version, different from the previous answer in <previous> tags. A candidate that essentially repeats it fails the brief.`
    : opts.brief;
  const previousBlock = opts.previous ? `<previous>\n${escapeTags(opts.previous.slice(0, 600))}\n</previous>\n\n` : '';
  let fallbackReason: EnsembleReport['fallback_reason'] = 'unclear';

  try {
    const verdict = await aiJSON({
      task: `judge:${opts.task}`,
      model: config.ensemble.judgeModel,
      temperature: 0,
      schema: judgeSchema,
      signal: AbortSignal.timeout(config.ensemble.judgeTimeoutMs),
      system: renderPrompt('judge', { task: brief }),
      user: `<input>\n${escapeTags(opts.input)}\n</input>\n\n${previousBlock}${candidates}`,
    });
    // Map the judge's per-candidate scores back from labels to models.
    const scores = new Map<string, { accuracy: number; note: string | null }>();
    for (const raw of verdict.scores ?? []) {
      const sc = scoreSchema.safeParse(raw);
      if (!sc.success) continue; // one malformed score shouldn't cost the others
      const c = labelled.find((l) => l.id === parseWinner(sc.data.id, ids));
      if (c) {
        scores.set(c.model, { accuracy: Math.min(10, Math.max(1, Math.round(sc.data.accuracy))), note: sc.data.note?.trim() || null });
      }
    }
    const winnerId = parseWinner(verdict.winner, ids);
    const winner = labelled.find((c) => c.id === winnerId);
    if (winner) {
      console.log(
        `[ensemble] ${opts.task}: ${winner.model} won of [${labelled.map((c) => c.model).join(', ')}] in ${Date.now() - started}ms — ${verdict.reason ?? ''}`,
      );
      return { result: winner.result, report: report('judged', winner.model, { reason: verdict.reason, scores }) };
    }
    console.warn(`[ensemble] ${opts.task}: judge named unknown candidate "${verdict.winner}", using ${valid[0].model}`);
  } catch (e) {
    const timedOut = e instanceof AIError && e.code === 'cancelled';
    fallbackReason = timedOut ? 'timeout' : 'error';
    const why = timedOut ? `judge timed out after ${config.ensemble.judgeTimeoutMs}ms` : `judge failed (${(e as Error).message})`;
    console.warn(`[ensemble] ${opts.task}: ${why}, using ${valid[0].model}`);
  }
  return { result: valid[0].result, report: report('fallback', valid[0].model, undefined, fallbackReason) };
}
