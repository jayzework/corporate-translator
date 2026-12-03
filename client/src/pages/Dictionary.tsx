import { Brain, Plus, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { PhraseCard } from '../components/PhraseCard';
import { PhraseFormModal } from '../components/PhraseForm';
import { AILoading, Button, EmptyState, ErrorNotice, PageHeader, Pagination, Segmented, Skeleton } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { CATEGORIES, CATEGORY_EMOJI } from '../lib/constants';
import type { Paged, Phrase, SemanticResult } from '../lib/types';
import { cn, copyText, useDebouncedValue } from '../lib/utils';

const INTENT_EXAMPLES = [
  'How do I politely tell someone that their idea is terrible?',
  'I want to end a meeting that is going nowhere',
  'Say no to extra work without sounding lazy',
  'Blame someone without actually blaming them',
  'Remind someone they ignored my email',
];

function SemanticSearch() {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] = useState<SemanticResult | null>(null);

  async function search(e?: FormEvent, q = query) {
    e?.preventDefault();
    if (q.trim().length < 3) return;
    setQuery(q);
    setLoading(true);
    setError(null);
    try {
      setResult(await api.post<SemanticResult>('/phrases/semantic-search', { query: q.trim() }));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  const updateMatch = (p: Phrase) => setResult((r) => r && { ...r, matches: r.matches.map((m) => (m.phrase.id === p.id ? { ...m, phrase: p } : m)) });

  return (
    <div>
      <form onSubmit={search} className="card overflow-hidden">
        <div className="flex items-start gap-3 p-4 sm:p-5">
          <Brain className="mt-2.5 size-5 shrink-0 text-violet-500" />
          <textarea
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                search();
              }
            }}
            rows={2}
            maxLength={300}
            placeholder="Describe what you want to say… e.g. “How do I politely tell someone their idea is terrible?”"
            className="w-full resize-none border-0 bg-transparent py-2 text-base text-slate-800 outline-none placeholder:text-slate-400"
            aria-label="Describe what you want to express"
          />
          <Button type="submit" loading={loading} disabled={query.trim().length < 3} icon={!loading && <Sparkles className="size-4" />} className="shrink-0">
            Find phrases
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5">
          {INTENT_EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => search(undefined, ex)}
              className="rounded-full bg-white px-2.5 py-1 text-xs text-slate-600 ring-1 ring-slate-200 transition hover:text-violet-700 hover:ring-violet-300"
            >
              {ex}
            </button>
          ))}
        </div>
      </form>

      <div className="mt-6">
        <ErrorNotice error={error} onRetry={() => search()} />
        {loading ? (
          <AILoading label="Interpreting your intent and searching the dictionary…" />
        ) : result ? (
          <div className="space-y-6">
            <div className="rounded-2xl border border-violet-200 bg-violet-50/70 px-5 py-4">
              <p className="text-xs font-semibold tracking-wide text-violet-600 uppercase">The AI thinks you want to</p>
              <p className="mt-1 text-lg font-medium text-violet-950">{result.interpreted_intent}</p>
            </div>

            {result.matches.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {result.matches.map((m, i) => (
                  <PhraseCard
                    key={m.phrase.id}
                    phrase={m.phrase}
                    onChange={updateMatch}
                    onDeleted={(id) => setResult((r) => r && { ...r, matches: r.matches.filter((x) => x.phrase.id !== id) })}
                    extra={
                      <div className="mb-4 rounded-xl bg-gradient-to-r from-violet-50 to-orange-50 px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                          <span className="text-violet-700">#{i + 1} match</span>
                          <span className="text-slate-500">{m.relevance}% relevant</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white">
                          <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-orange-400" style={{ width: `${m.relevance}%` }} />
                        </div>
                        <p className="mt-2 text-sm text-slate-700">💡 {m.why}</p>
                      </div>
                    }
                  />
                ))}
              </div>
            ) : (
              <EmptyState emoji="🤷" title="No close matches in the dictionary">
                Nothing in the dictionary fits that intent yet — check the AI&apos;s fresh suggestions below, or submit one to the community.
              </EmptyState>
            )}

            {result.suggestions.length > 0 && (
              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <Sparkles className="size-4 text-orange-500" /> Fresh suggestions from the AI
                </h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  {result.suggestions.map((s) => (
                    <button
                      key={s.phrase}
                      onClick={async () => (await copyText(s.phrase)) && toast('Copied to clipboard')}
                      className="card p-4 text-left transition hover:border-orange-300"
                      title="Click to copy"
                    >
                      <p className="font-semibold text-slate-900">&ldquo;{s.phrase}&rdquo;</p>
                      <p className="mt-1 text-sm text-slate-500">{s.plain_english}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 px-6 py-10 text-center">
            <p className="text-3xl">🧠</p>
            <p className="mt-2 font-semibold text-slate-800">Search by meaning, not keywords</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
              Don&apos;t know the exact phrase? Describe the situation. The AI works out what you&apos;re trying to communicate and finds the corporate phrases that do it.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function DictionaryPage() {
  const [mode, setMode] = useState<'browse' | 'semantic'>('browse');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<string>('');
  const [sort, setSort] = useState('popular');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<Phrase> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const debouncedQ = useDebouncedValue(q, 250);

  useEffect(() => {
    setPage(1);
  }, [debouncedQ, category, sort]);

  const load = () => {
    setLoading(true);
    api
      .get<Paged<Phrase>>('/phrases', { q: debouncedQ, category, sort, page, limit: 18 })
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch(setError)
      .finally(() => setLoading(false));
  };
  useEffect(load, [debouncedQ, category, sort, page]);

  const loadCounts = () =>
    api
      .get<{ categories: { name: string; count: number }[] }>('/phrases/categories')
      .then((r) => setCounts(Object.fromEntries(r.categories.map((c) => [c.name, c.count]))))
      .catch(() => {});
  useEffect(() => {
    loadCounts();
  }, []);

  const update = (p: Phrase) => setData((d) => d && { ...d, items: d.items.map((x) => (x.id === p.id ? p : x)) });
  const remove = (id: number) => {
    setData((d) => d && { ...d, items: d.items.filter((x) => x.id !== id), total: d.total - 1 });
    loadCounts();
  };

  return (
    <div>
      <PageHeader
        title="Corporate Dictionary"
        subtitle={data ? `${data.total} phrases decoded${category ? ` in ${category}` : ''}. Upvote the ones that hurt the most.` : 'The definitive guide to saying nothing at length.'}
        action={
          <Button onClick={() => setAdding(true)} icon={<Plus className="size-4" />}>
            Add phrase
          </Button>
        }
      />

      <Segmented
        className="mb-5"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'browse', label: <><Search className="size-4" /> Browse & search</> },
          { value: 'semantic', label: <><Sparkles className="size-4 text-violet-500" /> AI semantic search</> },
        ]}
      />

      {mode === 'semantic' ? (
        <SemanticSearch />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
              <input className="input pl-10" placeholder="Search phrases, translations, explanations…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search phrases" />
              {q && (
                <button onClick={() => setQ('')} className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label="Clear search">
                  <X className="size-4" />
                </button>
              )}
            </div>
            <select className="input sm:w-48" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">
              <option value="popular">Most popular</option>
              <option value="newest">Newest</option>
              <option value="funniest">Funniest</option>
              <option value="alpha">A → Z</option>
            </select>
          </div>

          <div className="mt-3 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            <button
              onClick={() => setCategory('')}
              className={cn('shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition', !category ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}
            >
              All
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c}
                onClick={() => setCategory(category === c ? '' : c)}
                className={cn('shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition', category === c ? 'bg-violet-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}
              >
                {CATEGORY_EMOJI[c]} {c} {counts[c] != null && <span className="opacity-60">{counts[c]}</span>}
              </button>
            ))}
          </div>

          <div className="mt-6">
            {error ? (
              <ErrorNotice error={error} onRetry={load} />
            ) : !data && loading ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-52" />)}</div>
            ) : data && data.items.length ? (
              <>
                <div className={cn('grid gap-4 transition-opacity md:grid-cols-2 xl:grid-cols-3', loading && 'opacity-60')}>
                  {data.items.map((p) => (
                    <PhraseCard key={p.id} phrase={p} onChange={update} onDeleted={remove} />
                  ))}
                </div>
                <Pagination page={data.page} pages={data.pages} onChange={setPage} />
              </>
            ) : (
              <EmptyState
                emoji="🔍"
                title="No phrases found"
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setMode('semantic')} icon={<Sparkles className="size-4" />}>
                      Try AI semantic search
                    </Button>
                    <Button size="sm" onClick={() => setAdding(true)} icon={<Plus className="size-4" />}>
                      Add it yourself
                    </Button>
                  </div>
                }
              >
                Nothing matches &ldquo;{q || category}&rdquo;. Try describing what you mean instead.
              </EmptyState>
            )}
          </div>
        </>
      )}

      {adding && (
        <PhraseFormModal
          open
          initialPhrase={q}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setSort('newest');
            setCategory('');
            setQ('');
            setPage(1);
            load();
            loadCounts();
          }}
        />
      )}
    </div>
  );
}
