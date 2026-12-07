import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Sun, Cloud, CloudRain, CloudSnow, CloudFog, CloudLightning, Plus, MessageSquare, Settings, Trash2, Pencil, Check, X, Snowflake, Pin, Folder, FolderPlus, MoreHorizontal, ChevronRight, ChevronDown,
} from 'lucide-react';
import type { Conversation, ThemeMode } from '../types';
import NexusLogo from './NexusLogo';

interface Props {
  conversations: Conversation[];
  activeId: string | null;
  folders: string[];
  onCreateFolder: (name: string) => void;
  onRemoveFolder: (name: string) => void;
  onMove: (id: string, folder?: string) => void;
  onPin: (id: string) => void;
  view: 'chat' | 'calculator' | 'graphing' | 'settings' | 'school';
  theme: ThemeMode;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onNavigate: (view: 'chat' | 'calculator' | 'graphing' | 'settings' | 'school') => void;
  onClose: () => void;
}

export default function Sidebar({
  conversations, activeId, view, theme, folders, onCreateFolder, onRemoveFolder, onMove, onPin,
  onSelect, onNewChat, onRename, onDelete, onNavigate, onClose,
}: Props) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const [city, setCity] = useState(() => {try{return localStorage.getItem('nexus:weather-city') || 'Hanover, NH';}catch{return 'Hanover, NH';}});
  const [weather, setWeather] = useState('Loading weather…');
  const [quota, setQuota] = useState<{dailyUsed:number;dailyLimit:number}|null>(null);
  useEffect(()=>{
    let active=true;
    const refresh=async()=>{try{const r=await fetch(import.meta.env.VITE_SUPABASE_URL+'/functions/v1/gemini-chat',{cache:'no-store'});if(!r.ok)throw Error();const q=await r.json();if(active)setQuota(typeof q.dailyUsed==='number' && q.dailyLimit>0?q:null);}catch{if(active)setQuota(null);}};
    void refresh();const timer=window.setInterval(refresh,15000);return()=>{active=false;window.clearInterval(timer);};
  },[]);
  const remaining=quota?Math.max(0,quota.dailyLimit-quota.dailyUsed):0;
  const percent=quota?remaining/quota.dailyLimit*100:0;
  const [weatherCode, setWeatherCode] = useState(-1);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const query = city.split(',')[0].trim();
        const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=20&name=' + encodeURIComponent(query));
        if (!r.ok) throw Error();
        const places = (await r.json()).results ?? [];
        const place = city === 'Hanover, NH' ? places.find((p: {admin1?:string;country_code?:string}) => p.admin1 === 'New Hampshire' && p.country_code === 'US') : places[0];
        if (!place) throw Error();
        const w = await fetch('https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({latitude:String(place.latitude),longitude:String(place.longitude),current:'temperature_2m,weather_code',temperature_unit:'fahrenheit'}));
        if (!w.ok) throw Error();
        const current = (await w.json()).current;
        const code = current.weather_code;
        const condition = code === 0 ? 'Clear' : code <= 3 ? 'Cloudy' : code <= 48 ? 'Fog' : code >= 95 ? 'Storm' : (code >= 71 && code <= 77 || code >= 85 && code <= 86) ? 'Snow' : 'Rain';
        if(active) setWeatherCode(code);
        if(active) setWeather(place.name + ' · ' + Math.round(current.temperature_2m) + '°F · ' + condition);
      } catch { if(active) setWeather('Weather unavailable'); }
    };
    void refresh();
    const timer = window.setInterval(refresh, 900000);
    return () => { active = false; window.clearInterval(timer); };
  }, [city]);
  const WeatherIcon = weatherCode === 0 ? Sun : weatherCode <= 3 ? Cloud : weatherCode <= 48 ? CloudFog : weatherCode >= 95 ? CloudLightning : (weatherCode >= 71 && weatherCode <= 77 || weatherCode >= 85 && weatherCode <= 86) ? CloudSnow : CloudRain;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [menuId, setMenuId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const allFolders = Array.from(new Set([...folders, ...conversations.flatMap(c => c.folder ? [c.folder] : [])]));
  const sorted = [...conversations].sort((a,b) => b.updatedAt - a.updatedAt);
  const createFolder = () => {
    const name = window.prompt('Folder name')?.trim().slice(0, 60);
    if (name) onCreateFolder(name);
    return name;
  };

  const submitRename = (id: string) => {
    const t = draft.trim();
    if (t) onRename(id, t);
    setEditingId(null);
  };

  const navItem = (v: 'chat' | 'calculator' | 'graphing' | 'settings' | 'school', icon: React.ReactNode, label: string) => (
    <button
      onClick={() => { onNavigate(v); onClose(); }}
      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors"
      style={view === v
        ? { background: 'var(--bg-tertiary)', color: 'var(--text)' }
        : { color: 'var(--text-secondary)' }}
      onMouseEnter={(e) => { if (view !== v) e.currentTarget.style.background = 'var(--bg-tertiary)'; }}
      onMouseLeave={(e) => { if (view !== v) e.currentTarget.style.background = 'transparent'; }}
    >
      {icon} {label}
    </button>
  );

  const hold=useRef<{timer:ReturnType<typeof setTimeout>;x:number;y:number}|null>(null);
  const held=useRef(false);
  const cancelHold=()=>{if(hold.current)clearTimeout(hold.current.timer);hold.current=null;};
  useEffect(()=>()=>{if(hold.current)clearTimeout(hold.current.timer);},[]);
  const renderChat = (c: Conversation) => (
<li key={c.id}>
                {editingId === c.id ? (
                  <div className="flex items-center gap-1 rounded-xl px-2 py-1.5" style={{ background: 'var(--bg-tertiary)' }}>
                    <input
                      autoFocus
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') submitRename(c.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                      style={{ color: 'var(--text)' }}
                    />
                    <button className="btn-ghost p-1" onClick={() => submitRename(c.id)}><Check size={13} /></button>
                    <button className="btn-ghost p-1" onClick={() => setEditingId(null)}><X size={13} /></button>
                  </div>
                ) : (
                  <div
                    className="group flex items-center gap-1 rounded-xl pr-1 transition-colors"
                    style={activeId === c.id && view === 'chat'
                      ? { background: 'var(--bg-tertiary)' }
                      : undefined}
                  >
                    <button
                      title={c.messages.find(m=>m.role==='user')?.content.slice(0,180)||c.title}
                      onContextMenu={e=>{e.preventDefault();setMenuId(c.id);}}
                      onPointerDown={e=>{held.current=false;if(e.pointerType!=='touch')return;cancelHold();hold.current={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{held.current=true;setMenuId(c.id);},550)};}}
                      onPointerMove={e=>{if(hold.current&&Math.hypot(e.clientX-hold.current.x,e.clientY-hold.current.y)>10)cancelHold();}}
                      onPointerUp={cancelHold} onPointerCancel={cancelHold}
                      onClick={() => { if(held.current){held.current=false;return;}onSelect(c.id); onNavigate('chat'); onClose(); }}
                      className="min-w-0 flex-1 px-3 py-2 text-left"
                    >
                      <div className="truncate text-sm" style={{ color: 'var(--text)' }}>{c.pinned && <Pin size={12} className="mr-1 inline" />}{c.title}</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        {new Date(c.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                        {' · '}
                        {c.messages.length} msg{c.messages.length === 1 ? '' : 's'}
                      </div>
                    </button>
                    <div className="flex shrink-0">
                      <button className="btn-ghost p-1.5" title="Chat options" aria-label="Chat options" aria-expanded={menuId === c.id} onClick={() => setMenuId(menuId === c.id ? null : c.id)}><MoreHorizontal size={16} /></button>
                    </div>
                  </div>
                )}
                {menuId === c.id && (document.querySelector('.nexus-phone') ? createPortal(<div className="nexus-sheet-layer" role="dialog" aria-label="Chat options"><button className="nexus-sheet-backdrop" aria-label="Close menu" onClick={()=>setMenuId(null)}/><div className="nexus-sheet-panel nexus-sheet-menu space-y-1" style={{background:'var(--surface)'}}>
                  <button className="btn-ghost w-full justify-start" onClick={async()=>{const text=c.messages.map(m=>m.role+": "+m.content).join("\n\n");try{if(navigator.share)await navigator.share({title:c.title,text});else await navigator.clipboard.writeText(text);setMenuId(null);}catch{}}}>Share chat</button><button className="btn-ghost w-full justify-start" onClick={()=>setMenuId(null)}>Close menu</button><button className="btn-ghost w-full justify-start" onClick={() => {onPin(c.id); setMenuId(null);}}><Pin size={14}/>{c.pinned ? 'Unpin chat' : 'Pin chat'}</button>
                  <button className="btn-ghost w-full justify-start" onClick={() => {setEditingId(c.id); setDraft(c.title); setMenuId(null);}}><Pencil size={14}/>Rename</button>
                  <label className="block px-2 text-xs">Move to folder<select className="input-base mt-1" value={c.folder ?? ''} onChange={e => {onMove(c.id,e.target.value || undefined);setMenuId(null);}}><option value="">No folder</option>{allFolders.map(f => <option key={f} value={f}>{f}</option>)}</select></label>
                  <button className="btn-ghost w-full justify-start" onClick={() => {const f=createFolder(); if(f){onMove(c.id,f);setMenuId(null);}}}><FolderPlus size={14}/>New folder</button>
                  <button className="btn-ghost w-full justify-start" style={{color:'var(--danger)'}} onClick={() => {if(window.confirm('Delete this chat?')) onDelete(c.id);setMenuId(null);}}><Trash2 size={14}/>Delete</button>
                </div></div>,document.body) : <div className="nexus-chat-options mb-2 space-y-1 rounded-xl border p-2" style={{background:'var(--surface)'}}>
                  <button className="btn-ghost w-full justify-start" onClick={async()=>{const text=c.messages.map(m=>m.role+": "+m.content).join("\n\n");try{if(navigator.share)await navigator.share({title:c.title,text});else await navigator.clipboard.writeText(text);setMenuId(null);}catch{}}}>Share chat</button><button className="btn-ghost w-full justify-start" onClick={()=>setMenuId(null)}>Close menu</button><button className="btn-ghost w-full justify-start" onClick={() => {onPin(c.id); setMenuId(null);}}><Pin size={14}/>{c.pinned ? 'Unpin chat' : 'Pin chat'}</button>
                  <button className="btn-ghost w-full justify-start" onClick={() => {setEditingId(c.id); setDraft(c.title); setMenuId(null);}}><Pencil size={14}/>Rename</button>
                  <label className="block px-2 text-xs">Move to folder<select className="input-base mt-1" value={c.folder ?? ''} onChange={e => {onMove(c.id,e.target.value || undefined);setMenuId(null);}}><option value="">No folder</option>{allFolders.map(f => <option key={f} value={f}>{f}</option>)}</select></label>
                  <button className="btn-ghost w-full justify-start" onClick={() => {const f=createFolder(); if(f){onMove(c.id,f);setMenuId(null);}}}><FolderPlus size={14}/>New folder</button>
                  <button className="btn-ghost w-full justify-start" style={{color:'var(--danger)'}} onClick={() => {if(window.confirm('Delete this chat?')) onDelete(c.id);setMenuId(null);}}><Trash2 size={14}/>Delete</button>
                </div>)}
              </li>
  );

  return (
    <div className="flex h-full flex-col" style={{ background: 'var(--sidebar)' }}>
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <div className="flex items-center gap-2">
          <NexusLogo size={32} />
          <span className="font-display text-base">Nexus</span>
          {theme === 'christmas' && <Snowflake size={14} style={{ color: 'var(--accent)' }} />}
        </div>
        <button className="nexus-drawer-close btn-ghost p-1.5" onClick={onClose}><X size={18} /></button>
      </div>

      <div className="px-3 py-2">
        <button
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all active:scale-[0.98]"
          style={{ background: 'var(--accent)', color: 'var(--accent-text)' }}
          onClick={() => { onNewChat(); onClose(); }}
        >
          <Plus size={16} /> New chat
        </button>
      </div>

      <nav className="space-y-0.5 px-3 py-2">
        {navItem('chat', <MessageSquare size={16} />, 'Chat')}
        {navItem('calculator', <CalculatorIcon />, 'Calculator')}
        {navItem('graphing', <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18M5 16l5-7 4 4 7-9"/></svg>, 'Graphing Calculator')}
        {navItem('school', <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 8l10-5 10 5-10 5zM6 10v7l6 4 6-4v-7"/></svg>, 'School')}
        {navItem('settings', <Settings size={16} />, 'Settings')}
      </nav>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        <p className="px-2 pb-1.5 pt-2 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
          Conversations
        </p>
        <button className="btn-ghost mb-2 w-full justify-start" onClick={createFolder}><FolderPlus size={15}/> New folder</button>
        {sorted.some(c => c.pinned) && <><p className="px-2 py-2 text-xs font-semibold" style={{color:'var(--text-secondary)'}}>Pinned</p><ul>{sorted.filter(c => c.pinned).map(renderChat)}</ul></>}
        {allFolders.map(f => <div key={f} className="mb-2">
          <div className="flex items-center"><button className="btn-ghost min-w-0 flex-1 justify-start" onClick={() => setCollapsed(cs => cs.includes(f) ? cs.filter(x => x !== f) : [...cs,f])}>{collapsed.includes(f) ? <ChevronRight size={13}/> : <ChevronDown size={13}/>}<Folder size={15}/><span className="truncate">{f}</span></button><button className="btn-ghost p-1" title="Remove folder (keep chats)" onClick={() => {if(window.confirm('Remove folder? Chats will be kept.')) onRemoveFolder(f);}}><X size={13}/></button></div>
          {!collapsed.includes(f) && <ul className="pl-2">{sorted.filter(c => c.folder === f && !c.pinned).map(renderChat)}</ul>}
        </div>)}
        <p className="px-2 py-2 text-xs font-semibold" style={{color:'var(--text-secondary)'}}>Recent chats</p>
        <ul>{sorted.filter(c => !c.pinned && !c.folder).map(renderChat)}</ul>

      </div>

      <div className="border-t px-4 py-3 text-[11px]" style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}>
        <button className="mb-3 flex w-full items-center gap-3 rounded-xl p-2 text-left" style={{background:'var(--bg-tertiary)'}} title="Change weather city" onClick={()=>{const value=window.prompt('Weather city',city)?.trim();if(value){try{localStorage.setItem('nexus:weather-city',value);}catch{}setCity(value);}}}><WeatherIcon size={26} style={{color:weatherCode===0?'#eab308':'var(--accent)'}}/><span className="min-w-0"><span className="block text-sm font-semibold" style={{color:'var(--text)'}}>{weather.split(' · ')[1] || weather}</span><span className="block truncate text-[10px]">{weather.includes(' · ') ? weather.split(' · ').filter((_,i)=>i!==1).join(' · ') : city}</span></span></button>
        <div className="mb-3" title="Estimated shared daily Gemini capacity; resets midnight Pacific"><div className="flex justify-between text-[10px]"><span>Shared AI capacity</span><span>{quota ? Number(percent.toFixed(1))+'% left' : 'Loading…'}</span></div><div className="mt-1 h-1.5 overflow-hidden rounded-full" style={{background:'var(--bg-tertiary)'}}><div className="h-full rounded-full transition-all" style={{width:percent+'%',background:percent<10?'var(--danger)':'var(--accent)'}}/></div><div className="mt-1 text-[9px]">{quota ? remaining+' / '+quota.dailyLimit+' requests left · estimated' : 'Checking shared usage'}</div></div>
        <div className="flex items-baseline gap-2"><span className="text-2xl font-semibold tracking-tight tabular-nums" style={{color:'var(--text)'}}>{now.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit',hour12:true}).split(' ')[0]}</span><span className="text-xs font-medium">{now.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',hour12:true}).split(' ')[1]} · ET</span></div>
        <div className="mt-0.5 text-[11px]">{now.toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'long',month:'long',day:'numeric',year:'numeric'})}</div>
      </div>
    </div>
  );
}

function CalculatorIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <line x1="8" x2="16" y1="6" y2="6" />
      <line x1="16" x2="16" y1="14" y2="18" />
      <line x1="8" x2="8" y1="10" y2="10" /><line x1="12" x2="12" y1="10" y2="10" /><line x1="16" x2="16" y1="10" y2="10" />
      <line x1="8" x2="8" y1="14" y2="14" /><line x1="12" x2="12" y1="14" y2="18" />
    </svg>
  );
}
