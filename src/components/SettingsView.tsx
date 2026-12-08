import { useState, useRef } from 'react';
import {PhoneAvatarTransfer} from './PhoneAvatarTransfer';
import {prepareAvatar} from '../lib/profileAvatar';
import { Sun, Moon, Snowflake, Check, Trash2, Info, Loader2, UserRound, LogOut, Gem, Sparkles, Orbit, Trees, CloudLightning } from 'lucide-react';
import type { Complexity, Settings, ThemeMode } from '../types';
import {THEME_GALLERY} from '../lib/themes';
import {ThemeArtwork} from './ThemeArtwork';
import { signInEmail, signUpEmail, deleteAccount, authAvailable } from '../lib/auth';

interface Props {
  settings: Settings;
  phoneLayout?: boolean;
  onChange: (patch: Partial<Settings>) => void;
  onClearHistory: () => void;
  oldTitleCount:number;
  retitling:boolean;
  titleProgress:string;
  onUpdateTitles:()=>void;
  onStopTitles:()=>void;
  aiStatus: 'checking' | 'ok' | 'no-key' | 'error';
  accountEmail: string | null;
  profileAvatar?:string|null;
  onProfileAvatarChange:(image:string|null)=>Promise<void>;
  onSignedIn: (email: string) => void;
  onSignOut: () => void;
  onAccountDeleted: () => void;
}

const themes: { id: ThemeMode; label: string; icon: React.ReactNode; hint: string }[] = [
  { id: 'auto', label: 'Auto', icon: <span aria-hidden="true">◐</span>, hint: 'Follow device appearance' },
  { id: 'light', label: 'Light', icon: <Sun size={18} />, hint: 'Clean white and grey' },
  { id: 'dark', label: 'Dark', icon: <Moon size={18} />, hint: 'Neutral charcoal' },
  { id: 'obsidian', label: 'Obsidian', icon: <Gem size={18} />, hint: 'Black stone and silver' },
  { id: 'aurora', label: 'Northern Lights', icon: <Sparkles size={18} />, hint: 'Glowing teal aurora' },
  { id: 'galaxy', label: 'Galaxy', icon: <Orbit size={18} />, hint: 'Violet stars and deep space' },
  { id: 'forest', label: 'Forest', icon: <Trees size={18} />, hint: 'Deep green and mint' },
  { id: 'thunderstorm', label: 'Thunderstorm', icon: <CloudLightning size={18} />, hint: 'Stormy skyline and icy blue' },
  { id: 'christmas', label: 'Christmas', icon: <Snowflake size={18} />, hint: 'Dark pine, red & gold' },
];

