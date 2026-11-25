/*
 * МУРАДЖА offline shell.
 * Revision hashes are generated with `npm run build:cache`.
 * Cache reads are best-effort: a disabled/corrupt CacheStorage must never break navigation.
 */
const CACHE = 'muradzha-shell-v1.15.4-0da39ef096a8';
const PRECACHE = Object.freeze([["/index.html","8b16d770b9f97d51"],["/assets/app.css","65d0e61b618b0817"],["/assets/app.js","4185d5ec14293031"],["/assets/data.js","7e9386ee5baaa0df"],["/manifest.webmanifest","55f557ccac586099"]]);
const MANIFEST_KEY = '/__muradzha_cache_revisions__';
const CACHE_PREFIX = 'muradzha-shell-';

async function safeMatch(request) {
  try { return await caches.match(request); }
  catch (_) { return null; }
}

async function findPreviousCache() {
  try {
    const names = (await caches.keys()).filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE);
    for (const name of names.reverse()) {
      const previous = await caches.open(name);
      const metadata = await previous.match(MANIFEST_KEY);
      if (!metadata) continue;
      try {
        const revisions = await metadata.json();
        if (revisions && typeof revisions === 'object') return {previous, revisions};
      } catch (_) { /* A damaged manifest is ignored. */ }
    }
  } catch (_) { /* CacheStorage can be unavailable on privacy-restricted browsers. */ }
  return null;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    try {
      const next = await caches.open(CACHE);
      const prior = await findPreviousCache();
      for (const [path, hash] of PRECACHE) {
        let response = null;
        if (prior && prior.revisions[path] === hash) {
          try { response = await prior.previous.match(path); }
          catch (_) { /* Fall through to network. */ }
        }
        if (!response) {
          response = await fetch(new Request(path, {cache: 'reload'}));
          if (!response.ok) throw new Error('Offline asset unavailable: ' + path);
        }
        await next.put(path, response.clone());
        if (path === '/index.html') await next.put('/', response.clone());
      }
      await next.put(MANIFEST_KEY, new Response(JSON.stringify(Object.fromEntries(PRECACHE)),
        {headers: {'Content-Type': 'application/json'}}));
    } catch (_) {
      // Keep old complete caches. This worker must still be able to serve the network
      // if caching is blocked, storage is full, or a partial update failed.
      try { await caches.delete(CACHE); } catch (_) { /* CacheStorage unavailable. */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      const current = keys.includes(CACHE) ? await caches.open(CACHE) : null;
      const complete = current && await current.match(MANIFEST_KEY) && await current.match('/index.html');
      // Only remove earlier offline versions after the new version is complete.
      if (complete) {
        await Promise.all(keys.filter(name => name !== CACHE &&
          (name.startsWith(CACHE_PREFIX) || /^muradzha-v\d/.test(name)))
          .map(name => caches.delete(name)));
      }
    } catch (_) { /* Keep serving network even when storage access is blocked. */ }
    await self.clients.claim();
  })());
});

function offlineResponse() {
  return new Response('Connection unavailable. Please retry when online.', {
    status: 503,
    headers: {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'}
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      // Already-cached home keeps subsequent visits fast, including when offline.
      if (url.pathname === '/' || url.pathname === '/index.html') {
        const cached = await safeMatch('/index.html') || await safeMatch('/');
        if (cached && cached.ok) return cached;
      }
      try { return await fetch(request); }
      catch (_) {
        const cached = await safeMatch(url.pathname === '/' ? '/index.html' : request) ||
          await safeMatch('/index.html');
        return cached && cached.ok ? cached : offlineResponse();
      }
    })());
    return;
  }

  if (url.pathname.startsWith('/assets/') ||
      ['/favicon.png', '/manifest.webmanifest', '/404.html'].includes(url.pathname)) {
    event.respondWith((async () => {
      const cached = await safeMatch(request);
      if (cached && cached.ok) return cached;
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          event.waitUntil((async () => {
            try { await (await caches.open(CACHE)).put(request, copy); }
            catch (_) { /* Serving the asset matters more than caching it. */ }
          })());
        }
        return response;
      } catch (_) { return offlineResponse(); }
    })());
  }
});
