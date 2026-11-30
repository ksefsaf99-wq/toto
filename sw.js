/* Toto - service worker (hors ligne + mises à jour)
   IMPORTANT : à chaque nouvelle version de l'app, changer le nom du cache ci-dessous (toto-v3, toto-v4...).
   Ce changement d'un octet suffit pour que les téléphones déjà installés détectent la mise à jour.
   - index.html et manifest : RÉSEAU D'ABORD (la dernière version arrive dès qu'il y a du réseau),
     repli sur le cache si pas de réseau ou réseau trop lent (3,5 s).
   - icônes : CACHE D'ABORD (elles ne changent pas).
   - skipWaiting + clients.claim : la nouvelle version prend la main tout de suite. */
const CACHE = 'toto-v3';
const PAGE = 'index.html';
const ASSETS = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const TIMEOUT = 3500;

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(ASSETS.map(u =>
        fetch(new Request(u, { cache: 'reload' })).then(r => { if (r.ok) return c.put(u, r); })
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function networkFirst(req, key) {
  return caches.open(CACHE).then(cache => {
    const net = fetch(req, { cache: 'no-store' }).then(r => {
      if (r && r.ok) cache.put(key, r.clone());
      return r;
    });
    const cached = () => cache.match(key).then(r => r || cache.match(PAGE));
    const slow = new Promise(res => setTimeout(res, TIMEOUT)).then(cached);
    // le réseau gagne s'il répond correctement à temps ; sinon le cache (le réseau continue en fond et met le cache à jour)
    return Promise.race([
      net.then(r => (r && r.ok) ? r : cached().then(c => c || r)).catch(() => cached()),
      slow.then(c => c || net)
    ]).catch(() => cached());
  });
}

function cacheFirst(req) {
  return caches.open(CACHE).then(cache =>
    cache.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
      if (r && r.ok) cache.put(req, r.clone());
      return r;
    }))
  );
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (req.mode === 'navigate' || path.endsWith('/') || path.endsWith('/index.html')) {
    e.respondWith(networkFirst(req, PAGE));
  } else if (path.endsWith('/manifest.json')) {
    e.respondWith(networkFirst(req, 'manifest.json'));
  } else if (path.endsWith('/sw.js')) {
    return;
  } else {
    e.respondWith(cacheFirst(req));
  }
});
