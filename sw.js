/* Service Worker: يخزّن ملفات التطبيق ليعمل دون اتصال. غيّر رقم النسخة عند أي تحديث للملفات. */
const CACHE_NAME = 'fajr-dept-v1';
const SHELL = ['./', 'index.html', 'config.js', 'api.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url); if (u.origin !== location.origin) return;            // طلبات الخادم لا تُخزَّن
  e.respondWith(caches.open(CACHE_NAME).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { net.catch(() => {}); return hit; }                                   // من الذاكرة فوراً، ويُحدَّث في الخلفية
    const r = await net; if (r) return r;
    if (req.mode === 'navigate') return (await c.match('index.html')) || Response.error();
    return Response.error();
  }));
});
