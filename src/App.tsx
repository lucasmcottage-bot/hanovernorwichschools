import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, Snowflake, Loader2, Ghost, LockKeyhole, ArrowRight, Eye, EyeOff } from 'lucide-react';
import NexusLogo from './components/NexusLogo';
import Sidebar from './components/Sidebar';
import AccountChooser from './components/AccountChooser';
import ChatView from './components/ChatView';
import Calculator from './components/Calculator';
import GraphingCalculator from './components/GraphingCalculator';
import SettingsView from './components/SettingsView';
import type { Conversation, Message, Settings } from './types';
import { loadConversations, loadSettings } from './lib/storage';
import { isConfigured } from './lib/gemini';
import { getSessionEmail, authAvailable, signOutEmail } from './lib/auth';
import { pushSync, pullSync, markPushed } from './lib/sync';

type View = 'chat' | 'calculator' | 'graphing' | 'settings';

function makeChatTitle(message: string): string {
  const words = message.replace(/[#*_\n\r]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'New chat';
  const title = words.slice(0, 7).join(' ');
  return title.length > 52 ? title.slice(0, 49).trimEnd() + '…' : title;
}

function newConversation(): Conversation {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    title: 'New chat',
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export default function App() {
  const [unlocked, setUnlocked] = useState(() => sessionStorage.getItem('nexus:unlocked') === 'yes');
  const [entryPassword, setEntryPassword] = useState('');
  const [showEntryPassword, setShowEntryPassword] = useState(false);
  const [entryError, setEntryError] = useState(false);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [conversations, setConversations] = useState<Conversation[]>(loadConversations);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [view, setView] = useState<View>(()=>new URLSearchParams(location.hash.slice(1)).has('graph')?'graphing':'chat');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [aiStatus, setAiStatus] = useState<'checking' | 'ok' | 'no-key' | 'error'>(isConfigured() ? 'checking' : 'no-key');
  const [mode, setMode] = useState<'loading' | 'choose' | 'app'>('loading');
  const [accountEmail, setAccountEmail] = useState<string | null>(null);

  // After unlock: resume previous entry mode, or ask once
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (authAvailable()) {
        const email = await getSessionEmail();
        if (cancelled) return;
        if (email) {
          setAccountEmail(email);
          setMode('app');
          await downloadFromCloud();
          return;
        }
      }
      setMode('choose');
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Download this account's chats and settings from the cloud
  const downloadFromCloud = useCallback(async () => {
    if (!authAvailable()) return;
    const remote = await pullSync();
    if (remote) {
      if (remote.settings && typeof remote.settings.theme === 'string') {
        setSettings({ ...loadSettings(), ...remote.settings });
      }
      if (Array.isArray(remote.conversations) && remote.conversations.length > 0) {
        setConversations(remote.conversations);
        setActiveId(null);
      }
      markPushed(remote.settings, remote.conversations);
    }
  }, []);

  // Active conversation: activeId if valid, else newest, else create one
  const active = useMemo(() => {
    if (activeId) {
      const found = conversations.find((c) => c.id === activeId);
      if (found) return found;
    }
    return conversations[0] ?? null;
  }, [conversations, activeId]);

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.theme === 'dark');
    root.classList.toggle('theme-christmas', settings.theme === 'christmas');
    root.classList.toggle('theme-halloween', settings.theme === 'halloween');
    root.classList.toggle('theme-ocean', settings.theme === 'ocean');
    root.classList.toggle('theme-rose', settings.theme === 'rose');
    for (const theme of ['midnight', 'forest', 'sunset']) root.classList.toggle('theme-' + theme, settings.theme === theme);
    root.classList.toggle('no-animations', !settings.animations);
    root.dataset.font = settings.fontFamily;
    root.dataset.fontSize = settings.fontSize;
    root.style.setProperty('--user-font-weight', settings.boldText ? '600' : '400');
    root.style.setProperty('--user-text-color', settings.textColor === 'auto' ? 'var(--text)' : settings.textColor);
    if (settings.accentColor === 'auto') root.style.removeProperty('--accent');
    else root.style.setProperty('--accent', settings.accentColor);
    root.style.colorScheme = settings.theme === 'light' ? 'light' : 'dark';
  }, [settings]);

  useEffect(() => {
    if (!settings.vibration || !('vibrate' in navigator)) return;
    const tap = (event: MouseEvent) => {
      if ((event.target as HTMLElement | null)?.closest('button')) navigator.vibrate(8);
    };
    document.addEventListener('click', tap, true);
    return () => document.removeEventListener('click', tap, true);
  }, [settings.vibration]);

  // Probe the AI backend once (checks the function is reachable + key configured)
  useEffect(() => {
    if (!isConfigured()) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/gemini-chat`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (cancelled) return;
        if (!res.ok) {
          setAiStatus('error');
          return;
        }
        const status = await res.json();
        setAiStatus(status.configured ? 'ok' : 'no-key');
      } catch {
        if (!cancelled) setAiStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const updateMessages = useCallback((convId: string, updater: (msgs: Message[]) => Message[]) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== convId) return c;
        const messages = updater(c.messages);
        const firstUser = messages.find((m) => m.role === 'user');
        const title =
          c.title === 'New chat' && firstUser ? makeChatTitle(firstUser.content) || c.title : c.title;
        return { ...c, messages, title, updatedAt: Date.now() };
      }),
    );
  }, []);

  const newChat = useCallback(() => {
    if (active && active.messages.length === 0 && view === 'chat') {
      setActiveId(active.id);
      return;
    }
    const conv = newConversation();
    setConversations((prev) => [conv, ...prev]);
    setActiveId(conv.id);
    setView('chat');
  }, [active, view]);

  const renameConversation = useCallback((id: string, title: string) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
  }, []);

  const deleteConversation = useCallback((id: string) => {
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (activeId === id) setActiveId(null);
      return next;
    });
  }, [activeId]);

  const clearConversation = useCallback((id: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, messages: [], updatedAt: Date.now() } : c)),
    );
  }, []);

  const clearAllHistory = useCallback(() => {
    setConversations([]);
    setActiveId(null);
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutEmail();
    setAccountEmail(null);
    setMode('choose');
  }, []);

  // Persist conversations
  useEffect(() => {
    try {
      localStorage.setItem('wc:conversations', JSON.stringify(conversations));
    } catch {
      // quota exceeded — drop attachment payloads and retry once
      try {
        localStorage.setItem(
          'wc:conversations',
          JSON.stringify(
            conversations.map((c) => ({
              ...c,
              messages: c.messages.map((m) => ({ ...m, attachments: undefined })),
            })),
          ),
        );
      } catch { /* give up silently */ }
    }
  }, [conversations]);

  // Persist settings
  useEffect(() => {
    localStorage.setItem('wc:settings', JSON.stringify(settings));
  }, [settings]);

  // Sync to the cloud whenever signed in and data changes
  useEffect(() => {
    if (!accountEmail) return;
    pushSync(settings, conversations);
  }, [accountEmail, settings, conversations]);

  // Ensure there is always at least one conversation to type into
  useEffect(() => {
    setConversations((prev) => {
      if (prev.length > 0) return prev;
      const conv = newConversation();
      setActiveId(conv.id);
      return [conv];
    });
  }, []);

  if (!unlocked) {
    return (
      <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden px-6 py-12 text-white" style={{ background: 'radial-gradient(ellipse at 50% 0%, #123c32 0%, #101715 42%, #090b0b 85%)' }}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'linear-gradient(#ffffff 1px, transparent 1px), linear-gradient(90deg, #ffffff 1px, transparent 1px)', backgroundSize: '48px 48px', maskImage: 'linear-gradient(to bottom, black, transparent 85%)' }} />
        <div className="rise-in relative w-full max-w-[380px]">
          <div className="mb-9 flex flex-col items-center text-center">
            <div className="mb-5 rounded-3xl border border-white/10 bg-white/5 p-4" style={{ boxShadow: '0 0 48px #10a37f22' }}><NexusLogo size={52} /></div>
            <h1 className="text-4xl font-bold tracking-tight text-white">Nexus</h1>
            <p className="mt-2 text-sm text-white/50">Your AI workspace.</p>
          </div>
          <form className="space-y-5 rounded-3xl border border-white/10 bg-white/[0.04] p-6 sm:p-8" style={{ boxShadow: '0 24px 80px #0006', backdropFilter: 'blur(20px)' }} onSubmit={(e) => {
            e.preventDefault();
            if (entryPassword !== '2438') { setEntryError(true); return; }
            sessionStorage.setItem('nexus:unlocked', 'yes');
            setEntryPassword('');
            setUnlocked(true);
          }}>
            <div>
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-emerald-400"><LockKeyhole size={13} /> Private access</div>
              <h2 className="text-xl font-bold tracking-tight text-white">Welcome to Nexus</h2>
              <p className="mt-1 text-sm text-white/50">Enter your access code to continue.</p>
            </div>
            <div>
              <label htmlFor="entry-code" className="mb-2 block text-xs font-medium text-white/70">Access code</label>
              <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/20 px-4 focus-within:border-emerald-400">
                <LockKeyhole size={16} className="shrink-0 text-white/40" />
                <input id="entry-code" className="w-full min-w-0 bg-transparent py-3.5 text-base text-white outline-none placeholder:text-white/25" type={showEntryPassword ? 'text' : 'password'} inputMode="numeric" autoFocus required placeholder="Enter code" value={entryPassword} onChange={(e) => { setEntryPassword(e.target.value); setEntryError(false); }} />
                <button type="button" className="shrink-0 p-1 text-white/50 hover:text-white" aria-label={showEntryPassword ? 'Hide code' : 'Show code'} onClick={() => setShowEntryPassword(v => !v)}>{showEntryPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
              </div>
              {entryError && <p role="alert" className="mt-2 text-xs text-red-400">Incorrect access code. Try again.</p>}
            </div>
            <button className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 py-3.5 text-sm font-bold text-[#07251c] transition-all hover:bg-emerald-300 active:scale-[0.98]" type="submit">Continue <ArrowRight size={16} /></button>
          </form>
          <p className="mt-7 text-center text-xs tracking-wide text-white/30">NEXUS · AI WORKSPACE</p><p className="mt-2 text-center text-xs text-white/60">Independent project. Not affiliated with Hanover or Norwich schools.</p>
        </div>
      </main>
    );
  }

  if (mode === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--bg)' }}>
        <Loader2 size={26} className="spinner" style={{ color: 'var(--text-secondary)' }} />
      </div>
    );
  }

  if (mode === 'choose') {
    return (
      <AccountChooser
        onGuest={() => {
          setAccountEmail(null);
          setMode('app');
        }}
        onSignedIn={(email) => {
          setAccountEmail(email);
          setMode('app');
          downloadFromCloud();
        }}
      />
    );
  }

  const showSnow = settings.theme === 'christmas';
  const showSpooks = settings.theme === 'halloween';

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg)' }}>
      {showSnow && <Snowfall />}
      {showSpooks && <Spookfall />}

      {/* Desktop sidebar */}
      <aside className="hidden w-72 shrink-0 border-r lg:block" style={{ borderColor: 'var(--border)' }}>
        <Sidebar
          conversations={conversations}
          activeId={active?.id ?? null}
          view={view}
          theme={settings.theme}
          onSelect={setActiveId}
          onNewChat={newChat}
          onRename={renameConversation}
          folders={settings.folders ?? []}
          onCreateFolder={(name) => setSettings(s => ({...s, folders: Array.from(new Set([...(s.folders ?? []), name]))}))}
          onRemoveFolder={(name) => { setSettings(s => ({...s, folders: (s.folders ?? []).filter(f => f !== name)})); setConversations(cs => cs.map(c => c.folder === name ? {...c, folder: undefined} : c)); }}
          onMove={(id, folder) => setConversations(cs => cs.map(c => c.id === id ? {...c, folder} : c))}
          onPin={(id) => setConversations(cs => cs.map(c => c.id === id ? {...c, pinned: !c.pinned} : c))}
          onDelete={deleteConversation}
          onNavigate={setView}
          onClose={() => setSidebarOpen(false)}
        />
      </aside>

      {/* Mobile sidebar drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40 transition-opacity"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-72 border-r shadow-xl" style={{ borderColor: 'var(--border)' }}>
            <Sidebar
              conversations={conversations}
              activeId={active?.id ?? null}
              view={view}
              theme={settings.theme}
              onSelect={setActiveId}
              onNewChat={newChat}
              onRename={renameConversation}
          folders={settings.folders ?? []}
          onCreateFolder={(name) => setSettings(s => ({...s, folders: Array.from(new Set([...(s.folders ?? []), name]))}))}
          onRemoveFolder={(name) => { setSettings(s => ({...s, folders: (s.folders ?? []).filter(f => f !== name)})); setConversations(cs => cs.map(c => c.folder === name ? {...c, folder: undefined} : c)); }}
          onMove={(id, folder) => setConversations(cs => cs.map(c => c.id === id ? {...c, folder} : c))}
          onPin={(id) => setConversations(cs => cs.map(c => c.id === id ? {...c, pinned: !c.pinned} : c))}
              onDelete={deleteConversation}
              onNavigate={setView}
              onClose={() => setSidebarOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main */}
      <main className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header
          className="flex items-center gap-3 border-b px-4 py-2.5 lg:hidden"
          style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}
        >
          <button className="btn-ghost p-1.5" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <span className="flex items-center gap-1.5 text-sm font-bold tracking-tight">
            Nexus
            {settings.theme === 'christmas' && <Snowflake size={13} style={{ color: 'var(--xmas-red)' }} />}
            {settings.theme === 'halloween' && <Ghost size={13} style={{ color: 'var(--accent)' }} />}
          </span>
        </header>

        <div className="min-h-0 flex-1">
          {view === 'calculator' ? (
            <Calculator />
          ) : view === 'graphing' ? (
            <GraphingCalculator />
          ) : view === 'settings' ? (
            <SettingsView
              settings={settings}
              onChange={updateSettings}
              onClearHistory={clearAllHistory}
              aiStatus={aiStatus}
              accountEmail={accountEmail}
              onSignedIn={(email) => {
                setAccountEmail(email);
                downloadFromCloud();
              }}
              onSignOut={handleSignOut}
              onAccountDeleted={() => {
                setAccountEmail(null);
                setMode('choose');
              }}
            />
          ) : active ? (
            <ChatView
              key={active.id}
              conversation={active}
              complexity={settings.complexity}
              aiStatus={aiStatus}
              allConversations={conversations}
              onUpdateMessages={updateMessages}
              onNewChat={newChat}
              onClear={clearConversation}
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <Loader2 size={24} className="spinner" style={{ color: 'var(--text-secondary)' }} />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Snowfall() {
  const flakes = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        size: 8 + Math.random() * 12,
        duration: 9 + Math.random() * 14,
        delay: -Math.random() * 20,
        char: ['❄', '❅', '❆'][i % 3],
      })),
    [],
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[1]">
      {flakes.map((f) => (
        <span
          key={f.id}
          className="snowflake"
          style={{
            left: `${f.left}%`,
            fontSize: f.size,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
          }}
        >
          {f.char}
        </span>
      ))}
    </div>
  );
}

function Spookfall() {
  const icons = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        size: 14 + Math.random() * 14,
        duration: 10 + Math.random() * 16,
        delay: -Math.random() * 22,
        char: ['🎃', '👻', '🕷', '🦇'][i % 4],
      })),
    [],
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[1]">
      {icons.map((f) => (
        <span
          key={f.id}
          className="spook-icon"
          style={{
            left: `${f.left}%`,
            fontSize: f.size,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
          }}
        >
          {f.char}
        </span>
      ))}
    </div>
  );
}
