import { Router } from 'express';
import { all, get } from '../db.js';
import { me, requireAuth } from '../lib/auth.js';
import { PHRASE_SELECT, serializePhrase, type PhraseRow } from './phrases.js';
import { serializeTranslation, type TranslationRow } from './history.js';

export const statsRouter = Router();
statsRouter.use(requireAuth);

const RANKS = [
  { min: 0, title: 'Unpaid Intern' },
  { min: 5, title: 'Associate Synergist' },
  { min: 15, title: 'Senior Buzzword Analyst' },
  { min: 30, title: 'Director of Circling Back' },
  { min: 60, title: 'VP of Strategic Alignment' },
  { min: 100, title: 'Chief Synergy Officer' },
];

export function corporateRank(points: number) {
  let current = RANKS[0];
  let next: (typeof RANKS)[number] | null = null;
  for (let i = 0; i < RANKS.length; i++) {
    if (points >= RANKS[i].min) {
      current = RANKS[i];
      next = RANKS[i + 1] ?? null;
    }
  }
  return { title: current.title, points, next_title: next?.title ?? null, next_at: next?.min ?? null };
}

function contributorQuery(limit: number) {
  return all<{ id: number; display_name: string; avatar_color: string; job_title: string | null; phrases: number; votes_received: number; points: number }>(
    `SELECT u.id, u.display_name, u.avatar_color, u.job_title,
       COUNT(DISTINCT p.id) AS phrases,
       COALESCE((SELECT SUM(v.value) FROM phrase_votes v JOIN corporate_phrases p2 ON p2.id = v.phrase_id
                 WHERE p2.user_id = u.id AND v.user_id != u.id), 0) AS votes_received,
       COUNT(DISTINCT p.id) * 5 + COALESCE((SELECT SUM(v.value) FROM phrase_votes v JOIN corporate_phrases p2 ON p2.id = v.phrase_id
                 WHERE p2.user_id = u.id AND v.user_id != u.id), 0) * 2 AS points
     FROM users u JOIN corporate_phrases p ON p.user_id = u.id
     GROUP BY u.id ORDER BY points DESC, phrases DESC LIMIT ?`,
    limit,
  );
}

function topPhrases(viewerId: number, limit: number) {
  return all<PhraseRow>(`SELECT * FROM (${PHRASE_SELECT}) ORDER BY score DESC, humour_rating DESC LIMIT ?`, viewerId, limit).map((r) =>
    serializePhrase(r, viewerId),
  );
}

statsRouter.get('/dashboard', (req, res) => {
  const user = me(req);
  const totals = get<{ translations: number; phrases: number; users: number; community: number }>(
    `SELECT (SELECT COUNT(*) FROM translations) AS translations, (SELECT COUNT(*) FROM corporate_phrases) AS phrases,
            (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM corporate_phrases WHERE is_community = 1) AS community`,
  )!;
  const mine = get<{ translations: number; today: number; favourites: number; phrases: number }>(
    `SELECT (SELECT COUNT(*) FROM translations WHERE user_id = ?) AS translations,
            (SELECT COUNT(*) FROM translations WHERE user_id = ? AND date(created_at) = date('now')) AS today,
            (SELECT COUNT(*) FROM favourites WHERE user_id = ?) AS favourites,
            (SELECT COUNT(*) FROM corporate_phrases WHERE user_id = ?) AS phrases`,
    user.id, user.id, user.id, user.id,
  )!;
  const recent = all<TranslationRow>(
    `SELECT t.*, (f.translation_id IS NOT NULL) AS is_favourite FROM translations t
     LEFT JOIN favourites f ON f.translation_id = t.id AND f.user_id = t.user_id
     WHERE t.user_id = ? ORDER BY t.created_at DESC, t.id DESC LIMIT 5`,
    user.id,
  ).map(serializeTranslation);
  res.json({ totals, mine, recent, popular_phrases: topPhrases(user.id, 5), top_contributors: contributorQuery(5) });
});

statsRouter.get('/leaderboard', (req, res) => {
  const user = me(req);
  const activeTranslators = all<{ id: number; display_name: string; avatar_color: string; job_title: string | null; translations: number; this_week: number }>(
    `SELECT u.id, u.display_name, u.avatar_color, u.job_title, COUNT(t.id) AS translations,
       SUM(CASE WHEN t.created_at >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS this_week
     FROM users u JOIN translations t ON t.user_id = u.id GROUP BY u.id ORDER BY translations DESC LIMIT 10`,
  );
  // Popular translations: inputs translated by at least two different people (so nobody's private text is exposed).
  const popularTranslations = all<{ input_text: string; times: number; people: number; direction: string; avg_humour: number }>(
    `SELECT MIN(input_text) AS input_text, COUNT(*) AS times, COUNT(DISTINCT user_id) AS people,
       MIN(direction) AS direction, ROUND(AVG(humour_rating), 1) AS avg_humour
     FROM translations GROUP BY input_normalized HAVING COUNT(DISTINCT user_id) >= 2
     ORDER BY people DESC, times DESC LIMIT 10`,
  );
  const personalities = all<{ personality: string; uses: number }>(
    `SELECT personality, COUNT(*) AS uses FROM translations WHERE personality IS NOT NULL GROUP BY personality ORDER BY uses DESC`,
  );
  res.json({
    top_contributors: contributorQuery(10).map((c) => ({ ...c, rank: corporateRank(c.points).title })),
    most_liked_phrases: topPhrases(user.id, 10),
    most_active_translators: activeTranslators,
    popular_translations: popularTranslations,
    personalities,
  });
});

statsRouter.get('/me', (req, res) => {
  const user = me(req);
  const s = get<{ translations: number; c2h: number; h2c: number; favourites: number; phrases: number; votes_cast: number; votes_received: number; avg_humour: number | null }>(
    `SELECT (SELECT COUNT(*) FROM translations WHERE user_id = ?) AS translations,
            (SELECT COUNT(*) FROM translations WHERE user_id = ? AND direction = 'corporate_to_human') AS c2h,
            (SELECT COUNT(*) FROM translations WHERE user_id = ? AND direction = 'human_to_corporate') AS h2c,
            (SELECT COUNT(*) FROM favourites WHERE user_id = ?) AS favourites,
            (SELECT COUNT(*) FROM corporate_phrases WHERE user_id = ?) AS phrases,
            (SELECT COUNT(*) FROM phrase_votes WHERE user_id = ?) AS votes_cast,
            COALESCE((SELECT SUM(v.value) FROM phrase_votes v JOIN corporate_phrases p ON p.id = v.phrase_id WHERE p.user_id = ? AND v.user_id != ?), 0) AS votes_received,
            (SELECT ROUND(AVG(humour_rating), 1) FROM translations WHERE user_id = ?) AS avg_humour`,
    user.id, user.id, user.id, user.id, user.id, user.id, user.id, user.id, user.id,
  )!;
  const fav = get<{ personality: string }>(
    `SELECT personality FROM translations WHERE user_id = ? AND personality IS NOT NULL GROUP BY personality ORDER BY COUNT(*) DESC LIMIT 1`,
    user.id,
  );
  const points = s.translations + s.phrases * 5 + s.votes_received * 2 + s.votes_cast;
  res.json({ stats: { ...s, favourite_personality: fav?.personality ?? null }, rank: corporateRank(points) });
});
