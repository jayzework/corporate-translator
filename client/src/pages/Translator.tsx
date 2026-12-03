import { ArrowRight, ArrowRightLeft, Briefcase, Smile, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TranslationResult } from '../components/TranslationResult';
import { AILoading, Button, ErrorNotice, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { INTENSITY_LABELS, PERSONALITIES } from '../lib/constants';
import type { Direction, Personality, Translation } from '../lib/types';
import { cn } from '../lib/utils';

const EXAMPLES: Record<Direction, string[]> = {
  corporate_to_human: [
    "Let's circle back on this after aligning with the relevant stakeholders.",
    'We need to leverage our synergies to maximise cross-functional collaboration.',
    "Going forward, let's make sure we're all rowing in the same direction to move the needle on our north star KPIs.",
    "Per my last email, I'd love to get some visibility on where we landed with the deliverables.",
    "We're right-sizing the organisation to unlock operational agility and empower our people to pursue opportunities elsewhere.",
  ],
  human_to_corporate: [
    "I don't want to do this.",
    'This meeting is pointless.',
    "I forgot to do the thing you asked for.",
    'Stop emailing me at midnight.',
    "I have no idea what I'm doing.",
  ],
};

const MAX = 2000;

export function TranslatorPage() {
  const [params, setParams] = useSearchParams();
  const [direction, setDirection] = useState<Direction>((params.get('mode') as Direction) === 'human_to_corporate' ? 'human_to_corporate' : 'corporate_to_human');
  const [text, setText] = useState(params.get('text') ?? '');
  const [personality, setPersonality] = useState<Personality>('brutally_honest');
  const [intensity, setIntensity] = useState(7);
  const [result, setResult] = useState<Translation | null>(null);
  const [variants, setVariants] = useState<Partial<Record<Personality, Translation>>>({});
  const [loading, setLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const lastRequest = useRef<() => Promise<void>>(undefined);
  const resultRef = useRef<HTMLDivElement>(null);

  // Clear prefilled query params once used.
  useEffect(() => {
    if (params.get('text')) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toHuman = direction === 'corporate_to_human';

  async function translate(opts: { personality?: Personality; regenerate?: boolean } = {}) {
    const input = text.trim();
    if (input.length < 2) return;
    const p = opts.personality ?? personality;
    const body = toHuman
      ? { direction, text: input, personality: p, previous: opts.regenerate ? result?.translated_text : undefined }
      : { direction, text: input, intensity, previous: opts.regenerate ? result?.translated_text : undefined };
    const run = async () => {
      setError(null);
      opts.regenerate ? setRegenerating(true) : setLoading(true);
      try {
        const r = await api.post<{ translation: Translation }>('/translate', body);
        setResult(r.translation);
        if (toHuman) setVariants((v) => ({ ...v, [p]: r.translation }));
        if (window.innerWidth < 1024) setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
      } catch (e) {
        setError(e);
      } finally {
        setLoading(false);
        setRegenerating(false);
      }
    };
    lastRequest.current = run;
    await run();
  }

  function switchDirection(d: Direction) {
    if (d === direction) return;
    setDirection(d);
    setResult(null);
    setVariants({});
    setError(null);
    // Swap in the translated text so users can round-trip.
    if (result) setText(result.translated_text.slice(0, MAX));
  }

  function choosePersonality(p: Personality) {
    setPersonality(p);
    if (!result || loading) return;
    // Already translated with this personality? Show it; otherwise translate instantly.
    if (variants[p] && variants[p]!.input_text === text.trim()) setResult(variants[p]!);
    else translate({ personality: p });
  }

  const tried = PERSONALITIES.filter((p) => variants[p.id] && variants[p.id]!.input_text === text.trim());

  return (
    <div>
      <PageHeader title="Translator" subtitle="Decode the jargon, or weaponise it. Your choice." />

      <div className="mb-6 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5 sm:inline-grid sm:w-auto">
        {(
          [
            ['corporate_to_human', 'Corporate', 'Human', Briefcase],
            ['human_to_corporate', 'Human', 'Corporate', Smile],
          ] as const
        ).map(([d, from, to, Icon]) => (
          <button
            key={d}
            onClick={() => switchDirection(d)}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-sm font-semibold whitespace-nowrap transition sm:gap-2 sm:px-6',
              direction === d ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-500 hover:text-slate-800',
            )}
            aria-pressed={direction === d}
          >
            <Icon className="hidden size-4 sm:block" />
            {from} <ArrowRight className="size-3.5 shrink-0" /> {to}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Input column */}
        <div className="space-y-5">
          <div className="card p-5">
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="tr-input" className="text-sm font-semibold text-slate-700">
                {toHuman ? 'Paste the corporate jargon' : 'Say what you actually mean'}
              </label>
              <span className={cn('text-xs tabular-nums', text.length > MAX * 0.9 ? 'text-rose-500' : 'text-slate-400')}>
                {text.length}/{MAX}
              </span>
            </div>
            <textarea
              id="tr-input"
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MAX))}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') translate();
              }}
              rows={7}
              placeholder={toHuman ? 'e.g. "Let\'s take this offline and circle back once we have more bandwidth."' : 'e.g. "I don\'t want to do this."'}
              className="input min-h-40 resize-y text-base leading-relaxed"
            />
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="py-1 text-xs text-slate-400">Try:</span>
              {EXAMPLES[direction].map((ex) => (
                <button
                  key={ex}
                  onClick={() => setText(ex)}
                  className="max-w-[16rem] truncate rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 transition hover:bg-violet-100 hover:text-violet-700"
                  title={ex}
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>

          {toHuman ? (
            <div className="card p-5">
              <p className="mb-3 text-sm font-semibold text-slate-700">Translation personality</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {PERSONALITIES.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => choosePersonality(p.id)}
                    aria-pressed={personality === p.id}
                    className={cn(
                      'relative rounded-xl border p-3 text-left transition',
                      personality === p.id ? 'border-violet-400 bg-violet-50 ring-4 ring-violet-100' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50',
                    )}
                  >
                    <span className="text-xl">{p.emoji}</span>
                    <p className="mt-1 text-sm font-semibold text-slate-800">{p.label}</p>
                    <p className="text-xs text-slate-500">{p.blurb}</p>
                    {variants[p.id] && variants[p.id]!.input_text === text.trim() && <span className="absolute top-2 right-2 size-2 rounded-full bg-emerald-400" title="Already translated" />}
                  </button>
                ))}
              </div>
              {result && <p className="mt-3 text-xs text-slate-500">Tip: pick another personality to instantly re-translate.</p>}
            </div>
          ) : (
            <div className="card p-5">
              <div className="flex items-center justify-between">
                <label htmlFor="tr-intensity" className="text-sm font-semibold text-slate-700">
                  Corporate intensity
                </label>
                <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                  {intensity}/10 · {INTENSITY_LABELS[intensity]}
                </span>
              </div>
              <input
                id="tr-intensity"
                type="range"
                min={1}
                max={10}
                value={intensity}
                onChange={(e) => setIntensity(Number(e.target.value))}
                className="mt-4 w-full accent-violet-600"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <span>Human-ish</span>
                <span>Middle manager</span>
                <span>Buzzword singularity</span>
              </div>
            </div>
          )}

          <Button size="lg" className="w-full" onClick={() => translate()} loading={loading} disabled={text.trim().length < 2} icon={!loading && <Sparkles className="size-4" />}>
            {toHuman ? 'Translate to Human' : 'Make it Corporate'}
            <kbd className="ml-1 hidden rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-medium sm:inline">⌘↵</kbd>
          </Button>
        </div>

        {/* Result column */}
        <div ref={resultRef} className="scroll-mt-20 space-y-4">
          <ErrorNotice error={error} onRetry={() => lastRequest.current?.()} />
          {loading ? (
            <div className="card">
              <AILoading />
            </div>
          ) : result ? (
            <>
              {toHuman && tried.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-400">Compare:</span>
                  {tried.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setPersonality(p.id);
                        setResult(variants[p.id]!);
                      }}
                      className={cn(
                        'rounded-full px-2.5 py-1 text-xs font-medium transition',
                        result.personality === p.id ? 'bg-violet-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50',
                      )}
                    >
                      {p.emoji} {p.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-sm text-slate-500">
                <span className="font-semibold text-slate-600">Original: </span>
                {result.input_text}
              </div>
              <TranslationResult
                translation={result}
                onRegenerate={() => translate({ personality: result.personality ?? undefined, regenerate: true })}
                regenerating={regenerating}
                onChange={(t) => {
                  setResult(t);
                  if (t.personality) setVariants((v) => ({ ...v, [t.personality!]: t }));
                }}
              />
              <button
                onClick={() => switchDirection(toHuman ? 'human_to_corporate' : 'corporate_to_human')}
                className="mx-auto flex items-center gap-1.5 text-sm font-medium text-violet-600 hover:underline"
              >
                <ArrowRightLeft className="size-4" />
                Translate this back to {toHuman ? 'Corporate' : 'Human'}
              </button>
            </>
          ) : (
            <div className="card flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="mb-4 flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-100 to-orange-100 text-3xl">{toHuman ? '🕵️' : '👔'}</div>
              <h3 className="text-lg font-semibold">{toHuman ? 'What did they actually mean?' : 'Need to sound important?'}</h3>
              <p className="mt-1 max-w-xs text-sm text-slate-500">
                {toHuman
                  ? 'Paste any corporate sentence, email or entire paragraph and pick a personality.'
                  : 'Type an honest sentence and choose how corporate it should sound, from 1 to 10.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
