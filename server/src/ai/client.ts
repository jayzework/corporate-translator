import { createHash } from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { requestContext } from '../lib/requestContext.js';

const USER_AGENT = 'corporate-translator/1.0';

/**
 * OpenCode Go asks clients to send a stable session ID per conversation (used for routing and
 * prompt caching). We use one session per user per feature, hashed so no raw user IDs leave the server.
 */
function sessionId(task: string, model: string): string {
  const who = requestContext.getStore()?.userId ?? 'system';
  const feature = task.split(':')[0];
  return createHash('sha256').update(`${config.jwtSecret}:${who}:${feature}:${model}`).digest('hex').slice(0, 32);
}

/**
 * Thin client for the OpenCode Go API (OpenAI-compatible chat completions).
 *
 * Every AI feature in the app goes through `aiJSON`, which:
 *  - calls the provider from the backend only (the key never reaches the browser),
 *  - asks for a strict JSON object and extracts it robustly,
 *  - validates it against a zod schema, and asks the model to repair it once if invalid,
 *  - retries transient failures (429 / 5xx / network) with backoff,
 *  - maps every failure to an AIError with a user-friendly message. Nothing is ever faked.
 */

export type AIErrorCode =
  | 'not_configured'
  | 'auth_failed'
  | 'rate_limited'
  | 'timeout'
  | 'unavailable'
  | 'invalid_response'
  | 'cancelled';

export class AIError extends Error {
  constructor(
    public code: AIErrorCode,
    message: string,
    public status: number,
    public retryable: boolean,
  ) {
    super(message);
  }
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export function aiConfigured(): boolean {
  return Boolean(config.ai.apiKey);
}

/** Waits `ms`, or less if `signal` aborts first (the caller then checks the signal). */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done, { once: true });
  });
}

/** The caller gave up on this request (e.g. the ensemble already has its answer). Never shown to users. */
const cancelledError = () => new AIError('cancelled', 'The AI request was cancelled.', 503, false);

async function chatCompletion(
  messages: ChatMessage[],
  temperature: number,
  session: string,
  model: string,
  signal?: AbortSignal,
): Promise<string> {
  if (!config.ai.apiKey) {
    throw new AIError(
      'not_configured',
      'The AI translator is not configured yet. Add OPENCODE_API_KEY to server/.env and restart the server.',
      503,
      false,
    );
  }

  const maxAttempts = 3;
  let lastError: AIError | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) throw cancelledError();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.ai.timeoutMs);
    try {
      const res = await fetch(`${config.ai.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: signal ? AbortSignal.any([controller.signal, signal]) : controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.ai.apiKey}`,
          'User-Agent': USER_AGENT,
          'x-opencode-session': session,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_tokens: 4000,
        }),
      });

      if (res.status === 401 || res.status === 403) {
        throw new AIError('auth_failed', 'The AI provider rejected our API key. Check OPENCODE_API_KEY.', 502, false);
      }
      if (res.status === 429) {
        const retryAfter = Number(res.headers.get('retry-after'));
        lastError = new AIError(
          'rate_limited',
          'The AI is fielding too many requests right now. Please try again in a moment.',
          429,
          true,
        );
        if (attempt < maxAttempts) {
          await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 8000) : 1500 * attempt, signal);
          continue;
        }
        throw lastError;
      }
      if (res.status >= 500) {
        lastError = new AIError('unavailable', `The AI service is unavailable (HTTP ${res.status}). Please try again.`, 503, true);
        if (attempt < maxAttempts) {
          await sleep(1000 * attempt, signal);
          continue;
        }
        throw lastError;
      }
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        console.error('[ai] provider error', res.status, body.slice(0, 500));
        throw new AIError('unavailable', `The AI provider returned an error (HTTP ${res.status}).`, 502, false);
      }

      const data = (await res.json()) as {
        choices?: { message?: { content?: string | null } }[];
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content || !content.trim()) {
        throw new AIError('invalid_response', 'The AI returned an empty response. Please try again.', 502, true);
      }
      return content;
    } catch (err) {
      if (err instanceof AIError) throw err;
      if (signal?.aborted) throw cancelledError();
      const aborted = err instanceof Error && err.name === 'AbortError';
      lastError = aborted
        ? new AIError('timeout', 'The AI took too long to respond. Please try again.', 504, true)
        : new AIError('unavailable', 'Could not reach the AI service. Check your connection and try again.', 503, true);
      if (attempt < maxAttempts && !aborted) {
        await sleep(800 * attempt, signal);
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new AIError('unavailable', 'The AI service is unavailable.', 503, true);
}

/** Pulls the first JSON object out of a model reply (handles ```json fences and chatter). */
export function extractJSON(text: string): unknown {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : cleaned;
  const start = candidate.indexOf('{');
  if (start === -1) throw new Error('No JSON object found');
  // Walk forward to the matching closing brace, respecting strings.
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < candidate.length; i++) {
    const ch = candidate[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return JSON.parse(candidate.slice(start, i + 1));
    }
  }
  throw new Error('Unterminated JSON object');
}

const JSON_RULES = `
Respond with ONE valid JSON object only. No markdown, no code fences, no commentary before or after.
Use double quotes. Do not include trailing commas.`;

export async function aiJSON<T extends z.ZodType>(opts: {
  system: string;
  user: string;
  schema: T;
  temperature?: number;
  task: string;
  /** Defaults to OPENCODE_MODEL. */
  model?: string;
  /** Aborting it cancels the request and any retries; the call then rejects with code 'cancelled'. */
  signal?: AbortSignal;
}): Promise<z.infer<T>> {
  const model = opts.model ?? config.ai.model;
  const messages: ChatMessage[] = [
    { role: 'system', content: `${opts.system.trim()}\n${JSON_RULES}` },
    { role: 'user', content: opts.user },
  ];
  const temperature = opts.temperature ?? 0.7;
  const started = Date.now();
  const session = sessionId(opts.task, model);

  for (let attempt = 1; attempt <= 2; attempt++) {
    const raw = await chatCompletion(messages, temperature, session, model, opts.signal);
    let problem: string;
    try {
      const parsed = opts.schema.safeParse(extractJSON(raw));
      if (parsed.success) {
        console.log(`[ai] ${opts.task} (${model}) ok in ${Date.now() - started}ms`);
        return parsed.data;
      }
      problem = parsed.error.issues
        .slice(0, 6)
        .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
        .join('; ');
    } catch (e) {
      problem = `Not parseable as JSON (${(e as Error).message}).`;
    }
    console.warn(`[ai] ${opts.task} (${model}) invalid response (attempt ${attempt}): ${problem}`);
    // Ask the model to repair its own output once.
    messages.push({ role: 'assistant', content: raw.slice(0, 6000) });
    messages.push({
      role: 'user',
      content: `Your reply did not match the required JSON format: ${problem}\nReturn the corrected JSON object only.`,
    });
  }
  throw new AIError(
    'invalid_response',
    'The AI returned an answer we could not understand, so nothing was saved. Please try again.',
    502,
    true,
  );
}
