// AiutoRegistApp — service worker: prima la rete (così arrivano sempre gli aggiornamenti), cache solo se sei offline
// GPverse — AiutoRegistApp — ideata e firmata da Paolo Galimberti
const CACHE = 'aiutoregistapp';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return; // il server (Worker) non passa di qui
  e.respondWith((async () => {
    try {
      const r = await fetch(req, { cache: 'no-cache' }); // ricontrolla sempre con GitHub Pages (risposta veloce se non è cambiato)
      if (r.ok) { const c = await caches.open(CACHE); c.put(req, r.clone()); }
      return r;
    } catch {
      const c = await caches.match(req, { ignoreSearch: true });
      if (c) return c;
      throw new Error('offline');
    }
  })());
});
