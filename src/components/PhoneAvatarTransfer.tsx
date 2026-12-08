import {useEffect,useState,useRef,useMemo} from 'react';
import {createPortal} from 'react-dom';
import {ArrowRight,Camera,Check,Clock3,ImagePlus,Loader2,ShieldCheck,Smartphone,X} from 'lucide-react';
import NexusLogo from './NexusLogo';
import {transfer} from '../lib/avatarTransfer';
import {prepareAvatar,validAvatar} from '../lib/profileAvatar';
import {qrMatrix} from '../lib/avatarQr';

const primary="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3.5 text-sm font-bold text-[#171717] transition hover:bg-neutral-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40";
const secondary="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-medium text-white transition hover:bg-white/10 disabled:opacity-40";

export function PhoneAvatarUpload({token}:{token:string}){
 const [image,setImage]=useState<string|null>(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
 const fileRef=useRef<HTMLInputElement>(null);
 return <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden px-6 py-12 text-white" style={{background:'radial-gradient(ellipse at 50% 0%, #303030 0%, #171717 42%, #0d0d0d 85%)',color:'#fff'}}>
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{backgroundImage:'linear-gradient(#ffffff 1px, transparent 1px), linear-gradient(90deg, #ffffff 1px, transparent 1px)',backgroundSize:'48px 48px',maskImage:'linear-gradient(to bottom, black, transparent 85%)'}}/>
  <div className="rise-in relative w-full max-w-[380px]">
   <div className="mb-8 flex flex-col items-center text-center"><div className="mb-5 rounded-3xl border border-white/10 bg-white/5 p-4" style={{boxShadow:'0 0 48px #ffffff14'}}><NexusLogo size={52} color="#fff"/></div><h1 className="text-4xl font-bold tracking-tight">Nexus</h1><p className="mt-2 text-sm text-white/50">Your AI workspace.</p></div>
   <section className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 text-center sm:p-8" style={{boxShadow:'0 24px 80px #0006',backdropFilter:'blur(20px)'}}>
    <div className="mb-3 flex items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-white/60"><ShieldCheck size={13}/> Secure photo transfer</div>
    {done?<><div className="mx-auto my-5 flex h-20 w-20 items-center justify-center rounded-full border border-white/15 bg-white/10"><Check size={36}/></div><h2 className="text-xl font-bold">Picture sent</h2><p className="mt-2 text-sm leading-relaxed text-white/55">Your picture is ready on your computer. You can close this page.</p></>:<>
    <h2 className="text-xl font-bold tracking-tight">Upload your profile picture</h2><p className="mt-2 text-sm leading-relaxed text-white/55">Choose a photo from your iPhone to send to Nexus.</p>
    <input ref={fileRef} type="file" accept="image/*" disabled={busy} className="hidden" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;setBusy(true);setStatus('');setImage(null);try{setImage(await prepareAvatar(file));}catch(err){setStatus(err instanceof Error?err.message:'Could not read picture');}finally{setBusy(false);}}}/>
    <button type="button" aria-label={image?'Change selected photo':'Choose a photo'} disabled={busy} onClick={()=>fileRef.current?.click()} className="mx-auto my-6 flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-dashed border-white/25 bg-white/5 text-white/60 transition hover:bg-white/10">{image?<img src={image} alt="Profile picture preview" className="h-full w-full object-cover"/>:<ImagePlus size={32}/>}</button>
    <div className="space-y-3"><button type="button" className={secondary+' w-full'} disabled={busy} onClick={()=>fileRef.current?.click()}><Camera size={16}/>{image?'Choose another photo':'Choose photo'}</button><button type="button" className={primary} disabled={!image||busy} onClick={async()=>{setBusy(true);setStatus('');try{await transfer('upload',token,image!);setDone(true);setImage(null);}catch(err){setStatus(err instanceof Error?err.message:'Upload failed');}finally{setBusy(false);}}}>{busy?<><Loader2 size={16} className="animate-spin"/> Working…</>:<>Send picture <ArrowRight size={16}/></>}</button></div>
    <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-white/40"><Clock3 size={13}/> Link expires after five minutes</p></>}
    {status&&<p role="status" className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3 text-sm text-white/80">{status}</p>}
   </section><p className="mt-7 text-center text-xs tracking-wide text-white/30">NEXUS · AI WORKSPACE</p>
  </div>
 </main>;
}

