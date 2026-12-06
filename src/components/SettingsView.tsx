import { useState } from 'react';
import { Sun, Moon, Snowflake, Ghost, Check, Trash2, Info, Loader2, UserRound, LogOut, Waves, Flower2 } from 'lucide-react';
import type { Complexity, Settings, ThemeMode } from '../types';
import { signInEmail, signUpEmail, deleteAccount, authAvailable } from '../lib/auth';

interface Props {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onClearHistory: () => void;
  aiStatus: 'checking' | 'ok' | 'no-key' | 'error';
  accountEmail: string | null;
  onSignedIn: (email: string) => void;
  onSignOut: () => void;
  onAccountDeleted: () => void;
}

const themes: { id: ThemeMode; label: string; icon: React.ReactNode; hint: string }[] = [
  { id: 'light', label: 'Light', icon: <Sun size={18} />, hint: 'Clean white and grey' },
  { id: 'dark', label: 'Dark', icon: <Moon size={18} />, hint: 'Easy on the eyes' },
  { id: 'christmas', label: 'Christmas', icon: <Snowflake size={18} />, hint: 'Dark pine, red & gold' },
  { id: 'halloween', label: 'Halloween', icon: <Ghost size={18} />, hint: 'Spooky purple & pumpkin' },
  { id: 'ocean', label: 'Ocean', icon: <Waves size={18} />, hint: 'Deep blue and aqua' },
  { id: 'rose', label: 'Rose', icon: <Flower2 size={18} />, hint: 'Dark plum and pink' },
  { id: 'midnight', label: 'Midnight', icon: <Moon size={18} />, hint: 'Near-black and electric violet' },
  { id: 'forest', label: 'Forest', icon: <Flower2 size={18} />, hint: 'Deep green and mint' },
  { id: 'sunset', label: 'Sunset', icon: <Sun size={18} />, hint: 'Warm burgundy and amber' },
];

const complexities: { id: Complexity; label: string; hint: string }[] = [
  { id: 'simple', label: 'Simple', hint: 'Short, plain answers' },
  { id: 'normal', label: 'Normal', hint: 'Balanced detail' },
  { id: 'detailed', label: 'Detailed', hint: 'In-depth explanations' },
];

