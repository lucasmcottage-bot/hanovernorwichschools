const CACHE = 'nexus-shell-v4';
const BASE = new URL(self.registration.scope).pathname;
async function cacheShell(){
 const cache=await caches.open(CACHE);
 const response=await fetch(BASE,{cache:'reload'});
 if(!response.ok)throw Error('Shell unavailable');
 const html=await response.clone().text();
 const assets=[...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(m=>new URL(m[1],self.registration.scope)).filter(u=>u.origin===self.location.origin&&u.pathname.startsWith(BASE+'assets/')).map(u=>u.href);
 await cache.addAll([...new Set([...assets,BASE+'manifest.webmanifest',BASE+'nexus-icon.svg'])]);
 await cache.put(BASE,response);
}
self.addEventListener('install',event=>event.waitUntil(cacheShell().then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{await self.clients.claim();const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith('nexus-shell-')&&k!==CACHE).map(k=>caches.delete(k)));})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 if(request.mode==='navigate'){
  event.respondWith((async()=>{try{const response=await fetch(request);if(!response.ok)throw Error('Navigation unavailable');const cache=await caches.open(CACHE);await cache.put(BASE,response.clone());return response;}catch{ return (await caches.match(BASE))||Response.error();}})());return;
 }
 if(url.pathname.startsWith(BASE+'assets/')||['script','style','font','image'].includes(request.destination)){
  event.respondWith((async()=>{const cached=await caches.match(request);if(cached)return cached;const response=await fetch(request);if(response.ok){const cache=await caches.open(CACHE);await cache.put(request,response.clone());}return response;})());
 }
});
