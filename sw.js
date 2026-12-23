const CACHE_NAME = 'hemu-jikepulin-pwa-v9';
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./terrain3d.js",
  "./sim3d.js",
  "./terrain-dem.png",
  "./terrain-sat.jpg",
  "./terrain-meta.json",
  "./official-map.jpg",
  "./osm.geojson",
  "./icon-180.png",
  "./icon-192.png",
  "./icon-512.png",
  "./z1-jingquangu.gif",
  "./z2-jiangjun2150.gif",
  "./z3-yekaxia1850.gif",
  "./z4-meiguigu.gif",
  "./z5-liulangu.gif",
  "./z6-jinlianhua.gif",
  "./z7-yunxiaofeng2800.gif",
  "./z8-caihonggu.gif",
  "./z9-lingyungu.gif",
  "./zA-avalanche-east.gif",
  "./zB-avalanche-2150.gif",
  "./zC-avalanche-2450.gif"
];

async function notifyClients(msg) {
  const list = await self.clients.matchAll({ includeUncontrolled: true });
  for (const client of list) client.postMessage(msg);
}

async function precacheAll() {
  const cache = await caches.open(CACHE_NAME);
  let done = 0;
  const total = PRECACHE_URLS.length;
  for (const url of PRECACHE_URLS) {
    try {
      const existing = await cache.match(url);
      if (!existing) {
        const resp = await fetch(url, { cache: 'reload' });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        await cache.put(url, resp);
      }
      done++;
      await notifyClients({ type: 'CACHE_PROGRESS', done, total });
    } catch (err) {
      await notifyClients({ type: 'CACHE_ERROR', url, done, total, message: String(err) });
      throw err;
    }
  }
  await notifyClients({ type: 'CACHE_READY', done, total });
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheAll().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all(['hemu-jikepulin-pwa-v1', 'hemu-jikepulin-pwa-v2', 'hemu-jikepulin-pwa-v3', 'hemu-jikepulin-pwa-v4', 'hemu-jikepulin-pwa-v5', 'hemu-jikepulin-pwa-v6', 'hemu-jikepulin-pwa-v7', 'hemu-jikepulin-pwa-v8'].map(key => caches.delete(key)))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'RECACHE') {
    event.waitUntil(precacheAll());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { cacheName: CACHE_NAME, ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((resp) => {
        if (resp && resp.ok && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return resp;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('./index.html', { cacheName: CACHE_NAME });
        return new Response('Offline', { status: 503 });
      });
    })
  );
});
