// Keeps the phone app working with no signal: newest version when online, saved copy when not.
const CACHE = 'dayscore-1', FILES = ['./', 'app.css', 'config.js', 'core.js', 'merge.js', 'vault.js', 'store.js', 'sync.js', 'track.js', 'app.js', 'font.woff2', 'icon.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('dayscore-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), key = e.request.mode === 'navigate' ? './' : e.request;
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(key, r.clone()); return r; });
    const slow = new Promise((_, no) => setTimeout(no, 3000));
    try { return await Promise.race([net, slow]); } catch { net.catch(() => { }); return (await c.match(key)) || net; }
  })());
});
