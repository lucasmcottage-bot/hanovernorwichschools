import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Plus, Send, Paperclip, X, Loader2, Eraser, FileText, Info, ChevronDown,
} from 'lucide-react';
import type { Attachment, Complexity, Conversation, Message } from '../types';
import { streamChat, ApiError, buildMemorySummary } from '../lib/gemini';
import { extractTextFromFile } from '../lib/files';
import { MessageBubble } from './MessageBubble';
import NexusLogo from './NexusLogo';
import { submitNexusFeedback } from '../lib/feedback';

interface Props {
  conversation: Conversation;
  complexity: Complexity;
  aiStatus: 'checking' | 'ok' | 'no-key' | 'error';
  allConversations: Conversation[];
  onUpdateMessages: (convId: string, updater: (msgs: Message[]) => Message[]) => void;
  onNewChat: () => void;
  onClear: (id: string) => void;
}

const WELCOME = `Welcome to **Nexus** — your AI assistant with a built-in scientific calculator.

Ask me anything, or open the **Calculator** tab for offline math: trigonometry, powers, roots, logarithms, memory keys and even graphing. Everything local works without internet.`;

export default function ChatView({ conversation, complexity, aiStatus, allConversations, onUpdateMessages, onNewChat, onClear }: Props) {
  const [tool, setTool] = useState<'weather' | 'compare' | 'usage' | null>(null);
  const [toolQuery, setToolQuery] = useState('');
  const [toolBusy, setToolBusy] = useState(false);
  const [toolResults, setToolResults] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [progress, setProgress] = useState('Preparing request…');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [fileBusy, setFileBusy] = useState(false);
  const [fileError, setFileError] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const messages = conversation.messages;
  const lastMessageContent = messages[messages.length - 1]?.content;

  // Keep the newest text in view on every chunk while following
  useEffect(() => {
    if (followRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, streaming, lastMessageContent]);

  // Detect user scroll intent (wheel/touch) synchronously so the
  // auto-scroll effect can't cancel or override it
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const pause = () => {
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      if (!nearBottom) {
        followRef.current = false;
        setShowJump(true);
      }
    };
    el.addEventListener('wheel', pause, { passive: true });
    el.addEventListener('touchmove', pause, { passive: true });
    return () => {
      el.removeEventListener('wheel', pause);
      el.removeEventListener('touchmove', pause);
    };
  }, []);

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (nearBottom) {
      followRef.current = true;
      setShowJump(false);
    }
  }, []);

  const jumpToBottom = useCallback(() => {
    followRef.current = true;
    setShowJump(false);
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 180)}px`;
  }, [input]);

  const patchMessage = (msgId: string, patch: Partial<Message>) => {
    onUpdateMessages(conversation.id, (msgs) =>
      msgs.map((m) => (m.id === msgId ? { ...m, ...patch } : m)),
    );
  };

  const appendMessages = (msgs: Message[]) => {
    onUpdateMessages(conversation.id, (prev) => [...prev, ...msgs]);
  };

  const truncateFrom = (index: number) => {
    onUpdateMessages(conversation.id, (prev) => prev.slice(0, index));
  };

  const send = async (overrideText?: string, overrideAttachments?: Attachment[], regenerateFrom?: number) => {
    const text = (overrideText ?? input).trim();
    const atts = overrideAttachments ?? attachments;
    if ((!text && atts.length === 0) || streaming) return;
    setFileError('');
    let base: Message[];
    let userMsg: Message | null = null;

    if (regenerateFrom !== undefined) {
      base = messages.slice(0, regenerateFrom);
      truncateFrom(regenerateFrom);
    } else {
      userMsg = {
        id: crypto.randomUUID(),
        role: 'user',
        content: text,
        createdAt: Date.now(),
        attachments: atts.length ? atts : undefined,
      };
      base = [...messages, userMsg];
      appendMessages([userMsg]);
      setInput('');
      setAttachments([]);
    }

    const assistantId = crypto.randomUUID();
    const assistantMsg: Message = {
      id: assistantId,
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
    };

    appendMessages([assistantMsg]);
    setProgress(atts.length ? 'Preparing attachments…' : 'Preparing request…');
    setStreaming(true);
    abortRef.current = new AbortController();

    let acc = '';
    try {
      const memory = await buildMemorySummary(allConversations, conversation.id);
      setProgress('Waiting for Nexus…');
      await streamChat(
        base,
        complexity,
        (delta) => {
          setProgress('Writing answer…');
          acc += delta;
          patchMessage(assistantId, { content: acc });
        },
        abortRef.current.signal,
        memory || undefined,
      );
      if (!acc) {
        patchMessage(assistantId, { error: 'The AI returned an empty response. Try again.' });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        patchMessage(assistantId, { error: err.message });
      } else if ((err as Error).name === 'AbortError') {
        if (acc) patchMessage(assistantId, { content: acc });
        else patchMessage(assistantId, { error: 'Response stopped.' });
      } else {
        patchMessage(assistantId, {
          error: 'Could not reach the AI service. Check your internet connection and try again.',
        });
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const regenerate = (index: number) => {
    // Find the user message before this assistant reply
    let userIdx = index - 1;
    while (userIdx >= 0 && messages[userIdx].role !== 'user') userIdx--;
    if (userIdx < 0) return;
    send(messages[userIdx].content, messages[userIdx].attachments, index);
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setFileBusy(true);
    setFileError('');
    const next: Attachment[] = [];
    for (const file of Array.from(files).slice(0, 4)) {
      try {
        const kind = classify(file);
        if (kind === 'docx' || kind === 'pdf' || kind === 'text' || kind === 'csv') {
          const text = await extractTextFromFile(file);
          next.push({
            name: file.name, type: file.type, size: file.size, kind,
            data: text.slice(0, 60000),
            url: kind === 'pdf' ? URL.createObjectURL(file) : undefined,
          });
        } else if (kind === 'image' || kind === 'video') {
          const data = await toBase64(file);
          if (data.length > 9_000_000) {
            setFileError(`"${file.name}" is too large for the free AI tier (max ~7 MB). Try a smaller file.`);
            continue;
          }
          next.push({
            name: file.name, type: file.type, size: file.size, kind, data,
            url: URL.createObjectURL(file),
          });
        } else {
          setFileError(`"${file.name}" is not a supported file type.`);
        }
      } catch (e) {
        setFileError(e instanceof Error ? e.message : `Could not read "${file.name}".`);
      }
    }
    setAttachments((a) => [...a, ...next].slice(0, 4));
    setFileBusy(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const runTool = async () => {
    if (!toolQuery.trim() || toolBusy) return;
    setToolBusy(true); setToolResults([]);
    try {
      if (tool === 'weather') {
        const geo = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(toolQuery));
        if (!geo.ok) throw new Error('Location lookup failed.');
        const place = (await geo.json()).results?.[0];
        if (!place) throw new Error('Location not found.');
        const res = await fetch('https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({latitude: String(place.latitude), longitude: String(place.longitude), current: 'temperature_2m,apparent_temperature,weather_code', daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max', temperature_unit: 'fahrenheit', timezone: 'auto', forecast_days: '7'}));
        if (!res.ok) throw new Error('Weather service unavailable.');
        const w = await res.json();
        setToolResults([place.name + ', ' + place.country + '\nCurrent: ' + w.current.temperature_2m + '°F · Feels like ' + w.current.apparent_temperature + '°F\n' + w.daily.time.map((d: string, i: number) => d + ': ' + w.daily.temperature_2m_min[i] + '–' + w.daily.temperature_2m_max[i] + '°F · precipitation ' + w.daily.precipitation_probability_max[i] + '%').join('\n') + '\nSource: Open-Meteo']);
      } else if (tool === 'compare') {
        const q = toolQuery.trim();
        const answers = await Promise.allSettled([
          (async () => { let answer = ''; await streamChat([{id: crypto.randomUUID(), role: 'user', content: q, createdAt: Date.now()}], complexity, d => { answer += d; }); return answer; })(),
          (async () => { const u = new URL('https://en.wikipedia.org/w/api.php'); u.search = new URLSearchParams({action:'query',generator:'search',gsrsearch:q,gsrlimit:'3',prop:'extracts|info',exintro:'1',explaintext:'1',exchars:'1200',inprop:'url',format:'json',formatversion:'2',origin:'*'}).toString(); const r = await fetch(u); if (!r.ok) throw new Error('Wikipedia unavailable'); const pages = (await r.json()).query?.pages ?? []; return pages.map((p: {title:string;extract:string;fullurl:string}) => p.title + '\n' + p.extract + '\n' + p.fullurl).join('\n\n') || 'No matching articles.'; })()
        ]);
        setToolResults(answers.map(a => a.status === 'fulfilled' ? a.value : 'Request failed. Try again.'));
      }
    } catch (e) { setToolResults([e instanceof Error ? e.message : 'Request failed.']); }
    finally { setToolBusy(false); }
  };
  const stop = () => abortRef.current?.abort();

  const clearMessages = () => {
    if (streaming) stop();
    onClear(conversation.id);
  };

  return (
    <div className="flex h-full flex-col">
      {/* Chat toolbar */}
      <div className="flex items-center gap-2 border-b px-4 py-2.5 md:px-6" style={{ borderColor: 'var(--border)' }}>
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{conversation.title}</h2>
        <button className="btn-ghost text-xs" onClick={onNewChat}><Plus size={14} /> New chat</button>
        {messages.length > 0 && (
          <button
            className="btn-ghost text-xs"
            onClick={clearMessages}
            title="Clear this conversation"
            style={{ color: 'var(--danger)' }}
          >
            <Eraser size={14} /> Clear
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 px-4 py-2 border-b" style={{borderColor:'var(--border)'}}>
        {(['weather','compare','usage'] as const).map(t => <button key={t} className="btn-ghost text-xs" disabled={toolBusy} onClick={() => {setTool(tool === t ? null : t);setToolResults([]);setToolQuery('');}}>{t === 'weather' ? 'Live weather' : t === 'compare' ? 'AI comparison' : 'Usage dashboard'}</button>)}
      </div>
      {tool && <section className="max-h-[45vh] overflow-auto border-b p-4 text-sm" style={{borderColor:'var(--border)'}}>
        {tool === 'usage' ? (() => {const all = allConversations.flatMap(c => c.messages); const today = all.filter(m => new Date(m.createdAt).toDateString() === new Date().toDateString()); return <div className="grid grid-cols-2 gap-3"><div>Saved messages: {all.length}</div><div>Today: {today.length}</div><div>Saved uploads: {all.reduce((n,m)=>n+(m.attachments?.length ?? 0),0)}</div><div>Estimated text tokens: {Math.ceil(all.reduce((n,m)=>n+m.content.length,0)/4)}</div><p className="col-span-2 text-xs">Based on saved chats only; not actual API billing or quota.</p></div>;})() : <>
        <form className="flex gap-2" onSubmit={e=>{e.preventDefault();void runTool();}}><input className="min-w-0 flex-1 rounded border bg-transparent p-2" value={toolQuery} onChange={e=>setToolQuery(e.target.value)} placeholder={tool === 'weather' ? 'Enter city' : 'Ask both sources'} /><button className="btn-primary" disabled={toolBusy}>{toolBusy ? 'Loading…' : 'Go'}</button></form>
        <div className="mt-3 grid gap-3 md:grid-cols-2">{toolResults.map((r,i)=><div key={i} className="whitespace-pre-wrap break-words rounded border p-3"><strong>{tool === 'compare' ? (i === 0 ? 'Gemini' : 'Wikipedia search extracts') : 'Forecast'}</strong><p>{r}</p></div>)}</div>
        </>}
      </section>}
      {/* AI status banner */}
      {aiStatus !== 'ok' && (
        <div
          className="flex items-start gap-2 border-b px-4 py-2.5 text-xs md:px-6"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}
        >
          <Info size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
          {aiStatus === 'checking' && <span>Checking the AI connection…</span>}
          {aiStatus === 'no-key' && (
            <span>
              AI chat is not connected yet — add your free Gemini API key as the <strong>GEMINI_API_KEY</strong> secret
              in project settings, then reload. The calculator works offline in the meantime.
            </span>
          )}
          {aiStatus === 'error' && <span>The AI service could not be reached right now. Try again shortly.</span>}
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} onScroll={onScroll} className="relative min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-6">
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center gap-4 text-center">
            <div className="flex justify-center">
              <NexusLogo size={56} />
            </div>
            <div className="whitespace-pre-line text-sm" style={{ color: 'var(--text-secondary)' }}>
              {WELCOME.split('**').map((part, i) =>
                i % 2 === 1 ? <strong key={i} style={{ color: 'var(--text)' }}>{part}</strong> : part,
              )}
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-5 pb-4">
            {messages.map((m, i) => (
              <MessageBubble
                key={m.id}
                message={m}
                streaming={streaming && i === messages.length - 1 && m.role === 'assistant'}
                onRegenerate={m.role === 'assistant' && i > 0 ? () => regenerate(i) : undefined}
                onReview={m.role === 'assistant' && !m.error && !streaming ? () => send('Please review this earlier answer for factual errors and omissions. Explain any corrections and provide an improved answer. If you cannot verify a claim, say so.\n\nOriginal answer:\n' + m.content.slice(0, 12000), []) : undefined}
                onFeedback={m.role === 'assistant' ? async (rating) => {
                  let question = '';
                  for (let j = i - 1; j >= 0; j--) {
                    if (messages[j].role === 'user') { question = messages[j].content; break; }
                  }
                  const saved = await submitNexusFeedback({
                    conversationId: conversation.id,
                    messageId: m.id,
                    rating,
                    question,
                    answer: m.content,
                  });
                  if (!saved) setFileError('Feedback could not be saved.');
                } : undefined}
              />
            ))}
            {streaming && (
              <div className="flex items-center gap-2 px-12 text-xs" style={{ color: 'var(--text-secondary)' }}>
                <span className="inline-block h-3 w-3 rounded-full animate-pulse" style={{ background: 'var(--text)' }} /> {progress}
              </div>
            )}
            <div />
          </div>
        )}
      </div>

      {/* Jump to latest button */}
      {showJump && (
        <div className="pointer-events-none relative">
          <button
            onClick={jumpToBottom}
            className="btn-primary pointer-events-auto absolute bottom-3 left-1/2 z-10 -translate-x-1/2 !rounded-full !px-4 !py-2 text-xs shadow-lg"
          >
            <ChevronDown size={14} /> Jump to latest
          </button>
        </div>
      )}

      {/* Composer */}
      <div className="border-t px-4 pb-4 pt-3 md:px-6" style={{ borderColor: 'var(--border)' }}>
        <div className="mx-auto max-w-3xl">
          {fileError && (
            <p className="mb-2 text-xs font-medium" style={{ color: 'var(--danger)' }}>{fileError}</p>
          )}
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {attachments.map((a, i) => (
                <span
                  key={i}
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs"
                  style={{ background: 'var(--bg-tertiary)' }}
                >
                  <FileText size={12} /> {a.name}
                  <button onClick={() => setAttachments((prev) => prev.filter((_, j) => j !== i))}>
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div
            className="flex items-end gap-2 rounded-2xl border px-3 py-2 transition-colors focus-within:border-[var(--accent)]"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <input
              ref={fileRef}
              type="file"
              multiple
              accept=".txt,.md,.csv,.json,.xml,.pdf,.docx,image/*,video/mp4,video/quicktime,video/webm"
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />
            <button
              className="btn-ghost p-2"
              onClick={() => fileRef.current?.click()}
              disabled={fileBusy || streaming}
              title="Attach files"
            >
              {fileBusy ? <Loader2 size={18} className="spinner" /> : <Paperclip size={18} />}
            </button>
            <textarea
              ref={taRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
              }}
              rows={1}
              placeholder="Ask anything… (Shift+Enter for a new line)"
              className="max-h-44 flex-1 resize-none bg-transparent py-2 text-sm outline-none"
              style={{ color: 'var(--text)' }}
            />
            {streaming ? (
              <button className="btn-primary !px-3" onClick={stop} title="Stop response">
                <X size={16} />
              </button>
            ) : (
              <button
                className="btn-primary !px-3"
                onClick={() => send()}
                disabled={!input.trim() && attachments.length === 0}
                style={{ opacity: !input.trim() && attachments.length === 0 ? 0.5 : 1 }}
                title="Send"
              >
                <Send size={16} />
              </button>
            )}
          </div>
          <p className="mt-2 text-center text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            Images, PDFs and documents can be attached.
          </p>
        </div>
      </div>
    </div>
  );
}

function classify(file: File): Attachment['kind'] {
  const n = file.name.toLowerCase();
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/') || n.endsWith('.mov')) return 'video';
  if (n.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (n.endsWith('.docx')) return 'docx';
  if (n.endsWith('.csv')) return 'csv';
  if (n.endsWith('.txt') || n.endsWith('.md') || n.endsWith('.json') || n.endsWith('.xml') || file.type.startsWith('text/')) return 'text';
  return 'other';
}

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}
