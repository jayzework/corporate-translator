import { Briefcase, CalendarDays, Clock, Drama, Ear, Flame, FolderKanban, Landmark, Mail, Smile, Sparkles, TrendingUp, Users, Zap, type LucideIcon } from 'lucide-react';
import type { Personality } from './types';

export const PERSONALITIES: { id: Personality; label: string; icon: LucideIcon; blurb: string }[] = [
  { id: 'professional', label: 'Professional', icon: Briefcase, blurb: 'Clear and neutral' },
  { id: 'brutally_honest', label: 'Brutally Honest', icon: Flame, blurb: 'What they really mean' },
  { id: 'sarcastic', label: 'Sarcastic', icon: Drama, blurb: 'Funny & exaggerated' },
  { id: 'gen_z', label: 'Gen Z', icon: Sparkles, blurb: 'no cap, fr fr' },
  { id: 'passive_aggressive', label: 'Passive Aggressive', icon: Smile, blurb: 'Thanks!!' },
  { id: 'office_gossip', label: 'Office Gossip', icon: Ear, blurb: 'The politics behind it' },
];

export const personalityById = (id: string | null | undefined) => PERSONALITIES.find((p) => p.id === id);

export const CATEGORIES = ['Meetings', 'Management', 'Deadlines', 'HR', 'Office Politics', 'Emails', 'Productivity', 'Project Management'] as const;

export const CATEGORY_STYLE: Record<string, string> = {
  Meetings: 'bg-sky-50 text-sky-700 ring-sky-200',
  Management: 'bg-blue-50 text-blue-700 ring-blue-200',
  Deadlines: 'bg-rose-50 text-rose-700 ring-rose-200',
  HR: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'Office Politics': 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200',
  Emails: 'bg-amber-50 text-amber-700 ring-amber-200',
  Productivity: 'bg-teal-50 text-teal-700 ring-teal-200',
  'Project Management': 'bg-orange-50 text-orange-700 ring-orange-200',
};

export const CATEGORY_ICON: Record<string, LucideIcon> = {
  Meetings: CalendarDays,
  Management: TrendingUp,
  Deadlines: Clock,
  HR: Users,
  'Office Politics': Landmark,
  Emails: Mail,
  Productivity: Zap,
  'Project Management': FolderKanban,
};

export const AVATAR_STYLE: Record<string, string> = {
  violet: 'bg-violet-100 text-violet-700',
  indigo: 'bg-indigo-100 text-indigo-700',
  sky: 'bg-sky-100 text-sky-700',
  emerald: 'bg-emerald-100 text-emerald-700',
  amber: 'bg-amber-100 text-amber-700',
  orange: 'bg-orange-100 text-orange-700',
  rose: 'bg-rose-100 text-rose-700',
  fuchsia: 'bg-fuchsia-100 text-fuchsia-700',
};
export const AVATAR_COLORS = Object.keys(AVATAR_STYLE);

export const INTENSITY_LABELS: Record<number, string> = {
  1: 'Basically English',
  2: 'Polite Professional',
  3: 'Business Casual',
  4: 'Standard Email',
  5: 'Middle Manager',
  6: 'Senior Manager',
  7: 'Consultant',
  8: 'Management Consultant',
  9: 'Chief Synergy Officer',
  10: 'Buzzword Singularity',
};

export const LOADING_LINES = [
  'Aligning stakeholders…',
  'Circling back with the AI…',
  'Leveraging synergies…',
  'Taking this offline…',
  'Moving the needle…',
  'Unpacking the deliverables…',
  'Running it up the flagpole…',
  'Consulting the org chart…',
];
