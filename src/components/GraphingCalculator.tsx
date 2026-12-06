import {useState,useEffect,useRef,useMemo} from 'react';
import {Plus,X,Home,Minus,Settings,Undo2,Redo2,Keyboard} from 'lucide-react';
import {evaluate} from '../lib/math';
import {compileGraph} from '../lib/graphEngine';
import type {AngleMode} from '../types';
type Expr={id:string;text:string;visible:boolean;color:string};
const colors=['#c74440','#2d70b3','#388c46','#6042a6','#e58b22','#222222'];
const make=(text='',i=0):Expr=>({id:crypto.randomUUID(),text,visible:true,color:colors[i%colors.length]});
const initial=()=>{try{const a=JSON.parse(localStorage.getItem('nexus:graphs')||'null');if(Array.isArray(a)&&a.length)return a as Expr[];}catch{}return [make()];};
function calc(s:string,vars:Record<string,number>,angle:AngleMode){try{return evaluate(s.replace(/²/g,'^2').replace(/³/g,'^3').replace(/(\d)(?=[a-z])/gi,'$1*').replace(/\b([a-z])\b/g,(m)=>m in vars?'('+vars[m]+')':m).replace(/(\d|\))(?=\()/g,'$1*'),angle);}catch{return NaN;}}
export default function Calculator({initialExpr}:{initialExpr?:string}){
 const [rows,setRows]=useState<Expr[]>(()=>initialExpr?[make(initialExpr)]:initial());
 const [past,setPast]=useState<Expr[][]>([]),[future,setFuture]=useState<Expr[][]>([]);
 const [angle,setAngle]=useState<AngleMode>('rad'),[grid,setGrid]=useState(true),[settings,setSettings]=useState(false),[keyboard,setKeyboard]=useState(false),[active,setActive]=useState('');
 const [view,setView]=useState({x:0,y:0,scale:45});
 const [size,setSize]=useState({w:800,h:600});
 const [cursor,setCursor]=useState<{x:number;y:number}|null>(null);
 const canvas=useRef<HTMLCanvasElement>(null),drag=useRef<{x:number;y:number;cx:number;cy:number}|null>(null);
 const change=(next:Expr[])=>{setPast(p=>[...p.slice(-49),rows]);setFuture([]);setRows(next.length?next:[make()]);};
 const edit=(id:string,text:string)=>change(rows.map(r=>r.id===id?{...r,text}:r));
 const add=()=>{const r=make('',rows.length);change([...rows,r]);setActive(r.id);};
 useEffect(()=>{localStorage.setItem('nexus:graphs',JSON.stringify(rows));},[rows]);
 useEffect(()=>{const el=canvas.current;if(!el)return;const parent=el.parentElement!;const resize=()=>setSize({w:parent.clientWidth,h:parent.clientHeight});resize();const o=new ResizeObserver(resize);o.observe(parent);return()=>o.disconnect();},[]);
 const vars=useMemo(()=>{const v:Record<string,number>={};for(const r of rows){const m=r.text.match(/^\s*([a-qs-wz])\s*=\s*(.+)$/);if(m){const n=calc(m[2],v,angle);if(Number.isFinite(n))v[m[1]]=n;}}return v;},[rows,angle]);
 useEffect(()=>{
 const el=canvas.current;if(!el)return;const {w,h}=size;if(!w||!h)return;const d=window.devicePixelRatio||1;el.width=w*d;el.height=h*d;const c=el.getContext('2d');if(!c)return;c.scale(d,d);const css=getComputedStyle(el);const fg=css.color;const ox=w/2-view.x*view.scale,oy=h/2+view.y*view.scale,S=view.scale;const X=(x:number)=>ox+x*S,Y=(y:number)=>oy-y*S;
 const raw=70/S,pow=10**Math.floor(Math.log10(raw)),step=([1,2,5,10].find(n=>n*pow>=raw)||10)*pow;
 c.font='12px Arial';c.fillStyle=fg;c.strokeStyle=fg;
 for(let x=Math.ceil(-ox/S/step)*step;x<(w-ox)/S;x+=step){const px=X(x);if(grid){c.globalAlpha=.12;c.beginPath();c.moveTo(px,0);c.lineTo(px,h);c.stroke();}c.globalAlpha=.8;if(Math.abs(x)>step/100)c.fillText(String(+x.toPrecision(6)),px+3,Math.max(14,Math.min(h-4,oy+15)));}
 for(let y=Math.ceil((oy-h)/S/step)*step;y<oy/S;y+=step){const py=Y(y);if(grid){c.globalAlpha=.12;c.beginPath();c.moveTo(0,py);c.lineTo(w,py);c.stroke();}c.globalAlpha=.8;if(Math.abs(y)>step/100)c.fillText(String(+y.toPrecision(6)),Math.max(3,Math.min(w-45,ox+5)),py-4);}
 c.globalAlpha=1;c.lineWidth=1.3;c.beginPath();c.moveTo(ox,0);c.lineTo(ox,h);c.moveTo(0,oy);c.lineTo(w,oy);c.stroke();
 for(const r of rows){if(!r.visible||!r.text.trim()||/^\s*[a-qs-wz]\s*=/.test(r.text))continue;const t=r.text.trim();c.strokeStyle=r.color;c.fillStyle=r.color;c.lineWidth=2.5;
 const plot=compileGraph(t,vars,angle,rows.map(q=>q.text));if(!plot)continue;
 const path=(samples: [number,number][])=>{c.beginPath();let prev:[number,number]|null=null;for(const [x,y] of samples){const px=X(x),py=Y(y);if(!Number.isFinite(px)||!Number.isFinite(py)||Math.abs(px)>1e7||Math.abs(py)>1e7){prev=null;continue;}if(!prev||Math.hypot(px-prev[0],py-prev[1])>Math.max(w,h)*1.5)c.moveTo(px,py);else c.lineTo(px,py);prev=[px,py];}c.stroke();};
 if(plot.kind==='points'){for(const [x,y] of plot.points){if(Number.isFinite(x)&&Number.isFinite(y)){c.beginPath();c.arc(X(x),Y(y),4,0,Math.PI*2);c.fill();}}continue;}
 if(plot.kind==='param'){path(Array.from({length:1201},(_,i)=>plot.at(plot.min+(plot.max-plot.min)*i/1200)));continue;}
 if(plot.kind==='explicit'){const samples:[number,number][]=[];for(let px=0;px<=w;px++){const x=(px-ox)/S,y=plot.at(x);samples.push([x,y]);if(plot.op!=='='&&Number.isFinite(y)){c.globalAlpha=.12;const py=Math.max(0,Math.min(h,Y(y)));if(plot.op.startsWith('<'))c.fillRect(px,py,1,h-py);else c.fillRect(px,0,1,py);c.globalAlpha=1;}}c.setLineDash(['<','>'].includes(plot.op)?[5,4]:[]);path(samples);c.setLineDash([]);continue;}
 const cell=8,nx=Math.ceil(w/cell),ny=Math.ceil(h/cell);const values=Array.from({length:ny+1},(_,j)=>Array.from({length:nx+1},(_,i)=>plot.at((i*cell-ox)/S,(oy-j*cell)/S)));
 c.beginPath();for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=values[j][i],b=values[j][i+1],d=values[j+1][i],e=values[j+1][i+1];if(![a,b,d,e].every(Number.isFinite))continue;const px=i*cell,py=j*cell;if(plot.op!=='='&&(plot.op.startsWith('<')?(a+b+d+e)<0:(a+b+d+e)>0)){c.globalAlpha=.12;c.fillRect(px,py,cell,cell);c.globalAlpha=1;}const hits:[number,number][]=[];const edge=(v:number,z:number,x:number,y:number,dx:number,dy:number)=>{if((v<0)!==(z<0)){const f=v/(v-z);hits.push([x+dx*f,y+dy*f]);}};edge(a,b,px,py,cell,0);edge(b,e,px+cell,py,0,cell);edge(e,d,px+cell,py+cell,-cell,0);edge(d,a,px,py+cell,0,-cell);for(let k=0;k+1<hits.length;k+=2){c.moveTo(...hits[k]);c.lineTo(...hits[k+1]);}}c.stroke();

 }
 },[rows,vars,angle,grid,view,size]);
 const zoom=(f:number)=>setView(v=>({...v,scale:Math.min(100000,Math.max(.02,v.scale*f))}));
 const button='rounded-md border px-2 py-2 hover:opacity-75';
 return <div className="flex h-full min-h-[500px] flex-col" style={{background:'var(--surface)',color:'var(--text)'}}>
 <header className="flex items-center gap-3 border-b px-4 py-3"><span className="text-lg font-semibold">Nexus Graphing Calculator</span><button className="ml-auto text-xs underline" onClick={()=>{const a=document.createElement("a");a.download="nexus-graph.png";a.href=canvas.current?.toDataURL()||"";a.click();}}>Export PNG</button><span className="text-xs opacity-60">Saved on this device</span></header>
 <div className="flex min-h-0 flex-1 flex-col md:flex-row">
 <aside className="flex min-h-0 max-h-[40%] flex-col border-b md:max-h-none md:w-[340px] md:shrink-0 md:border-b-0 md:border-r">
 <div className="flex items-center gap-2 border-b p-2"><button title="Add expression" className={button} onClick={add}><Plus size={19}/></button><button title="Undo" className={button} disabled={!past.length} onClick={()=>{if(!past.length)return;setFuture(f=>[rows,...f]);setRows(past[past.length-1]);setPast(p=>p.slice(0,-1));}}><Undo2 size={18}/></button><button title="Redo" className={button} disabled={!future.length} onClick={()=>{if(!future.length)return;setPast(p=>[...p,rows]);setRows(future[0]);setFuture(f=>f.slice(1));}}><Redo2 size={18}/></button><button className={button+' ml-auto'} onClick={()=>setKeyboard(k=>!k)} title="Math keyboard"><Keyboard size={18}/></button></div>
 <div className="flex-1 overflow-y-auto">{rows.map((r,i)=>{const m=r.text.match(/^\s*([a-qs-wz])\s*=/);const n=m?vars[m[1]]:undefined;const result=calc(r.text,vars,angle);return <div key={r.id} className="border-b p-3" style={{borderLeft:active===r.id?'3px solid var(--accent)':'3px solid transparent'}}><div className="flex items-center gap-2"><span className="text-xs opacity-50">{i+1}</span><button title="Toggle graph" onClick={()=>change(rows.map(q=>q.id===r.id?{...q,visible:!q.visible}:q))} className="h-7 w-7 shrink-0 rounded-full border" style={{background:r.visible?r.color:'transparent',borderColor:r.color}}/><input aria-label={'Expression '+(i+1)} value={r.text} onFocus={()=>setActive(r.id)} onChange={e=>edit(r.id,e.target.value)} onKeyDown={e=>{if(e.key==='Enter')add();}} placeholder="e.g. y=x^2" className="min-w-0 flex-1 bg-transparent font-serif text-xl outline-none"/><button title="Delete expression" onClick={()=>change(rows.filter(q=>q.id!==r.id))}><X size={16}/></button></div>{n!==undefined&&<div className="mt-2 flex items-center gap-2 pl-8"><input aria-label="Variable slider" type="range" min={Math.min(-10,n)} max={Math.max(10,n)} step=".1" value={n} onChange={e=>edit(r.id,m![1]+'='+e.target.value)} className="w-full"/><span className="text-xs">{n}</span></div>}{!m&&Number.isFinite(result)&&r.text.trim()&&<div className="text-right text-sm opacity-70">= {+result.toPrecision(10)}</div>}</div>;})}<button className="w-full p-4 text-left text-sm opacity-60" onClick={add}>+ Add expression</button></div>
 {keyboard&&<div className="grid grid-cols-5 gap-1 border-t p-2">{['7','8','9','/','sin(','4','5','6','*','cos(','1','2','3','-','tan(','0','.','x','+','^','(',')','π','sqrt(','='].map(k=><button key={k} className={button} onClick={()=>{const r=rows.find(q=>q.id===active)||rows[rows.length-1];edit(r.id,r.text+k);}}>{k}</button>)}</div>}
 </aside>
 <main className="relative min-h-[320px] min-w-0 flex-1 overflow-hidden"><canvas ref={canvas} aria-label="Interactive coordinate graph" className="absolute inset-0 h-full w-full touch-none" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,cx:view.x,cy:view.y};}} onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();setCursor({x:view.x+(e.clientX-r.left-size.w/2)/view.scale,y:view.y-(e.clientY-r.top-size.h/2)/view.scale});if(drag.current){const d=drag.current;setView(v=>({...v,x:d.cx-(e.clientX-d.x)/v.scale,y:d.cy+(e.clientY-d.y)/v.scale}));}}} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} onPointerLeave={()=>setCursor(null)} onWheel={e=>zoom(e.deltaY<0?1.12:1/1.12)}/>
 <div className="absolute right-3 top-3 flex flex-col gap-2" style={{background:'var(--surface)'}}><button className={button} title="Graph settings" onClick={()=>setSettings(v=>!v)}><Settings size={20}/></button><button className={button} title="Zoom in" onClick={()=>zoom(1.4)}><Plus size={20}/></button><button className={button} title="Zoom out" onClick={()=>zoom(1/1.4)}><Minus size={20}/></button><button className={button} title="Reset view" onClick={()=>setView({x:0,y:0,scale:45})}><Home size={20}/></button></div>
 {settings&&<div className="absolute right-16 top-3 rounded-lg border p-4 shadow-lg" style={{background:'var(--surface)'}}><div className="mb-3 font-semibold">Graph settings</div><label className="flex gap-2 text-sm"><input type="checkbox" checked={grid} onChange={e=>setGrid(e.target.checked)}/> Grid</label><div className="mt-3 flex gap-2">{(['rad','deg'] as AngleMode[]).map(a=><button className={button} style={{fontWeight:a===angle?700:400}} key={a} onClick={()=>setAngle(a)}>{a}</button>)}</div></div>}
 {cursor&&<div className="absolute bottom-2 left-2 rounded px-2 py-1 text-xs" style={{background:'var(--surface)'}}>({cursor.x.toFixed(2)}, {cursor.y.toFixed(2)})</div>}
 </main></div></div>;
}
