import { Flame, Plus, Send, Sparkles, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PhraseCard } from '../components/PhraseCard';
import { PhraseFormModal } from '../components/PhraseForm';
import { Button, EmptyState, ErrorNotice, PageHeader, Pagination, Segmented, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import type { Paged, Phrase } from '../lib/types';
import { cn } from '../lib/utils';

type Tab = 'popular' | 'newest' | 'mine';

export function CommunityPage() {
  const [tab, setTab] = useState<Tab>('popular');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<Phrase> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState(false);

  const load = () => {
    setLoading(true);
    api
      .get<Paged<Phrase>>('/phrases', {
        scope: tab === 'mine' ? 'mine' : 'community',
        sort: tab === 'newest' || tab === 'mine' ? 'newest' : 'popular',
        page,
        limit: 12,
      })
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch(setError)
      .finally(() => setLoading(false));
  };
  useEffect(load, [tab, page]);

  const update = (p: Phrase) => setData((d) => d && { ...d, items: d.items.map((x) => (x.id === p.id ? p : x)) });
  const remove = (id: number) => setData((d) => d && { ...d, items: d.items.filter((x) => x.id !== id), total: d.total - 1 });

  return (
    <div>
      <PageHeader title="Community" subtitle="Phrases submitted by fellow survivors of the open-plan office. Vote for the best." />

      <div className="mb-8 grid gap-4 lg:grid-cols-3">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-orange-500 to-rose-500 p-6 text-white shadow-lg shadow-orange-500/20 lg:col-span-2">
          <div className="absolute -right-8 -bottom-10 text-[9rem] leading-none opacity-15 select-none" aria-hidden>
            💬
          </div>
          <h2 className="font-display text-2xl font-extrabold text-white">Heard something ridiculous at work?</h2>
          <p className="mt-2 max-w-md text-orange-50">
            Submit it. The AI checks it isn&apos;t a duplicate, translates it, categorises it and rates how absurd it is. Then the community votes.
          </p>
          <Button variant="secondary" className="mt-5 border-0" onClick={() => setAdding(true)} icon={<Send className="size-4" />}>
            Submit a phrase
          </Button>
        </div>
        <ol className="card space-y-3 p-5 text-sm">
          {[
            ['1', 'You submit a phrase', 'Just the phrase, or fill in your own translation.'],
            ['2', 'AI does the paperwork', 'Duplicate check, translation, category, humour rating.'],
            ['3', 'Colleagues vote', 'The best rise to the top of the leaderboard.'],
          ].map(([n, t, d]) => (
            <li key={n} className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">{n}</span>
              <div>
                <p className="font-semibold text-slate-800">{t}</p>
                <p className="text-slate-500">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={tab}
          onChange={(t) => {
            setTab(t);
            setPage(1);
          }}
          options={[
            { value: 'popular', label: <><Flame className="size-4 text-orange-500" /> Most popular</> },
            { value: 'newest', label: <><Sparkles className="size-4 text-violet-500" /> Newest</> },
            { value: 'mine', label: <><UserRound className="size-4" /> My submissions</> },
          ]}
        />
        {data && <p className="text-sm text-slate-500">{data.total} submissions</p>}
      </div>

      {error ? (
        <ErrorNotice error={error} onRetry={load} />
      ) : !data && loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-52" />)}</div>
      ) : data && data.items.length ? (
        <>
          <div className={cn('grid gap-4 transition-opacity md:grid-cols-2 xl:grid-cols-3', loading && 'opacity-60')}>
            {data.items.map((p, i) => (
              <PhraseCard
                key={p.id}
                phrase={p}
                onChange={update}
                onDeleted={remove}
                extra={
                  tab === 'popular' && page === 1 && i < 3 ? (
                    <span className="absolute -top-2 -left-2 flex size-8 items-center justify-center rounded-full bg-white text-lg shadow ring-1 ring-slate-200">{['🥇', '🥈', '🥉'][i]}</span>
                  ) : undefined
                }
              />
            ))}
          </div>
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </>
      ) : (
        <EmptyState
          emoji={tab === 'mine' ? '✍️' : '🌱'}
          title={tab === 'mine' ? "You haven't submitted anything yet" : 'No submissions yet'}
          action={
            <Button size="sm" onClick={() => setAdding(true)} icon={<Plus className="size-4" />}>
              Submit a phrase
            </Button>
          }
        >
          Every great dictionary starts with one passive-aggressive email.
        </EmptyState>
      )}

      {adding && (
        <PhraseFormModal
          open
          onClose={() => setAdding(false)}
          onSaved={() => {
            setPage(1);
            if (tab === 'newest') load();
            else setTab('newest');
          }}
        />
      )}
    </div>
  );
}
