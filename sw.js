// AiutoRegistApp — service worker: prima la rete (così arrivano sempre gli aggiornamenti), cache solo se sei offline
// GPverse — AiutoRegistApp — ideata e firmata da Paolo Galimberti
const CACHE = 'aiutoregistapp';

// l'app intera, messa da parte subito: così si apre anche senza rete fin dalla prima volta
const APP = ['./', './index.html', './css/app.css', './manifest.webmanifest', './assets/icon.svg',
  './js/app.js', './js/viste.js', './js/model.js', './js/store.js', './js/ui.js', './js/versione.js', './js/firma.js',
  './js/formato.js', './js/export.js', './js/importa-docx.js'];
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await Promise.all(APP.map(async (u) => { try { const r = await fetch(u, { cache: 'reload' }); if (r.ok) await c.put(u, r); } catch { /* riprovo al prossimo giro */ } }));
  await self.skipWaiting();
})()));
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
      const c = await caches.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await caches.match('./', { ignoreSearch: true }) : null);
      if (c) return c;
      throw new Error('offline');
    }
  })());
});
