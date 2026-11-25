/* Verified offline release. Online HTML comes from the network; offline fallback
 * and content-addressed assets are checked against actual SHA-256 bytes.
 * Do not trust old cache metadata as evidence of the stored response contents. */
const CACHE = 'muradzha-shell-v1.15.10-5c3682deca76';
const PRECACHE = Object.freeze([["/","a6fb53df3a825883"],["/assets/build/Hafs_20-678895d64d763301.woff2","678895d64d763301"],["/assets/build/data-7e9386ee5baaa0df.js","7e9386ee5baaa0df"],["/assets/build/app-bcc4387c2361ca42.css","bcc4387c2361ca42"],["/assets/build/app-2d14624dd3acdede.js","2d14624dd3acdede"],["/assets/icons/app-192.webp","1e533132542d5835"],["/assets/icons/app-512.webp","54aae3b2a70b0410"],["/manifest.webmanifest","55f557ccac586099"]]);
const CACHE_PREFIX = 'muradzha-shell-';
const revisions = new Map(PRECACHE);
async function verified(response,hash){
 if(!response?.ok||response.redirected||['opaque','opaqueredirect','error'].includes(response.type))return false;
 try{
  const bytes=await response.clone().arrayBuffer();
  const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('').slice(0,16);
  return actual===hash;
 }catch{return false}
}
async function safeMatch(path){
 try{
  const cache=await caches.open(CACHE),response=await cache.match(path);
  return await verified(response,revisions.get(path))?response:null;
 }catch{return null}
}
async function fetchVerified(path,hash){
 const response=await fetch(new Request(new URL(path,self.location.origin),{cache:'no-store',redirect:'error'}));
 if(!await verified(response,hash))throw Error('Release integrity mismatch: '+path);
 return response;
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  const names=(await caches.keys()).filter(n=>n.startsWith(CACHE_PREFIX)&&n!==CACHE);
  try{
   for(const [path,hash] of PRECACHE){
    let response=null;
    // Reuse release assets and manifest icons only after verifying their bytes.
    // Never migrate an older home document or stable-URL manifest.
    if(path.startsWith('/assets/build/')||path.startsWith('/assets/icons/'))for(const name of names.reverse()){
     try{const candidate=await (await caches.open(name)).match(path);
      if(await verified(candidate,hash)){response=candidate;break}
     }catch{/* Fetch instead. */}
    }
    response=response||await fetchVerified(path,hash);
    await cache.put(path,response.clone());
   }
   await self.skipWaiting();
  }catch(error){
   try{await caches.delete(CACHE)}catch{}
   throw error;
  }
 })());
});
self.addEventListener('message',event=>{
 if(event.data?.type==='ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  try{
   const complete=(await Promise.all(PRECACHE.map(async([path])=>!!await safeMatch(path)))).every(Boolean);
   if(complete){
    const names=await caches.keys();
    await Promise.all(names.filter(n=>n!==CACHE&&(n.startsWith(CACHE_PREFIX)||/^muradzha-v\d/.test(n))).map(n=>caches.delete(n)));
   }
  }catch{/* Cache cleanup must not block online use. */}
  await self.clients.claim();
 })());
});
function unavailable(){
 return new Response('Connection unavailable or resource verification failed. Please retry online.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
}
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 if(request.mode==='navigate'){
  if(url.pathname!=='/')return;
  event.respondWith((async()=>{
   try{
    const response=await fetch(request,{cache:'no-store',signal:AbortSignal.timeout(5000)});
    if(response.ok&&!response.redirected)return response;
    return await safeMatch('/')||response;
   }catch{return await safeMatch('/')||unavailable()}
  })());
  return;
 }
 const path=url.pathname+url.search;
 if(!revisions.has(path))return; // Includes assets from a newer network document.
 event.respondWith((async()=>{
  const cached=await safeMatch(path);if(cached)return cached;
  try{
   const response=await fetchVerified(path,revisions.get(path));
   try{await (await caches.open(CACHE)).put(path,response.clone())}catch{}
   return response;
  }catch{return unavailable()}
 })());
});
