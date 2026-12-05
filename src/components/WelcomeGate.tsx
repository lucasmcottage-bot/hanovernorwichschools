import { useEffect, useRef, useState } from 'react';
import { Lock, ShieldCheck, Snowflake } from 'lucide-react';
import NexusLogo from './NexusLogo';

const PASSWORD = '2438';
const MAX_TRIES = 5;
const LOCK_MINUTES = 20;

const UNLOCKED_KEY = 'wc:unlocked';
const TRIES_KEY = 'wc:gate-tries';
const LOCK_KEY = 'wc:gate-lockuntil';

function isUnlocked(): boolean {
  try {
    return localStorage.getItem(UNLOCKED_KEY) === '1';
  } catch {
    return false;
  }
}

function getTries(): number {
  try {
    return Number(localStorage.getItem(TRIES_KEY) || '0') || 0;
  } catch {
    return 0;
  }
}

function getLockUntil(): number {
  try {
    return Number(localStorage.getItem(LOCK_KEY) || '0') || 0;
  } catch {
    return 0;
  }
}

export default function WelcomeGate({ onUnlock }: { onUnlock: () => void }) {
  const [password, setPassword] = useState('');
  const [tries, setTries] = useState(getTries());
  const [lockUntil, setLockUntil] = useState(getLockUntil());
  const [now, setNow] = useState(Date.now());
  const [shake, setShake] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const locked = lockUntil > now;

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!locked) inputRef.current?.focus();
  }, [locked]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (locked) return;
    if (password.trim() === PASSWORD) {
      try {
        localStorage.setItem(UNLOCKED_KEY, '1');
        localStorage.removeItem(TRIES_KEY);
        localStorage.removeItem(LOCK_KEY);
      } catch {
        // storage unavailable — unlock for this visit only
      }
      onUnlock();
      return;
    }
    const nextTries = tries + 1;
    setTries(nextTries);
    setPassword('');
    setShake(true);
    setTimeout(() => setShake(false), 500);
    try {
      localStorage.setItem(TRIES_KEY, String(nextTries));
      if (nextTries >= MAX_TRIES) {
        const until = Date.now() + LOCK_MINUTES * 60_000;
        localStorage.setItem(LOCK_KEY, String(until));
        setLockUntil(until);
        localStorage.setItem(TRIES_KEY, '0');
        setTries(0);
      }
    } catch {
      // storage unavailable
    }
  };

  const secsLeft = Math.max(0, Math.ceil((lockUntil - now) / 1000));
  const mm = Math.floor(secsLeft / 60);
  const ss = secsLeft % 60;

  const triesLeft = MAX_TRIES - tries;

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden px-4"
      style={{ background: 'var(--bg)' }}
    >
      <div
        className="rise-in w-full max-w-sm rounded-3xl border p-8 text-center"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
      >
        <div className="mx-auto mb-5 flex justify-center">
          <NexusLogo size={64} />
        </div>

        <h1 className="text-xl font-bold tracking-tight">Welcome to Nexus</h1>
        <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
          This app is private. Enter the password to continue.
        </p>

        {locked ? (
          <div className="mt-6 space-y-3">
            <div
              className="flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold"
              style={{ background: 'var(--bg-tertiary)', color: 'var(--danger)' }}
            >
              <ShieldCheck size={16} /> Too many attempts
            </div>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Try again in{' '}
              <strong className="font-mono" style={{ color: 'var(--text)' }}>
                {mm}:{String(ss).padStart(2, '0')}
              </strong>
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="relative">
              <Lock
                size={15}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-secondary)' }}
              />
              <input
                ref={inputRef}
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className={`input-base pl-10 text-center text-lg tracking-[0.4em] ${shake ? 'animate-[shake_0.4s]' : ''}`}
                style={shake ? { borderColor: 'var(--danger)' } : undefined}
                aria-label="Password"
              />
            </div>
            <button type="submit" className="btn-primary w-full !py-3">
              Enter
            </button>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              {triesLeft <= 2 && triesLeft > 0 ? (
                <span style={{ color: 'var(--danger)' }}>
                  {triesLeft} attempt{triesLeft === 1 ? '' : 's'} left — after {MAX_TRIES}, you must wait {LOCK_MINUTES} minutes.
                </span>
              ) : (
                <span>
                  {triesLeft} of {MAX_TRIES} attempts remaining
                </span>
              )}
            </p>
          </form>
        )}
      </div>

      <p
        className="absolute bottom-6 flex items-center gap-1.5 text-xs"
        style={{ color: 'var(--text-secondary)' }}
      >
        Nexus <Snowflake size={12} style={{ color: 'var(--accent)' }} />
      </p>
    </div>
  );
}
