// Opens fast and offline. YouTube itself always comes from the network.
// The page is asked for first, and it names its files by release (app.js?v=1), so an old and a new file can never mix.
const V = 20, CACHE = 'apnatube-' + V;
const SHELL = ['./', 'style.css?v=' + V, 'app.js?v=' + V, 'landing.js?v=' + V, 'profile.js?v=' + V, 'theme.js?v=' + V, 'visits.js?v=' + V, 'figtree.woff2', 'icon.svg', 'icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('apnatube-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/_vercel/')) return;
  if (e.request.mode === 'navigate') return e.respondWith(fetch(e.request).then(r => r.ok || r.type === 'opaqueredirect' ? r : Promise.reject()).catch(() => caches.match('./')));
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request)).then(hit => hit || fetch(e.request)));
});
