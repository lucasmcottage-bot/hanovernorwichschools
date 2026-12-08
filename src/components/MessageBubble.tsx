import { useState } from 'react';
import { Check, Copy, RefreshCw, User, AlertTriangle, ThumbsUp, ThumbsDown, Flag } from 'lucide-react';
import type { Message } from '../types';
import { useSanitizedMarkdown } from '../lib/markdown';
import {compileGraph} from '../lib/graphEngine';
import NexusLogo from './NexusLogo';
import InteractiveLearning,{parseLearning,stripLearning} from './InteractiveLearning';

interface Props {
  message: Message;
  profileAvatar?:string|null;
  streaming?: boolean;
  onRegenerate?: () => void;
  onEdit?:()=>void;
  onBranch?:()=>void;
  onLength?:(length:string)=>void;
  onGraph?:()=>void;
  onReview?: () => void;
  onFeedback?: (rating: 'up' | 'down' | 'report') => void;
}

export function MessageBubble({ message, profileAvatar, streaming, onRegenerate, onReview, onFeedback,onEdit,onBranch,onLength,onGraph }: Props) {
  const isUser = message.role === 'user';
  const learning = !isUser&&!streaming ? parseLearning(message.content) : null;
  const displayText = !isUser&&(learning||streaming) ? stripLearning(message.content) : message.content;
  const html = useSanitizedMarkdown(displayText);
  const artifact = !isUser && !streaming ? message.content.match(/```html\s*\n([\s\S]*?)```/i)?.[1] : undefined;
  const graphExpr=!isUser&&!streaming?message.content.match(/^GRAPH:\s*(.{1,200})$/m)?.[1]:undefined;
  const [reveal,setReveal]=useState<number[]>([]);
  const cards=!isUser&&!streaming?message.content.match(/^CARD:\s*([^|\n]+)\|([^\n]+)$/gm)?.slice(0,30).map(s=>s.slice(5).split('|').map(t=>t.trim())):undefined;
  const quiz=!isUser&&!streaming?message.content.match(/^QUIZ:\s*([^\n]+)$/gm)?.slice(0,20).map(s=>s.slice(5).split('|').map(t=>t.trim())).filter(a=>a.length===5&&/^[1-3]$/.test(a[4])):undefined;
  const [answers,setAnswers]=useState<Record<number,number>>({});
  const [speaking,setSpeaking]=useState(false);
  const read=()=>{if(!('speechSynthesis'in window))return;if(speaking){speechSynthesis.cancel();setSpeaking(false);return;}speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(message.content.replace(/[#*`]/g,''));u.onend=u.onerror=()=>setSpeaking(false);setSpeaking(true);speechSynthesis.speak(u);};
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
        {isUser ? (profileAvatar?<img src={profileAvatar} alt="Your profile picture" className="h-full w-full rounded-full object-cover"/>:<User size={14}/>) : <NexusLogo size={32} />}
      </div>

      <div className={`flex min-w-0 max-w-[85%] flex-col gap-1 ${isUser ? 'items-end' : 'items-start'}`}>
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2">
            {message.attachments.map((a, i) => (
              <AttachmentChip key={i} name={a.name} kind={a.kind} url={a.url} />
            ))}
          </div>
        )}

        <div
          className={isUser ? "nexus-user-bubble rounded-2xl px-4 py-3 text-sm" : "min-w-0 max-w-full py-2 text-sm"}
          style={isUser
            ? { background: 'var(--chat-user-bg, var(--bubble-user))', color: 'var(--chat-user-text, var(--text))' }
            : { color: 'var(--text)' }}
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

        {learning&&<InteractiveLearning key={message.id+message.content.length} data={learning}/>}
        {graphExpr&&<InlineGraph expression={graphExpr} onOpen={onGraph}/>}
        {cards?.map(([front,back],i)=><button key={i} className="w-full rounded-xl border bg-[var(--surface)] p-4 text-left text-sm" onClick={()=>setReveal(v=>v.includes(i)?v.filter(x=>x!==i):[...v,i])}><span className="block text-xs opacity-60">Flashcard {i+1} · click to flip</span>{reveal.includes(i)?back:front}</button>)}
        {quiz?.map(([q,a,b,c,correct],i)=><div key={i} className="w-full rounded-xl border bg-[var(--surface)] p-3 text-sm"><strong>{q}</strong>{[a,b,c].map((v,j)=><button key={j} className="btn-ghost block w-full text-left" onClick={()=>setAnswers(old=>({...old,[i]:j+1}))}>{v}{answers[i]===j+1?' · '+(j+1===Number(correct)?'Correct':'Try again'):''}</button>)}</div>)}
        {isUser&&!streaming&&<div className="flex gap-1">{onEdit&&<button className="btn-ghost text-xs" onClick={onEdit}>Edit</button>}{onBranch&&<button className="btn-ghost text-xs" onClick={onBranch}>Branch</button>}</div>}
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
            <button className="btn-ghost px-2 py-1 text-xs" onClick={read}>{speaking?'Stop reading':'Read aloud'}</button>
            {onLength&&<><button className="btn-ghost px-2 py-1 text-xs" onClick={()=>onLength('more concisely')}>Shorter</button><button className="btn-ghost px-2 py-1 text-xs" onClick={()=>onLength('in greater detail')}>Longer</button></>}
            {onBranch&&<button className="btn-ghost px-2 py-1 text-xs" onClick={onBranch}>Branch</button>}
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

function InlineGraph({expression,onOpen}:{expression:string;onOpen?:()=>void}){
 const [scale,setScale]=useState(10);const plot=compileGraph(expression,{},'rad',[]);if(plot?.kind!=='explicit')return null;let path='',started=false,last=0;for(let i=0;i<=400;i++){const x=(i/400-.5)*2*scale,y=plot.at(x);if(!Number.isFinite(y)||Math.abs(y)>scale*4){started=false;continue;}const py=110-y*110/scale;path+=(started&&Math.abs(py-last)<150?'L':'M')+i+' '+py+' ';started=true;last=py;}
 return <div className="w-full rounded-xl border bg-[var(--surface)] p-3"><div className="mb-2 text-xs">{expression}</div><svg viewBox="0 0 400 220" className="w-full max-w-lg" style={{overflow:'hidden'}}><path d="M0 110H400M200 0V220" stroke="var(--text-secondary)" fill="none"/><path d={path} stroke="var(--accent)" strokeWidth="2" fill="none"/></svg><div className="flex gap-2"><button className="btn-ghost" onClick={()=>setScale(s=>Math.max(.1,s/1.5))}>+</button><button className="btn-ghost" onClick={()=>setScale(s=>Math.min(10000,s*1.5))}>−</button>{onOpen&&<button className="btn-ghost text-xs" onClick={onOpen}>Open graphing calculator</button>}</div></div>;
}
