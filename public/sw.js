// ponytail: rete prima, cache come riserva → offline dopo la prima visita, mai versioni vecchie.
// Precache e aggiornamenti in background quando gli asset delle città diventano pesanti (ticket della mappa).
const CACHE = 'inzaiamo-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    try {
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    } catch {
      return (await c.match(e.request)) ?? Response.error();
    }
  }));
});
