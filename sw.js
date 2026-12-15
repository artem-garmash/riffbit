// Cache scope includes the repository URL so project sites on the same origin do not interfere.
const PREFIX = 'riffbit-practice:' + self.registration.scope + ':';
const CACHE = PREFIX + 'v4';
const ASSETS = ['./', './index.html', './practice.js', './manifest.webmanifest', './onset-worklet.js', './icon-192.png', './icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (request.mode === 'navigate') {
      return (await cache.match('./index.html')) || fetch(request);
    }
    const cached = await cache.match(request, {ignoreSearch: true});
    return cached || fetch(request);
  })());
});
