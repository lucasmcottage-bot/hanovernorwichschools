import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Plus, ArrowUp, Paperclip, X, Loader2, Eraser, FileText, Info, ChevronDown, Mic, Globe, Calculator, ChartNoAxesCombined, BookOpen, ListChecks, Layers, Pencil,
} from 'lucide-react';
import type { Attachment, Complexity, Conversation, Message } from '../types';
import { streamChat, ApiError, buildMemorySummary } from '../lib/gemini';
import {tryEvaluate} from '../lib/math';
import { extractTextFromFile } from '../lib/files';
import { MessageBubble } from './MessageBubble';
import {suggestTool,type ToolSuggestion} from '../lib/toolSuggestions';
import {ArrowUpRight as ToolArrow} from 'lucide-react';
import NexusLogo from './NexusLogo';
import { submitNexusFeedback } from '../lib/feedback';

interface Props {
  conversation: Conversation;
  profileAvatar?:string|null;
  complexity: Complexity;
  aiStatus: 'checking' | 'ok' | 'no-key' | 'error';
  allConversations: Conversation[];
  onUpdateMessages: (convId: string, updater: (msgs: Message[]) => Message[]) => void;
  onNewChat: () => void;
  onClear: (id: string) => void;
  temporary?:boolean;
  onNavigate?:(v:'calculator'|'graphing'|'settings'|'chat')=>void;
  onLaunchTool?:(suggestion:ToolSuggestion)=>void;
  onBranch?:(messages:Message[])=>void;
  onGenerateTitle?:(id:string,messages:Message[],previousTitle:string)=>Promise<void>;
}

const WELCOME = `Welcome to **Nexus** — your AI assistant with a built-in scientific calculator.

Ask me anything, or open the **Calculator** tab for offline math: trigonometry, powers, roots, logarithms, memory keys and even graphing. Everything local works without internet.`;