export function PhoneAvatarTransfer({onSave}:{onSave:(image:string|null)=>Promise<void>}){
 const [token,setToken]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[remaining,setRemaining]=useState(300);
 const saveRef=useRef(onSave);saveRef.current=onSave;
 const dialogRef=useRef<HTMLDialogElement>(null),triggerRef=useRef<HTMLButtonElement>(null);
 const cancel=()=>{if(token)void transfer('cancel',token).catch(()=>{});setToken('');};
 useEffect(()=>{if(!token)return;let alive=true,working=false;const until=Date.now()+300000;const tick=async()=>{if(!alive||working)return;if(Date.now()>until){setToken('');setNotice('Code expired. Generate a new one.');return;}working=true;try{const res=await transfer('poll',token);const img=validAvatar(res.image);if(img&&alive){await saveRef.current(img);await transfer('cancel',token).catch(()=>{});if(alive){setToken('');setNotice('Profile picture saved!');}}}catch(e){if(alive&&e instanceof Error&&/expired|Sign in/.test(e.message)){setToken('');setNotice(e.message);}}finally{working=false;}};const timer=setInterval(tick,2000);return()=>{alive=false;clearInterval(timer);};},[token]);
 useEffect(()=>{if(!token)return;const dialog=dialogRef.current;if(!dialog)return;const focused=triggerRef.current;dialog.showModal();const until=Date.now()+300000;const interval=setInterval(()=>setRemaining(Math.max(0,Math.ceil((until-Date.now())/1000))),1000);return()=>{clearInterval(interval);dialog.close();focused?.focus();};},[token]);
 const matrix=useMemo(()=>token?qrMatrix(window.location.origin+import.meta.env.BASE_URL+'#avatar-upload='+token):null,[token]);
 return <div className="space-y-2"><button ref={triggerRef} className="btn-ghost" disabled={busy||!!token} onClick={async()=>{setBusy(true);setNotice('');try{const res=await transfer('create');if(!/^[a-f0-9]{64}$/.test(res.token))throw Error('Invalid transfer code');setRemaining(300);setToken(res.token);}catch(e){setNotice(e instanceof Error?e.message:'Could not start transfer');}finally{setBusy(false);}}}><Smartphone size={15}/>{busy?'Creating code…':'Upload from iPhone'}</button>
 {matrix&&createPortal(<dialog ref={dialogRef} aria-labelledby="nexus-phone-transfer-title" onCancel={e=>{e.preventDefault();cancel();}} onClick={e=>{if(e.target===e.currentTarget){const b=e.currentTarget.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)cancel();}}} className="m-auto max-h-[90dvh] w-[calc(100%-32px)] max-w-[420px] overflow-y-auto rounded-3xl border border-white/15 p-0 text-white backdrop:bg-black/70 backdrop:backdrop-blur-sm" style={{background:'radial-gradient(ellipse at 50% 0%, #303030, #171717 65%)',color:'#fff',boxShadow:'0 24px 90px #0009'}}>
  <div className="relative px-6 pb-6 pt-8 text-center sm:px-8">
   <button type="button" autoFocus aria-label="Close transfer" onClick={cancel} className="absolute right-4 top-4 rounded-xl p-2 text-white/60 hover:bg-white/10 hover:text-white"><X size={19}/></button>
   <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5"><NexusLogo size={32} color="#fff"/></div>
   <h2 id="nexus-phone-transfer-title" className="text-xl font-bold tracking-tight">Upload from iPhone</h2><p className="mx-auto mt-2 max-w-[280px] text-sm leading-relaxed text-white/55">Open your iPhone camera and scan the code below to select a photo.</p>
   <div className="mx-auto my-5 w-fit rounded-2xl bg-white p-1 shadow-lg"><svg viewBox="0 0 57 57" width="228" height="228" shapeRendering="crispEdges" role="img" aria-label="Scan to upload picture" className="block max-w-full"><rect width="57" height="57" fill="white"/><path fill="black" d={matrix.flatMap((row,y)=>row.map((v,x)=>v?'M'+(x+4)+' '+(y+4)+'h1v1h-1z':'')).join('')}/></svg></div>
   <div className="flex items-center justify-center gap-2 text-sm text-white/80"><Loader2 size={15} className="animate-spin"/> Waiting for your phone…</div>
   <div className="mt-2 flex items-center justify-center gap-1.5 text-xs tabular-nums text-white/45"><Clock3 size={12}/> Expires in {Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')}</div>
   <div className="mt-6 border-t border-white/10 pt-4"><p className="mb-4 flex items-center justify-center gap-1.5 text-xs text-white/45"><ShieldCheck size={13}/> Private, one-time transfer</p><button className={secondary+' w-full'} onClick={cancel}>Cancel</button></div>
  </div></dialog>,document.body)}
 {notice&&<p role="status" className="text-xs">{notice}</p>}</div>;
}
