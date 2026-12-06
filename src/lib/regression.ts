import {compileMath} from './graphEngine';
import type {AngleMode} from '../types';
export function regress(source:string,points:[number,number][],angle:AngleMode){
 const m=source.match(/^y_?1\s*~\s*(.+)$/);if(!m||points.length<2)return null;
 const body=m[1].replace(/x_?1/g,'x');
 const names=[...new Set((body.match(/[a-zA-Z]+/g)||[]).flatMap(t=>t.length===1?[t]:/^[abcdfghjklmnpqrsuvwxyz]+$/.test(t)&&!['sin','cos','tan','sqrt','abs','log','ln','exp','sinh','cosh','tanh'].includes(t)?[...t]:[]))].filter(k=>!['x','e','t'].includes(k));
 if(!names.length||names.length>8||points.length<names.length)return null;
 try{const f=compileMath(body,angle);const scope=(p:number[])=>Object.fromEntries(names.map((k,i)=>[k,p[i]]));const residual=(p:number[])=>points.map(([x,y])=>f({...scope(p),x})-y);const cost=(r:number[])=>r.reduce((s,v)=>s+v*v,0);
 let best:number[]|null=null,bestCost=Infinity;
 for(const seed of [1,.1,-1,0,2]){let p=names.map(()=>seed),lambda=.01;for(let iter=0;iter<100;iter++){const r=residual(p),c=cost(r);if(!Number.isFinite(c))break;if(c<bestCost){bestCost=c;best=[...p];}const n=p.length;const J=p.map((v,k)=>{const q=[...p],h=1e-5*(1+Math.abs(v));q[k]+=h;return residual(q).map((z,i)=>(z-r[i])/h);});const A=J.map((col,i)=>J.map((other,j)=>col.reduce((s,v,k)=>s+v*other[k],0)+(i===j?lambda:0)).concat(-col.reduce((s,v,k)=>s+v*r[k],0)));let valid=true;for(let i=0;i<n;i++){let k=i;for(let j=i+1;j<n;j++)if(Math.abs(A[j][i])>Math.abs(A[k][i]))k=j;[A[i],A[k]]=[A[k],A[i]];const d=A[i][i];if(!Number.isFinite(d)||Math.abs(d)<1e-15){valid=false;break;}for(let j=i;j<=n;j++)A[i][j]/=d;for(let k=0;k<n;k++)if(k!==i){const v=A[k][i];for(let j=i;j<=n;j++)A[k][j]-=v*A[i][j];}}if(!valid)break;const q=p.map((v,i)=>v+A[i][n]);if(cost(residual(q))<c){p=q;lambda=Math.max(1e-10,lambda/3);if(cost(residual(q))<1e-16){best=q;bestCost=cost(residual(q));break;}}else lambda*=5;if(lambda>1e12)break;}}
 if(!best)return null;const params=scope(best),mean=points.reduce((s,p)=>s+p[1],0)/points.length,ss=points.reduce((s,p)=>s+(p[1]-mean)**2,0);return {params,r2:ss?1-bestCost/ss:NaN,at:(x:number)=>f({...params,x})};
 }catch{return null;}
}