export default function ChatView({ conversation, profileAvatar, complexity, aiStatus, allConversations, onUpdateMessages, onNewChat, onClear, temporary=false,onNavigate,onLaunchTool,onBranch,onGenerateTitle }: Props) {
  const [input, setInput] = useState(()=>{try{return temporary?'':localStorage.getItem('nexus:draft:'+conversation.id)||'';}catch{return '';}});
  const [notice,setNotice]=useState('');
  const [dragging,setDragging]=useState(false);
  useEffect(()=>{if(!temporary)try{localStorage.setItem('nexus:draft:'+conversation.id,input);}catch{}},[input,conversation.id,temporary]);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),2400);return()=>clearTimeout(timer);},[notice]);
  useEffect(()=>()=>abortRef.current?.abort(),[]);
  const shareChat=async()=>{const text=messages.map(m=>m.role+': '+m.content).join('\n\n');try{if(navigator.share)await navigator.share({title:conversation.title,text});else{await navigator.clipboard.writeText(text);setNotice('Chat copied');}}catch(e){if(!(e instanceof Error&&e.name==='AbortError'))setNotice('Sharing unavailable');}};
  const exportChat=()=>{const blob=new Blob([messages.map(m=>'## '+m.role+'\n\n'+m.content).join('\n\n')],{type:'text/markdown'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='nexus-chat.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice('Chat exported');};
  const voice=()=>{const C=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;if(!C){setNotice('Voice input not supported in this browser');return;}try{const recognition=new C();recognition.lang='en-US';recognition.onresult=(e:any)=>setInput(v=>v+(v?' ':'')+e.results[0][0].transcript);recognition.onerror=()=>setNotice('Voice input unavailable');recognition.start();setNotice('Listening…');}catch{setNotice('Voice input unavailable');}};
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

  const [toolsOpen,setToolsOpen]=useState(false);
  const toolsRef=useRef<HTMLDivElement>(null);
  const toolsButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!toolsOpen)return;
    const outside=(e:PointerEvent)=>{if(!toolsRef.current?.contains(e.target as Node))setToolsOpen(false);};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setToolsOpen(false);toolsButton.current?.focus();}};
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};
  },[toolsOpen]);
  useEffect(()=>{setToolsOpen(false);},[conversation.id,streaming]);
  const choosePrompt=(prefix:string)=>{setToolsOpen(false);setInput(v=>prefix+v);taRef.current?.focus();};
  const messages = conversation.messages;
  const lastMessageContent = messages[messages.length - 1]?.content;
  const attemptedTitle=useRef(new Set<string>());
  useEffect(()=>{
    if(temporary||streaming||conversation.titlePending||conversation.aiTitle||aiStatus!=='ok'||attemptedTitle.current.has(conversation.id)||!onGenerateTitle)return;
    if(!messages.some(m=>m.role==='assistant'&&m.content.trim()&&!m.error)||!messages.some(m=>m.role==='user'&&m.content.trim()))return;
    attemptedTitle.current.add(conversation.id);
    void onGenerateTitle(conversation.id,messages,conversation.title);
  },[temporary,streaming,conversation.id,conversation.aiTitle,conversation.title,messages,aiStatus,onGenerateTitle]);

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

  const send = async (overrideText?: string, overrideAttachments?: Attachment[], regenerateFrom?: number, editFrom?:number) => {
    const text = (overrideText ?? input).trim();
    const atts = overrideAttachments ?? attachments;
    if ((!text && atts.length === 0) || streaming) return;
    setFileError('');
    let base: Message[];
    let userMsg: Message | null = null;

    if(text==='/graph'||text==='/calculator'){onNavigate?.(text==='/graph'?'graphing':'calculator');setInput('');return;}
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
      base = [...(editFrom===undefined?messages:messages.slice(0,editFrom)), userMsg];
      if(editFrom===undefined)appendMessages([userMsg]);else onUpdateMessages(conversation.id,()=>base);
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
    let shown = '';
    const request = abortRef.current;
    // Coalesce incoming tokens to one update per frame-sized interval.
    let paintTimer:ReturnType<typeof setTimeout>|undefined;
    const nextPaint=()=>{paintTimer=undefined;if(request.signal.aborted||shown===acc)return;shown=acc;patchMessage(assistantId,{content:shown});};
    const schedulePaint=()=>{if(paintTimer===undefined&&shown!==acc)paintTimer=setTimeout(nextPaint,32);};
    const cancelPaint=()=>{if(paintTimer!==undefined)clearTimeout(paintTimer);paintTimer=undefined;};
    const drainPaint=()=>{cancelPaint();nextPaint();};
    request.signal.addEventListener('abort', cancelPaint, {once:true});
    try {
      const arithmetic=text.replace(/^\/calculate\s+|^calculate\s+/i,'').replace(/\s*=\s*$/,'');
      if(regenerateFrom===undefined&&!atts.length&&/^[\d\s()+*/.^%!-]+$/.test(arithmetic)&&/\d/.test(arithmetic)){
        const result=tryEvaluate(arithmetic,'deg');if(!result.error){patchMessage(assistantId,{content:'**'+result.text+'**\n\nCalculated locally by Nexus.'});return;}
      }
      const memory = temporary?'':await buildMemorySummary(allConversations, conversation.id);
      let instructions='';try{instructions=localStorage.getItem('nexus:instructions')||'';}catch{}
      const context=[memory,instructions?'User response preferences: '+instructions:''].filter(Boolean).join('\n\n');
      setProgress('Nexus is thinking…');
      await streamChat(
        base,
        complexity,
        (delta) => {
          setProgress('Nexus is thinking…');
          acc += delta;
          schedulePaint();
        },
        request.signal,
        context || undefined,
        (status) => { if (!request.signal.aborted) setProgress(status === 'searching' ? 'Searching the web…' : 'Nexus is thinking…'); },
      );
      await drainPaint();
      if (request.signal.aborted) throw new DOMException('Stopped','AbortError');
      if (!acc) {
        patchMessage(assistantId, { error: 'The AI returned an empty response. Try again.' });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        patchMessage(assistantId, { error: err.message });
      } else if ((err as Error).name === 'AbortError') {
        if (shown) patchMessage(assistantId, { content: shown });
        else patchMessage(assistantId, { error: 'Response stopped.' });
      } else {
        patchMessage(assistantId, {
          error: 'Could not reach the AI service. Check your internet connection and try again.',
        });
      }
    } finally {
      cancelPaint();
      request.signal.removeEventListener('abort', cancelPaint);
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

  const stop = () => abortRef.current?.abort();

  const clearMessages = () => {
    if (streaming) stop();
    onClear(conversation.id);
  };

  return (
    <div className="relative flex h-full flex-col" onDragOver={e=>{if(e.dataTransfer.types.includes("Files")){e.preventDefault();setDragging(true);}}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setDragging(false);}} onDrop={e=>{e.preventDefault();setDragging(false);if(!streaming&&!fileBusy)void handleFiles(e.dataTransfer.files);}}>
      {dragging&&<div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed bg-[var(--surface)]/90 text-lg">Drop files to attach</div>}
      {notice&&<div role="status" className="absolute right-4 top-12 z-30 rounded-xl border bg-[var(--surface)] px-4 py-2 text-xs shadow-xl">{notice}</div>}
      {/* Chat toolbar */}
      <div className="nexus-chat-toolbar flex items-center gap-2 border-b px-4 py-2.5 md:px-6" style={{ borderColor: 'var(--border)' }}>
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{conversation.title}</h2>
        <button className="btn-ghost text-xs" onClick={exportChat}>Export</button><button className="btn-ghost text-xs" onClick={shareChat}>Share</button><button className="btn-ghost text-xs" onClick={onNewChat}><Plus size={14} /> New chat</button>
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
      <div ref={scrollRef} onScroll={onScroll} className="nexus-chat-messages relative min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-6">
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
            <div className="grid w-full grid-cols-2 gap-2">{['Explain a difficult concept','Make a practice quiz','Create study flashcards','Help me brainstorm'].map(p=><button key={p} className="rounded-xl border bg-[var(--surface)] p-3 text-left text-xs hover:bg-[var(--bg-tertiary)]" onClick={()=>{setInput(p);taRef.current?.focus();}}>{p}</button>)}</div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-5 pb-4">
            {messages.map((m, i) => {const previous=messages[i-1];const suggestion=m.role==='assistant'&&!m.error&&previous?.role==='user'&&!(streaming&&i===messages.length-1)?suggestTool(previous.content):null;return <div key={m.id}>
              <MessageBubble
                key={m.id}
                message={m}
                profileAvatar={profileAvatar}
                streaming={streaming && i === messages.length - 1 && m.role === 'assistant'}
                onEdit={m.role==='user'&&!streaming?()=>{const next=prompt('Edit message',m.content);if(next!==null&&next.trim()&&next!==m.content&&confirm('Replace this message and subsequent answers?'))void send(next,m.attachments??[],undefined,i);}:undefined}
                onBranch={!temporary&&!streaming?()=>onBranch?.(messages.slice(0,i+1)):undefined}
                onLength={m.role==='assistant'&&!streaming?(length)=>void send('Rewrite the previous answer '+length+' without changing the facts.',[]):undefined}
                onGraph={onNavigate?()=>onNavigate('graphing'):undefined}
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
              {suggestion&&onLaunchTool&&<div className="mt-2 pl-10"><button className="inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm font-medium transition-colors hover:bg-[var(--bg-tertiary)]" style={{borderColor:'var(--border)',color:'var(--text)',background:'var(--surface)'}} onClick={()=>onLaunchTool(suggestion)}>{suggestion.label}<ToolArrow size={15}/></button></div>}
            </div>})}
            {!streaming&&messages.at(-1)?.role==='assistant'&&!messages.at(-1)?.error&&<div className="flex flex-wrap gap-2 pl-10">{['Explain further','Give an example','Summarize this'].map(p=><button key={p} className="rounded-full border px-3 py-1.5 text-xs" onClick={()=>setInput(p)}>{p}</button>)}</div>}
            {streaming && (
              <div className="flex items-center gap-2 px-12 text-xs" style={{ color: 'var(--text-secondary)' }}>
                <span className="nexus-thinking-mark"><NexusLogo size={24}/></span><span role="status">{progress}</span><span className="nexus-thinking-dots" aria-hidden="true"><i/><i/><i/></span>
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
      <div className="nexus-composer border-t px-4 pb-4 pt-3 md:px-6" style={{ borderColor: 'var(--border)' }}>
        <div className="mx-auto max-w-3xl">
          {fileError && (
            <p className="mb-2 text-xs font-medium" style={{ color: 'var(--danger)' }}>{fileError}</p>
          )}
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {attachments.map((a, i) => (
                <span
                  key={i}
                  className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs"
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
            className="nexus-composer-pill flex items-end gap-2 border px-3 py-2 transition-colors focus-within:border-[var(--accent)]"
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
            <div className="relative shrink-0 self-end" ref={toolsRef}>
              <button ref={toolsButton} type="button" className="btn-ghost flex h-9 w-9 items-center justify-center !rounded-full !p-0" onClick={()=>setToolsOpen(v=>!v)} disabled={fileBusy||streaming} aria-label="Add chat tools" aria-expanded={toolsOpen} aria-controls="nexus-composer-tools" title="Add chat tools">
                {fileBusy?<Loader2 size={18} className="spinner"/>:<Plus size={22} strokeWidth={1.8}/>}
              </button>
              {toolsOpen&&<div id="nexus-composer-tools" className="absolute bottom-full left-0 z-50 mb-2 w-60 max-w-[calc(100vw-48px)] max-h-[min(360px,45vh)] overflow-y-auto rounded-2xl border p-1.5 shadow-xl" style={{background:'var(--surface)',borderColor:'var(--border)',color:'var(--text)'}}>
                <div className="px-3 py-1.5 text-xs font-semibold" style={{color:'var(--text-secondary)'}}>Add to chat</div>
                <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--bg-tertiary)]" onClick={()=>{setToolsOpen(false);fileRef.current?.click();}}><Paperclip size={17}/> Add photos & files</button>
                <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--bg-tertiary)]" onClick={()=>{setToolsOpen(false);voice();}}><Mic size={17}/> Voice input</button>
                <div className="my-1 border-t" style={{borderColor:'var(--border)'}}/>
                {([{icon:Globe,label:'Research',prefix:'Research this topic: '},{icon:BookOpen,label:'Summarize',prefix:'Summarize: '},{icon:Pencil,label:'Writing help',prefix:'Help me write: '},{icon:ListChecks,label:'Practice quiz',prefix:'/quiz '},{icon:Layers,label:'Flashcards',prefix:'/flashcards '},{icon:Calculator,label:'Calculate',prefix:'/calculate '}] as const).map(({icon:Icon,label,prefix})=><button key={label} type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--bg-tertiary)]" onClick={()=>choosePrompt(prefix)}><Icon size={17}/>{label}</button>)}
                <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--bg-tertiary)]" onClick={()=>{setToolsOpen(false);onNavigate?.('graphing');}}><ChartNoAxesCombined size={17}/> Graphing calculator</button>
              </div>}
            </div>
            <textarea
              ref={taRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
              }}
              rows={1}
              placeholder="ask Nexus"
              aria-label="ask Nexus" className="min-w-0 max-h-44 flex-1 resize-none bg-transparent py-2 text-sm outline-none"
              style={{ color: 'var(--text)' }}
            />
            {streaming ? (
              <button className="btn-primary nexus-chat-send !rounded-full !p-0 h-9 w-9 shrink-0" onClick={stop} title="Stop response" aria-label="Stop response">
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="3" y="3" width="12" height="12" rx="2.5" fill="currentColor"/></svg>
              </button>
            ) : (
              <button
                className="btn-primary nexus-chat-send !rounded-full !p-0 h-9 w-9 shrink-0"
                onClick={() => send()}
                disabled={!input.trim() && attachments.length === 0}
                style={{ opacity: !input.trim() && attachments.length === 0 ? 0.5 : 1 }}
                title="Send" aria-label="Send message"
              >
                <ArrowUp size={20} strokeWidth={2.5} />
              </button>
            )}
          </div>
          {input.startsWith('/')&&<div className="flex flex-wrap gap-2 py-2">{['/calculate ','/graph','/calculator','/summarize ','/quiz ','/flashcards '].filter(p=>p.startsWith(input)).map(p=><button key={p} className="btn-ghost text-xs" onClick={()=>setInput(p)}>{p}</button>)}</div>}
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
