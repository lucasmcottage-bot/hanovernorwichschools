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
    .replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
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
      const scientific=s.slice(j).match(/^[eE][+-]?\d+/);
      if(scientific){
        const sci=scientific[0].slice(1);
        const full=raw+scientific[0];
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
      while (j < s.length && /[a-zA-Z]/.test(s[j])) j++; if(s.slice(i,j).toLowerCase()==='log'&&s[j]==='2')j++;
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
  const n = Number(t.value);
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
    cbrt: Math.cbrt,
    ln: (x) => { if (x <= 0) throw new CalcError('ln needs a positive number'); return Math.log(x); },
    log: (x) => { if (x <= 0) throw new CalcError('log needs a positive number'); return Math.log10(x); },
    log2: (x) => { if (x <= 0) throw new CalcError('log2 needs a positive number'); return Math.log2(x); },
    abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round,
    sign: Math.sign, exp: Math.exp, mod:(a,b)=>b===0?NaN:((a%b)+b)%b, ncr:(n,k)=>{if(!Number.isSafeInteger(n)||!Number.isSafeInteger(k)||n<0||k<0||k>n||Math.min(k,n-k)>100000)throw new CalcError('Invalid combination inputs');let v=1;k=Math.min(k,n-k);for(let i=1;i<=k;i++){v*= (n-i+1)/i;if(!Number.isFinite(v))break;}return Math.round(v);}, npr:(n,k)=>{if(!Number.isSafeInteger(n)||!Number.isSafeInteger(k)||n<0||k<0||k>n||k>100000)throw new CalcError('Invalid permutation inputs');let v=1;for(let i=0;i<k;i++){v*=n-i;if(!Number.isFinite(v))break;}return v;}, hypot:Math.hypot,
    '√': (x) => { if (x < 0) throw new CalcError('Square root of a negative number is not a real number'); return Math.sqrt(x); },
    '∛': Math.cbrt,
    nthroot: (a, n) => { if (n === 0) throw new CalcError('nthRoot: n cannot be 0'); return a<0?(Number.isInteger(n)&&Math.abs(n%2)===1?-Math.pow(-a,1/n):NaN):Math.pow(a,1/n); },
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

  let i=0;
  const atom=():number=>{const t=tokens[i++];if(!t)throw new CalcError('Missing expression');if(t.type==='num')return toNum(t);if(t.type==='lparen'){const v=parse(0);if(tokens[i++]?.type!=='rparen')throw new CalcError('Missing closing parenthesis');return v;}if(t.type==='ident'){if(t.value in ev.consts)return ev.consts[t.value];const f=ev.funcs[t.value];if(!f)throw new CalcError('Unknown name: '+t.value);if(tokens[i++]?.type!=='lparen')throw new CalcError('Expected ( after '+t.value);const args=[parse(0)];while(tokens[i]?.type==='comma'){i++;args.push(parse(0));}if(tokens[i++]?.type!=='rparen')throw new CalcError('Missing closing parenthesis');const arity=['nthroot','gcd','lcm','mod','ncr','npr','hypot'].includes(t.value)?2:1;if(args.length!==arity)throw new CalcError(t.value+' requires '+arity+' argument(s)');return f(...args);}throw new CalcError('Unexpected '+t.value);};
  const parse=(min:number):number=>{let v:number;const t=tokens[i];if(t?.type==='op'&&['+','-'].includes(t.value)){i++;v=(t.value==='-'?-1:1)*parse(3);}else v=atom();while(i<tokens.length){const t=tokens[i];if(t.type==='bang'||t.type==='percent'){i++;v=t.type==='bang'?factorial(v):v/100;continue;}const implicit=['num','ident','lparen'].includes(t.type);const op=implicit?'*':t.type==='op'?t.value:'';const p=op==='+'||op==='-'?1:op==='*'||op==='/'?2:op==='^'?4:0;if(!p||p<min)break;if(!implicit)i++;const b=parse(p+(op==='^'?0:1));if(op==='/'&&b===0)throw new CalcError('Cannot divide by zero');v=op==='+'?v+b:op==='-'?v-b:op==='*'?v*b:op==='/'?v/b:v**b;}return v;};
  const result=parse(0);if(i!==tokens.length)throw new CalcError('Invalid expression');if(!Number.isFinite(result))throw new CalcError('Result is outside the real finite range');return result;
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
