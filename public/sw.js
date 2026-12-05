// Asset con hash nel nome (/assets/*): non cambiano mai → cache prima, rete solo la prima volta (ticket 09).
// Tutto il resto: rete prima, cache come riserva → offline dopo la prima visita, mai versioni vecchie.
const CACHE = 'inzaiamo-v2';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add('/').catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = url.pathname.startsWith('/assets/') && (await c.match(e.request));
    if (hit) return hit;
    try {
      const res = await fetch(e.request);
      if (res.status === 200 && res.type === 'basic') c.put(e.request, res.clone()).catch(() => {});
      return res;
    } catch {
      return (await c.match(e.request)) ?? (e.request.mode === 'navigate' ? await c.match('/') : undefined) ?? Response.error();
    }
  }));
});
