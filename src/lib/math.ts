// Import order matters: math.ts (no DOM deps) must load before functions
// touch storage. See ./persistence for React-compatible storage.
import type { AngleMode } from '../types';

export interface Token {
  type: 'num' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma' | 'bang' | 'percent';
  value: string;
}

export class CalcError extends Error {}

const FUNCS_1 = new Set([
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh',
  'asinh', 'acosh', 'atanh', 'sqrt', 'cbrt', 'ln', 'log', 'log2', 'abs',
  'floor', 'ceil', 'round', 'sign', 'exp',
]);

export function tokenize(input: string): Token[] {
  const s = input
    .replace(/\s+/g, '')
    .replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/,/g, '')
    .replace(/√/g, 'sqrt').replace(/∛/g, 'cbrt').replace(/π/g, 'pi');
  const tokens: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const raw = s.slice(i, j);
      // scientific notation: 1.2e-5 / 3E4
      if ((s[j] === 'e' || s[j] === 'E') && /[0-9-]/.test(s[j + 1] ?? '') && (s[j + 2] !== undefined || s[j + 1] !== '-')) {
        let k = j + 2;
        if (s[j + 1] === '-' || s[j + 1] === '+') k = j + 3;
        let sci = s.slice(j + 1, k);
        while (k < s.length && /[0-9]/.test(s[k])) sci = s.slice(j + 1, ++k);
        const full = raw + s[j] + sci;
        tokens.push({ type: 'num', value: full });
        i = j + 1 + sci.length;
        continue;
      }
      tokens.push({ type: 'num', value: raw });
      i = j;
      continue;
    }
    if (/[a-zA-Z]/.test(c)) {
      let j = i;
      while (j < s.length && /[a-zA-Z]/.test(s[j])) j++;
      tokens.push({ type: 'ident', value: s.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if (c === '(') { tokens.push({ type: 'lparen', value: c }); i++; continue; }
    if (c === ')') { tokens.push({ type: 'rparen', value: c }); i++; continue; }
    if (c === ',') { tokens.push({ type: 'comma', value: c }); i++; continue; }
    if (c === '!') { tokens.push({ type: 'bang', value: c }); i++; continue; }
    if (c === '%') { tokens.push({ type: 'percent', value: c }); i++; continue; }
    if ('+-*/^'.includes(c)) { tokens.push({ type: 'op', value: c }); i++; continue; }
    throw new CalcError(`Unexpected character: ${c}`);
  }
  return tokens;
}

function toNum(t: Token): number {
  const n = parseFloat(t.value);
  if (Number.isNaN(n)) throw new CalcError(`Invalid number: ${t.value}`);
  return n;
}

function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) throw new CalcError('Factorial needs a non-negative whole number');
  if (n > 170) return Infinity;
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

// Binary search root of x^n - a = 0: reliable for negatives/fractions
// where Math.pow returns NaN.
function rootOf(a: number, n: number): number {
  if (a === 0) return 0;
  const neg = a < 0;
  const target = Math.abs(a);
  let lo = 0, hi = Math.max(1, target);
  for (let it = 0; it < 300; it++) {
    const mid = (lo + hi) / 2;
    if (Math.pow(mid, n) > target) hi = mid; else lo = mid;
    if (hi - lo < 1e-15) break;
  }
  return neg && n % 2 === 1 ? -lo : lo;
}

