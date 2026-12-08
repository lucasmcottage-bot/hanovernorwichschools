import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Delete, History, Trash2, Sigma, X, Copy, Undo2, Redo2,
} from 'lucide-react';
import { formatResult, tryEvaluate } from '../lib/math';
import type { AngleMode } from '../types';

interface HistoryItem {
  id: string;
  expr: string;
  result: string;
}

const MEMORY_KEY = 'wc:calc-memory';
const HISTORY_KEY = 'wc:calc-history';

// Base calculator keys
type Key = { label: string; push: string; wide?: boolean; tone?: 'accent' | 'fn' | 'plain' | 'danger' };

const basicKeys: Key[] = [
  { label: 'AC', push: 'AC', tone: 'danger' },
  { label: '( )', push: '()', tone: 'fn' },
  { label: '%', push: '%', tone: 'fn' },
  { label: '÷', push: '/', tone: 'accent' },
  { label: '7', push: '7' }, { label: '8', push: '8' }, { label: '9', push: '9' },
  { label: '×', push: '*', tone: 'accent' },
  { label: '4', push: '4' }, { label: '5', push: '5' }, { label: '6', push: '6' },
  { label: '−', push: '-', tone: 'accent' },
  { label: '1', push: '1' }, { label: '2', push: '2' }, { label: '3', push: '3' },
  { label: '+', push: '+', tone: 'accent' },
  { label: '0', push: '0', wide: true }, { label: '.', push: '.' },
  { label: '=', push: '=', tone: 'accent' },
];

const sciKeys: Key[] = [
  { label: 'x²', push: '^2', tone: 'fn' },
  { label: 'xʸ', push: '^', tone: 'fn' },
  { label: '√', push: '√(', tone: 'fn' },
  { label: '∛', push: '∛(', tone: 'fn' },
  { label: 'sin', push: 'sin(', tone: 'fn' },
  { label: 'cos', push: 'cos(', tone: 'fn' },
  { label: 'tan', push: 'tan(', tone: 'fn' },
  { label: 'ln', push: 'ln(', tone: 'fn' },
  { label: 'log', push: 'log(', tone: 'fn' },
  { label: 'x!', push: '!', tone: 'fn' },
  { label: 'π', push: 'π', tone: 'fn' },
  { label: 'e', push: 'e', tone: 'fn' },
  { label: 'asin', push: 'asin(', tone: 'fn' },
  { label: 'acos', push: 'acos(', tone: 'fn' },
  { label: 'atan', push: 'atan(', tone: 'fn' },
  { label: '1/x', push: '1/', tone: 'fn' },
  { label: '|x|', push: 'abs(', tone: 'fn' },
  { label: 'EE', push: 'E', tone: 'fn' },
];

const extraKeys:Key[]=[['sinh','sinh('],['cosh','cosh('],['tanh','tanh('],['log₂','log2('],['ⁿ√x','nthroot('],['nCr','ncr('],['nPr','npr('],['GCD','gcd('],['LCM','lcm('],['mod','mod('],['floor','floor('],['ceil','ceil('],['round','round('],['exp','exp('],['φ','phi'],['τ','tau'],[',',','],['Ans','ANS']].map(([label,push])=>({label,push,tone:'fn'}));
const memKeys: Key[] = [
  { label: 'MC', push: 'MC', tone: 'fn' },
  { label: 'MR', push: 'MR', tone: 'fn' },
  { label: 'M+', push: 'M+', tone: 'fn' },
  { label: 'M−', push: 'M-', tone: 'fn' },
  { label: 'MS', push: 'MS', tone: 'fn' },
];

function toneClass(tone: Key['tone']): string {
  switch (tone) {
    case 'accent': return 'text-white';
    case 'fn': return 'text-[var(--accent)] font-medium';
    case 'danger': return 'text-[var(--danger)] font-medium';
    default: return 'font-medium';
  }
}

function keyStyle(tone: Key['tone']): React.CSSProperties {
  switch (tone) {
    case 'accent': return { background: 'var(--accent)', color: 'var(--accent-text)' };
    case 'fn': return { background: 'var(--bg-tertiary)' };
    case 'danger': return { background: 'var(--bg-tertiary)' };
    default: return { background: 'var(--surface)', border: '1px solid var(--border)' };
  }
}

