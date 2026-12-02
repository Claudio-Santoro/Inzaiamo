// Asset con hash nel nome (/assets/*): non cambiano mai → cache prima, rete solo la prima volta (ticket 09).
// Tutto il resto: rete prima, cache come riserva → offline dopo la prima visita, mai versioni vecchie.
const CACHE = 'inzaiamo-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = url.pathname.startsWith('/assets/') && (await c.match(e.request));
    if (hit) return hit;
    try {
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    } catch {
      return (await c.match(e.request)) ?? Response.error();
    }
  }));
});
// ponytail: la cache cresce di un bundle per deploy; pulire /assets/ non più usati quando i deploy diventano frequenti.
