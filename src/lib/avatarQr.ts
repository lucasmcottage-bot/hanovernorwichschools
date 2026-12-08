export function qrMatrix(value:string):boolean[][]{
 const n=49,bytes=new TextEncoder().encode(value);if(bytes.length>192)throw Error('Upload link too long');
 const bits:number[]=[];const put=(v:number,k:number)=>{for(let i=k-1;i>=0;i--)bits.push((v>>>i)&1);};
 put(4,4);put(bytes.length,8);for(const b of bytes)put(b,8);put(0,Math.min(4,1552-bits.length));while(bits.length%8)bits.push(0);
 const data:number[]=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));while(data.length<194)data.push(data.length%2===Math.ceil(bits.length/8)%2?236:17);
 const mul=(a:number,b:number)=>{let v=0;while(b){if(b&1)v^=a;b>>=1;a<<=1;if(a&256)a^=285;}return v;};
 let poly=[1],root=1;for(let i=0;i<24;i++){const p=Array(poly.length+1).fill(0);poly.forEach((x,j)=>{p[j]^=x;p[j+1]^=mul(x,root);});poly=p;root=mul(root,2);}
 const blocks=[data.slice(0,97),data.slice(97)];const ecc=blocks.map(b=>{const rem=[...b,...Array(24).fill(0)];for(let i=0;i<97;i++){const v=rem[i];for(let j=0;j<poly.length;j++)rem[i+j]^=mul(poly[j],v);}return rem.slice(97);});
 const code:number[]=[];for(let i=0;i<97;i++)for(const b of blocks)code.push(b[i]);for(let i=0;i<24;i++)for(const b of ecc)code.push(b[i]);
 const m=Array.from({length:n},()=>Array(n).fill(false)),used=Array.from({length:n},()=>Array(n).fill(false));const set=(x:number,y:number,v:boolean)=>{if(x>=0&&y>=0&&x<n&&y<n){m[y][x]=v;used[y][x]=true;}};
 for(let i=0;i<n;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
 for(const [cx,cy] of [[3,3],[n-4,3],[3,n-4]])for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy));set(cx+dx,cy+dy,d!==2&&d!==4);}
 for(const cy of [6,24,42])for(const cx of [6,24,42]){if((cx===6&&cy===6)||(cx===42&&cy===6)||(cx===6&&cy===42))continue;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(cx+dx,cy+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);}
 let ver=8;for(let i=0;i<12;i++)ver=(ver<<1)^((ver>>>11)*0x1f25);ver|=8<<12;for(let i=0;i<18;i++){const b=!!((ver>>>i)&1),a=n-11+i%3,c=Math.floor(i/3);set(a,c,b);set(c,a,b);}
 const fmt=0x77c4;for(let i=0;i<6;i++)set(8,i,!!(fmt>>i&1));set(8,7,!!(fmt>>6&1));set(8,8,!!(fmt>>7&1));set(7,8,!!(fmt>>8&1));for(let i=9;i<15;i++)set(14-i,8,!!(fmt>>i&1));for(let i=0;i<8;i++)set(n-1-i,8,!!(fmt>>i&1));for(let i=8;i<15;i++)set(8,n-15+i,!!(fmt>>i&1));set(8,n-8,true);
 let k=0;for(let right=n-1;right>=1;right-=2){if(right===6)right=5;for(let v=0;v<n;v++){const y=((right+1)&2)===0?n-1-v:v;for(let j=0;j<2;j++){const x=right-j;if(!used[y][x]){m[y][x]=Boolean(((code[k>>>3]||0)>>(7-(k&7))&1)^((x+y)%2===0?1:0));k++;}}}}return m;
}