const GUIDES: [string,[string,string][]][] = [
  [
    "Getting started",
    [
      [
        "Navigation",
        "Use the sidebar to switch between Chat, Calculator, Graphing Calculator and Settings. On a phone, tap the menu icon."
      ],
      [
        "Search and commands",
        "Press Ctrl+K (Command+K on Mac) or click Search or jump to… to find chats by title or message text and open tools."
      ],
      [
        "Workspace",
        "Collapse the desktop sidebar for more space. Notes saves a scratchpad on this device. Fullscreen works in supported browsers."
      ]
    ]
  ],
  [
    "Chat and AI",
    [
      [
        "Sending messages",
        "Type a question and press Enter or Send. Shift+Enter inserts a new line. Stop cancels an in-progress response. Unsent text is saved as a local draft for ordinary chats."
      ],
      [
        "Attachments",
        "Click the paperclip or drop a file into chat. Nexus supports text, PDF, DOCX, images and supported videos; up to four attachments per message. Scanned PDFs may not contain extractable text."
      ],
      [
        "Response tools",
        "Use Copy, Regenerate, Shorter, Longer, Read aloud or the feedback buttons on completed responses. Edit replaces a question and its later answers; Branch creates a separate conversation instead."
      ],
      [
        "Study and research",
        "Toggle Study for guided explanations. Ask for examples, quizzes, flashcards or summaries. Wikipedia research may include source links; Nexus does not have unrestricted Google Search access. Verify important facts independently."
      ],
      [
        "Voice and shortcuts",
        "Mic uses browser speech recognition when available and requires microphone permission. /calculator and /graph open tools; /calculate 2*(3+4) evaluates basic arithmetic locally."
      ],
      [
        "History and privacy",
        "Use New chat, sidebar folders, pinning and search to organize chats. Export downloads Markdown. Temporary chat stays out of Nexus chat history but still sends requests to the AI service. Exit it when done."
      ]
    ]
  ],
  [
    "Regular calculator",
    [
      [
        "Basic and scientific modes",
        "Starts with arithmetic. Expand Scientific for trigonometry, powers, roots, logarithms and memory; Advanced reveals additional functions. Collapse them for a simpler keypad."
      ],
      [
        "Examples",
        "Enter 2(3+4), sqrt(81), 2^3^2, sin(30) in DEG mode, or gcd(24,36). Use parentheses to control operation order."
      ],
      [
        "Angles and formats",
        "DEG measures angles in degrees; RAD measures radians. Choose Decimal, Fraction (approximation when applicable) or Scientific display."
      ],
      [
        "Editing and memory",
        "AC clears the expression. Backspace removes characters at the cursor. Ans reuses the last result; ± changes sign. MC clears memory, MR recalls it, MS stores it, M+ adds and M− subtracts."
      ],
      [
        "History and keyboard",
        "Enter evaluates; Escape clears. Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z or Ctrl+Y redoes. History recalls old expressions; Copy copies the displayed result. Calculations run locally."
      ]
    ]
  ],
  [
    "Graphing calculator",
    [
      [
        "Plot equations",
        "Add an expression such as y=x^2, x^2+y^2=25, y>2x+1 or (3,4). Use the expression color/visibility controls to distinguish graphs."
      ],
      [
        "Explore graphs",
        "Drag the graph to pan, scroll or use zoom controls to zoom, and use Home or Fit graph to change the viewport. Hover near curves and marked intercepts, extrema or intersections to read approximate coordinates."
      ],
      [
        "Variables and functions",
        "Enter a=2 then y=a*x^2 to explore a parameter. Use slider controls when offered. Define f(x)=x^2 and reuse f(x). You can restrict a curve with y=x^2{-2<x<2}."
      ],
      [
        "Other graph types",
        "Try (cos(t),sin(t)) for a parametric curve, r=2 for polar, or y={x<0:x^2,x>=0:x+2} for a piecewise graph. Use radians for standard trigonometric examples."
      ],
      [
        "Lists and statistics",
        "Use [1,2,3], [1...10], or a=[1,2,3] with a[2]. Add tables to plot data and try y_1~mx_1+b for regression. Histograms and box plots visualize numeric datasets."
      ],
      [
        "Calculus and probability",
        "Try derivative(x^2), integral(x^2,0,3), sum(n^2,1,10), or normalpdf(x,0,1). These are numerical implementations; results and graph landmarks can be approximate."
      ],
      [
        "Graph AI",
        "Open Graph AI and describe the equation you want, for example a downward parabola with vertex (5,8). Review the inserted equations before relying on them. AI requests use the shared quota."
      ],
      [
        "Save and share",
        "Save names a graph locally; Open recalls it. Share copies a URL containing graph expressions and data, so only share graphs you intend others to see. Export PNG saves the plot. Imported images are stored locally when space permits."
      ],
      [
        "Graph settings",
        "Use graph settings for axes, grid, labels, angle mode and viewport scaling. Undo and redo restore expression changes. Some advanced Desmos syntax is not supported."
      ]
    ]
  ],
  [
    "Settings and appearance",
    [
      [
        "Themes",
        "Choose from nine featured themes or open the gallery to browse all 32 themes."
      ],
      [
        "Text and accessibility",
        "Change font, text size, bold text, text color and accent color. Turn animations off for a calmer interface; vibration depends on device support."
      ],
      [
        "AI answer style",
        "Simple is concise, Normal balances detail and Detailed asks for more explanation. Complex tasks may still take longer. The AI connection indicator reports backend availability."
      ],
      [
        "Weather and quota",
        "Click the sidebar weather area to choose a city. The sidebar clock is Eastern time. The quota indicator depends on server monitoring availability."
      ],
      [
        "Account and storage",
        "Guest mode stores chats on this browser. Sign in to sync supported conversations and preferences across devices. Notes, drafts and calculator graphs may remain local. Clear history and account deletion are destructive."
      ],
      [
        "Troubleshooting",
        "If the AI cannot connect, check your connection and quota. If an update looks outdated, refresh the page. For a graph that does not plot, check syntax and angle mode."
      ]
    ]
  ]
];

