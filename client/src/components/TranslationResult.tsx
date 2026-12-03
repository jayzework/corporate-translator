import { BookPlus, Check, Copy, Eye, Lightbulb, RefreshCw, Star } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { INTENSITY_LABELS, personalityById } from '../lib/constants';
import type { Translation } from '../lib/types';
import { cn, copyText } from '../lib/utils';
import { PhraseFormModal } from './PhraseForm';
import { Button, CategoryBadge, HumourMeter } from './ui';

export function JargonMeter({ score }: { score: number }) {
  const label = score >= 80 ? 'Buzzword soup' : score >= 55 ? 'Heavy jargon' : score >= 30 ? 'Some jargon' : 'Mostly human';
  return (
    <div className="flex items-center gap-2" title={`Jargon score ${score}/100`}>
      <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full rounded-full bg-gradient-to-r from-sky-400 via-violet-500 to-fuchsia-500 transition-all duration-700" style={{ width: `${score}%` }} />
      </div>
      <span className="text-xs font-medium text-slate-500">
        {score}% · {label}
      </span>
    </div>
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
      toast(r.is_favourite ? 'Saved to your favourites ⭐' : 'Removed from favourites', r.is_favourite ? 'success' : 'info');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={cn('card animate-pop overflow-hidden', regenerating && 'opacity-60 transition-opacity')}>
      <div className={cn('flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r px-5 py-3 text-white', toHuman ? p?.tone ?? 'from-violet-500 to-indigo-500' : 'from-indigo-600 to-violet-600')}>
        <div className="flex items-center gap-2 text-sm font-semibold">
          {toHuman ? (
            <>
              <span className="text-lg">{p?.emoji}</span> {p?.label} translation
            </>
          ) : (
            <>
              <span className="text-lg">👔</span> Corporate level {t.intensity}/10 · {INTENSITY_LABELS[t.intensity ?? 5]}
            </>
          )}
        </div>
        {t.category && <CategoryBadge category={t.category} className="bg-white/90" />}
      </div>

      <div className="space-y-5 p-5">
        <p className={cn('font-display leading-snug font-semibold text-slate-900', compact ? 'text-lg' : 'text-xl sm:text-2xl')}>
          {t.translated_text}
        </p>

        {t.hidden_meaning && (
          <div className="flex gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3">
            <Eye className="mt-0.5 size-4 shrink-0 text-orange-500" />
            <div>
              <p className="text-xs font-semibold tracking-wide text-orange-700 uppercase">Hidden meaning</p>
              <p className="text-sm text-orange-900">{t.hidden_meaning}</p>
            </div>
          </div>
        )}

        {!compact && (
          <div className="flex gap-3 rounded-xl bg-slate-50 px-4 py-3">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-violet-500" />
            <div>
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Explanation</p>
              <p className="text-sm text-slate-700">{t.explanation}</p>
            </div>
          </div>
        )}

        {!compact && toHuman && !!t.details.jargon_terms?.length && (
          <div>
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Jargon decoded</p>
            <dl className="grid gap-2 sm:grid-cols-2">
              {t.details.jargon_terms.map((j) => (
                <div key={j.term} className="rounded-xl border border-slate-200 px-3 py-2">
                  <dt className="text-sm font-semibold text-violet-700">&ldquo;{j.term}&rdquo;</dt>
                  <dd className="text-sm text-slate-600">{j.meaning}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {!compact && !toHuman && !!t.details.buzzwords?.length && (
          <div>
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Buzzword bingo</p>
            <div className="flex flex-wrap gap-1.5">
              {t.details.buzzwords.map((b) => (
                <span key={b} className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200">
                  {b}
                </span>
              ))}
            </div>
          </div>
        )}

        {!compact && !toHuman && !!t.details.alternatives?.length && (
          <div>
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Other corporate levels</p>
            <div className="space-y-2">
              {[...t.details.alternatives]
                .sort((a, b) => a.intensity - b.intensity)
                .map((a) => (
                  <div key={a.intensity} className="flex gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
                    <span className="mt-0.5 shrink-0 rounded-md bg-slate-900 px-1.5 py-0.5 text-[11px] font-bold text-white">{a.intensity}/10</span>
                    <p className="text-sm text-slate-700">{a.text}</p>
                  </div>
                ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4">
          {t.humour_rating != null && (
            <div>
              <p className="mb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Humour</p>
              <HumourMeter rating={t.humour_rating} />
            </div>
          )}
          {t.jargon_score != null && (
            <div>
              <p className="mb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Jargon detected</p>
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
