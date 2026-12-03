import { readFileSync } from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { PERSONALITIES, type Personality } from '../lib/constants.js';

/**
 * The translation prompts live in the Claude Code skill at .claude/skills/corporate-translator,
 * so the app and the skill share one copy. Files are cached in production and re-read in
 * development, so prompt edits apply without a restart.
 */

const cache = new Map<string, string>();

function readSkillFile(rel: string): string {
  const cached = config.isProd ? cache.get(rel) : undefined;
  if (cached !== undefined) return cached;
  const file = path.join(config.skillDir, rel);
  let text: string;
  try {
    text = readFileSync(file, 'utf8').trim();
  } catch (e) {
    throw new Error(`Could not read skill file ${file}: ${(e as Error).message}`);
  }
  cache.set(rel, text);
  return text;
}

export type PromptName = 'to-human' | 'to-corporate' | 'judge' | 'safety' | 'intensity-scale';

/** Renders prompts/<name>.md, replacing {{var}}. Throws on a missing or unused variable. */
export function renderPrompt(name: PromptName, vars: Record<string, string | number> = {}): string {
  const template = readSkillFile(`prompts/${name}.md`);
  const out = template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
    if (!(key in vars)) throw new Error(`Skill prompt ${name}.md uses {{${key}}} but no value was given`);
    return String(vars[key]);
  });
  return out;
}

export function personalityGuide(p: Personality): { label: string; voice: string } {
  const all = JSON.parse(readSkillFile('personalities.json')) as Record<string, { label?: unknown; voice?: unknown }>;
  const entry = all[p];
  if (!entry || typeof entry.label !== 'string' || typeof entry.voice !== 'string') {
    throw new Error(`personalities.json has no valid entry for "${p}"`);
  }
  return { label: entry.label, voice: entry.voice };
}

/** Fails fast at boot if the skill folder is missing or incomplete. */
export function checkSkill(): void {
  for (const p of PERSONALITIES) personalityGuide(p);
  for (const n of ['to-human', 'to-corporate', 'judge', 'safety', 'intensity-scale'] as const) readSkillFile(`prompts/${n}.md`);
}
