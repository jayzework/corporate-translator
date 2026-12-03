import { ArrowRight, ArrowUp, Inbox, Share2, Star } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { JargonMeter, TranslationResult } from '../components/TranslationResult';
import { AILoading, Button, CategoryBadge, EmptyState, ErrorNotice, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { personalityById } from '../lib/constants';
import type { Daily, Detection, Phrase, Translation } from '../lib/types';
import { copyText, timeAgo } from '../lib/utils';

interface DashboardData {
  totals: { translations: number; phrases: number; users: number; community: number };
  mine: { translations: number; today: number; favourites: number; phrases: number };
  recent: Translation[];
  popular_phrases: Phrase[];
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
    if (await copyText(text)) toast('Copied — ready to paste into Slack');
  }

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold">Phrase of the day</h2>
        {data && (
          <span className="text-xs text-ink-500">
            {data.source === 'ai' ? 'Picked by AI' : 'From the dictionary'} · {new Date(data.day + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
          </span>
        )}
      </div>
      {loading ? (
        <div className="mt-4 space-y-3">
          <Skeleton className="h-7 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
        </div>
      ) : error ? (
        <div className="mt-4">
          <ErrorNotice error={error} onRetry={load} />
        </div>
      ) : data ? (
        <>
          <p className="mt-3 font-display text-xl leading-snug font-bold text-ink-900 sm:text-2xl">&ldquo;{data.phrase}&rdquo;</p>
          <p className="mt-2 text-base text-ink-700">
            <span className="font-semibold text-ink-900">Translation:</span> {data.translation}
          </p>
          {data.explanation && <p className="mt-2 max-w-2xl text-sm text-ink-500">{data.explanation}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="sm" onClick={share} icon={<Share2 className="size-4" />}>
              Share
            </Button>
            <a
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.origin)}`}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-semibold text-accent-700 underline-offset-4 hover:underline"
            >
              Post to LinkedIn (ironically)
            </a>
            <span className="ml-auto rounded-full bg-ink-100 px-3 py-1 text-xs font-semibold text-ink-700">
              {data.category} · humour {data.humour_rating}/10
            </span>
          </div>
        </>
      ) : (
        <p className="mt-4 text-ink-600">Add some phrases to the dictionary to get a Phrase of the Day.</p>
      )}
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
    if (loading || text.trim().length < 2) return;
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
      <div>
        <h2 className="text-lg font-bold">Quick translate</h2>
        <p className="text-sm text-ink-500">Paste anything. We detect whether it&apos;s jargon or plain speech, then translate the other way.</p>
      </div>
      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label htmlFor="quick-text" className="label">
            Your text
          </label>
          <textarea
            id="quick-text"
            className="input min-h-36 resize-y"
            placeholder={'"Let\'s take this offline" or "I need a nap"'}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit();
            }}
            maxLength={2000}
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-ink-500 tabular-nums">{text.length}/2000</span>
            <Button type="submit" loading={loading} disabled={text.trim().length < 2} icon={!loading && <ArrowRight className="size-4" />}>
              Translate
            </Button>
          </div>
        </form>
        <div className="min-w-0 rounded-2xl bg-ink-50 p-4">
          <ErrorNotice error={error} onRetry={() => submit()} className="mb-3" />
          {loading ? (
            <AILoading label="Detecting corporate language…" />
          ) : result ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                <span className="font-semibold text-ink-800">
                  {result.detection.suggested_direction === 'corporate_to_human' ? 'Corporate jargon detected' : 'Plain human detected'}
                </span>
                <JargonMeter score={result.detection.jargon_score} />
                <span className="w-full text-xs text-ink-500">{result.detection.reason}</span>
              </div>
              <TranslationResult translation={result.translation} compact onChange={(t) => setResult({ ...result, translation: t })} />
              <Link
                to={`/translate?mode=${result.translation.direction}&text=${encodeURIComponent(result.translation.input_text)}`}
                className="inline-flex items-center gap-1 text-sm font-semibold text-accent-700 hover:underline"
              >
                Try other personalities in the full translator <ArrowRight className="size-3.5" />
              </Link>
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-ink-500">Your translation will appear here, next to what you typed.</p>
          )}
        </div>
      </div>
    </section>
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
          {greeting()}, {user?.display_name.split(' ')[0]}
        </h1>
        <p className="mt-1 text-sm text-ink-500">
          {data ? `${data.mine.today} translated today · ${data.mine.translations} in total · ${data.mine.favourites} favourites. ` : ''}
          {quip}
        </p>
      </div>

      <QuickTranslate onDone={load} />

      <PhraseOfTheDay />

      {error ? <ErrorNotice error={error} onRetry={load} /> : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Recent translations</h2>
            <Link to="/history" className="text-sm font-medium text-accent-600 hover:underline">
              View all
            </Link>
          </div>
          {!data ? (
            <div className="space-y-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-16" />)}</div>
          ) : data.recent.length ? (
            <ul className="divide-y divide-ink-100">
              {data.recent.map((t) => {
                const p = personalityById(t.personality);
                return (
                  <li key={t.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2 text-xs text-ink-400">
                      <span className="rounded-md bg-ink-100 px-1.5 py-0.5 font-medium text-ink-600">
                        {t.direction === 'corporate_to_human' ? p?.label : `Corporate ${t.intensity}/10`}
                      </span>
                      {timeAgo(t.created_at)}
                      {t.is_favourite && <Star className="size-3.5 fill-amber-400 text-amber-400" />}
                    </div>
                    <p className="mt-1 truncate text-sm text-ink-500">{t.input_text}</p>
                    <p className="text-sm font-medium text-ink-800">{t.translated_text}</p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState icon={Inbox} title="No translations yet" action={<Link to="/translate"><Button size="sm">Translate something</Button></Link>}>
              Your translations will show up here.
            </EmptyState>
          )}
        </section>

        <section className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Most popular phrases</h2>
            <Link to="/dictionary" className="text-sm font-medium text-accent-600 hover:underline">
              Dictionary
            </Link>
          </div>
          {!data ? (
            <div className="space-y-3">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : (
            <ol className="space-y-3">
              {data.popular_phrases.map((p, i) => (
                <li key={p.id} className="flex gap-3">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-ink-100 text-xs font-bold text-ink-700">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink-800">&ldquo;{p.phrase}&rdquo;</p>
                    <p className="text-sm text-ink-500">{p.plain_english}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <CategoryBadge category={p.category} />
                      <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-ink-600 tabular-nums"><ArrowUp className="size-3" aria-hidden />{p.score}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
