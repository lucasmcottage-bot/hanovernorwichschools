import {makeEvaluator} from './math';
import type {AngleMode} from '../types';
function splitTopLevel(s:string){let depth=0,last=0;const result:string[]=[];for(let i=0;i<s.length;i++){if('([{'.includes(s[i]))depth++;else if(')]}'.includes(s[i]))depth--;else if(s[i]===','&&depth===0){result.push(s.slice(last,i));last=i+1;}}result.push(s.slice(last));return result;}
// Normalize pasted and mobile keyboard notation before parsing.
export function normalizeGraphExpression(source:string):string {
 return source.replace(/²/g,'^2').replace(/³/g,'^3').normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g,'').replace(/[−–—]/g,'-').replace(/[×·⋅]/g,'*').replace(/÷/g,'/').replace(/≤/g,'<=').replace(/≥/g,'>=').replace(/[Хх]/g,'x').replace(/[Уу]/g,'y').replace(/(?<![A-Za-z])[XYT](?![A-Za-z])/g,c=>c.toLowerCase()).trim();
}
type Scope=Record<string,number>;
type Fn=(v:Scope)=>number;
export function compileMath(source:string,angle:AngleMode,definitions:string[]=[],nesting=0):Fn {
 if(nesting>12)throw Error('Expression nesting limit');
 source=normalizeGraphExpression(source);
 const ev=makeEvaluator(angle);
 const mean=(...a:number[])=>a.reduce((s,x)=>s+x,0)/a.length;
 Object.assign(ev.funcs,{sin:(x:number)=>Math.sin(ev.toRad(x)),cos:(x:number)=>Math.cos(ev.toRad(x)),sec:(x:number)=>1/Math.cos(ev.toRad(x)),csc:(x:number)=>1/Math.sin(ev.toRad(x)),cot:(x:number)=>1/Math.tan(ev.toRad(x)),min:Math.min,max:Math.max,mean,median:(...a:number[])=>{a.sort((x,y)=>x-y);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;},total:(...a:number[])=>a.reduce((s,x)=>s+x,0),stdev:(...a:number[])=>Math.sqrt(a.reduce((s,x)=>s+(x-mean(...a))**2,0)/(a.length-1)),mod:(a:number,b:number)=>((a%b)+b)%b,nCr:(n:number,r:number)=>{if(!Number.isSafeInteger(n)||!Number.isSafeInteger(r)||r<0||r>n||r>10000)return NaN;let a=1;const k=Math.min(r,n-r);for(let j=1;j<=k;j++)a*= (n-k+j)/j;return Math.round(a);},nPr:(n:number,r:number)=>{if(!Number.isSafeInteger(n)||!Number.isSafeInteger(r)||r<0||r>n||r>10000)return NaN;let a=1;for(let j=0;j<r;j++)a*=n-j;return a;},hypot:Math.hypot,atan2:(y:number,x:number)=>ev.fromRad(Math.atan2(y,x))});
 const erf=(x:number)=>{const sign=Math.sign(x),z=Math.abs(x),t=1/(1+.3275911*z);return sign*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-z*z));};
 const binomial=(k:number,n:number,p:number)=>{if(!Number.isInteger(n)||n<0||n>10000||p<0||p>1)return NaN;if(!Number.isInteger(k)||k<0||k>n)return 0;if(p===0)return k===0?1:0;if(p===1)return k===n?1:0;let log=k*Math.log(p)+(n-k)*Math.log1p(-p);for(let j=1;j<=Math.min(k,n-k);j++)log+=Math.log(n-j+1)-Math.log(j);return Math.exp(log);};
 const poisson=(k:number,l:number)=>{if(l<0||!Number.isFinite(l))return NaN;if(!Number.isInteger(k)||k<0||k>10000)return 0;if(l===0)return k===0?1:0;let log=k*Math.log(l)-l;for(let j=2;j<=k;j++)log-=Math.log(j);return Math.exp(log);};
 Object.assign(ev.funcs,{normalpdf:(x:number,m=0,s=1)=>s>0?Math.exp(-.5*((x-m)/s)**2)/(s*Math.sqrt(2*Math.PI)):NaN,normalcdf:(x:number,m=0,s=1)=>s>0?.5*(1+erf((x-m)/(s*Math.SQRT2))):NaN,binomialpdf:binomial,binomialcdf:(k:number,n:number,p:number)=>{if(!Number.isInteger(n)||n<0||n>1000)return NaN;let a=0;for(let j=0;j<=Math.min(n,Math.floor(k));j++)a+=binomial(j,n,p);return Math.min(1,a);},poissonpdf:poisson,poissoncdf:(k:number,l:number)=>{if(k>1000)return NaN;let a=0;for(let j=0;j<=Math.floor(k);j++)a+=poisson(j,l);return Math.min(1,a);},uniformpdf:(x:number,a=0,b=1)=>b>a?(x>=a&&x<=b?1/(b-a):0):NaN,uniformcdf:(x:number,a=0,b=1)=>b>a?Math.max(0,Math.min(1,(x-a)/(b-a))):NaN});
 const defs:Record<string,{arg:string;body:string}>={};
 for(const d of definitions){const m=d.match(/^\s*([a-z])\(([a-z])\)\s*=\s*(.+)$/);if(m)defs[m[1]]={arg:m[2],body:m[3]};}
 function parse(src:string,depth=0):Fn {
 if(depth>8)throw Error('Recursive function');
 const str=src.replace(/\s+/g,'').replace(/²/g,'^2').replace(/³/g,'^3').replace(/π/g,'pi').replace(/θ/g,'t').replace(/−/g,'-').replace(/×/g,'*').replace(/÷/g,'/').replace(/√/g,'sqrt');
 const rawTokens=str.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|log2|[a-zA-Z]+|[()+\-*/^!,%]/g)||[];
 if(rawTokens.join('')!==str)throw Error('Invalid expression');
 // Insert explicit multiplication between adjacent operands, preserving function calls.
 const tokens:string[]=[];
 for(const t of rawTokens){
   const prev=tokens[tokens.length-1];
   const ends=prev!==undefined&&(/^[a-zA-Z\d.]/.test(prev)||prev===')'||prev==='!'||prev==='%');
   const starts=/^[a-zA-Z\d.(]/.test(t);
   const call=t==='('&&prev!==undefined&&(Object.prototype.hasOwnProperty.call(ev.funcs,prev)||Object.prototype.hasOwnProperty.call(defs,prev)||['derivative','integral','sum','product'].includes(prev));
   if(ends&&starts&&!call)tokens.push('*');
   tokens.push(t);
 }
 
 let i=0;
 const atom=():Fn=>{const t=tokens[i++];if(!t)throw Error('Missing expression');if(t==='('){const f=expr(0);if(tokens[i++]!==')')throw Error('Missing )');return f;}if(/^[\d.]/.test(t)){const n=Number(t);return()=>n;}if(t in ev.consts)return()=>ev.consts[t];if(t in ev.funcs||t in defs||t==='derivative'||t==='integral'||t==='sum'||t==='product'){if(tokens[i++]!=='(')throw Error('Expected (');const f=expr(0);if(t==='integral'||t==='sum'||t==='product'){if(tokens[i++]!==',')throw Error('Expected comma');const lo=expr(0);if(tokens[i++]!==',')throw Error('Expected comma');const hi=expr(0);if(tokens[i++]!==')')throw Error('Expected )');return v=>{const a=lo(v),b=hi(v);if(t==='sum'||t==='product'){if(!Number.isFinite(a+b)||b-a>10000)return NaN;let result=t==='sum'?0:1;for(let k=Math.ceil(a);k<=Math.floor(b);k++){const n=f({...v,x:k,n:k});result=t==='sum'?result+n:result*n;}return result;}const h=(b-a)/128;let sum=0;for(let j=0;j<=128;j++)sum+=(j===0||j===128?1:j%2?4:2)*f({...v,x:a+j*h});return sum*h/3;};}const args=[f];while(tokens[i]===','){i++;args.push(expr(0));}if(tokens[i++]!==')')throw Error('Expected )');if(t==='derivative')return v=>{const x=v.x,h=1e-4*Math.max(1,Math.abs(x));return (f({...v,x:x-2*h})-8*f({...v,x:x-h})+8*f({...v,x:x+h})-f({...v,x:x+2*h}))/(12*h);};if(t in defs){const d=defs[t],body=parse(d.body,depth+1);return v=>body({...v,[d.arg]:f(v)});}return v=>ev.funcs[t](...args.map(a=>a(v)));}if(/^nexuslist[a-z]$/.test(t))return v=>v[t]??NaN;if(/^[a-z]+$/.test(t))return v=>[...t].reduce((n,k)=>n*(v[k]??NaN),1);throw Error('Unexpected token');};
 const expr=(min:number):Fn=>{let left:Fn;if(tokens[i]==='-'||tokens[i]==='+'){const neg=tokens[i++]==='-',f=expr(3);left=v=>(neg?-1:1)*f(v);}else left=atom();while(i<tokens.length){const t=tokens[i];if(t==='!'||t==='%'){i++;const a=left;left=t==='!'?v=>ev.factorial(a(v)):v=>a(v)/100;continue;}const implicit=/^[a-zA-Z\d.(]/.test(t);const op=implicit?'*':t;const p=op==='+'||op==='-'?1:op==='*'||op==='/'?2:op==='^'?4:0;if(!p||p<min)break;if(!implicit)i++;const a=left,b=expr(p+(op==='^'?0:1));left=v=>{const x=a(v),y=b(v);return op==='+'?x+y:op==='-'?x-y:op==='*'?x*y:op==='/'?x/y:x**y;};}return left;};
 const f=expr(0);if(i!==tokens.length)throw Error('Unexpected token');return f;
 }
 const piece=source.trim().match(/^\{(.+)\}$/);if(piece){const branches=splitTopLevel(piece[1]).map(b=>{const k=b.indexOf(':');if(k<0)return {test:(_:Scope)=>true,value:compileMath(b,angle,definitions)};const parts=b.slice(0,k).split(/(<=|>=|<|>|=)/);const fs=parts.filter((_,i)=>i%2===0).map(p=>compileMath(p,angle,definitions));return {test:(v:Scope)=>parts.filter((_,i)=>i%2===1).every((op,i)=>{const a=fs[i](v),b=fs[i+1](v);return op==='<'?a<b:op==='>'?a>b:op==='<='?a<=b:op==='>='?a>=b:a===b;}),value:compileMath(b.slice(k+1),angle,definitions)};});return v=>branches.find(b=>b.test(v))?.value(v)??NaN;}
 // Resolve list values at evaluation time, so slider changes and variable
 // indices do not freeze at compilation. Internal placeholders carry scalar values.
 const readers:((v:Scope)=>number)[]=[];
 const slot=(read:(v:Scope)=>number)=>{if(readers.length>=26)throw Error('Too many list operations');const name='nexuslist'+String.fromCharCode(97+readers.length);readers.push(read);return name;};
 const indexed=source.replace(/([a-z])\[([^\[\]]+)\]/g,(_,name,index)=>{const at=compileMath(index,angle,definitions,nesting+1);return slot(v=>{const list=compileList(name,v,angle,definitions,0,nesting+1),i=at(v);return list&&Number.isInteger(i)&&i>=1&&i<=list.length?list[i-1]:NaN;});});
 const expanded=indexed.replace(/\b(mean|median|total|stdev|min|max)\(([a-z]|\[[^\]]+\])\)/g,(_,fn,arg)=>slot(v=>{const list=compileList(arg,v,angle,definitions,0,nesting+1);return list&&list.length?ev.funcs[fn](...list):NaN;}));
 const f=parse(expanded.replace(/\[([^\[\]]+)\]/g,'$1'));return v=>{try{if(!readers.length)return f(v);const scope={...v};readers.forEach((read,i)=>scope['nexuslist'+String.fromCharCode(97+i)]=read(v));return f(scope);}catch{return NaN;}};
}
export function compileList(source:string,vars:Scope,angle:AngleMode,defs:string[]=[],depth=0,nesting=0):number[]|null{
 if(depth>12||nesting>12)return null;
 const t=normalizeGraphExpression(source);
 const named=defs.find(d=>d.trim().startsWith(t+'=')||d.trim().startsWith(t+' ='));
 if(/^[a-z]$/.test(t)&&named)return compileList(named.slice(named.indexOf('=')+1),vars,angle,defs,depth+1,nesting);
 const fn=t.match(/^(sort|reverse|unique)\((.*)\)$/);if(fn){const a=compileList(fn[2],vars,angle,defs,depth+1,nesting);if(!a)return null;return fn[1]==='sort'?[...a].sort((x,y)=>x-y):fn[1]==='reverse'?[...a].reverse():[...new Set(a)];}
 for(const operators of ['+-','*/']){let level=0;for(let i=t.length-1;i>0;i--){const ch=t[i];if('])}'.includes(ch))level++;if('[({'.includes(ch))level--;if(level!==0||!operators.includes(ch)||'+-*/^'.includes(t[i-1]))continue;const left=t.slice(0,i),right=t.slice(i+1),a=compileList(left,vars,angle,defs,depth+1,nesting),b=compileList(right,vars,angle,defs,depth+1,nesting);if(!a&&!b)continue;try{const n=a?.length??b!.length;if(a&&b&&a.length!==b.length)return null;const x=a??Array(n).fill(compileMath(left,angle,defs,nesting+1)(vars)),y=b??Array(n).fill(compileMath(right,angle,defs,nesting+1)(vars));const out=x.map((v,j)=>ch==='+'?v+y[j]:ch==='-'?v-y[j]:ch==='*'?v*y[j]:v/y[j]);return out.every(Number.isFinite)?out:null;}catch{return null;}}}
 if(!t.startsWith('[')||!t.endsWith(']'))return null;
 try{const body=t.slice(1,-1),parts=body.split(/\.\.\.|…/);const evalN=(v:string)=>compileMath(v,angle,defs,nesting+1)(vars);
 if(parts.length===2){const start=parts[0].replace(/,$/,'').split(',').map(evalN),end=evalN(parts[1].replace(/^,/,'')),a=start[0],step=start.length>1?start[1]-a:1;if(!Number.isFinite(a+step+end)||step===0)return null;const count=Math.floor((end-a)/step+1e-10)+1;if(count<0||count>10000)return null;return Array.from({length:count},(_,i)=>a+i*step);}
 const items:string[]=[];let level=0,last=0;for(let i=0;i<body.length;i++){if(body[i]==='(')level++;if(body[i]===')')level--;if(body[i]===','&&level===0){items.push(body.slice(last,i));last=i+1;}}if(body.trim())items.push(body.slice(last));const values=items.map(evalN);return values.every(Number.isFinite)?values:null;
 }catch{return null;}
}
type Plot={kind:'points';points:[number,number][]}|{kind:'param';at:(t:number)=>[number,number];min:number;max:number}|{kind:'explicit';at:(x:number)=>number;op:string}|{kind:'implicit';at:(x:number,y:number)=>number;op:string};
function split(s:string){let depth=0;for(let i=0;i<s.length;i++){if('([{'.includes(s[i]))depth++;if(')]}'.includes(s[i]))depth--;if(s[i]===','&&depth===0)return [s.slice(0,i),s.slice(i+1)];}return null;}
export function compileGraph(source:string,vars:Scope,angle:AngleMode,defs:string[]):Plot|null{
 try{let s=normalizeGraphExpression(source).replace(/θ/g,'t');if(/^\s*[a-z]\([a-z]\)\s*=/.test(s))s='y='+s.split('=').slice(1).join('=');
 const list=s.match(/^\[\s*(\(.*\))\s*\]$/);if(list){const points:[number,number][]=[];for(const item of splitTopLevel(list[1])){const t=item.trim();if(!t.startsWith('(')||!t.endsWith(')'))return null;const pair=split(t.slice(1,-1));if(!pair)return null;points.push([compileMath(pair[0],angle,defs)(vars),compileMath(pair[1],angle,defs)(vars)]);}if(points.length)return {kind:'points',points};}
 const restrictions=[...s.matchAll(/\{([^{}:]+)\}/g)].map(m=>m[1]);s=s.replace(/\{[^{}:]+\}/g,'');const compile=(x:string)=>compileMath(x,angle,defs);const checks=restrictions.flatMap(r=>{const parts=r.split(/(<=|>=|<|>)/);const out:((v:Scope)=>boolean)[]=[];for(let i=1;i<parts.length;i+=2){const a=compile(parts[i-1]),b=compile(parts[i+1]),op=parts[i];out.push(v=>op==='<'?a(v)<b(v):op==='>'?a(v)>b(v):op==='<='?a(v)<=b(v):a(v)>=b(v));}return out;});const ok=(v:Scope)=>checks.every(f=>f(v));
 if(s.startsWith('(')&&s.endsWith(')')){const pair=split(s.slice(1,-1));if(pair){const lx=compileList(pair[0],vars,angle,defs),ly=compileList(pair[1],vars,angle,defs);if(lx||ly){const a=lx||[compile(pair[0])(vars)],b=ly||[compile(pair[1])(vars)];return {kind:'points',points:Array.from({length:lx&&ly?Math.min(a.length,b.length):Math.max(a.length,b.length)},(_,i)=>[a[lx?i:0],b[ly?i:0]])};}const a=compile(pair[0]),b=compile(pair[1]);if(/\bt\b/.test(s))return {kind:'param',min:0,max:2*Math.PI,at:t=>{const v={...vars,t};return ok(v)?[a(v),b(v)]:[NaN,NaN];}};return {kind:'points',points:[[a(vars),b(vars)]]};}}
 if(/^r\s*=/.test(s)){const f=compile(s.split('=')[1]);return {kind:'param',min:0,max:angle==='deg'?360:2*Math.PI,at:t=>{const v={...vars,t},r=f(v),theta=angle==='deg'?t*Math.PI/180:t;return ok(v)?[r*Math.cos(theta),r*Math.sin(theta)]:[NaN,NaN];}};}
 const m=s.match(/^(.*?)\s*(<=|>=|=|<|>)\s*(.+)$/);
 if(!m||m[1].trim()==='y'&&!/\by\b/.test(m[3])){const f=compile(m?m[3]:s);if(!m&&!/[x]/.test(s))return null;return {kind:'explicit',op:m?m[2]:'=',at:x=>{const v={...vars,x};const y=f(v);return ok({...v,y})?y:NaN;}};}
 const a=compile(m[1]),b=compile(m[3]);return {kind:'implicit',op:m[2],at:(x,y)=>{const v={...vars,x,y};return ok(v)?a(v)-b(v):NaN;}};
 }catch{return null;}
}
