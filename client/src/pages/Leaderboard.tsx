import { Award, Flame, Languages, MessageSquareQuote } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Avatar, CategoryBadge, EmptyState, ErrorNotice, PageHeader, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { PERSONALITIES } from '../lib/constants';
import type { Contributor, Phrase } from '../lib/types';
import { cn } from '../lib/utils';

interface LeaderboardData {
  top_contributors: Contributor[];
  most_liked_phrases: Phrase[];
  most_active_translators: { id: number; display_name: string; avatar_color: string; job_title: string | null; translations: number; this_week: number }[];
  popular_translations: { input_text: string; times: number; people: number; direction: string; avg_humour: number }[];
  personalities: { personality: string; uses: number }[];
}

const MEDALS = ['🥇', '🥈', '🥉'];

function Board({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

function Rank({ i }: { i: number }) {
  return (
    <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold', i < 3 ? 'text-lg' : 'bg-slate-100 text-slate-500')}>
      {MEDALS[i] ?? i + 1}
    </span>
  );
}

export function LeaderboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = () => api.get<LeaderboardData>('/stats/leaderboard').then(setData).catch(setError);
  useEffect(() => {
    load();
  }, []);

  if (error) return <ErrorNotice error={error} onRetry={load} />;
  if (!data)
    return (
      <div>
        <PageHeader title="Leaderboard" />
        <div className="grid gap-6 lg:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-80" />)}</div>
      </div>
    );

  const maxUses = Math.max(1, ...data.personalities.map((p) => p.uses));
  const podium = data.top_contributors.slice(0, 3);

  return (
    <div>
      <PageHeader title="Leaderboard" subtitle="Performance reviews, but for jargon. Points: 5 per phrase submitted, 2 per net upvote received." />

      {podium.length > 0 && (
        <div className="mb-8 grid grid-cols-3 items-end gap-3 sm:gap-6">
          {[podium[1], podium[0], podium[2]].map((c, idx) =>
            c ? (
              <div key={c.id} className={cn('card flex flex-col items-center p-4 text-center', idx === 1 ? 'pb-8 ring-2 ring-amber-300 sm:pb-10' : '')}>
                <span className="text-3xl">{MEDALS[[1, 0, 2][idx]]}</span>
                <Avatar name={c.display_name} color={c.avatar_color} size="lg" />
                <p className={cn('mt-2 truncate font-semibold', c.id === user?.id && 'text-violet-700')}>{c.display_name}</p>
                <p className="hidden truncate text-xs text-slate-500 sm:block">{c.rank}</p>
                <p className="mt-1 font-display text-xl font-bold text-slate-900">{c.points} pts</p>
              </div>
            ) : (
              <div key={idx} />
            ),
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Board title="Top contributors" icon={<Award className="size-4 text-amber-500" />}>
          {data.top_contributors.length ? (
            <ul className="space-y-3">
              {data.top_contributors.map((c, i) => (
                <li key={c.id} className={cn('flex items-center gap-3 rounded-xl p-2', c.id === user?.id && 'bg-violet-50')}>
                  <Rank i={i} />
                  <Avatar name={c.display_name} color={c.avatar_color} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {c.display_name} {c.id === user?.id && <span className="text-xs font-normal text-violet-600">(you)</span>}
                    </p>
                    <p className="truncate text-xs text-slate-500">{c.rank}</p>
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    <p className="text-sm font-bold text-slate-900">{c.points} pts</p>
                    {c.phrases} phrases · {c.votes_received} votes
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState emoji="🏁" title="No contributors yet" />
          )}
        </Board>

        <Board title="Most liked phrases" icon={<Flame className="size-4 text-orange-500" />}>
          <ul className="space-y-3">
            {data.most_liked_phrases.map((p, i) => (
              <li key={p.id} className="flex gap-3">
                <Rank i={i} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">&ldquo;{p.phrase}&rdquo;</p>
                  <p className="text-sm text-slate-500">{p.plain_english}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <CategoryBadge category={p.category} />
                    {p.author ? `by ${p.author.display_name}` : 'Official'}
                  </div>
                </div>
                <span className="shrink-0 text-sm font-bold text-violet-600">▲ {p.score}</span>
              </li>
            ))}
          </ul>
        </Board>

        <Board title="Most active translators" icon={<Languages className="size-4 text-violet-500" />}>
          {data.most_active_translators.length ? (
            <ul className="space-y-3">
              {data.most_active_translators.map((t, i) => (
                <li key={t.id} className={cn('flex items-center gap-3 rounded-xl p-2', t.id === user?.id && 'bg-violet-50')}>
                  <Rank i={i} />
                  <Avatar name={t.display_name} color={t.avatar_color} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{t.display_name}</p>
                    <p className="truncate text-xs text-slate-500">{t.job_title ?? 'Synergy Enthusiast'}</p>
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    <p className="text-sm font-bold text-slate-900">{t.translations}</p>
                    {t.this_week} this week
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState emoji="🦗" title="Nobody has translated anything yet" />
          )}
        </Board>

        <Board title="Most popular translations" icon={<MessageSquareQuote className="size-4 text-sky-500" />}>
          {data.popular_translations.length ? (
            <ul className="space-y-3">
              {data.popular_translations.map((t, i) => (
                <li key={t.input_text} className="flex gap-3">
                  <Rank i={i} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-800">&ldquo;{t.input_text}&rdquo;</p>
                    <p className="text-xs text-slate-500">
                      Translated {t.times}× by {t.people} people · {t.direction === 'corporate_to_human' ? 'Corporate → Human' : 'Human → Corporate'} · avg humour {t.avg_humour}/10
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Shows sentences translated by two or more different people.</p>
          )}
          {data.personalities.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-4">
              <p className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Favourite personalities</p>
              <div className="space-y-2">
                {data.personalities.map((p) => {
                  const meta = PERSONALITIES.find((x) => x.id === p.personality);
                  return (
                    <div key={p.personality} className="flex items-center gap-3 text-sm">
                      <span className="w-40 shrink-0 truncate text-slate-600">
                        {meta?.emoji} {meta?.label ?? p.personality}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div className={cn('h-full rounded-full bg-gradient-to-r', meta?.tone ?? 'from-violet-500 to-indigo-500')} style={{ width: `${(p.uses / maxUses) * 100}%` }} />
                      </div>
                      <span className="w-8 text-right text-xs text-slate-500 tabular-nums">{p.uses}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Board>
      </div>
    </div>
  );
}
