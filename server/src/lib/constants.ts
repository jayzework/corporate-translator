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

export const PERSONALITY_GUIDE: Record<Personality, { label: string; voice: string }> = {
  professional: {
    label: 'Professional',
    voice: 'Clear, neutral and polite. Explain plainly what the speaker means, like a helpful senior colleague.',
  },
  brutally_honest: {
    label: 'Brutally Honest',
    voice: 'Blunt and direct. Say what the sentence most probably REALLY means, no sugar-coating, short sentences.',
  },
  sarcastic: {
    label: 'Sarcastic',
    voice: 'Dry, funny, exaggerated. Mock the jargon affectionately with witty hyperbole.',
  },
  gen_z: {
    label: 'Gen Z',
    voice: 'Casual Gen Z internet slang (e.g. "no cap", "lowkey", "it\'s giving", "bestie", "fr"), lowercase-friendly, maybe one emoji. Must still be understandable.',
  },
  passive_aggressive: {
    label: 'Passive Aggressive',
    voice: 'Surface the hidden frustration. Sound like an email that starts "Per my last email..." and ends "Thanks!!" with simmering resentment.',
  },
  office_gossip: {
    label: 'Office Gossip',
    voice: 'Whispered office gossip. Speculate (playfully, generically — never about real people) on the workplace politics behind the sentence: who is covering for whom, what reorg is coming, etc.',
  },
};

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
