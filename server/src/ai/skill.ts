import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { PERSONALITIES, type Personality } from '../lib/constants.js';

/**
 * The translation prompts live in the Claude Code skill at .claude/skills/corporate-translator,
 * so the app and the skill share one copy. Files are cached: in production for the life of the
 * process, in development until the file's mtime changes, so edits apply without a restart.
 */

const cache = new Map<string, { mtimeMs: number; text: string }>();

function readSkillFile(rel: string): string {
  const file = path.join(config.skillDir, rel);
  const cached = cache.get(rel);
  if (cached && config.isProd) return cached.text;
  try {
    const { mtimeMs } = statSync(file);
    if (cached && cached.mtimeMs === mtimeMs) return cached.text;
    const text = readFileSync(file, 'utf8').trim();
    cache.set(rel, { mtimeMs, text });
    return text;
  } catch (e) {
    throw new Error(`Could not read skill file ${file}: ${(e as Error).message}`);
  }
}

/** The variables each prompt takes: every one must be used, and no other may appear. */
const PROMPT_VARS = {
  'to-human': ['personality_label', 'personality_voice', 'categories', 'safety'],
  'to-corporate': ['intensity', 'intensity_scale', 'categories', 'safety'],
  judge: ['task'],
  safety: [],
  'intensity-scale': [],
} as const;

export type PromptName = keyof typeof PROMPT_VARS;

/**
 * Renders prompts/<name>.md, replacing {{var}}. Throws if the template uses a variable that wasn't
 * given, or never uses one that was: a dropped {{safety}} must fail loudly, not silently remove
 * the house rules.
 */
export function renderPrompt(name: PromptName, vars: Record<string, string | number> = {}): string {
  const template = readSkillFile(`prompts/${name}.md`);
  const used = new Set<string>();
  const out = template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
    if (!(key in vars)) throw new Error(`Skill prompt ${name}.md uses {{${key}}} but no value was given`);
    used.add(key);
    return String(vars[key]);
  });
  const unused = Object.keys(vars).filter((k) => !used.has(k));
  if (unused.length > 0) {
    throw new Error(`Skill prompt ${name}.md never uses ${unused.map((k) => `{{${k}}}`).join(', ')}`);
  }
  return out;
}

let personalities: { source: string; data: Record<string, { label?: unknown; voice?: unknown }> } | undefined;

export function personalityGuide(p: Personality): { label: string; voice: string } {
  const source = readSkillFile('personalities.json');
  if (personalities?.source !== source) personalities = { source, data: JSON.parse(source) };
  const entry = personalities.data[p];
  if (!entry || typeof entry.label !== 'string' || typeof entry.voice !== 'string') {
    throw new Error(`personalities.json has no valid entry for "${p}"`);
  }
  return { label: entry.label, voice: entry.voice };
}

/**
 * Fails fast at boot: every personality must exist, and every prompt must render with exactly
 * its variables, so a misspelled or dropped {{variable}} stops the server instead of a request.
 */
export function checkSkill(): void {
  for (const p of PERSONALITIES) personalityGuide(p);
  for (const [name, keys] of Object.entries(PROMPT_VARS) as [PromptName, readonly string[]][]) {
    renderPrompt(name, Object.fromEntries(keys.map((k) => [k, 'x'])));
  }
}