export function makeEvaluator(angle: AngleMode) {
  const toRad = (x: number) => (angle === 'deg' ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (angle === 'deg' ? (x * 180) / Math.PI : x);

  const funcs: Record<string, (...a: number[]) => number> = {
    sin: (x) => sin(toRad(x)),
    cos: (x) => cos(toRad(x)),
    tan: (x) => {
      const r = Math.tan(toRad(x));
      if (Math.abs(r) > 1e13) throw new CalcError('tan is undefined here');
      return r;
    },
    asin: (x) => { if (x < -1 || x > 1) throw new CalcError('asin needs a value between -1 and 1'); return fromRad(Math.asin(x)); },
    acos: (x) => { if (x < -1 || x > 1) throw new CalcError('acos needs a value between -1 and 1'); return fromRad(Math.acos(x)); },
    atan: (x) => fromRad(Math.atan(x)),
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    asinh: Math.asinh, acosh: Math.acosh, atanh: (x) => { if (x <= -1 || x >= 1) throw new CalcError('atanh needs a value between -1 and 1'); return Math.atanh(x); },
    sqrt: (x) => { if (x < 0) throw new CalcError('Square root of a negative number is not a real number'); return Math.sqrt(x); },
    cbrt: (x) => rootOf(x, 3),
    ln: (x) => { if (x <= 0) throw new CalcError('ln needs a positive number'); return Math.log(x); },
    log: (x) => { if (x <= 0) throw new CalcError('log needs a positive number'); return Math.log10(x); },
    log2: (x) => { if (x <= 0) throw new CalcError('log2 needs a positive number'); return Math.log2(x); },
    abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round,
    sign: Math.sign, exp: Math.exp,
    '√': (x) => { if (x < 0) throw new CalcError('Square root of a negative number is not a real number'); return Math.sqrt(x); },
    '∛': (x) => rootOf(x, 3),
    nthroot: (a, n) => { if (n === 0) throw new CalcError('nthRoot: n cannot be 0'); return rootOf(a, 1 / n); },
    gcd: (a, b) => {
      a = Math.abs(Math.trunc(a)); b = Math.abs(Math.trunc(b));
      while (b) { [a, b] = [b, a % b]; }
      return a;
    },
    lcm: (a, b) => {
      a = Math.abs(Math.trunc(a)); b = Math.abs(Math.trunc(b));
      if (a === 0 || b === 0) return 0;
      let x = a, y = b;
      while (y) { [x, y] = [y, x % y]; }
      return (a / x) * b;
    },
  };

  function sin(x: number): number {
    const r = Math.sin(x);
    if (angle === 'deg') {
      // Clean sin(180), sin(360) etc. to 0 like real calculators do
      if (Math.abs(r) < 1e-12) return 0;
      const m = ((x % 180) + 180) % 180;
      if (m === 0) return 0;
    }
    return r;
  }
  function cos(x: number): number {
    if (angle === 'deg' && Math.abs(((x % 90) + 90) % 90 - 90) < 1e-12) return 0;
    const r = Math.cos(x);
    if (Math.abs(r) < 1e-12) return 0;
    return r;
  }

  const consts: Record<string, number> = {
    pi: Math.PI, e: Math.E, phi: (1 + Math.sqrt(5)) / 2, tau: Math.PI * 2,
  };

  return { funcs, consts, toRad, fromRad, factorial, FUNCS_1 };
}

export type Evaluator = ReturnType<typeof makeEvaluator>;

// ─── Expression evaluation (shunting-yard to RPN, then stack machine) ────────

export function evaluate(expr: string, angle: AngleMode): number {
  const tokens = tokenize(expr);
  if (tokens.length === 0) throw new CalcError('Empty expression');
  const ev = makeEvaluator(angle);

  // Shunting-yard
  const output: Token[] = [];
  const ops: { prec: number; assoc: 'l' | 'r'; tok: Token }[] = [];
  let prev = null as Token | null;

  const isUnary = (t: Token) =>
    t.type === 'op' && (t.value === '-' || t.value === '+') &&
    (prev === null || prev.type === 'op' || prev.type === 'lparen' || prev.type === 'comma');

  for (const tok of tokens) {
    if (isUnary(tok)) {
      ops.push({ prec: 5, assoc: 'r', tok: { ...tok, value: tok.value === '-' ? 'neg' : 'pos' } });
    } else if (tok.type === 'num') {
      output.push(tok);
    } else if (tok.type === 'ident') {
      if (tok.value in ev.consts) output.push(tok);
      else if (FUNCS_1.has(tok.value) || ['nthroot', 'gcd', 'lcm', '√', '∛'].includes(tok.value)) {
        ops.push({ prec: 7, assoc: 'l', tok });
      } else throw new CalcError(`Unknown name: ${tok.value}`);
    } else if (tok.type === 'lparen') {
      // function call? (ident that is a function was just pushed to ops)
      ops.push({ prec: 0, assoc: 'l', tok });
    } else if (tok.type === 'comma') {
      while (ops.length && ops[ops.length - 1].tok.type !== 'lparen') {
        output.push(ops.pop()!.tok);
      }
      if (!ops.length) throw new CalcError('Misplaced comma');
      // mark arg separator: push as output sentinel handled at eval time via prec-0 lparen count
    } else if (tok.type === 'percent') {
      output.push({ type: 'percent', value: '%' });
    } else if (tok.type === 'bang') {
      output.push({ type: 'bang', value: '!' });
    } else if (tok.type === 'op') {
      const prec: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2 };
      const p = prec[tok.value] ?? (tok.value === '^' ? 4 : 0);
      while (
        ops.length &&
        ops[ops.length - 1].prec !== 0 &&
        (ops[ops.length - 1].prec > p ||
          (ops[ops.length-1].prec === p && (ops[ops.length - 1].assoc === 'l')))
      ) {
        output.push(ops.pop()!.tok);
      }
      ops.push({ prec: p === 0 ? 4 : p, assoc: tok.value === '^' ? 'r' : 'l', tok });
    } else if (tok.type === 'rparen') {
      let found = false;
      while (ops.length) {
        const top = ops.pop()!;
        if (top.tok.type === 'lparen') { found = true; break; }
        output.push(top.tok);
      }
      if (!found) throw new CalcError('Mismatched parentheses');
    }
    prev = tok;
  }
  while (ops.length) {
    const t = ops.pop()!;
    if (t.tok.type === 'lparen' || t.tok.type === 'rparen') throw new CalcError('Mismatched parentheses');
    output.push(t.tok);
  }

  // Evaluate RPN
  const st: number[] = [];
  for (const tok of output) {
    if (tok.type === 'num') { st.push(toNum(tok)); continue; }
    if (tok.type === 'ident' && tok.value in ev.consts) { st.push(ev.consts[tok.value]); continue; }
    if (tok.type === 'percent') {
      const v = st.pop();
      if (v === undefined) throw new CalcError('Invalid use of %');
      st.push(v / 100);
      continue;
    }
    if (tok.type === 'bang') {
      const v = st.pop();
      if (v === undefined) throw new CalcError('Invalid use of !');
      st.push(ev.factorial(v));
      continue;
    }
    if (tok.type === 'ident') {
      const f = ev.funcs[tok.value];
      if (!f) throw new CalcError(`Unknown function: ${tok.value}`);
      const arity = FUNCS_1.has(tok.value) || ['√', '∛'].includes(tok.value) ? 1 : tok.value === 'nthroot' ? 2 : tok.value === 'gcd' || tok.value === 'lcm' ? 2 : 1;
      if (st.length < arity) throw new CalcError(`Missing input for ${tok.value}`);
      const args = st.splice(st.length - arity, arity);
      st.push(f(...args));
      continue;
    }
    if (tok.type === 'op') {
      if (tok.value === 'neg') {
        const v = st.pop();
        if (v === undefined) throw new CalcError('Invalid expression');
        st.push(-v);
        continue;
      }
      if (tok.value === 'pos') continue;
      if (st.length < 2) throw new CalcError('Invalid expression');
      const b = st.pop()!, a = st.pop()!;
      switch (tok.value) {
        case '+': st.push(a + b); break;
        case '-': st.push(a - b); break;
        case '*': st.push(a * b); break;
        case '/': if (b === 0) throw new CalcError('Cannot divide by zero'); st.push(a / b); break;
        case '^': st.push(Math.pow(a, b)); break;
        default: throw new CalcError(`Unknown operator ${tok.value}`);
      }
    }
  }
  if (st.length !== 1) throw new CalcError('Invalid expression');
  const result = st[0];
  if (Number.isNaN(result)) throw new CalcError('Result is not a number');
  return result;
}

// ─── Formatting ──────────────────────────────────────────────────────────────

export function formatResult(n: number, maxDigits = 12): string {
  if (!Number.isFinite(n)) {
    if (Number.isNaN(n)) return 'Error';
    return n > 0 ? '∞' : '-∞';
  }
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e13 || abs < 1e-9) {
    return n.toExponential(9).replace(/\.?0+e/, 'e').replace(/e\+?/, 'e');
  }
  const rounded = parseFloat(n.toPrecision(maxDigits));
  return String(rounded);
}

export function tryEvaluate(expr: string, angle: AngleMode): { value?: number; text?: string; error?: string } {
  try {
    const value = evaluate(expr, angle);
    return { value, text: formatResult(value) };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Invalid expression' };
  }
}
