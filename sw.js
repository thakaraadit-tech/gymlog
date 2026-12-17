// Notch offline support.
// The app opens straight from the phone (no waiting on gym signal) and checks for a newer version in the background.
// Fonts live in their own cache so an update never throws them away.
const CACHE = 'gymlog-v12';
const FONTS = 'notch-fonts';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // the page: serve the saved copy at once, refresh it in the background for next time
  const isApp = url.origin === location.origin && (url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'));
  if (req.mode === 'navigate' && isApp) {
    const net = fetch(req.url, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put('index.html', copy)); } return r; });
    e.waitUntil(net.catch(() => {}));
    e.respondWith(caches.match('index.html').then(hit => {
      if (hit) return hit;
      return net.catch(() => caches.match('index.html'));
    }));
    return;
  }
  // Google Fonts: kept in their own cache, saved the first time they load
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(FONTS).then(c => c.match(req).then(hit => hit || fetch(req).then(r => { c.put(req, r.clone()); return r; }))));
    return;
  }
  // the app's own files: saved copy first, then the network
  if (url.origin === location.origin && req.mode !== 'navigate') {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return r; })));
  }
});
