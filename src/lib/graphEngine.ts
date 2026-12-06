import {makeEvaluator} from './math';
import type {AngleMode} from '../types';
type Scope=Record<string,number>;
type Fn=(v:Scope)=>number;
export function compileMath(source:string,angle:AngleMode,definitions:string[]=[]):Fn {
 const ev=makeEvaluator(angle);
 const mean=(...a:number[])=>a.reduce((s,x)=>s+x,0)/a.length;
 Object.assign(ev.funcs,{sin:(x:number)=>Math.sin(ev.toRad(x)),cos:(x:number)=>Math.cos(ev.toRad(x)),sec:(x:number)=>1/Math.cos(ev.toRad(x)),csc:(x:number)=>1/Math.sin(ev.toRad(x)),cot:(x:number)=>1/Math.tan(ev.toRad(x)),min:Math.min,max:Math.max,mean,median:(...a:number[])=>{a.sort((x,y)=>x-y);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;},total:(...a:number[])=>a.reduce((s,x)=>s+x,0),stdev:(...a:number[])=>Math.sqrt(a.reduce((s,x)=>s+(x-mean(...a))**2,0)/(a.length-1)),mod:(a:number,b:number)=>((a%b)+b)%b,nCr:(n:number,r:number)=>ev.factorial(n)/ev.factorial(r)/ev.factorial(n-r),nPr:(n:number,r:number)=>ev.factorial(n)/ev.factorial(n-r),hypot:Math.hypot,atan2:(y:number,x:number)=>ev.fromRad(Math.atan2(y,x))});
 const defs:Record<string,{arg:string;body:string}>={};
 for(const d of definitions){const m=d.match(/^\s*([a-z])\(([a-z])\)\s*=\s*(.+)$/);if(m)defs[m[1]]={arg:m[2],body:m[3]};}
 function parse(src:string,depth=0):Fn {
 if(depth>8)throw Error('Recursive function');
 const str=src.replace(/\s+/g,'').replace(/²/g,'^2').replace(/³/g,'^3').replace(/π/g,'pi').replace(/θ/g,'t').replace(/−/g,'-').replace(/×/g,'*').replace(/÷/g,'/').replace(/√/g,'sqrt');
 const tokens=str.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[a-zA-Z]+[0-9]*|[()+\-*/^!,%]/g)||[];
 if(tokens.join('')!==str)throw Error('Invalid expression');
 let i=0;
 const atom=():Fn=>{const t=tokens[i++];if(!t)throw Error('Missing expression');if(t==='('){const f=expr(0);if(tokens[i++]!==')')throw Error('Missing )');return f;}if(/^[\d.]/.test(t)){const n=Number(t);return()=>n;}if(t in ev.consts)return()=>ev.consts[t];if(t in ev.funcs||t in defs||t==='derivative'||t==='integral'||t==='sum'||t==='product'){if(tokens[i++]!=='(')throw Error('Expected (');const f=expr(0);if(t==='integral'||t==='sum'||t==='product'){if(tokens[i++]!==',')throw Error('Expected comma');const lo=expr(0);if(tokens[i++]!==',')throw Error('Expected comma');const hi=expr(0);if(tokens[i++]!==')')throw Error('Expected )');return v=>{const a=lo(v),b=hi(v);if(t==='sum'||t==='product'){if(!Number.isFinite(a+b)||b-a>10000)return NaN;let result=t==='sum'?0:1;for(let k=Math.ceil(a);k<=Math.floor(b);k++){const n=f({...v,x:k,n:k});result=t==='sum'?result+n:result*n;}return result;}const h=(b-a)/128;let sum=0;for(let j=0;j<=128;j++)sum+=(j===0||j===128?1:j%2?4:2)*f({...v,x:a+j*h});return sum*h/3;};}const args=[f];while(tokens[i]===','){i++;args.push(expr(0));}if(tokens[i++]!==')')throw Error('Expected )');if(t==='derivative')return v=>(f({...v,x:v.x+1e-5})-f({...v,x:v.x-1e-5}))/2e-5;if(t in defs){const d=defs[t],body=parse(d.body,depth+1);return v=>body({...v,[d.arg]:f(v)});}return v=>ev.funcs[t](...args.map(a=>a(v)));}if(/^[a-z]+$/.test(t))return v=>[...t].reduce((n,k)=>n*(v[k]??NaN),1);throw Error('Unexpected token');};
 const expr=(min:number):Fn=>{let left:Fn;if(tokens[i]==='-'||tokens[i]==='+'){const neg=tokens[i++]==='-',f=expr(3);left=v=>(neg?-1:1)*f(v);}else left=atom();while(i<tokens.length){const t=tokens[i];if(t==='!'||t==='%'){i++;const a=left;left=t==='!'?v=>ev.factorial(a(v)):v=>a(v)/100;continue;}const implicit=/^[a-zA-Z\d.(]/.test(t);const op=implicit?'*':t;const p=op==='+'||op==='-'?1:op==='*'||op==='/'?2:op==='^'?4:0;if(!p||p<min)break;if(!implicit)i++;const a=left,b=expr(p+(op==='^'?0:1));left=v=>{const x=a(v),y=b(v);return op==='+'?x+y:op==='-'?x-y:op==='*'?x*y:op==='/'?x/y:x**y;};}return left;};
 const f=expr(0);if(i!==tokens.length)throw Error('Unexpected token');return f;
 }
 const piece=source.trim().match(/^\{(.+)\}$/);if(piece){const branches=piece[1].split(',').map(b=>{const k=b.indexOf(':');if(k<0)return {test:(_:Scope)=>true,value:compileMath(b,angle,definitions)};const parts=b.slice(0,k).split(/(<=|>=|<|>|=)/);const fs=parts.filter((_,i)=>i%2===0).map(p=>compileMath(p,angle,definitions));return {test:(v:Scope)=>parts.filter((_,i)=>i%2===1).every((op,i)=>{const a=fs[i](v),b=fs[i+1](v);return op==='<'?a<b:op==='>'?a>b:op==='<='?a<=b:op==='>='?a>=b:a===b;}),value:compileMath(b.slice(k+1),angle,definitions)};});return v=>branches.find(b=>b.test(v))?.value(v)??NaN;}
 const indexed=source.replace(/([a-z])\[([^\[\]]+)\]/g,(_,name,index)=>{const list=compileList(name,{},angle,definitions);if(!list)throw Error('Unknown list');const i=compileMath(index,angle,definitions)({});if(!Number.isInteger(i)||i<1||i>list.length)throw Error('List index out of range');return '('+list[i-1]+')';});const expanded=indexed.replace(/\b(mean|median|total|stdev|min|max)\(([a-z]|\[[^\]]+\])\)/g,(whole,fn,arg)=>{const list=compileList(arg,{},angle,definitions);return list&&list.length?fn+'('+list.join(',')+')':whole;});const f=parse(expanded.replace(/\[([^\[\]]+)\]/g,'$1'));return v=>{try{return f(v);}catch{return NaN;}};
}
export function compileList(source:string,vars:Scope,angle:AngleMode,defs:string[]=[],depth=0):number[]|null{
 if(depth>6)return null;
 const t=source.trim();
 const named=defs.find(d=>d.trim().startsWith(t+'=')||d.trim().startsWith(t+' ='));
 if(/^[a-z]$/.test(t)&&named)return compileList(named.slice(named.indexOf('=')+1),vars,angle,defs,depth+1);
 if(!t.startsWith('[')||!t.endsWith(']'))return null;
 try{const body=t.slice(1,-1),parts=body.split(/\.\.\.|…/);const evalN=(v:string)=>compileMath(v,angle,defs)(vars);
 if(parts.length===2){const start=parts[0].replace(/,$/,'').split(',').map(evalN),end=evalN(parts[1].replace(/^,/,'')),a=start[0],step=start.length>1?start[1]-a:1;if(!Number.isFinite(a+step+end)||step===0)return null;const count=Math.floor((end-a)/step+1e-10)+1;if(count<0||count>10000)return null;return Array.from({length:count},(_,i)=>a+i*step);}
 const items:string[]=[];let level=0,last=0;for(let i=0;i<body.length;i++){if(body[i]==='(')level++;if(body[i]===')')level--;if(body[i]===','&&level===0){items.push(body.slice(last,i));last=i+1;}}if(body.trim())items.push(body.slice(last));const values=items.map(evalN);return values.every(Number.isFinite)?values:null;
 }catch{return null;}
}
type Plot={kind:'points';points:[number,number][]}|{kind:'param';at:(t:number)=>[number,number];min:number;max:number}|{kind:'explicit';at:(x:number)=>number;op:string}|{kind:'implicit';at:(x:number,y:number)=>number;op:string};
function split(s:string){let depth=0;for(let i=0;i<s.length;i++){if('([{'.includes(s[i]))depth++;if(')]}'.includes(s[i]))depth--;if(s[i]===','&&depth===0)return [s.slice(0,i),s.slice(i+1)];}return null;}
export function compileGraph(source:string,vars:Scope,angle:AngleMode,defs:string[]):Plot|null{
 try{let s=source.trim().replace(/≤/g,'<=').replace(/≥/g,'>=').replace(/θ/g,'t');if(/^\s*[a-z]\([a-z]\)\s*=/.test(s))s='y='+s.split('=').slice(1).join('=');
 const list=s.match(/^\[\s*(\(.*\))\s*\]$/);if(list){const points:[number,number][]=[];for(const m of list[1].matchAll(/\(([^(),]+),([^(),]+)\)/g)){points.push([compileMath(m[1],angle,defs)(vars),compileMath(m[2],angle,defs)(vars)]);}if(points.length)return {kind:'points',points};}
 const restrictions=[...s.matchAll(/\{([^{}:]+)\}/g)].map(m=>m[1]);s=s.replace(/\{[^{}:]+\}/g,'');const compile=(x:string)=>compileMath(x,angle,defs);const checks=restrictions.flatMap(r=>{const parts=r.split(/(<=|>=|<|>)/);const out:((v:Scope)=>boolean)[]=[];for(let i=1;i<parts.length;i+=2){const a=compile(parts[i-1]),b=compile(parts[i+1]),op=parts[i];out.push(v=>op==='<'?a(v)<b(v):op==='>'?a(v)>b(v):op==='<='?a(v)<=b(v):a(v)>=b(v));}return out;});const ok=(v:Scope)=>checks.every(f=>f(v));
 if(s.startsWith('(')&&s.endsWith(')')){const pair=split(s.slice(1,-1));if(pair){const lx=compileList(pair[0],vars,angle,defs),ly=compileList(pair[1],vars,angle,defs);if(lx||ly){const a=lx||[compile(pair[0])(vars)],b=ly||[compile(pair[1])(vars)];return {kind:'points',points:Array.from({length:lx&&ly?Math.min(a.length,b.length):Math.max(a.length,b.length)},(_,i)=>[a[lx?i:0],b[ly?i:0]])};}const a=compile(pair[0]),b=compile(pair[1]);if(/\bt\b/.test(s))return {kind:'param',min:0,max:2*Math.PI,at:t=>{const v={...vars,t};return ok(v)?[a(v),b(v)]:[NaN,NaN];}};return {kind:'points',points:[[a(vars),b(vars)]]};}}
 if(/^r\s*=/.test(s)){const f=compile(s.split('=')[1]);return {kind:'param',min:0,max:2*Math.PI,at:t=>{const v={...vars,t},r=f(v);return ok(v)?[r*Math.cos(t),r*Math.sin(t)]:[NaN,NaN];}};}
 const m=s.startsWith('y=')?['', 'y','=',s.slice(2)]:s.match(/^(.*?)\s*(<=|>=|=|<|>)\s*(.+)$/);
 if(!m||m[1].trim()==='y'&&!/\by\b/.test(m[3])){const f=compile(m?m[3]:s);if(!m&&!/[x]/.test(s))return null;return {kind:'explicit',op:m?m[2]:'=',at:x=>{const v={...vars,x};const y=f(v);return ok({...v,y})?y:NaN;}};}
 const a=compile(m[1]),b=compile(m[3]);return {kind:'implicit',op:m[2],at:(x,y)=>{const v={...vars,x,y};return ok(v)?a(v)-b(v):NaN;}};
 }catch{return null;}
}
