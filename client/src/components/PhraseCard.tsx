import { ChevronDown, ChevronUp, Copy, Pencil, Sparkles, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import type { Phrase } from '../lib/types';
import { cn, copyText, timeAgo } from '../lib/utils';
import { PhraseFormModal } from './PhraseForm';
import { Avatar, CategoryBadge, ConfirmDialog, HumourMeter } from './ui';

export function VoteButtons({ phrase, onChange }: { phrase: Phrase; onChange: (p: Phrase) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function vote(dir: 1 | -1) {
    if (busy) return;
    const value = phrase.my_vote === dir ? 0 : dir;
    // Optimistic update.
    const prev = phrase;
    const delta = value - phrase.my_vote;
    onChange({
      ...phrase,
      my_vote: value,
      score: phrase.score + delta,
      upvotes: phrase.upvotes + (value === 1 ? 1 : 0) - (phrase.my_vote === 1 ? 1 : 0),
      downvotes: phrase.downvotes + (value === -1 ? 1 : 0) - (phrase.my_vote === -1 ? 1 : 0),
    });
    setBusy(true);
    try {
      const r = await api.post<{ phrase: Phrase }>(`/phrases/${phrase.id}/vote`, { value });
      onChange(r.phrase);
    } catch (e) {
      onChange(prev);
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex items-center gap-1 rounded-xl bg-slate-50 p-1 ring-1 ring-slate-200">
      <button
        onClick={() => vote(1)}
        aria-label="Upvote"
        aria-pressed={phrase.my_vote === 1}
        className={cn('rounded-lg p-1.5 transition hover:bg-white', phrase.my_vote === 1 ? 'text-violet-600' : 'text-slate-400 hover:text-slate-700')}
      >
        <ThumbsUp className={cn('size-4', phrase.my_vote === 1 && 'fill-violet-200')} />
      </button>
      <span className={cn('min-w-6 text-center text-sm font-semibold tabular-nums', phrase.score > 0 ? 'text-violet-700' : phrase.score < 0 ? 'text-rose-600' : 'text-slate-500')}>
        {phrase.score}
      </span>
      <button
        onClick={() => vote(-1)}
        aria-label="Downvote"
        aria-pressed={phrase.my_vote === -1}
        className={cn('rounded-lg p-1.5 transition hover:bg-white', phrase.my_vote === -1 ? 'text-rose-600' : 'text-slate-400 hover:text-slate-700')}
      >
        <ThumbsDown className={cn('size-4', phrase.my_vote === -1 && 'fill-rose-200')} />
      </button>
    </div>
  );
}

export function PhraseCard({
  phrase,
  onChange,
  onDeleted,
  extra,
  defaultOpen,
}: {
  phrase: Phrase;
  onChange: (p: Phrase) => void;
  onDeleted?: (id: number) => void;
  extra?: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    setDeleting(true);
    try {
      await api.del(`/phrases/${phrase.id}`);
      toast('Phrase deleted', 'info');
      onDeleted?.(phrase.id);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setDeleting(false);
      setConfirm(false);
    }
  }

  return (
    <article className="card group relative flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-md">
      {extra}
      <div className="flex items-start justify-between gap-3">
        <CategoryBadge category={phrase.category} />
        <VoteButtons phrase={phrase} onChange={onChange} />
      </div>
      <h3 className="mt-3 text-lg leading-snug font-bold">&ldquo;{phrase.phrase}&rdquo;</h3>
      <p className="mt-1.5 text-[15px] text-slate-600">
        <span className="font-semibold text-orange-600">Translation: </span>
        {phrase.plain_english}
      </p>

      {open && (
        <div className="mt-4 animate-fade-up space-y-3 text-sm">
          <p className="text-slate-600">{phrase.explanation}</p>
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-slate-600 italic">{phrase.example_usage}</p>
        </div>
      )}

      <div className="mt-auto pt-4">
        <HumourMeter rating={phrase.humour_rating} compact />
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500">
            {phrase.author ? (
              <>
                <Avatar name={phrase.author.display_name} color={phrase.author.avatar_color} size="sm" />
                <span className="truncate">
                  {phrase.is_mine ? 'You' : phrase.author.display_name} · {timeAgo(phrase.created_at)}
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1">
                {phrase.ai_generated ? <Sparkles className="size-3.5 text-violet-500" /> : '📘'} {phrase.ai_generated ? 'AI pick' : 'Official dictionary'}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              onClick={async () => (await copyText(`"${phrase.phrase}" = ${phrase.plain_english}`)) && toast('Copied to clipboard')}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Copy phrase"
            >
              <Copy className="size-4" />
            </button>
            {phrase.is_mine && (
              <>
                <button onClick={() => setEditing(true)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Edit phrase">
                  <Pencil className="size-4" />
                </button>
                <button onClick={() => setConfirm(true)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Delete phrase">
                  <Trash2 className="size-4" />
                </button>
              </>
            )}
            <button onClick={() => setOpen((o) => !o)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={open ? 'Show less' : 'Show more'} aria-expanded={open}>
              {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </button>
          </div>
        </div>
      </div>

      {editing && <PhraseFormModal open existing={phrase} onClose={() => setEditing(false)} onSaved={onChange} />}
      <ConfirmDialog
        open={confirm}
        title="Delete this phrase?"
        message={<>&ldquo;{phrase.phrase}&rdquo; and its votes will be removed from the dictionary. This can&apos;t be undone.</>}
        onConfirm={remove}
        onClose={() => setConfirm(false)}
        loading={deleting}
      />
    </article>
  );
}
