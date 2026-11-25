const CACHE = 'muradzha-v1.11.0';
const FILES = [
  "/",
  "/index.html",
  "/404.html",
  "/assets/app.css",
  "/assets/app.js",
  "/assets/data.js",
  "/manifest.webmanifest",
  "/favicon.png",
  "/assets/icons/settings.png",
  "/assets/icons/app-192.png",
  "/assets/icons/close.png",
  "/assets/icons/next.png",
  "/assets/icons/sun.png",
  "/assets/icons/prev.png",
  "/assets/icons/app-512.png",
  "/assets/icons/range.png",
  "/assets/icons/shuffle.png",
  "/assets/icons/layers.png",
  "/assets/icons/direction.png",
  "/assets/icons/moon.png"
];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('muradzha-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
 const request=event.request;
 if(request.mode==='navigate'){
  event.respondWith(fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}return response}).catch(async()=>await caches.match(request)||await caches.match('/index.html')));
  return;
 }
 event.respondWith(caches.match(request).then(hit=>hit||fetch(request)));
});
