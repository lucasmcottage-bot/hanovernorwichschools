import { useState } from 'react';
import { Check, Copy, RefreshCw, User, AlertTriangle, ThumbsUp, ThumbsDown, Flag } from 'lucide-react';
import type { Message } from '../types';
import { useSanitizedMarkdown } from '../lib/markdown';
import NexusLogo from './NexusLogo';

interface Props {
  message: Message;
  streaming?: boolean;
  onRegenerate?: () => void;
  onReview?: () => void;
  onFeedback?: (rating: 'up' | 'down' | 'report') => void;
}

export function MessageBubble({ message, streaming, onRegenerate, onReview, onFeedback }: Props) {
  const isUser = message.role === 'user';
  const html = useSanitizedMarkdown(message.content);
  const artifact = !isUser && !streaming ? message.content.match(/```html\s*\n([\s\S]*?)```/i)?.[1] : undefined;
  const [preview, setPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);
  const [reported, setReported] = useState(false);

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
          : { background: 'transparent', color: 'var(--accent)' }}
      >
        {isUser ? <User size={14} /> : <NexusLogo size={32} />}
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

        {artifact && !message.error && <div className="w-full min-w-0 rounded-xl border p-2" style={{borderColor:'var(--border)'}}>
          <button className="btn-ghost text-xs" onClick={()=>setPreview(v=>!v)}>{preview ? 'Close preview' : 'Open Nexus Artifact'}</button>
          {preview && <iframe title="Isolated Nexus artifact" sandbox="allow-scripts" referrerPolicy="no-referrer" className="mt-2 h-96 w-full rounded bg-white" srcDoc={'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; connect-src \'none\'; form-action \'none\'; base-uri \'none\'; frame-src \'none\'">' + artifact} />}
        </div>}
        {!isUser && !streaming && message.error && onRegenerate && (
          <button className="btn-ghost px-2 py-1 text-xs" onClick={onRegenerate}><RefreshCw size={13} /> Try again</button>
        )}
        {!isUser && !streaming && !message.error && (
          <div className="flex flex-wrap gap-1 opacity-100 transition-opacity duration-200 sm:opacity-0 sm:group-hover:opacity-100">
            <button className="btn-ghost px-2 py-1 text-xs" onClick={copy} title="Copy response">
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => { setFeedback('up'); onFeedback?.('up'); }} title="Helpful" style={{ color: feedback === 'up' ? 'var(--accent)' : undefined }}>
              <ThumbsUp size={13} />
            </button>
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => { setFeedback('down'); onFeedback?.('down'); }} title="Not helpful" style={{ color: feedback === 'down' ? 'var(--danger)' : undefined }}>
              <ThumbsDown size={13} />
            </button>
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => { setReported(true); onFeedback?.('report'); }} title="Report answer" disabled={reported}>
              <Flag size={13} /> {reported ? 'Reported' : 'Report'}
            </button>
            {onReview && (feedback === 'down' || reported) && <button className="btn-ghost px-2 py-1 text-xs" onClick={onReview}>Review answer</button>}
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
