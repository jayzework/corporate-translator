import { AlertCircle, Sparkles, Wand2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useToast } from '../context/ToastContext';
import { ApiError, api } from '../lib/api';
import { CATEGORIES } from '../lib/constants';
import type { Phrase } from '../lib/types';
import { AILoading, Button, CategoryBadge, ErrorNotice, Modal } from './ui';

interface FormState {
  phrase: string;
  plain_english: string;
  explanation: string;
  category: string;
  example_usage: string;
  humour_rating: number | '';
}

const empty: FormState = { phrase: '', plain_english: '', explanation: '', category: '', example_usage: '', humour_rating: '' };

/**
 * Create (with AI generation + duplicate detection) or edit a dictionary phrase.
 * Create flow: type a phrase → "Generate with AI" fills the rest (editable) → submit.
 * Submitting with blank fields lets the server ask the AI to fill them in.
 */
export function PhraseFormModal({
  open,
  onClose,
  onSaved,
  existing,
  initialPhrase,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (p: Phrase) => void;
  existing?: Phrase;
  initialPhrase?: string;
}) {
  const toast = useToast();
  const editing = Boolean(existing);
  const [form, setForm] = useState<FormState>(
    existing
      ? {
          phrase: existing.phrase,
          plain_english: existing.plain_english,
          explanation: existing.explanation,
          category: existing.category,
          example_usage: existing.example_usage,
          humour_rating: existing.humour_rating,
        }
      : { ...empty, phrase: initialPhrase ?? '' },
  );
  const [drafting, setDrafting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [duplicate, setDuplicate] = useState<{ phrase: Phrase; exact: boolean; message: string } | null>(null);
  const [drafted, setDrafted] = useState(false);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  function handleError(e: unknown) {
    if (e instanceof ApiError && e.status === 409 && e.data.details?.duplicate) {
      setDuplicate({ phrase: e.data.details.duplicate, exact: e.data.details.exact, message: e.message });
    } else setError(e);
  }

  async function generate() {
    if (form.phrase.trim().length < 2) return;
    setError(null);
    setDuplicate(null);
    setDrafting(true);
    try {
      const { draft } = await api.post<{ draft: Omit<FormState, 'humour_rating'> & { humour_rating: number } }>('/phrases/draft', { phrase: form.phrase });
      setForm({
        phrase: form.phrase,
        plain_english: draft.plain_english,
        explanation: draft.explanation,
        category: draft.category,
        example_usage: draft.example_usage,
        humour_rating: draft.humour_rating,
      });
      setDrafted(true);
    } catch (e) {
      handleError(e);
    } finally {
      setDrafting(false);
    }
  }

  async function submit(e: FormEvent | null, ignoreSimilar = false) {
    e?.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const body = { ...form, humour_rating: form.humour_rating === '' ? undefined : form.humour_rating };
      const r = editing
        ? await api.put<{ phrase: Phrase }>(`/phrases/${existing!.id}`, body)
        : await api.post<{ phrase: Phrase }>('/phrases', { ...body, ignore_similar: ignoreSimilar || undefined });
      toast(editing ? 'Phrase updated' : 'Phrase submitted to the community 🎉');
      onSaved(r.phrase);
      onClose();
    } catch (err) {
      handleError(err);
    } finally {
      setSaving(false);
    }
  }

  const needsAI = !editing && (!form.plain_english || !form.explanation || !form.example_usage || form.humour_rating === '');

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit phrase' : 'Submit a corporate phrase'} wide>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="pf-phrase">Corporate phrase</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="pf-phrase"
              className="input"
              value={form.phrase}
              onChange={(e) => {
                set('phrase', e.target.value);
                setDuplicate(null);
              }}
              placeholder="e.g. Let's double-click on that"
              maxLength={200}
              required
              autoFocus
            />
            {!editing && (
              <Button type="button" variant="secondary" onClick={generate} loading={drafting} disabled={form.phrase.trim().length < 2} icon={<Wand2 className="size-4" />} className="shrink-0">
                {drafted ? 'Regenerate' : 'Generate with AI'}
              </Button>
            )}
          </div>
          {!editing && !drafted && (
            <p className="mt-1.5 text-xs text-slate-500">
              <Sparkles className="mr-1 inline size-3 text-violet-500" />
              AI checks for duplicates, then writes the translation, explanation, category and example. You can edit everything before submitting.
            </p>
          )}
        </div>

        {duplicate && (
          <div className="animate-fade-up rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex gap-2">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-amber-900">Already in the dictionary?</p>
                <p className="text-sm text-amber-800">{duplicate.message}</p>
                <div className="mt-3 rounded-lg bg-white p-3 ring-1 ring-amber-200">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">{duplicate.phrase.phrase}</p>
                    <CategoryBadge category={duplicate.phrase.category} />
                  </div>
                  <p className="text-sm text-slate-600">{duplicate.phrase.plain_english}</p>
                </div>
                {!duplicate.exact && (
                  <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => submit(null, true)} loading={saving}>
                    It&apos;s different — submit anyway
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        {drafting ? (
          <AILoading label="Checking for duplicates and drafting your entry…" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="pf-plain">
                Plain English {!editing && <span className="font-normal text-slate-400">(AI fills if blank)</span>}
              </label>
              <input id="pf-plain" className="input" value={form.plain_english} onChange={(e) => set('plain_english', e.target.value)} maxLength={500} required={editing} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="pf-exp">Explanation</label>
              <textarea id="pf-exp" rows={3} className="input resize-none" value={form.explanation} onChange={(e) => set('explanation', e.target.value)} maxLength={1000} required={editing} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="pf-ex">Example usage</label>
              <input id="pf-ex" className="input" value={form.example_usage} onChange={(e) => set('example_usage', e.target.value)} maxLength={500} required={editing} />
            </div>
            <div>
              <label className="label" htmlFor="pf-cat">
                Category {!editing && <span className="font-normal text-slate-400">(AI picks if blank)</span>}
              </label>
              <select id="pf-cat" className="input" value={form.category} onChange={(e) => set('category', e.target.value)} required={editing}>
                <option value="">{editing ? 'Choose…' : 'Let AI decide'}</option>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="pf-h">Humour rating {form.humour_rating !== '' && <span className="text-orange-500">{form.humour_rating}/10</span>}</label>
              <input
                id="pf-h"
                type="range"
                min={1}
                max={10}
                value={form.humour_rating === '' ? 5 : form.humour_rating}
                onChange={(e) => set('humour_rating', Number(e.target.value))}
                className="mt-2 w-full accent-orange-500"
              />
            </div>
          </div>
        )}

        <ErrorNotice error={error} onRetry={() => setError(null)} />

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} disabled={drafting || form.phrase.trim().length < 2}>
            {editing ? 'Save changes' : needsAI ? 'Submit (AI fills the blanks)' : 'Submit phrase'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
