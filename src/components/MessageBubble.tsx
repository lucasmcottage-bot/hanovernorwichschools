import { useState } from 'react';
import { Check, Copy, RefreshCw, User, AlertTriangle } from 'lucide-react';
import type { Message } from '../types';
import { useSanitizedMarkdown } from '../lib/markdown';
import NexusLogo from './NexusLogo';

interface Props {
  message: Message;
  streaming?: boolean;
  onRegenerate?: () => void;
}

export function MessageBubble({ message, streaming, onRegenerate }: Props) {
  const isUser = message.role === 'user';
  const html = useSanitizedMarkdown(message.content);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable (permissions)
    }
  };

  return (
    <div className={`rise-in group flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      <div
        className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold"
        style={isUser
          ? { background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }
          : { background: 'var(--accent)', color: 'var(--accent-text)' }}
      >
        {isUser ? <User size={14} /> : <NexusLogo size={26} />}
      </div>

      <div className={`flex max-w-[85%] flex-col gap-1 ${isUser ? 'items-end' : 'items-start'}`}>
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2">
            {message.attachments.map((a, i) => (
              <AttachmentChip key={i} name={a.name} kind={a.kind} url={a.url} />
            ))}
          </div>
        )}

        <div
          className="rounded-2xl px-4 py-3 text-sm"
          style={isUser
            ? { background: 'var(--bubble-user)', color: 'var(--text)' }
            : { background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
        >
          {message.error ? (
            <div className="flex items-start gap-2">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" style={{ color: 'var(--danger)' }} />
              <span style={{ color: 'var(--danger)' }}>{message.error}</span>
            </div>
          ) : isUser ? (
            <p className="whitespace-pre-wrap">{message.content}</p>
          ) : (
            <div className="md-content" dangerouslySetInnerHTML={{ __html: html }} />
          )}
          {streaming && (
            <span className="ml-0.5 inline-block h-4 w-2 animate-pulse rounded-sm" style={{ background: 'var(--accent)' }} />
          )}
        </div>

        {!isUser && !streaming && !message.error && (
          <div className="flex gap-1 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <button className="btn-ghost px-2 py-1 text-xs" onClick={copy} title="Copy response">
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            {onRegenerate && (
              <button className="btn-ghost px-2 py-1 text-xs" onClick={onRegenerate} title="Regenerate response">
                <RefreshCw size={13} /> Regenerate
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function AttachmentChip({ name, kind, url }: { name: string; kind: string; url?: string }) {
  const isImage = kind === 'image' && url;
  return (
    <div
      className="overflow-hidden rounded-xl border text-xs"
      style={{ background: 'var(--surface)', borderColor: 'var(--border)', maxWidth: 240 }}
    >
      {isImage ? (
        <img src={url} alt={name} className="max-h-40 w-full object-cover" />
      ) : kind === 'video' && url ? (
        <video src={url} controls className="max-h-48 w-full" />
      ) : null}
      <div className="truncate px-2.5 py-1.5" style={{ color: 'var(--text-secondary)' }}>{name}</div>
    </div>
  );
}
