// Cache scope includes the repository URL so project sites on the same origin do not interfere.
const PREFIX = 'riffbit-practice:' + self.registration.scope + ':';
const CACHE = PREFIX + 'v6';
const ASSETS = ['./index.html', './practice.js', './manifest.webmanifest', './onset-worklet.js', './icon-192.png', './icon-512.png'].map(path => new URL(path, self.registration.scope).href);
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map(url => new Request(url, {cache: 'reload'})));
    await self.skipWaiting();
  })());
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
  const url = new URL(request.url);
  url.search = '';
  const key = url.href === self.registration.scope ? ASSETS[0] : url.href;
  if (!ASSETS.includes(key)) return;

  // Check for updates on launch. Keep microphone startup independent of the network.
  if (key.endsWith('/onset-worklet.js')) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(key)) || fetch(request)));
    return;
  }
  event.respondWith(loadAsset(request, key));
});

async function loadAsset(request, key) {
  const cache = await caches.open(CACHE);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(request, {cache: 'no-cache', signal: controller.signal});
    if (response.status !== 200 || response.redirected) return (await cache.match(key)) || response;
    // Storage pressure should never prevent online use.
    try { await cache.put(key, response.clone()); } catch {}
    return response;
  } catch (error) {
    const cached = await cache.match(key);
    if (cached) return cached;
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
