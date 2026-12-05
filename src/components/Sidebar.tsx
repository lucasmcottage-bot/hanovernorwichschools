import { useState } from 'react';
import {
  Plus, MessageSquare, Calculator, Settings, Trash2, Pencil, Check, X, Snowflake,
} from 'lucide-react';
import type { Conversation, ThemeMode } from '../types';
import NexusLogo from './NexusLogo';

interface Props {
  conversations: Conversation[];
  activeId: string | null;
  view: 'chat' | 'calculator' | 'settings';
  theme: ThemeMode;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onNavigate: (view: 'chat' | 'calculator' | 'settings') => void;
  onClose: () => void;
}

export default function Sidebar({
  conversations, activeId, view, theme,
  onSelect, onNewChat, onRename, onDelete, onNavigate, onClose,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const submitRename = (id: string) => {
    const t = draft.trim();
    if (t) onRename(id, t);
    setEditingId(null);
  };

  const navItem = (v: 'chat' | 'calculator' | 'settings', icon: React.ReactNode, label: string) => (
    <button
      onClick={() => { onNavigate(v); onClose(); }}
      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors"
      style={view === v
        ? { background: 'var(--bg-tertiary)', color: 'var(--text)' }
        : { color: 'var(--text-secondary)' }}
      onMouseEnter={(e) => { if (view !== v) e.currentTarget.style.background = 'var(--bg-tertiary)'; }}
      onMouseLeave={(e) => { if (view !== v) e.currentTarget.style.background = 'transparent'; }}
    >
      {icon} {label}
    </button>
  );

  return (
    <div className="flex h-full flex-col" style={{ background: 'var(--sidebar)' }}>
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <div className="flex items-center gap-2">
          <NexusLogo size={32} />
          <span className="font-display text-base">Nexus</span>
          {theme === 'christmas' && <Snowflake size={14} style={{ color: 'var(--accent)' }} />}
        </div>
        <button className="btn-ghost p-1.5 lg:hidden" onClick={onClose}><X size={18} /></button>
      </div>

      <div className="px-3 py-2">
        <button
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all active:scale-[0.98]"
          style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}
          onClick={() => { onNewChat(); onClose(); }}
        >
          <Plus size={16} /> New chat
        </button>
      </div>

      <nav className="space-y-0.5 px-3 py-2">
        {navItem('chat', <MessageSquare size={16} />, 'Chat')}
        {navItem('calculator', <CalculatorIcon />, 'Calculator')}
        {navItem('settings', <Settings size={16} />, 'Settings')}
      </nav>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        <p className="px-2 pb-1.5 pt-2 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
          Conversations
        </p>
        {conversations.length === 0 ? (
          <p className="px-2 py-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
            Your saved chats will appear here.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {conversations.map((c) => (
              <li key={c.id}>
                {editingId === c.id ? (
                  <div className="flex items-center gap-1 rounded-xl px-2 py-1.5" style={{ background: 'var(--bg-tertiary)' }}>
                    <input
                      autoFocus
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') submitRename(c.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                      style={{ color: 'var(--text)' }}
                    />
                    <button className="btn-ghost p-1" onClick={() => submitRename(c.id)}><Check size={13} /></button>
                    <button className="btn-ghost p-1" onClick={() => setEditingId(null)}><X size={13} /></button>
                  </div>
                ) : (
                  <div
                    className="group flex items-center gap-1 rounded-xl pr-1 transition-colors"
                    style={activeId === c.id && view === 'chat'
                      ? { background: 'var(--bg-tertiary)' }
                      : undefined}
                  >
                    <button
                      onClick={() => { onSelect(c.id); onNavigate('chat'); onClose(); }}
                      className="min-w-0 flex-1 px-3 py-2 text-left"
                    >
                      <div className="truncate text-sm" style={{ color: 'var(--text)' }}>{c.title}</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        {new Date(c.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                        {' · '}
                        {c.messages.length} msg{c.messages.length === 1 ? '' : 's'}
                      </div>
                    </button>
                    <div className="flex shrink-0 opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        className="btn-ghost p-1.5"
                        title="Rename"
                        onClick={() => { setEditingId(c.id); setDraft(c.title); }}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        className="btn-ghost p-1.5"
                        title="Delete"
                        onClick={() => onDelete(c.id)}
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t px-4 py-3 text-[11px]" style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}>
        Saved locally in your browser · Free Gemini tier
      </div>
    </div>
  );
}

function CalculatorIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <line x1="8" x2="16" y1="6" y2="6" />
      <line x1="16" x2="16" y1="14" y2="18" />
      <line x1="8" x2="8" y1="10" y2="10" /><line x1="12" x2="12" y1="10" y2="10" /><line x1="16" x2="16" y1="10" y2="10" />
      <line x1="8" x2="8" y1="14" y2="14" /><line x1="12" x2="12" y1="14" y2="18" />
    </svg>
  );
}
