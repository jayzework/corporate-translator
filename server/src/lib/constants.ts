export const CATEGORIES = [
  'Meetings',
  'Management',
  'Deadlines',
  'HR',
  'Office Politics',
  'Emails',
  'Productivity',
  'Project Management',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const PERSONALITIES = [
  'professional',
  'brutally_honest',
  'sarcastic',
  'gen_z',
  'passive_aggressive',
  'office_gossip',
] as const;
export type Personality = (typeof PERSONALITIES)[number];

// Personality labels and voices live in the skill: .claude/skills/corporate-translator/personalities.json

export const DIRECTIONS = ['corporate_to_human', 'human_to_corporate'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export function normalizePhrase(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
