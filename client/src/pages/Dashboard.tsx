import { ArrowRight, BookOpen, Languages, Share2, Sparkles, Star, Trophy, Zap } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { JargonMeter, TranslationResult } from '../components/TranslationResult';
import { AILoading, Avatar, Button, CategoryBadge, EmptyState, ErrorNotice, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { personalityById } from '../lib/constants';
import type { Contributor, Daily, Detection, Phrase, Translation } from '../lib/types';
import { copyText, timeAgo } from '../lib/utils';

interface DashboardData {
  totals: { translations: number; phrases: number; users: number; community: number };
  mine: { translations: number; today: number; favourites: number; phrases: number };
  recent: Translation[];
  popular_phrases: Phrase[];
  top_contributors: Contributor[];
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

const QUIPS = [
  "Let's make today a high-impact, low-meeting kind of day.",
  'Your calendar called. It wants its focus time back.',
  'Remember: "quick sync" is never quick.',
  "Today's goal: decode at least one email from leadership.",
];

function PhraseOfTheDay() {
  const toast = useToast();
  const [data, setData] = useState<Daily | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    api
      .get<{ daily: Daily | null }>('/daily')
      .then((r) => setData(r.daily))
      .catch(setError)
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  async function share() {
    if (!data) return;
    const text = `Corporate Phrase of the Day: "${data.phrase}"\nTranslation: ${data.translation}\n— via Corporate Translator`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Corporate Phrase of the Day', text });
        return;
      } catch {
        /* user cancelled: fall back to copy */
      }
    }
    if (await copyText(text)) toast('Copied — ready to paste into Slack 📋');
  }

  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600 via-indigo-600 to-indigo-700 p-6 text-white shadow-lg shadow-indigo-600/20 sm:p-8">
      <div className="absolute -top-16 -right-16 size-64 rounded-full bg-orange-400/25 blur-3xl" />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide uppercase ring-1 ring-white/20">
            <Sparkles className="size-3.5" /> Corporate Phrase of the Day
          </p>
          {data && (
            <span className="text-xs text-violet-200">
              {data.source === 'ai' ? 'Picked by AI' : 'From the dictionary'} · {new Date(data.day + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
            </span>
          )}
        </div>
        {loading ? (
          <div className="mt-6 space-y-3">
            <div className="h-9 w-3/4 animate-pulse rounded-lg bg-white/20" />
            <div className="h-5 w-1/2 animate-pulse rounded-lg bg-white/15" />
          </div>
        ) : error ? (
          <div className="mt-4">
            <ErrorNotice error={error} onRetry={load} />
          </div>
        ) : data ? (
          <>
            <h2 className="mt-5 font-display text-3xl leading-tight font-extrabold text-white sm:text-4xl">&ldquo;{data.phrase}&rdquo;</h2>
            <p className="mt-3 text-lg text-violet-100">
              <span className="font-semibold text-orange-300">Translation:</span> {data.translation}
            </p>
            <p className="mt-2 max-w-2xl text-sm text-violet-200">{data.explanation}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button variant="accent" size="sm" onClick={share} icon={<Share2 className="size-4" />}>
                Share
              </Button>
              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.origin)}`}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-medium text-violet-100 underline-offset-4 hover:underline"
              >
                Post to LinkedIn (ironically)
              </a>
              <span className="ml-auto rounded-full bg-white/15 px-3 py-1 text-xs ring-1 ring-white/20">
                {data.category} · humour {data.humour_rating}/10
              </span>
            </div>
          </>
        ) : (
          <p className="mt-4 text-violet-100">Add some phrases to the dictionary to get a Phrase of the Day.</p>
        )}
      </div>
    </section>
  );
}

function QuickTranslate({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] = useState<{ detection: Detection; translation: Translation } | null>(null);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (text.trim().length < 2) return;
    setLoading(true);
    setError(null);
    try {
      const r = await api.post<{ detection: Detection; translation: Translation }>('/translate/auto', { text: text.trim() });
      setResult(r);
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <div className="flex size-8 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
          <Zap className="size-4" />
        </div>
        <div>
          <h2 className="text-base font-semibold">Quick translate</h2>
          <p className="text-xs text-slate-500">AI detects whether it&apos;s jargon or human, then translates the other way.</p>
        </div>
      </div>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          className="input"
          placeholder='Paste anything — "Let&apos;s take this offline" or "I need a nap"'
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          aria-label="Text to translate"
        />
        <Button type="submit" loading={loading} disabled={text.trim().length < 2} className="shrink-0" icon={!loading && <ArrowRight className="size-4" />}>
          Translate
        </Button>
      </form>
      <ErrorNotice error={error} onRetry={() => submit()} className="mt-4" />
      {loading && <AILoading label="Detecting corporate language…" />}
      {result && !loading && (
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-slate-50 px-4 py-3 text-sm">
            <span className="font-semibold text-slate-700">
              {result.detection.suggested_direction === 'corporate_to_human' ? '🕵️ Corporate jargon detected' : '🙂 Plain human detected'}
            </span>
            <JargonMeter score={result.detection.jargon_score} />
            <span className="w-full text-xs text-slate-500">{result.detection.reason}</span>
          </div>
          <TranslationResult translation={result.translation} compact onChange={(t) => setResult({ ...result, translation: t })} />
          <Link
            to={`/translate?mode=${result.translation.direction}&text=${encodeURIComponent(result.translation.input_text)}`}
            className="inline-flex items-center gap-1 text-sm font-medium text-violet-600 hover:underline"
          >
            Try other personalities in the full translator <ArrowRight className="size-3.5" />
          </Link>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, sub, icon }: { label: string; value: number | string; sub?: string; icon: React.ReactNode }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <span className="text-slate-400">{icon}</span>
      </div>
      <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">{value.toLocaleString()}</p>
      {sub && <p className="text-xs text-slate-400">{sub}</p>}
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [quip] = useState(() => QUIPS[Math.floor(Math.random() * QUIPS.length)]);

  const load = () =>
    api
      .get<DashboardData>('/stats/dashboard')
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch(setError);
  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">
          {greeting()}, {user?.display_name.split(' ')[0]} 👋
        </h1>
        <p className="mt-1 text-sm text-slate-500">{quip}</p>
      </div>

      <PhraseOfTheDay />

      {error ? <ErrorNotice error={error} onRetry={load} /> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {data ? (
          <>
            <Stat label="Total translations" value={data.totals.translations} sub="across all users" icon={<Languages className="size-4" />} />
            <Stat label="Your translations" value={data.mine.translations} sub={`${data.mine.today} today`} icon={<Sparkles className="size-4" />} />
            <Stat label="Dictionary phrases" value={data.totals.phrases} sub={`${data.totals.community} from the community`} icon={<BookOpen className="size-4" />} />
            <Stat label="Your favourites" value={data.mine.favourites} sub={`${data.mine.phrases} phrases submitted`} icon={<Star className="size-4" />} />
          </>
        ) : (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24" />)
        )}
      </div>

      <QuickTranslate onDone={load} />

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Recent translations</h2>
            <Link to="/history" className="text-sm font-medium text-violet-600 hover:underline">
              View all
            </Link>
          </div>
          {!data ? (
            <div className="space-y-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-16" />)}</div>
          ) : data.recent.length ? (
            <ul className="divide-y divide-slate-100">
              {data.recent.map((t) => {
                const p = personalityById(t.personality);
                return (
                  <li key={t.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                        {t.direction === 'corporate_to_human' ? `${p?.emoji} ${p?.label}` : `👔 Corporate ${t.intensity}/10`}
                      </span>
                      {timeAgo(t.created_at)}
                      {t.is_favourite && <Star className="size-3.5 fill-amber-400 text-amber-400" />}
                    </div>
                    <p className="mt-1 truncate text-sm text-slate-500">{t.input_text}</p>
                    <p className="text-sm font-medium text-slate-800">→ {t.translated_text}</p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState emoji="📭" title="No translations yet" action={<Link to="/translate"><Button size="sm">Translate something</Button></Link>}>
              Your translations will show up here.
            </EmptyState>
          )}
        </section>

        <section className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Most popular phrases</h2>
            <Link to="/dictionary" className="text-sm font-medium text-violet-600 hover:underline">
              Dictionary
            </Link>
          </div>
          {!data ? (
            <div className="space-y-3">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : (
            <ol className="space-y-3">
              {data.popular_phrases.map((p, i) => (
                <li key={p.id} className="flex gap-3">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-violet-50 text-xs font-bold text-violet-600">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800">&ldquo;{p.phrase}&rdquo;</p>
                    <p className="text-sm text-slate-500">{p.plain_english}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <CategoryBadge category={p.category} />
                      <span className="text-xs font-medium text-violet-600">▲ {p.score}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Trophy className="size-4 text-amber-500" /> Community leaderboard
          </h2>
          <Link to="/leaderboard" className="text-sm font-medium text-violet-600 hover:underline">
            Full leaderboard
          </Link>
        </div>
        {!data ? (
          <Skeleton className="h-20" />
        ) : data.top_contributors.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {data.top_contributors.map((c, i) => (
              <div key={c.id} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                <div className="relative">
                  <Avatar name={c.display_name} color={c.avatar_color} />
                  <span className="absolute -top-1 -right-1 text-sm">{['🥇', '🥈', '🥉'][i] ?? ''}</span>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{c.display_name}</p>
                  <p className="text-xs text-slate-500">
                    {c.points} pts · {c.phrases} phrases
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No contributors yet — be the first to submit a phrase!</p>
        )}
      </section>
    </div>
  );
}