export default function Calculator({ initialExpr, phoneLayout=false, launch }: { initialExpr?: string; phoneLayout?:boolean; launch?:import('../lib/toolSuggestions').ToolLaunch }) {
  const [input, setInput] = useState(()=>{try{return initialExpr??sessionStorage.getItem("nexus:calculator-input")??"";}catch{return initialExpr??"";}});
  useEffect(()=>{try{sessionStorage.setItem("nexus:calculator-input",input);}catch{}},[input]);
  const [angle, setAngle] = useState<AngleMode>('deg');
  const [memory, setMemory] = useState<number>(() => (()=>{try{return Number(localStorage.getItem(MEMORY_KEY)||0)||0;}catch{return 0;}})());
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try { const data=JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');return Array.isArray(data)?data.filter(h=>h&&typeof h.expr==='string'&&typeof h.result==='string'):[]; } catch { return []; }
  });
  const [error, setError] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [showSci, setShowSci] = useState(false);
  const [advanced,setAdvanced]=useState(false);
  const [answer,setAnswer]=useState<number|null>(null);
  const [lastExpression,setLastExpression]=useState('');
  const [format,setFormat]=useState<'decimal'|'fraction'|'scientific'>('decimal');
  const [past,setPast]=useState<string[]>([]),[future,setFuture]=useState<string[]>([]);
  const [finished,setFinished]=useState(false);
  const [notice,setNotice]=useState('');
  const update=(value:string)=>{selection.current=null;setPast(p=>[...p.slice(-99),input]);setFuture([]);setInput(value);setFinished(false);setError('');};
  const undo=()=>{if(!past.length)return;setFuture(f=>[input,...f]);setInput(past[past.length-1]);setPast(p=>p.slice(0,-1));setFinished(false);setError('');};
  const redo=()=>{if(!future.length)return;setPast(p=>[...p,input]);setInput(future[0]);setFuture(f=>f.slice(1));setFinished(false);setError('');};
  const display=(n:number)=>{if(format==='scientific')return n.toExponential(10);if(format==='fraction'){for(let d=1;d<=10000;d++){const k=Math.round(n*d);if(Number.isSafeInteger(k)&&Math.abs(n-k/d)<1e-12*Math.max(1,Math.abs(n)))return d===1?String(k):k+'/'+d;}}return formatResult(n);};
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [nativeKeyboard,setNativeKeyboard]=useState(false);
  const selection=useRef<{start:number;end:number}|null>(null);
  const rememberSelection=()=>{const el=inputRef.current;if(el)selection.current={start:el.selectionStart,end:el.selectionEnd};};
  const placeCaret=(at:number)=>{selection.current={start:at,end:at};requestAnimationFrame(()=>{const el=inputRef.current;if(!el)return;if(!phoneLayout||nativeKeyboard)el.focus();el.setSelectionRange(at,at);});};

  useEffect(() => {
    try{localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 100)));}catch{/* storage unavailable */}
  }, [history]);

  useEffect(() => {
    if (initialExpr !== undefined) setInput(initialExpr);
  }, [initialExpr]);

  useEffect(()=>{if(launch?.calculatorExpression){setInput(launch.calculatorExpression);setFinished(false);setError('');}},[launch?.id]);
  const liveResult = useMemo(() => {
    if (!input.trim() || /[=]$/.test(input)) return null;
    const r = tryEvaluate(input, angle);
    return r.error || r.value===undefined ? null : display(r.value);
  }, [input, angle,format]);

  const insert = (text: string) => {
    const el=inputRef.current;const fresh=finished&&!/^[+*/^%!-]/.test(text);const a=fresh?0:(phoneLayout?selection.current?.start:el?.selectionStart)??input.length,b=fresh?0:(phoneLayout?selection.current?.end:el?.selectionEnd)??a,base=fresh?'':input;update(base.slice(0,a)+text+base.slice(b));placeCaret(a+text.length);
  };

  const press = (k: Key) => {
    const p = k.push;
    if (p === 'AC') { update('');setLastExpression('');return; } if(p==='ANS'){if(answer!==null)insert('('+answer+')');return;} if(p==='NEG'){update(input.startsWith('-(')&&input.endsWith(')')?input.slice(2,-1):'-('+ (input||'0') +')');return;} if(p==='1/'){update('1/('+ (input||'1') +')');return;}
    if (p === '=') { doEquals(); return; }
    if (p === 'MC') { setMemory(0); try{localStorage.setItem(MEMORY_KEY, '0');}catch{/* storage unavailable */} return; }
    if (p === 'MR') { insert(String(memory)); return; }
    if (p === 'MS') { const r = tryEvaluate(input, angle); if (!r.error && r.value !== undefined) { setMemory(r.value); try{localStorage.setItem(MEMORY_KEY, String(r.value));}catch{/* storage unavailable */} } return; }
    if (p === 'M+') { const r = tryEvaluate(input, angle); if (!r.error && r.value !== undefined) { const v = memory + r.value; setMemory(v); try{localStorage.setItem(MEMORY_KEY, String(v));}catch{/* storage unavailable */} } return; }
    if (p === 'M-') { const r = tryEvaluate(input, angle); if (!r.error && r.value !== undefined) { const v = memory - r.value; setMemory(v); try{localStorage.setItem(MEMORY_KEY, String(v));}catch{/* storage unavailable */} } return; }
    if (p === '()') {
      const opens = (input.match(/\(/g) || []).length;
      const closes = (input.match(/\)/g) || []).length;
      insert(opens > closes && /[0-9)πe!%]$/.test(input) ? ')' : '(');
      return;
    }
    setError('');
    insert(p);
  };

  const doEquals = () => {
    if (!input.trim()) return;
    const r = tryEvaluate(input, angle);
    if (r.error || r.value === undefined) {
      setError(r.error ?? 'Invalid expression');
      return;
    }
    const text = formatResult(r.value);
    setHistory((h) => [{ id: crypto.randomUUID(), expr: input, result: text }, ...h].slice(0, 100));
    setLastExpression(input+' =');setAnswer(r.value);update(String(r.value));setFinished(true);
    setError('');
  };

  const backspace = () => {const el=inputRef.current,a=(phoneLayout?selection.current?.start:el?.selectionStart)??input.length,b=(phoneLayout?selection.current?.end:el?.selectionEnd)??a,k=a===b?Math.max(0,a-1):a;update(input.slice(0,k)+input.slice(b));placeCaret(k);};

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo();}else if (e.key === 'Enter') { e.preventDefault(); doEquals(); }
    else if (e.key === 'Escape') { setInput(''); setError(''); }
  };

  // Build rows for the keypad
  const rows: Key[][] = [
    [basicKeys[0], basicKeys[1], basicKeys[2], basicKeys[3]],
    [basicKeys[4], basicKeys[5], basicKeys[6], basicKeys[7]],
    [basicKeys[8], basicKeys[9], basicKeys[10], basicKeys[11]],
    [basicKeys[12], basicKeys[13], basicKeys[14], basicKeys[15]],
    // 0 is wide (spans 2 columns), so the last row has 3 keys
    [basicKeys[16], basicKeys[17], basicKeys[18]],
  ];

  return (
    <div className="nexus-calculator mx-auto flex h-full w-full max-w-5xl flex-col gap-4 overflow-y-auto p-4 md:p-6">
      <div><h2 className="text-xl font-semibold">Calculator</h2><p className="text-xs opacity-60">Nexus • Precision tools</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border p-0.5" style={{ background: 'var(--surface)' }}>
          {(['deg', 'rad'] as AngleMode[]).map((m) => (
            <button
              key={m}
              onClick={() => setAngle(m)}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold uppercase transition-colors"
              style={angle === m
                ? { background: 'var(--accent)', color: 'var(--accent-text)' }
                : { color: 'var(--text-secondary)' }}
            >
              {m}
            </button>
          ))}
        </div>
        <button className="btn-ghost text-xs" onClick={()=>{if(advanced)setAdvanced(false);else{setShowSci(true);setAdvanced(true);}}}>Advanced {advanced?'▲':'▼'}</button>
        <button className="btn-ghost text-xs" onClick={() => {setShowSci(!showSci);setAdvanced(false);}}>
          <Sigma size={15} /> Scientific {showSci ? '▲' : '▼'}
        </button>
        <div className="ml-auto flex items-center gap-2">
          {memory !== 0 && (
            <span className="rounded-lg px-2 py-1 text-xs font-mono" style={{ background: 'var(--bg-tertiary)' }}>
              M: {formatResult(memory, 8)}
            </span>
          )}
          <button className="btn-ghost text-xs" onClick={() => setShowHistory((s) => !s)}>
            <History size={15} /> History
          </button>
        </div>
      </div>

      <div className="nexus-calculator-body flex min-h-0 flex-1 gap-4">
        <div className="nexus-calc-main flex min-w-0 flex-1 flex-col gap-3">
          {/* Display */}
          <div
            className="nexus-calc-display rounded-2xl border px-4 py-4 transition-all"
            style={{ background: 'var(--surface)', borderColor: error ? 'var(--danger)' : 'var(--border)' }}
          >
            <div className="mb-2 flex items-center justify-between text-xs opacity-70"><span>{lastExpression||'Ready'}</span><span>{angle.toUpperCase()}</span></div><textarea
              ref={inputRef}
              inputMode={phoneLayout&&!nativeKeyboard?'none':'text'}
              readOnly={phoneLayout&&!nativeKeyboard}
              onSelect={rememberSelection}
              onClick={rememberSelection}
              autoCapitalize="off"
              autoCorrect="off"
              value={input}
              onChange={(e) => { update(e.target.value); }}
              onKeyDown={handleKeyDown}
              rows={phoneLayout?1:2}
              spellCheck={false}
              className="w-full resize-none bg-transparent text-right text-3xl font-medium tabular-nums outline-none md:text-4xl"
              style={{ color: 'var(--text)' }}
              placeholder="0"
              aria-label="Calculator input"
            />
            <div className="mt-1 flex h-6 items-center justify-between">
              {error ? (
                <span className="text-xs font-medium" style={{ color: 'var(--danger)' }}>{error}</span>
              ) : <span />}
              {liveResult && !error && (!finished||format!=='decimal') && (
                <span className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>= {liveResult}</span>
              )}
            </div>
          </div>

          <div className="nexus-calc-tools flex flex-wrap items-center gap-2">{phoneLayout&&<button className="btn-ghost text-xs" onClick={()=>{setNativeKeyboard(v=>!v);if(!nativeKeyboard)requestAnimationFrame(()=>inputRef.current?.focus());else inputRef.current?.blur();}}>{nativeKeyboard?"Hide keyboard":"Type"}</button>}<button className="btn-ghost" title="Undo" disabled={!past.length} onClick={undo}><Undo2 size={16}/></button><button className="btn-ghost" title="Redo" disabled={!future.length} onClick={redo}><Redo2 size={16}/></button><button className="btn-ghost text-xs" title="Share calculation" onClick={async()=>{const text=lastExpression?lastExpression+" "+input:input+(liveResult?" = "+liveResult:"");try{if(navigator.share)await navigator.share({title:"Nexus calculation",text});else{await navigator.clipboard.writeText(text);setNotice("Copied");}}catch(e){if(!(e instanceof Error&&e.name==="AbortError"))setNotice("Share failed");}}}>Share</button><button className="btn-ghost" title="Copy result" onClick={async()=>{try{await navigator.clipboard.writeText(liveResult??input);setNotice('Copied');}catch{setNotice('Copy failed');}}}><Copy size={16}/></button><button className="btn-ghost" onClick={backspace}><Delete size={16}/></button><button className="btn-ghost text-xs" onClick={()=>press({label:'Ans',push:'ANS'})}>Ans</button><button className="btn-ghost text-xs" onClick={()=>press({label:'±',push:'NEG'})}>±</button><select aria-label="Result format" className="ml-auto rounded border bg-[var(--surface)] p-2 text-xs" value={format} onChange={e=>setFormat(e.target.value as typeof format)}><option value="decimal">Decimal</option><option value="fraction">Fraction</option><option value="scientific">Scientific</option></select><span className="text-xs">{notice}</span></div>
          {/* Scientific pad */}
          {showSci && (
            <div className="nexus-scientific-pad grid grid-cols-6 gap-2">
              {(advanced?[...sciKeys,...extraKeys]:sciKeys).map((k, i) => (
                <button
                  key={i}
                  onClick={() => press(k)}
                  className="rounded-xl py-3 text-sm font-medium transition-transform active:scale-95"
                  style={keyStyle(k.tone)}
                  title={k.label}
                >
                  {k.label}
                </button>
              ))}
            </div>
          )}

          {/* Memory row */}
          {showSci && <div className="nexus-calc-memory grid grid-cols-5 gap-1.5">
            {memKeys.map((k) => (
              <button
                key={k.label}
                onClick={() => press(k)}
                className="rounded-lg py-1.5 text-xs font-semibold transition-transform active:scale-95"
                style={{ background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}
              >
                {k.label}
              </button>
            ))}
          </div>}

          {/* Basic keypad */}
          <div className="nexus-basic-pad grid grid-cols-4 gap-2">
            {rows.flat().map((k, i) => (
              <button
                key={i}
                onClick={() => press(k)}
                className={`rounded-xl py-4 text-xl transition-transform active:scale-95 ${k.wide ? 'col-span-2' : ''} ${toneClass(k.tone)}`}
                style={keyStyle(k.tone)}
              >
                {k.label}
              </button>
            ))}
          </div>
          <button
            onClick={backspace}
            className="nexus-calc-backspace mx-auto flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium transition-colors"
            style={{ background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}
          >
            <Delete size={14} /> Backspace
          </button>
        </div>

        {/* History drawer (desktop side, mobile overlay) */}
        {showHistory && (phoneLayout ? createPortal(<div className="nexus-sheet-layer" role="dialog" aria-label="Calculator history"><button className="nexus-sheet-backdrop" aria-label="Close history" onClick={()=>setShowHistory(false)}/><aside
            className={phoneLayout?"nexus-sheet-panel":"nexus-calculator-history flex flex-col rounded-2xl border p-4 w-64 shrink-0"}
            style={{ background: 'var(--surface)', boxShadow: 'var(--shadow)' }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">History</h3>
              <div className="flex gap-1">
                <button
                  className="btn-ghost p-1.5"
                  title="Clear history"
                  onClick={() => setHistory([])}
                >
                  <Trash2 size={15} />
                </button>
                <button className="btn-ghost p-1.5" aria-label="Close history" onClick={() => setShowHistory(false)}>
                  <X size={15} />
                </button>
              </div>
            </div>
            {history.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>No calculations yet.</p>
            ) : (
              <ul className="flex-1 space-y-1 overflow-y-auto">
                {history.map((h) => (
                  <li key={h.id}>
                    <button
                      onClick={() => { update(h.expr); setShowHistory(false); }}
                      className="w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[var(--bg-tertiary)]"
                    >
                      <div className="truncate text-xs" style={{ color: 'var(--text-secondary)' }}>{h.expr}</div>
                      <div className="truncate text-sm font-semibold">{h.result}</div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside></div>,document.body) : <aside
            className={phoneLayout?"nexus-sheet-panel":"nexus-calculator-history flex flex-col rounded-2xl border p-4 w-64 shrink-0"}
            style={{ background: 'var(--surface)', boxShadow: 'var(--shadow)' }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">History</h3>
              <div className="flex gap-1">
                <button
                  className="btn-ghost p-1.5"
                  title="Clear history"
                  onClick={() => setHistory([])}
                >
                  <Trash2 size={15} />
                </button>
                <button className="btn-ghost p-1.5" aria-label="Close history" onClick={() => setShowHistory(false)}>
                  <X size={15} />
                </button>
              </div>
            </div>
            {history.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>No calculations yet.</p>
            ) : (
              <ul className="flex-1 space-y-1 overflow-y-auto">
                {history.map((h) => (
                  <li key={h.id}>
                    <button
                      onClick={() => { update(h.expr); setShowHistory(false); }}
                      className="w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[var(--bg-tertiary)]"
                    >
                      <div className="truncate text-xs" style={{ color: 'var(--text-secondary)' }}>{h.expr}</div>
                      <div className="truncate text-sm font-semibold">{h.result}</div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>)}
      </div>
    </div>
  );
}

