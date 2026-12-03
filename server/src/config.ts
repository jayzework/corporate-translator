import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const isProd = process.env.NODE_ENV === 'production';
const jwtSecret = process.env.JWT_SECRET ?? '';
if (!jwtSecret || jwtSecret === 'change-me-to-a-long-random-string') {
  if (isProd) throw new Error('JWT_SECRET must be set to a long random string in production.');
  console.warn('[config] JWT_SECRET is not set — using an insecure development secret.');
}

/** A non-negative number from the environment, or the fallback if it is unset or not a number. */
function envMs(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (Number.isFinite(n) && n >= 0) return n;
  console.warn(`[config] ${name}="${raw}" is not a number of milliseconds — using ${fallback}.`);
  return fallback;
}

const model = process.env.OPENCODE_MODEL || 'kimi-k3';

export const config = {
  isProd,
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: jwtSecret || 'dev-only-insecure-secret',
  databasePath: path.resolve(serverRoot, process.env.DATABASE_PATH ?? './data/corporate-translator.db'),
  clientDist: path.resolve(serverRoot, '../client/dist'),
  // The Claude Code skill that holds the translation prompts (shared by the app and Claude Code).
  skillDir: path.resolve(serverRoot, process.env.SKILL_DIR ?? '../.claude/skills/corporate-translator'),
  ai: {
    apiKey: process.env.OPENCODE_API_KEY ?? '',
    baseUrl: (process.env.OPENCODE_BASE_URL ?? 'https://opencode.ai/inference/go/v1').replace(/\/+$/, ''),
    model,
    timeoutMs: envMs('OPENCODE_TIMEOUT_MS', 45000),
  },
  ensemble: {
    // Translations go to every model here in parallel; a judge keeps the most accurate answer.
    // Opt-in: unset (or a single model) means translations use OPENCODE_MODEL alone, as before.
    models: (() => {
      const list = (process.env.OPENCODE_ENSEMBLE_MODELS ?? '')
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean);
      // Duplicates are dropped: results are matched back to models by name.
      return list.length > 0 ? [...new Set(list)] : [model];
    })(),
    // A model outside the ensemble, so the judge isn't grading its own answers.
    judgeModel: process.env.OPENCODE_JUDGE_MODEL || 'gpt-6-luna',
    // After the first valid answer arrives, wait at most this long for the others.
    graceMs: envMs('OPENCODE_ENSEMBLE_GRACE_MS', 5000),
    // The judge gets this long; after that the first valid answer is used.
    judgeTimeoutMs: envMs('OPENCODE_JUDGE_TIMEOUT_MS', 8000),
  },
};
