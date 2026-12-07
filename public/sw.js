const CACHE = 'nexus-shell-v3';
const BASE = new URL(self.registration.scope).pathname;
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([BASE, BASE + 'manifest.webmanifest', BASE + 'nexus-icon.svg'])));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('nexus-shell-') && key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((response) => {
      if(response.ok){const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then((cache) => cache.put(BASE, copy)));}
      return response;
    }).catch(() => caches.match(BASE)));
    return;
  }
  if (url.pathname.startsWith(BASE+'assets/') || ['script','style','font','image'].includes(request.destination)) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
      }
      return response;
    })));
  }
});