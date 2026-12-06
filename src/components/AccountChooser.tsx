import { useState } from 'react';
import { Mail, UserRound, Loader2, ArrowLeft, ShieldCheck } from 'lucide-react';
import NexusLogo from './NexusLogo';
import { signInEmail, signUpEmail, resendSignupConfirmation, type AuthResult } from '../lib/auth';

interface Props {
  onSignedIn: (email: string) => void;
  onGuest: () => void;
}

type Mode = 'choose' | 'signin' | 'signup';

export default function AccountChooser({ onSignedIn, onGuest }: Props) {
  const [mode, setMode] = useState<Mode>('choose');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendBusy, setResendBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    const result: AuthResult = mode === 'signin' ? await signInEmail(email.trim(), password) : await signUpEmail(email.trim(), password);
    setBusy(false);
    if (result.ok) {
      onSignedIn(result.email);
    } else if (result.message.startsWith('Confirmation requested')) {
      setNotice(result.message);
      setPassword('');
    } else {
      setError(result.message);
    }
  };

  const goMode = (m: Mode) => {
    setMode(m);
    setError(null);
    setNotice(null);
    setPassword('');
  };

  return (
    <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden px-6 py-12 text-white" style={{ background: 'radial-gradient(ellipse at 50% 0%, #123c32 0%, #101715 42%, #090b0b 85%)', color: '#fff', ['--text' as string]: '#fff', ['--text-secondary' as string]: '#a1aaa7', ['--surface' as string]: '#192320', ['--border' as string]: '#ffffff20', ['--bg-tertiary' as string]: '#202c28', ['--accent' as string]: '#34d399', ['--accent-text' as string]: '#07251c', ['--danger' as string]: '#f87171' }}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'linear-gradient(#ffffff 1px, transparent 1px), linear-gradient(90deg, #ffffff 1px, transparent 1px)', backgroundSize: '48px 48px', maskImage: 'linear-gradient(to bottom, black, transparent 85%)' }} />
      <div className="rise-in relative w-full max-w-[380px]">
        <div className="mb-9 flex flex-col items-center text-center"><div className="mb-5 rounded-3xl border border-white/10 bg-white/5 p-4" style={{ boxShadow: '0 0 48px #10a37f22' }}><NexusLogo size={52} /></div><h1 className="text-4xl font-bold tracking-tight text-white">Nexus</h1><p className="mt-2 text-sm text-white/50">Your AI workspace.</p></div>
      <div
        className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 text-center sm:p-8"
        style={{ boxShadow: '0 24px 80px #0006', backdropFilter: 'blur(20px)' }}
      >


        {mode === 'choose' && (
          <>
            <h1 className="text-xl font-bold tracking-tight">Welcome to Nexus</h1>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
              Sign in, create an account, or continue as a guest.
            </p>
            <div className="mt-6 space-y-3">
              <button className="btn-primary w-full !py-3" onClick={() => goMode('signup')}>
                <span className="flex items-center justify-center gap-2">
                  <Mail size={16} /> Create an account
                </span>
              </button>
              <button
                className="btn-primary w-full !py-3"
                style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
                onClick={() => goMode('signin')}
              >
                <span className="flex items-center justify-center gap-2">
                  <UserRound size={16} /> I already have an account
                </span>
              </button>
              <button
                className="btn-ghost w-full !py-3"
                onClick={onGuest}
              >
                Continue without an account
              </button>
            </div>
            <p className="mt-5 flex items-center justify-center gap-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <ShieldCheck size={13} /> Create an account to sync chats. Guest chats stay on this device.
            </p>
          </>
        )}

        {(mode === 'signin' || mode === 'signup') && (
          <>
            <h1 className="text-xl font-bold tracking-tight">
              {mode === 'signin' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
              {mode === 'signin'
                ? 'Sign in to keep your chats saved to your account.'
                : 'Pick an email and a password (at least 6 characters).'}
            </p>
            <form onSubmit={submit} className="mt-6 space-y-4 text-left">
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3.5 text-white outline-none placeholder:text-white/30 focus:border-emerald-400"
                aria-label="Email address"
              />
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3.5 text-white outline-none placeholder:text-white/30 focus:border-emerald-400"
                aria-label="Password"
              />
              {error && (
                <p className="rounded-xl px-3 py-2.5 text-sm font-semibold" style={{ background: 'var(--bg-tertiary)', color: 'var(--danger)' }}>
                  {error}
                </p>
              )}
              {notice && (
                <div className="rounded-xl px-3 py-2.5 text-sm" style={{ background: 'var(--bg-tertiary)', color: 'var(--accent)' }}>
                  <p className="font-semibold">{notice}</p>
                  {mode === 'signup' && <button type="button" className="mt-2 underline" disabled={resendBusy || !email.trim()} onClick={async () => {
                    setResendBusy(true);
                    const result = await resendSignupConfirmation(email.trim());
                    setResendBusy(false);
                    if (result.ok) setNotice('Confirmation email requested again. Check inbox and spam.');
                    else setError(result.message);
                  }}>{resendBusy ? 'Sending…' : 'Resend confirmation email'}</button>}
                </div>
              )}
              <button type="submit" className="btn-primary w-full !py-3" disabled={busy}>
                {busy ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 size={16} className="spinner" /> {mode === 'signin' ? 'Signing in…' : 'Creating…'}
                  </span>
                ) : mode === 'signin' ? (
                  'Sign in'
                ) : (
                  'Create account'
                )}
              </button>
              <div className="flex items-center justify-between text-sm">
                <button type="button" className="btn-ghost" onClick={() => goMode('choose')}>
                  <ArrowLeft size={14} /> Back
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => goMode(mode === 'signin' ? 'signup' : 'signin')}
                >
                  {mode === 'signin' ? 'Need an account?' : 'Have an account?'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
      <p className="mt-7 text-center text-xs tracking-wide text-white/30">NEXUS · AI WORKSPACE</p>
      </div>
    </div>
  );
}
