import { BookPlus, Briefcase, Check, ChevronDown, Copy, Eye, RefreshCw, Star, Trophy } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { INTENSITY_LABELS, personalityById } from '../lib/constants';
import type { EnsembleReport, Translation } from '../lib/types';
import { cn, copyText } from '../lib/utils';
import { PhraseFormModal } from './PhraseForm';
import { Button, CategoryBadge, HumourMeter } from './ui';

export function JargonMeter({ score }: { score: number }) {
  const label = score >= 80 ? 'Buzzword soup' : score >= 55 ? 'Heavy jargon' : score >= 30 ? 'Some jargon' : 'Mostly human';
  return (
    <div className="flex items-center gap-2" title={`Jargon score ${score}/100`}>
      <div className="h-2 w-24 overflow-hidden rounded-full bg-ink-200">
        <div className="h-full rounded-full bg-ink-700 transition-all duration-700" style={{ width: `${score}%` }} />
      </div>
      <span className="text-xs font-medium text-ink-500">
        {score}% · {label}
      </span>
    </div>
  );
}

function outcomeText(r: EnsembleReport): string {
  if (r.outcome === 'judged') return 'picked the most accurate answer';
  const why =
    r.fallback_reason === 'timeout' ? 'ran out of time' : r.fallback_reason === 'error' ? 'hit an error' : "couldn't pick a clear winner";
  return `${why}, so the first model's answer was used`;
}

/** Collapsed by default: what every model answered and how the judge scored each answer. */
function ModelComparison({ report }: { report: EnsembleReport }) {
  const ranked = [...report.candidates].sort((a, b) => Number(b.winner) - Number(a.winner) || (b.accuracy ?? 0) - (a.accuracy ?? 0));
  return (
    <details className="group border-t border-ink-100 pt-4">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-ink-800 select-none [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
        Compare models ({report.candidates.length} {report.candidates.length === 1 ? 'answer' : 'answers'})
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-ink-500">
          {report.judge_model ? (
            <>
              Judge <span className="font-semibold text-ink-700">{report.judge_model}</span> {outcomeText(report)}
            </>
          ) : (
            'Only one model returned a usable answer, so there was nothing to compare'
          )}
          {report.reason && <>. &ldquo;{report.reason}&rdquo;</>}
        </p>
        <ul className="space-y-2">
          {ranked.map((c) => (
            <li key={c.model} className={cn('rounded-2xl px-4 py-3', c.winner ? 'bg-ink-100 ring-1 ring-ink-300' : 'bg-ink-50')}>
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-semibold text-ink-800">{c.model}</span>
                {c.winner && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-ink-900 px-2 py-0.5 font-bold text-white">
                    <Trophy className="size-3" aria-hidden /> Shown above
                  </span>
                )}
                {c.accuracy != null && <span className="font-semibold text-ink-600 tabular-nums">Accuracy {c.accuracy}/10</span>}
              </div>
              <p className="text-sm text-ink-800">{c.translated_text}</p>
              {c.note && <p className="mt-1 text-xs text-ink-500 italic">Judge: {c.note}</p>}
            </li>
          ))}
        </ul>
        {report.missed.length > 0 && (
          <p className="text-xs text-ink-500">
            No usable answer from <span className="font-mono">{report.missed.join(', ')}</span> (an error, or too slow).
          </p>
        )}
        {!!report.repeated?.length && (
          <p className="text-xs text-ink-500">
            Left out for repeating the previous answer: <span className="font-mono">{report.repeated.join(', ')}</span>.
          </p>
        )}
      </div>
    </details>
  );
}

