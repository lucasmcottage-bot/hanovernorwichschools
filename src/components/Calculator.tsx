import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Delete, History, Trash2, ChevronDown, Sigma, X, Activity,
} from 'lucide-react';
import { evaluate, formatResult, tryEvaluate, CalcError } from '../lib/math';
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
  { label: 'x/3', push: '/3', tone: 'fn' },
  { label: 'EE', push: 'e', tone: 'fn' },
];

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

export default function Calculator({ initialExpr }: { initialExpr?: string }) {
  const [input, setInput] = useState(initialExpr ?? '');
  const [angle, setAngle] = useState<AngleMode>('deg');
  const [memory, setMemory] = useState<number>(() => Number(localStorage.getItem(MEMORY_KEY) || 0) || 0);
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
  });
  const [error, setError] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [showSci, setShowSci] = useState(true);
  const [showGraph, setShowGraph] = useState(false);
  const [graphFn, setGraphFn] = useState('sin(x)');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 100)));
  }, [history]);

  useEffect(() => {
    if (initialExpr !== undefined) setInput(initialExpr);
  }, [initialExpr]);

  const liveResult = useMemo(() => {
    if (!input.trim() || /[=]$/.test(input)) return null;
    const r = tryEvaluate(input, angle);
    return r.error ? null : r.text!;
  }, [input, angle]);

  const insert = (text: string) => {
    setInput((prev) => prev + text);
    inputRef.current?.focus();
  };

  const press = (k: Key) => {
    const p = k.push;
    if (p === 'AC') { setInput(''); setError(''); return; }
    if (p === '=') { doEquals(); return; }
    if (p === 'MC') { setMemory(0); localStorage.setItem(MEMORY_KEY, '0'); return; }
    if (p === 'MR') { insert(String(memory)); return; }
    if (p === 'MS') { const r = tryEvaluate(input, angle); if (!r.error && r.value !== undefined) { setMemory(r.value); localStorage.setItem(MEMORY_KEY, String(r.value)); } return; }
    if (p === 'M+') { const r = tryEvaluate(input, angle); if (!r.error && r.value !== undefined) { const v = memory + r.value; setMemory(v); localStorage.setItem(MEMORY_KEY, String(v)); } return; }
    if (p === 'M-') { const r = tryEvaluate(input, angle); if (!r.error && r.value !== undefined) { const v = memory - r.value; setMemory(v); localStorage.setItem(MEMORY_KEY, String(v)); } return; }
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
    setInput(text);
    setError('');
  };

  const backspace = () => setInput((p) => p.slice(0, -1));

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); doEquals(); }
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
    <div className="flex h-full flex-col gap-3 p-4 md:p-6">
      {/* Top bar: angle mode + graph toggle */}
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
        <button className="btn-ghost text-xs" onClick={() => setShowGraph((s) => !s)}>
          <Activity size={15} /> Graph
        </button>
        <button className="btn-ghost text-xs" onClick={() => setShowSci((s) => !s)}>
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

      <div className="flex min-h-0 flex-1 gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {/* Graph panel */}
          {showGraph && (
            <GraphPanel fnStr={graphFn} angle={angle} onClose={() => setShowGraph(false)} onFnChange={setGraphFn} />
          )}

          {/* Display */}
          <div
            className="rounded-2xl border px-4 py-4 transition-all"
            style={{ background: 'var(--surface)', borderColor: error ? 'var(--danger)' : 'var(--border)' }}
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => { setInput(e.target.value); setError(''); }}
              onKeyDown={handleKeyDown}
              rows={2}
              spellCheck={false}
              className="w-full resize-none bg-transparent text-right text-2xl font-medium outline-none md:text-3xl"
              style={{ color: 'var(--text)' }}
              placeholder="0"
              aria-label="Calculator input"
            />
            <div className="mt-1 flex h-6 items-center justify-between">
              {error ? (
                <span className="text-xs font-medium" style={{ color: 'var(--danger)' }}>{error}</span>
              ) : <span />}
              {liveResult && !error && (
                <span className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>= {liveResult}</span>
              )}
            </div>
          </div>

          {/* Scientific pad */}
          {showSci && (
            <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-9">
              {sciKeys.map((k, i) => (
                <button
                  key={i}
                  onClick={() => press(k)}
                  className="rounded-lg py-2 text-xs font-medium transition-transform active:scale-95"
                  style={keyStyle(k.tone)}
                  title={k.label}
                >
                  {k.label}
                </button>
              ))}
            </div>
          )}

          {/* Memory row */}
          <div className="grid grid-cols-5 gap-1.5">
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
          </div>

          {/* Basic keypad */}
          <div className="grid grid-cols-4 gap-2">
            {rows.flat().map((k, i) => (
              <button
                key={i}
                onClick={() => press(k)}
                className={`rounded-xl py-3.5 text-base transition-transform active:scale-95 ${k.wide ? 'col-span-2' : ''} ${toneClass(k.tone)}`}
                style={keyStyle(k.tone)}
              >
                {k.label}
              </button>
            ))}
          </div>
          <button
            onClick={backspace}
            className="mx-auto flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium transition-colors"
            style={{ background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}
          >
            <Delete size={14} /> Backspace
          </button>
        </div>

        {/* History drawer (desktop side, mobile overlay) */}
        {showHistory && (
          <aside
            className="fixed inset-x-4 bottom-4 top-20 z-30 flex-col rounded-2xl border p-4 md:static md:inset-auto md:flex md:w-64 md:shrink-0"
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
                <button className="btn-ghost p-1.5 md:hidden" onClick={() => setShowHistory(false)}>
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
                      onClick={() => { setInput(h.expr); setShowHistory(false); }}
                      className="w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[var(--bg-tertiary)]"
                    >
                      <div className="truncate text-xs" style={{ color: 'var(--text-secondary)' }}>{h.expr}</div>
                      <div className="truncate text-sm font-semibold">{h.result}</div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

// ─── Graphing panel ──────────────────────────────────────────────────────────

function GraphPanel({
  fnStr, angle, onClose, onFnChange,
}: {
  fnStr: string;
  angle: AngleMode;
  onClose: () => void;
  onFnChange: (s: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Sample the function first; bail with a friendly message if invalid
    const compiled = compileFn(fnStr, angle);
    if (compiled.error) { setErr(compiled.error); return; }
    setErr('');

    const range = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };
    const toX = (x: number) => ((x - range.xMin) / (range.xMax - range.xMin)) * w;
    const toY = (y: number) => h - ((y - range.yMin) / (range.yMax - range.yMin)) * h;

    // Grid
    ctx.strokeStyle = 'var(--border)';
    ctx.globalAlpha = 0.4;
    for (let gx = -10; gx <= 10; gx += 2) {
      ctx.beginPath(); ctx.moveTo(toX(gx), 0); ctx.lineTo(toX(gx), h); ctx.stroke();
    }
    for (let gy = -6; gy <= 6; gy += 2) {
      ctx.beginPath(); ctx.moveTo(0, toY(gy)); ctx.lineTo(w, toY(gy)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Axes
    ctx.strokeStyle = 'var(--text-secondary)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, toY(0)); ctx.lineTo(w, toY(0)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(toX(0), 0); ctx.lineTo(toX(0), h); ctx.stroke();

    // Curve
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#10a37f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    let started = false;
    let lastY: number | null = null;
    for (let px = 0; px <= w; px++) {
      const x = range.xMin + (px / w) * (range.xMax - range.xMin);
      const y = compiled.fn(x);
      if (!Number.isFinite(y)) { started = false; lastY = null; continue; }
      if (lastY !== null && Math.abs(y - lastY) > 50) { started = false; } // discontinuity
      const py = toY(y);
      if (!started) { ctx.moveTo(px, py); started = true; } else { ctx.lineTo(px, py); }
      lastY = y;
    }
    ctx.stroke();
  }, [fnStr, angle]);

  return (
    <div className="rounded-2xl border p-3" style={{ background: 'var(--surface)' }}>
      <div className="mb-2 flex items-center gap-2">
        <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>y =</span>
        <input
          value={fnStr}
          onChange={(e) => onFnChange(e.target.value)}
          spellCheck={false}
          className="input-base flex-1 !py-1.5 font-mono text-sm"
          placeholder="e.g. sin(x), x^2, x/3"
        />
        <button className="btn-ghost p-1.5" onClick={onClose}><X size={15} /></button>
      </div>
      {err && <p className="mb-1 text-xs" style={{ color: 'var(--danger)' }}>{err}</p>}
      <canvas ref={canvasRef} className="h-48 w-full rounded-xl md:h-56" />
    </div>
  );
}

function compileFn(src: string, angle: AngleMode): { fn: (x: number) => number; error?: string } {
  if (!src.trim()) return { fn: () => 0, error: 'Enter a function of x' };
  const expr = src.toLowerCase().replace(/\bpi\b/g, 'pi');
  try {
    // Substitute x as a number placeholder each call: re-evaluate per sample
    const test = evaluate(expr.replace(/\bx\b/g, '(1)'), angle);
    if (typeof test !== 'number') return { fn: () => 0, error: 'Must evaluate to a number' };
    return {
      fn: (x: number) => {
        try {
          const v = evaluate(expr.replace(/\bx\b/g, `(${x})`), angle);
          return v;
        } catch { return NaN; }
      },
    };
  } catch (e) {
    return { fn: () => 0, error: e instanceof CalcError ? e.message : 'Invalid function' };
  }
}
