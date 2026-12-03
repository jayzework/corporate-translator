import { KeyRound, Save, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Button, Modal, PageHeader, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, api } from '../lib/api';
import { AVATAR_COLORS, AVATAR_STYLE, personalityById } from '../lib/constants';
import type { User } from '../lib/types';
import { cn, parseDate } from '../lib/utils';

interface ProfileStats {
  stats: {
    translations: number;
    c2h: number;
    h2c: number;
    favourites: number;
    phrases: number;
    votes_cast: number;
    votes_received: number;
    avg_humour: number | null;
    favourite_personality: string | null;
  };
  rank: { title: string; points: number; next_title: string | null; next_at: number | null };
}

export function ProfilePage() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [form, setForm] = useState({ display_name: user!.display_name, job_title: user!.job_title ?? '', bio: user!.bio ?? '', avatar_color: user!.avatar_color });
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ current_password: '', new_password: '' });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePw, setDeletePw] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api.get<ProfileStats>('/stats/me').then(setStats).catch(() => {});
  }, []);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await api.patch<{ user: User }>('/auth/profile', form);
      setUser(r.user);
      toast('Profile updated');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwError('');
    setPwSaving(true);
    try {
      await api.post('/auth/password', pw);
      setPw({ current_password: '', new_password: '' });
      toast('Password changed');
    } catch (err) {
      setPwError(err instanceof ApiError ? err.message : 'Could not change password');
    } finally {
      setPwSaving(false);
    }
  }

  async function deleteAccount(e: FormEvent) {
    e.preventDefault();
    setDeleteError('');
    setDeleting(true);
    try {
      await api.del('/auth/account', { password: deletePw });
      await logout();
      navigate('/login');
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : 'Could not delete account');
      setDeleting(false);
    }
  }

  const s = stats?.stats;
  const rank = stats?.rank;
  const progress = rank && rank.next_at ? Math.min(100, (rank.points / rank.next_at) * 100) : 100;
  const fav = personalityById(s?.favourite_personality);

  return (
    <div>
      <PageHeader title="Profile" subtitle="Your corporate persona. Manage it with the gravitas it deserves." />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <div className="h-20 bg-gradient-to-r from-violet-500 via-indigo-500 to-orange-400" />
            <div className="-mt-10 px-5 pb-5">
              <div className="rounded-full bg-white p-1 inline-block">
                <Avatar name={form.display_name || user!.display_name} color={form.avatar_color} size="xl" />
              </div>
              <h2 className="mt-2 text-xl font-bold">{user!.display_name}</h2>
              <p className="text-sm text-slate-500">{user!.job_title || 'Synergy Enthusiast'}</p>
              {user!.bio && <p className="mt-2 text-sm text-slate-600">{user!.bio}</p>}
              <p className="mt-3 text-xs text-slate-400">
                {user!.email} · joined {parseDate(user!.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </p>
            </div>
          </section>

          <section className="card p-5">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Corporate rank</p>
            {rank ? (
              <>
                <p className="mt-1 font-display text-xl font-bold text-violet-700">{rank.title}</p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-orange-400 transition-all duration-700" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {rank.points} pts{rank.next_title ? ` · ${rank.next_at! - rank.points} to promotion to ${rank.next_title}` : ' · You have reached the C-suite.'}
                </p>
              </>
            ) : (
              <Skeleton className="mt-2 h-12" />
            )}
          </section>

          <section className="card grid grid-cols-2 gap-px overflow-hidden bg-slate-100 p-0">
            {s
              ? (
                  [
                    ['Translations', s.translations],
                    ['Favourites', s.favourites],
                    ['Corporate → Human', s.c2h],
                    ['Human → Corporate', s.h2c],
                    ['Phrases submitted', s.phrases],
                    ['Upvotes received', s.votes_received],
                    ['Votes cast', s.votes_cast],
                    ['Avg humour', s.avg_humour ?? '—'],
                  ] as const
                ).map(([label, v]) => (
                  <div key={label} className="bg-white p-4">
                    <p className="font-display text-xl font-bold text-slate-900">{v}</p>
                    <p className="text-xs text-slate-500">{label}</p>
                  </div>
                ))
              : Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-16 rounded-none" />)}
            {fav && (
              <div className="col-span-2 bg-white p-4 text-sm text-slate-600">
                Favourite personality: <span className="font-semibold">{fav.emoji} {fav.label}</span>
              </div>
            )}
          </section>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <form onSubmit={saveProfile} className="card space-y-4 p-5">
            <h2 className="text-base font-semibold">Edit profile</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="p-name">Display name</label>
                <input id="p-name" className="input" value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} maxLength={60} required />
              </div>
              <div>
                <label className="label" htmlFor="p-title">Job title</label>
                <input id="p-title" className="input" value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} maxLength={80} placeholder="Thought Leader (Self-Appointed)" />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="p-bio">Bio</label>
              <textarea id="p-bio" rows={3} className="input resize-none" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} maxLength={280} placeholder="Passionate about leveraging synergies…" />
              <p className="mt-1 text-right text-xs text-slate-400">{form.bio.length}/280</p>
            </div>
            <div>
              <p className="label">Avatar colour</p>
              <div className="flex flex-wrap gap-2">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, avatar_color: c })}
                    className={cn('size-8 rounded-full ring-offset-2 transition', AVATAR_STYLE[c], form.avatar_color === c ? 'ring-2 ring-violet-500' : 'hover:ring-2 hover:ring-slate-300')}
                    aria-label={`Avatar colour ${c}`}
                    aria-pressed={form.avatar_color === c}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="submit" loading={saving} icon={<Save className="size-4" />}>
                Save changes
              </Button>
            </div>
          </form>

          <form onSubmit={changePassword} className="card space-y-4 p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <KeyRound className="size-4 text-slate-400" /> Change password
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="p-cur">Current password</label>
                <input id="p-cur" type="password" className="input" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} autoComplete="current-password" required />
              </div>
              <div>
                <label className="label" htmlFor="p-new">New password</label>
                <input id="p-new" type="password" className="input" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} autoComplete="new-password" required minLength={8} />
              </div>
            </div>
            {pwError && <p className="text-sm text-rose-600">{pwError}</p>}
            <div className="flex justify-end">
              <Button type="submit" variant="secondary" loading={pwSaving}>
                Update password
              </Button>
            </div>
          </form>

          <section className="card border-rose-200 p-5">
            <h2 className="text-base font-semibold text-rose-700">Danger zone</h2>
            <p className="mt-1 text-sm text-slate-600">Deleting your account removes your history and favourites. Phrases you submitted stay in the dictionary, credited to a &ldquo;Former employee&rdquo;.</p>
            <Button variant="secondary" className="mt-4 text-rose-600" onClick={() => setDeleteOpen(true)} icon={<Trash2 className="size-4" />}>
              Delete account
            </Button>
          </section>
        </div>
      </div>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="We're sorry to see you go">
        <form onSubmit={deleteAccount} className="space-y-4">
          <p className="text-sm text-slate-600">This is your exit interview. Enter your password to confirm. This can&apos;t be undone.</p>
          <input type="password" className="input" value={deletePw} onChange={(e) => setDeletePw(e.target.value)} placeholder="Password" required autoComplete="current-password" />
          {deleteError && <p className="text-sm text-rose-600">{deleteError}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={deleting}>
              Delete my account
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