const complexities: { id: Complexity; label: string; hint: string }[] = [
  { id: 'simple', label: 'Simple', hint: 'Short, plain answers' },
  { id: 'normal', label: 'Normal', hint: 'Balanced detail' },
  { id: 'detailed', label: 'Detailed', hint: 'In-depth explanations' },
];

export default function SettingsView({ settings, onChange, onClearHistory, aiStatus, accountEmail, profileAvatar, onProfileAvatarChange, onSignedIn, onSignOut, onAccountDeleted, oldTitleCount, retitling, titleProgress, onUpdateTitles,onStopTitles,phoneLayout=false }: Props) {
  const [themeGallery,setThemeGallery]=useState(false);
  const [themeCategory,setThemeCategory]=useState('All');
  const [themeSearch,setThemeSearch]=useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [showAccountForm, setShowAccountForm] = useState(false);
  const avatarFile=useRef<HTMLInputElement>(null);
  const [avatarBusy,setAvatarBusy]=useState(false);
  const [avatarNotice,setAvatarNotice]=useState('');
  const changeAvatar=async(file:File|null)=>{setAvatarBusy(true);setAvatarNotice('');try{await onProfileAvatarChange(file?await prepareAvatar(file):null);setAvatarNotice(file?'Profile picture saved.':'Profile picture removed.');}catch(e){setAvatarNotice(e instanceof Error?e.message:'Could not update picture.');}finally{setAvatarBusy(false);if(avatarFile.current)avatarFile.current.value='';}};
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

  if(themeGallery)return <div className="nexus-theme-gallery h-full overflow-y-auto px-3 py-4 md:px-8"><div className="mx-auto max-w-4xl space-y-4"><header className="flex items-center justify-between gap-2"><div><button className="btn-ghost !px-0" onClick={()=>setThemeGallery(false)}>← Settings</button><h1 className="text-2xl font-bold">Theme gallery</h1><p className="text-sm opacity-70">32 themes · choose your own atmosphere</p></div></header><input className="input-base" style={{fontSize:16}} placeholder="Search themes…" value={themeSearch} onChange={e=>setThemeSearch(e.target.value)}/><div className="flex flex-wrap gap-2">{['All','Classic','Nature','Space','Digital','Studio'].map(category=><button key={category} className="rounded-full border px-3 py-2 text-xs font-semibold" aria-pressed={themeCategory===category} style={{borderColor:themeCategory===category?'var(--accent)':'var(--border)',color:themeCategory===category?'var(--accent)':'var(--text)'}} onClick={()=>setThemeCategory(category)}>{category}</button>)}</div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{THEME_GALLERY.filter(t=>(themeCategory==='All'||themeCategory===t.category)&&[t.label,t.hint,t.category].join(' ').toLowerCase().includes(themeSearch.toLowerCase())).map(t=><button key={t.id} aria-pressed={settings.theme===t.id} onClick={()=>onChange({theme:t.id})} className="nexus-theme-tile rounded-xl border overflow-hidden text-left" style={{borderColor:settings.theme===t.id?'var(--accent)':'var(--border)'}}><div className="nexus-theme-thumbnail" style={{background:t.bg,color:t.accent}}><ThemeArtwork theme={t.id}/><div className="nexus-theme-mini" style={{background:t.surface,color:t.accent}}><span/><span/><span/></div>{settings.theme===t.id&&<span className="nexus-theme-check" aria-label="Selected">✓</span>}</div><div className="p-2"><p className="text-sm font-semibold">{t.label}</p><p className="text-xs opacity-70">{t.hint}</p></div></button>)}</div></div></div>;
  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-2xl space-y-3">
        <header>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Preferences are saved automatically in your browser.
          </p>
        </header>
        <details className="card nexus-guide nexus-settings-section" open>
          <summary className="flex cursor-pointer items-center gap-2 text-base font-semibold"><span className="flex-1">Device layout</span><span aria-hidden="true" className="nexus-chevron">⌄</span></summary>
          <div className="mt-4"><p className="mb-3 text-xs" style={{color:'var(--text-secondary)'}}>Automatic follows your screen size. Phone and Laptop override it on any device.</p>
          <div className="grid grid-cols-3 gap-2">{([['auto','Automatic'],['phone','Phone / iPhone'],['laptop','Laptop / desktop']] as const).map(([id,label])=><button key={id} aria-pressed={(settings.layout??'auto')===id} className="rounded-xl border px-2 py-3 text-xs font-semibold" style={{borderColor:(settings.layout??'auto')===id?'var(--accent)':'var(--border)',background:(settings.layout??'auto')===id?'var(--bg-tertiary)':'var(--surface)'}} onClick={()=>onChange({layout:id})}>{label}</button>)}</div>
          </div>
        </details>

        <details className="card nexus-guide nexus-settings-section">
          <summary className="flex cursor-pointer items-center gap-2 text-base font-semibold"><Info size={17}/><span className="flex-1">Instructions</span><span aria-hidden="true" className="nexus-chevron">⌄</span></summary>
          <div className="mt-4 space-y-2">
            <p className="text-xs" style={{color:'var(--text-secondary)'}}>Choose a section to learn how to use Nexus.</p>
            {GUIDES.map(([title,items])=><details key={title} className="nexus-guide-section rounded-xl border">
              <summary className="flex cursor-pointer items-center justify-between gap-2 px-4 py-3 text-sm font-semibold">{title}<span aria-hidden="true" className="nexus-chevron">⌄</span></summary>
              <div className="space-y-4 px-4 pb-4">{items.map(([name,description])=><div key={name}><h3 className="text-sm font-semibold">{name}</h3><p className="mt-1 text-sm leading-relaxed" style={{color:'var(--text-secondary)'}}>{description}</p></div>)}</div>
            </details>)}
          </div>
        </details>

        <details key={"Account-"+phoneLayout} className="card nexus-guide nexus-settings-section" open={!phoneLayout}>
          <summary className="flex cursor-pointer items-center gap-2 text-base font-semibold"><span className="flex-1">Account</span><span aria-hidden="true" className="nexus-chevron">⌄</span></summary>
          <div className="mt-4">{!authAvailable() ? (
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Accounts are not set up yet — you're using Nexus as a guest.
            </p>
          ) : accountEmail ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 rounded-xl border px-4 py-3" style={{ borderColor: 'var(--border)' }}>
                <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full" style={{background:'var(--bg-tertiary)',color:'var(--accent)'}}>{profileAvatar?<img src={profileAvatar} alt="Your profile picture" className="h-full w-full object-cover"/>:<UserRound size={23}/>}</div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{accountEmail}</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>Signed in — chats and settings sync across devices.</div>
                </div>
              </div>
              <div className="rounded-xl border p-3 space-y-2" style={{borderColor:'var(--border)'}}>
                <div className="text-sm font-semibold">Profile picture</div>
                <p className="text-xs opacity-70">Shown beside your messages. Automatically cropped to a square and saved to your account.</p>
                <input ref={avatarFile} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="hidden" onChange={e=>{const file=e.target.files?.[0];if(file)void changeAvatar(file);}}/>
                <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={avatarBusy} onClick={()=>avatarFile.current?.click()}>{avatarBusy?'Saving…':profileAvatar?'Change picture':'Upload picture'}</button>{profileAvatar&&<button className="btn-ghost" disabled={avatarBusy} onClick={()=>void changeAvatar(null)}>Remove</button>}</div>
                <PhoneAvatarTransfer key={accountEmail} onSave={onProfileAvatarChange}/>
                {avatarNotice&&<p role="status" className="text-xs">{avatarNotice}</p>}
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
          </div>
        </details>

        <details key={"Appearance-"+phoneLayout} className="card nexus-guide nexus-settings-section" open={!phoneLayout}>
          <summary className="flex cursor-pointer items-center gap-2 text-base font-semibold"><span className="flex-1">Appearance</span><span aria-hidden="true" className="nexus-chevron">⌄</span></summary>
          <div className="mt-4"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
          {!themes.some(t=>t.id===settings.theme)&&<p className="mt-3 text-sm">Selected: <strong>{THEME_GALLERY.find(t=>t.id===settings.theme)?.label}</strong></p>}
          <button className="btn-primary mt-3 w-full" onClick={()=>{setThemeSearch('');setThemeCategory('All');setThemeGallery(true)}}>Browse all 32 themes →</button>
          </div>
        </details>

        <details key={"Text and controls-"+phoneLayout} className="card nexus-guide nexus-settings-section" open={!phoneLayout}>
          <summary className="flex cursor-pointer items-center gap-2 text-base font-semibold"><span className="flex-1">Text and controls</span><span aria-hidden="true" className="nexus-chevron">⌄</span></summary>
          <div className="mt-4"><div className="grid gap-4 sm:grid-cols-2">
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
              <span><strong>Interface animations</strong><span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>Controls loading effects, tab transitions and decorative motion</span></span>
              <input type="checkbox" checked={settings.animations} onChange={(e) => onChange({ animations: e.target.checked })} />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span><strong>Vibration</strong><span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>Uses device haptics when supported</span></span>
              <input type="checkbox" checked={settings.vibration} onChange={(e) => onChange({ vibration: e.target.checked })} />
            </label>
          </div>
          </div>
        </details>

        <details className="card nexus-guide nexus-settings-section" open>
          <summary className="flex cursor-pointer items-center gap-2 text-base font-semibold"><span className="flex-1">AI answers</span><span aria-hidden="true" className="nexus-chevron">⌄</span></summary>
          <div className="mt-4"><div className="space-y-2">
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
          </div>
        </details>

        <details className="card nexus-guide nexus-settings-section">
          <summary className="flex cursor-pointer items-center gap-2 text-base font-semibold"><span className="flex-1">School tools</span><span className="nexus-chevron">⌄</span></summary>
          <div className="mt-3 space-y-2 text-sm"><p>Open School from the menu. Choose a subject and one tool at a time. AI tools provide direct answers and explanations.</p><label className="block">Default subject<select className="input-base mt-1" defaultValue={(()=>{try{return JSON.parse(localStorage.getItem('nexus:school:subject')||'"Geometry"')}catch{return 'Geometry'}})()} onChange={e=>{try{localStorage.setItem('nexus:school:subject',JSON.stringify(e.target.value))}catch{}}}>{['Geometry','Biology','English','History','German','Other'].map(x=><option key={x}>{x}</option>)}</select></label><p className="text-xs opacity-70">Import Google Sheets using File → Download → Comma-separated values (.csv). School decks and assignments stay on this device.</p></div>
        </details>
        <details key={"Chat history-"+phoneLayout} className="card nexus-guide nexus-settings-section" open={!phoneLayout}>
          <summary className="flex cursor-pointer items-center gap-2 text-base font-semibold"><span className="flex-1">Chat history</span><span aria-hidden="true" className="nexus-chevron">⌄</span></summary>
          <div className="mt-4"><div className="mb-4 rounded-xl border p-3" style={{borderColor:'var(--border)'}}><h3 className="text-sm font-semibold">AI chat titles</h3><p className="my-2 text-xs" style={{color:'var(--text-secondary)'}}>{oldTitleCount} older chats eligible for AI summaries. Each uses one AI request.</p><button className="btn-primary text-xs" disabled={retitling||oldTitleCount===0||aiStatus!=='ok'} onClick={onUpdateTitles}>{retitling?'Updating…':'Update old chat titles'}</button>{retitling&&<button className="btn-ghost text-xs" onClick={onStopTitles}>Stop</button>}{titleProgress&&<p className="mt-2 text-xs" role="status">{titleProgress}</p>}</div>
          <p className="mb-4 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Guest conversations are stored in this browser. Signed-in conversations can sync to your account. Clearing them cannot be undone.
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
          </div>
        </details>

        <section className="card"><h2 className="text-sm font-semibold">Reset preferences</h2><p className="my-2 text-xs opacity-70">Restore default appearance and controls. Chats, graphs, history and folders are kept.</p><button className="btn-ghost" onClick={()=>{if(window.confirm("Reset Nexus preferences?"))onChange({layout:"auto",theme:"dark",complexity:"normal",fontFamily:"system",fontSize:"medium",boldText:false,textColor:"auto",accentColor:"auto",animations:true,vibration:false});}}>Reset to default</button></section>
        <details className="card nexus-guide nexus-settings-section">
          <summary className="flex cursor-pointer items-center gap-2 text-base font-semibold"><span className="flex-1">About Nexus</span><span aria-hidden="true" className="nexus-chevron">⌄</span></summary>
          <div className="mt-4"><div className="space-y-3 text-sm" style={{ color: 'var(--text-secondary)' }}>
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
              AI. Images and short videos can be attached for AI analysis. Guest chat history lives in your browser's local storage. Signed-in chats and preferences can sync to your account; AI requests are sent to the service.
            </p>
            <p className="text-xs">Version 1.0 · Built with React, TypeScript & Tailwind CSS</p>
          </div>
          </div>
        </details>
      </div>
    </div>
  );
}
