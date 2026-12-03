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

const judgeSchema = z.object({
  winner: z.string().trim().min(1),
  scores: z
    .array(z.object({ id: z.string(), accuracy: z.coerce.number(), note: z.string().optional() }))
    .optional(),
  reason: z.string().optional(),
});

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
}): Promise<z.infer<T>> {
  const models = config.ensemble.models;
  if (models.length <= 1) return aiJSON({ ...opts, model: models[0] });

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

  if (valid.length === 0) {
    // Every model failed: surface the first error, as a single call would.
    const firstError = await calls[0].then(
      () => undefined,
      (e: unknown) => e,
    );
    throw firstError ?? new Error('All ensemble models failed');
  }
  if (valid.length === 1) {
    console.log(`[ensemble] ${opts.task}: only ${valid[0].model} answered`);
    return valid[0].result;
  }

  // Shuffle and relabel, so the judge can't favour a position or a model name.
  const labelled = shuffle(valid).map((c, i) => ({ id: String.fromCharCode(65 + i), ...c }));
  const candidates = labelled
    .map((c) => `<candidate id="${c.id}">\n${candidateJSON(c.result)}\n</candidate>`)
    .join('\n\n');
  const safeInput = opts.input.replace(/<\/?input>/gi, '');

  try {
    const verdict = await aiJSON({
      task: `judge:${opts.task}`,
      model: config.ensemble.judgeModel,
      temperature: 0,
      schema: judgeSchema,
      signal: AbortSignal.timeout(config.ensemble.judgeTimeoutMs),
      system: renderPrompt('judge', { task: opts.brief }),
      user: `<input>\n${safeInput}\n</input>\n\n${candidates}`,
    });
    const winnerId = parseWinner(verdict.winner, labelled.map((c) => c.id));
    const winner = labelled.find((c) => c.id === winnerId);
    if (winner) {
      console.log(
        `[ensemble] ${opts.task}: ${winner.model} won of [${labelled.map((c) => c.model).join(', ')}] in ${Date.now() - started}ms — ${verdict.reason ?? ''}`,
      );
      return winner.result;
    }
    console.warn(`[ensemble] ${opts.task}: judge named unknown candidate "${verdict.winner}", using ${valid[0].model}`);
  } catch (e) {
    const why =
      e instanceof AIError && e.code === 'cancelled'
        ? `judge timed out after ${config.ensemble.judgeTimeoutMs}ms`
        : `judge failed (${(e as Error).message})`;
    console.warn(`[ensemble] ${opts.task}: ${why}, using ${valid[0].model}`);
  }
  return valid[0].result;
}
