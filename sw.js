/* Works offline once opened. Network first, so updates show up straight away; falls back quickly on a weak signal. */
const V = 'yomp-1';
const FILES = ['./', 'css/app.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', ...['pen', 'hands', 'music', 'tunes', 'world', 'map', 'scene', 'sound', 'app'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('yomp-') && n !== V).map(n => caches.delete(n)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const kept = () => caches.match(e.request, { ignoreSearch: true });
  const net = fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then(s => s.put(e.request, c))); } return r; });
  e.respondWith(Promise.race([net, new Promise((_, no) => setTimeout(no, 3000))]).catch(() => kept().then(r => r || net)).catch(() => Response.error()));
});