export default function SettingsView({ settings, onChange, onClearHistory, aiStatus, accountEmail, onSignedIn, onSignOut, onAccountDeleted }: Props) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [formMode, setFormMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const submitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthMsg(null);
    setAuthBusy(true);
    const result = formMode === 'signin'
      ? await signInEmail(email.trim(), password)
      : await signUpEmail(email.trim(), password);
    setAuthBusy(false);
    if (result.ok) {
      setAuthMsg({ kind: 'ok', text: `Signed in as ${result.email}` });
      setPassword('');
      setShowAccountForm(false);
      onSignedIn(result.email);
    } else if (result.message.startsWith('Almost there')) {
      setAuthMsg({ kind: 'ok', text: result.message });
      setPassword('');
    } else {
      setAuthMsg({ kind: 'error', text: result.message });
    }
  };

  const handleDelete = async () => {
    if (deleteBusy) return;
    setDeleteBusy(true);
    const res = await deleteAccount();
    setDeleteBusy(false);
    if (res.ok) {
      setConfirmDelete(false);
      setShowAccountForm(false);
      setAuthMsg(null);
      onAccountDeleted();
    } else {
      setAuthMsg({ kind: 'error', text: res.message ?? 'Could not delete the account.' });
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <header>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Preferences are saved automatically in your browser.
          </p>
        </header>

        <section className="card">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Account
          </h2>
          {!authAvailable() ? (
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Accounts are not set up yet — you're using Nexus as a guest.
            </p>
          ) : accountEmail ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 rounded-xl border px-4 py-3" style={{ borderColor: 'var(--border)' }}>
                <UserRound size={18} style={{ color: 'var(--accent)' }} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{accountEmail}</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>Signed in — chats and settings sync across devices.</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  className="flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-[var(--bg-tertiary)]"
                  style={{ borderColor: 'var(--border)' }}
                  onClick={onSignOut}
                >
                  <LogOut size={15} /> Log out
                </button>
                {confirmDelete ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">Delete this account forever?</span>
                    <button
                      className="rounded-xl px-3 py-2 text-sm font-semibold"
                      style={{ background: 'var(--danger)', color: '#fff' }}
                      onClick={handleDelete}
                      disabled={deleteBusy}
                    >
                      {deleteBusy ? 'Deleting…' : 'Yes, delete it'}
                    </button>
                    <button className="btn-ghost" onClick={() => setConfirmDelete(false)}>Cancel</button>
                  </div>
                ) : (
                  <button
                    className="flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-[var(--bg-tertiary)]"
                    style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={15} /> Delete account
                  </button>
                )}
              </div>
            </div>
          ) : showAccountForm ? (
            <form onSubmit={submitAuth} className="space-y-3">
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-base"
                aria-label="Email address"
              />
              <input
                type="password"
                required
                minLength={6}
                autoComplete={formMode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 characters)"
                className="input-base"
                aria-label="Password"
              />
              {authMsg && (
                <p className="rounded-xl px-3 py-2.5 text-sm font-semibold" style={{ background: 'var(--bg-tertiary)', color: authMsg.kind === 'error' ? 'var(--danger)' : 'var(--accent)' }}>
                  {authMsg.text}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" className="btn-primary" disabled={authBusy}>
                  {authBusy ? <Loader2 size={15} className="spinner" /> : formMode === 'signin' ? 'Sign in' : 'Create account'}
                </button>
                <button type="button" className="btn-ghost" onClick={() => setFormMode(formMode === 'signin' ? 'signup' : 'signin')}>
                  {formMode === 'signin' ? 'Need an account?' : 'Have an account?'}
                </button>
                <button type="button" className="btn-ghost" onClick={() => { setShowAccountForm(false); setAuthMsg(null); }}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                You're continuing without an account — chats stay on this device only. Add an account to sync them everywhere.
              </p>
              <button
                className="flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-[var(--bg-tertiary)]"
                style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                onClick={() => { setShowAccountForm(true); setFormMode('signin'); }}
              >
                <UserRound size={15} /> Add an account
              </button>
            </div>
          )}
        </section>

        <section className="card">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Appearance
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {themes.map((t) => {
              const active = settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => onChange({ theme: t.id })}
                  className="rounded-2xl border p-4 text-left transition-all duration-200 hover:scale-[1.02]"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                    background: active ? 'var(--bg-tertiary)' : 'var(--surface)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span style={{ color: active ? 'var(--accent)' : 'var(--text)' }}>{t.icon}</span>
                    {active && <Check size={16} style={{ color: 'var(--accent)' }} />}
                  </div>
                  <div className="mt-3 text-sm font-semibold">{t.label}</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>{t.hint}</div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="card">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Text and controls
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="block font-medium">Font</span>
              <select className="input-base" value={settings.fontFamily} onChange={(e) => onChange({ fontFamily: e.target.value as Settings['fontFamily'] })}>
                <option value="system">System</option><option value="inter">Inter-style</option><option value="mono">JetBrains Mono</option>
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="block font-medium">Text size</span>
              <select className="input-base" value={settings.fontSize} onChange={(e) => onChange({ fontSize: e.target.value as Settings['fontSize'] })}>
                <option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option>
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="block font-medium">Text color</span>
              <select className="input-base" value={settings.textColor} onChange={(e) => onChange({ textColor: e.target.value })}>
                <option value="auto">Auto (theme default)</option><option value="#ffffff">White</option><option value="#e2e8f0">Soft grey</option><option value="#fde68a">Warm yellow</option><option value="#bfdbfe">Light blue</option>
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="block font-medium">Accent color</span>
              <select className="input-base" value={settings.accentColor} onChange={(e) => onChange({ accentColor: e.target.value })}>
                <option value="auto">Auto (theme default)</option><option value="#10a37f">Nexus green</option><option value="#38bdf8">Blue</option><option value="#a78bfa">Purple</option><option value="#f472b6">Pink</option><option value="#f59e0b">Amber</option>
              </select>
            </label>
          </div>
          <div className="mt-4 space-y-3">
            <label className="flex items-center justify-between gap-3 text-sm">
              <span><strong>Bold body text</strong><span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>Headings and titles always stay bold</span></span>
              <input type="checkbox" checked={settings.boldText} onChange={(e) => onChange({ boldText: e.target.checked })} />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span><strong>Button animations</strong><span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>Turn off motion effects</span></span>
              <input type="checkbox" checked={settings.animations} onChange={(e) => onChange({ animations: e.target.checked })} />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span><strong>Vibration</strong><span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>Uses device haptics when supported</span></span>
              <input type="checkbox" checked={settings.vibration} onChange={(e) => onChange({ vibration: e.target.checked })} />
            </label>
          </div>
        </section>

        <section className="card">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            AI answers
          </h2>
          <div className="space-y-2">
            {complexities.map((c) => {
              const active = settings.complexity === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => onChange({ complexity: c.id })}
                  className="flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                    background: active ? 'var(--bg-tertiary)' : 'transparent',
                  }}
                >
                  <div>
                    <div className="text-sm font-semibold">{c.label}</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>{c.hint}</div>
                  </div>
                  {active && <Check size={16} style={{ color: 'var(--accent)' }} />}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs" style={{ background: 'var(--bg-tertiary)' }}>
            {aiStatus === 'checking' && <><Loader2 size={14} className="spinner" /> Checking AI connection…</>}
            {aiStatus === 'ok' && <><Check size={14} style={{ color: 'var(--accent)' }} /> AI chat connected (free Gemini tier).</>}
            {aiStatus === 'no-key' && <><Info size={14} style={{ color: 'var(--danger)' }} /> AI chat needs a Gemini API key — see About below.</>}
            {aiStatus === 'error' && <><Info size={14} style={{ color: 'var(--danger)' }} /> AI chat could not be reached right now.</>}
          </div>
        </section>

        <section className="card">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Chat history
          </h2>
          <p className="mb-4 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Conversations are stored only in this browser. Clearing them cannot be undone.
          </p>
          {confirmClear ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">Delete all conversations?</span>
              <button
                className="rounded-xl px-3 py-2 text-sm font-semibold"
                style={{ background: 'var(--danger)', color: '#fff' }}
                onClick={() => { onClearHistory(); setConfirmClear(false); }}
              >
                Yes, delete everything
              </button>
              <button className="btn-ghost" onClick={() => setConfirmClear(false)}>Cancel</button>
            </div>
          ) : (
            <button
              className="flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-[var(--bg-tertiary)]"
              style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 size={15} /> Clear chat history
            </button>
          )}
        </section>

        <section className="card">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            <Info size={14} /> About Nexus
          </h2>
          <div className="space-y-3 text-sm" style={{ color: 'var(--text-secondary)' }}>
            <p>
              <strong style={{ color: 'var(--text)' }}>Nexus</strong> combines an AI assistant with a fully
              offline scientific calculator: trigonometry, powers, roots, logarithms, factorials, constants, memory keys,
              calculation history and graphing. The calculator works with no internet at all.
            </p>
            <p>
              The AI chat uses Google's Gemini API through a secure server function — your API key is never exposed to
              the browser, and only free-tier models are used. If the free daily quota runs out, the assistant says so
              and stops; it never falls back to paid calls.
            </p>
            <p>
              Documents (PDF, DOCX, TXT, CSV) are read entirely in your browser; only the extracted text is sent to the
              AI. Images and short videos can be attached for AI analysis. Nothing is stored on a server — chat history
              lives in your browser's local storage.
            </p>
            <p className="text-xs">Version 1.0 · Built with React, TypeScript & Tailwind CSS</p>
          </div>
        </section>
      </div>
    </div>
  );
}