export function TranslationResult({
  translation,
  onRegenerate,
  regenerating,
  onChange,
  compact,
}: {
  translation: Translation;
  onRegenerate?: () => void;
  regenerating?: boolean;
  onChange?: (t: Translation) => void;
  compact?: boolean;
}) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const t = translation;
  const toHuman = t.direction === 'corporate_to_human';
  const p = personalityById(t.personality);

  async function copy() {
    if (await copyText(t.translated_text)) {
      setCopied(true);
      toast('Copied to clipboard');
      setTimeout(() => setCopied(false), 1500);
    }
  }

  async function toggleSave() {
    setSaving(true);
    try {
      const r = t.is_favourite
        ? await api.del<{ is_favourite: boolean }>(`/history/${t.id}/favourite`)
        : await api.put<{ is_favourite: boolean }>(`/history/${t.id}/favourite`);
      onChange?.({ ...t, is_favourite: r.is_favourite });
      toast(r.is_favourite ? 'Saved to your favourites' : 'Removed from favourites', r.is_favourite ? 'success' : 'info');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  }

  const PIcon = p?.icon;
  return (
    <div className={cn(compact ? 'animate-pop' : 'card animate-pop overflow-hidden', regenerating && 'opacity-60 transition-opacity')}>
      <div className={cn('flex flex-wrap items-center justify-between gap-2 px-5 pt-5', compact && 'px-0 pt-0')}>
        <div className="flex items-center gap-2 text-sm font-semibold text-ink-600">
          {toHuman ? (
            <>
              {PIcon && <PIcon className="size-4" aria-hidden />} {p?.label} translation
            </>
          ) : (
            <>
              <Briefcase className="size-4" aria-hidden /> Corporate level {t.intensity}/10 · {INTENSITY_LABELS[t.intensity ?? 5]}
            </>
          )}
        </div>
        {t.category && <CategoryBadge category={t.category} />}
      </div>

      <div className={cn('space-y-5 p-5', compact && 'px-0 pb-0')}>
        <p className={cn('font-display leading-snug font-semibold text-ink-900', compact ? 'text-lg' : 'text-xl sm:text-2xl')}>
          {t.translated_text}
        </p>

        {t.hidden_meaning && (
          <div className="flex gap-3 rounded-2xl bg-ink-100 px-4 py-3">
            <Eye className="mt-0.5 size-4 shrink-0 text-ink-600" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-ink-800">What they really mean</p>
              <p className="text-sm text-ink-700">{t.hidden_meaning}</p>
            </div>
          </div>
        )}

        {!compact && (
          <div className="border-t border-ink-100 pt-4">
            <p className="text-sm font-semibold text-ink-800">Explanation</p>
            <p className="mt-1 text-sm text-ink-700">{t.explanation}</p>
          </div>
        )}

        {!compact && toHuman && !!t.details.jargon_terms?.length && (
          <div className="border-t border-ink-100 pt-4">
            <p className="mb-2 text-sm font-semibold text-ink-800">Jargon decoded</p>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {t.details.jargon_terms.map((j) => (
                <div key={j.term}>
                  <dt className="text-sm font-semibold text-ink-900">&ldquo;{j.term}&rdquo;</dt>
                  <dd className="text-sm text-ink-600">{j.meaning}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {!compact && !toHuman && !!t.details.buzzwords?.length && (
          <div className="border-t border-ink-100 pt-4">
            <p className="mb-2 text-sm font-semibold text-ink-800">Buzzwords used</p>
            <div className="flex flex-wrap gap-1.5">
              {t.details.buzzwords.map((b) => (
                <span key={b} className="rounded-full bg-ink-100 px-3 py-1 text-xs font-semibold text-ink-700">
                  {b}
                </span>
              ))}
            </div>
          </div>
        )}

        {!compact && !toHuman && !!t.details.alternatives?.length && (
          <div className="border-t border-ink-100 pt-4">
            <p className="mb-2 text-sm font-semibold text-ink-800">Other corporate levels</p>
            <ul className="divide-y divide-ink-100">
              {[...t.details.alternatives]
                .sort((a, b) => a.intensity - b.intensity)
                .map((a) => (
                  <li key={a.intensity} className="flex gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span className="mt-0.5 shrink-0 rounded-full bg-ink-900 px-2 py-0.5 text-xs font-bold text-white tabular-nums">{a.intensity}/10</span>
                    <p className="text-sm text-ink-700">{a.text}</p>
                  </li>
                ))}
            </ul>
          </div>
        )}

        {!compact && t.details.ensemble && <ModelComparison report={t.details.ensemble} />}

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-ink-100 pt-4">
          {t.humour_rating != null && (
            <div>
              <p className="mb-1 text-xs font-semibold text-ink-500">Humour</p>
              <HumourMeter rating={t.humour_rating} />
            </div>
          )}
          {t.jargon_score != null && (
            <div>
              <p className="mb-1 text-xs font-semibold text-ink-500">Jargon detected</p>
              <JargonMeter score={t.jargon_score} />
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={copy} icon={copied ? <Check className="size-4 text-emerald-500" /> : <Copy className="size-4" />}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={toggleSave}
            loading={saving}
            icon={<Star className={cn('size-4', t.is_favourite && 'fill-amber-400 text-amber-400')} />}
          >
            {t.is_favourite ? 'Saved' : 'Save'}
          </Button>
          {onRegenerate && (
            <Button variant="secondary" size="sm" onClick={onRegenerate} loading={regenerating} icon={<RefreshCw className="size-4" />}>
              Regenerate
            </Button>
          )}
          {toHuman && t.input_text.length <= 200 && (
            <Button variant="ghost" size="sm" onClick={() => setAddOpen(true)} icon={<BookPlus className="size-4" />}>
              Add to dictionary
            </Button>
          )}
        </div>
      </div>
      {addOpen && <PhraseFormModal open onClose={() => setAddOpen(false)} initialPhrase={t.input_text} onSaved={() => setAddOpen(false)} />}
    </div>
  );
}
