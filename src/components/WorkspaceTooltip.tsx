import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';

const DELAY=100;
export default function WorkspaceTooltip(){
 const [tip,setTip]=useState<{label:string;x:number;y:number;above:boolean}|null>(null);
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  let target:HTMLElement|null=null;
  const clear=()=>{if(timer!==undefined)clearTimeout(timer);timer=undefined;target=null;setTip(null);};
  const find=(e:Event)=>(e.target instanceof Element?e.target.closest<HTMLElement>('[data-nexus-tooltip]'):null);
  const start=(el:HTMLElement|null)=>{if(el===target)return;clear();if(!el)return;target=el;timer=setTimeout(()=>{
   if(target!==el||!el.isConnected)return;
   const rect=el.getBoundingClientRect();const label=el.dataset.nexusTooltip;
   if(label)setTip({label,x:Math.max(12,Math.min(window.innerWidth-12,rect.left+rect.width/2)),y:rect.bottom+44>window.innerHeight?rect.top-8:rect.bottom+8,above:rect.bottom+44>window.innerHeight});
  },DELAY);};
  const over=(e:PointerEvent)=>{if(e.pointerType==='mouse'||e.pointerType==='pen')start(find(e));};
  const out=(e:PointerEvent)=>{if(target&&(!(e.relatedTarget instanceof Node)||!target.contains(e.relatedTarget)))clear();};
  const focus=(e:FocusEvent)=>{const el=find(e);if(el?.matches(':focus-visible'))start(el);};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')clear();};
  document.addEventListener('pointerover',over);document.addEventListener('pointerout',out);document.addEventListener('pointerdown',clear);document.addEventListener('focusin',focus);document.addEventListener('focusout',clear);document.addEventListener('keydown',key);document.addEventListener('scroll',clear,true);window.addEventListener('resize',clear);window.addEventListener('blur',clear);
  return()=>{if(timer!==undefined)clearTimeout(timer);document.removeEventListener('pointerover',over);document.removeEventListener('pointerout',out);document.removeEventListener('pointerdown',clear);document.removeEventListener('focusin',focus);document.removeEventListener('focusout',clear);document.removeEventListener('keydown',key);document.removeEventListener('scroll',clear,true);window.removeEventListener('resize',clear);window.removeEventListener('blur',clear);};
 },[]);
 return tip?createPortal(<div aria-hidden="true" className={"nexus-hover-tooltip "+(tip.above?"above":"below")} style={{left:tip.x,top:tip.y,transform:tip.above?'translate(-50%,-100%)':'translateX(-50%)'}}>{tip.label}</div>,document.body):null;
}
