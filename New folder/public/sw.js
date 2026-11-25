/* Verified offline release. Online HTML comes from the network; offline fallback
 * and content-addressed assets are checked against actual SHA-256 bytes.
 * Do not trust old cache metadata as evidence of the stored response contents. */
const CACHE = 'muradzha-shell-v2.0.0-ac7773f0dedc';
const PRECACHE = Object.freeze([["/","6fff8e70259cc195"],["/assets/build/Hafs_20-678895d64d763301.woff2","678895d64d763301"],["/assets/build/quran-index-20e21260a5c301e3.js","20e21260a5c301e3"],["/assets/build/app-3666c67c34dd2e98.css","3666c67c34dd2e98"],["/assets/build/app-225c884becccfa76.js","225c884becccfa76"],["/quran/068-03f24136864d4a16.json","03f24136864d4a16"],["/assets/icons/app-192.webp","1e533132542d5835"],["/assets/icons/app-512.webp","54aae3b2a70b0410"],["/manifest.webmanifest","55f557ccac586099"]]);
const CACHE_PREFIX = 'muradzha-shell-';
const QURAN_CACHE = 'muradzha-quran-v2';
const QURAN_ASSETS = Object.freeze([["/quran/001-e5f70935788ed3a6.json","e5f70935788ed3a6"],["/quran/002-01bb0ef969a5b526.json","01bb0ef969a5b526"],["/quran/003-897aed3cbfb213fc.json","897aed3cbfb213fc"],["/quran/004-38043818dc2a7337.json","38043818dc2a7337"],["/quran/005-8f66ee646ddb9a85.json","8f66ee646ddb9a85"],["/quran/006-957912856bcb8475.json","957912856bcb8475"],["/quran/007-7ffbf7ed438d0538.json","7ffbf7ed438d0538"],["/quran/008-51f93f435a6c7123.json","51f93f435a6c7123"],["/quran/009-d85558017e33d58f.json","d85558017e33d58f"],["/quran/010-453eff43c4806bdd.json","453eff43c4806bdd"],["/quran/011-fac69733ba392ee9.json","fac69733ba392ee9"],["/quran/012-40951a5f40d0d62e.json","40951a5f40d0d62e"],["/quran/013-89da18788633f539.json","89da18788633f539"],["/quran/014-87d181e2a0876eae.json","87d181e2a0876eae"],["/quran/015-b9235b8efd40b1ea.json","b9235b8efd40b1ea"],["/quran/016-b2e9b12da74c9b1a.json","b2e9b12da74c9b1a"],["/quran/017-4e519a44ddd4fbf1.json","4e519a44ddd4fbf1"],["/quran/018-95e94a6c061c662d.json","95e94a6c061c662d"],["/quran/019-aa370160976ba369.json","aa370160976ba369"],["/quran/020-38c11a4f093ac3f7.json","38c11a4f093ac3f7"],["/quran/021-9fe4d02d65d04778.json","9fe4d02d65d04778"],["/quran/022-751d21fd485bbe57.json","751d21fd485bbe57"],["/quran/023-87c2593c39b06094.json","87c2593c39b06094"],["/quran/024-1bc065ea8f65cf4f.json","1bc065ea8f65cf4f"],["/quran/025-c05cd71a48d03bc7.json","c05cd71a48d03bc7"],["/quran/026-53be34a1191bfee6.json","53be34a1191bfee6"],["/quran/027-b307744adde3b3a5.json","b307744adde3b3a5"],["/quran/028-662207141f794765.json","662207141f794765"],["/quran/029-2613137436606d27.json","2613137436606d27"],["/quran/030-46db7347ae1a722d.json","46db7347ae1a722d"],["/quran/031-0fbc6d200cb41203.json","0fbc6d200cb41203"],["/quran/032-ae3d3b15fda4f45f.json","ae3d3b15fda4f45f"],["/quran/033-ed5eadb74ee4e86e.json","ed5eadb74ee4e86e"],["/quran/034-d2ca882f88908905.json","d2ca882f88908905"],["/quran/035-d652a6097137954c.json","d652a6097137954c"],["/quran/036-78113bb3e7138530.json","78113bb3e7138530"],["/quran/037-f108031289ce3521.json","f108031289ce3521"],["/quran/038-eb9ba8ea7ba78097.json","eb9ba8ea7ba78097"],["/quran/039-081c08aa92c13e07.json","081c08aa92c13e07"],["/quran/040-cc029e6dff249595.json","cc029e6dff249595"],["/quran/041-04fb4f60a61a00cb.json","04fb4f60a61a00cb"],["/quran/042-1adec21f7f188b96.json","1adec21f7f188b96"],["/quran/043-ef475570731ae418.json","ef475570731ae418"],["/quran/044-4f4fba8f022c9204.json","4f4fba8f022c9204"],["/quran/045-efab622c11744518.json","efab622c11744518"],["/quran/046-c761a9c4e2fbfb88.json","c761a9c4e2fbfb88"],["/quran/047-55be4708ee36d06d.json","55be4708ee36d06d"],["/quran/048-09f0df7cbac803ea.json","09f0df7cbac803ea"],["/quran/049-27ccf8284f705c35.json","27ccf8284f705c35"],["/quran/050-5b4d0805c57e4db6.json","5b4d0805c57e4db6"],["/quran/051-de8c4b2bd77367a5.json","de8c4b2bd77367a5"],["/quran/052-c4f58b4f376eff8b.json","c4f58b4f376eff8b"],["/quran/053-b67565ae0a28bbef.json","b67565ae0a28bbef"],["/quran/054-55ed495231093f16.json","55ed495231093f16"],["/quran/055-8af4930c90333092.json","8af4930c90333092"],["/quran/056-5cf8c17987991d72.json","5cf8c17987991d72"],["/quran/057-1e52350f1749eb33.json","1e52350f1749eb33"],["/quran/058-55a92e5d1d593002.json","55a92e5d1d593002"],["/quran/059-a423527f4e576cac.json","a423527f4e576cac"],["/quran/060-3c9e8ea3d4510a8d.json","3c9e8ea3d4510a8d"],["/quran/061-d042ecc6c759b31b.json","d042ecc6c759b31b"],["/quran/062-23a3a95533a04a62.json","23a3a95533a04a62"],["/quran/063-0f44fcdb9e12c347.json","0f44fcdb9e12c347"],["/quran/064-29ae3e77ef61d5a7.json","29ae3e77ef61d5a7"],["/quran/065-35f9c75b2585d48c.json","35f9c75b2585d48c"],["/quran/066-b06a9c2bdf77dfbd.json","b06a9c2bdf77dfbd"],["/quran/067-13e66c654cb0247e.json","13e66c654cb0247e"],["/quran/068-03f24136864d4a16.json","03f24136864d4a16"],["/quran/069-489cbe17ae1330b1.json","489cbe17ae1330b1"],["/quran/070-9fca9739fc7e2fba.json","9fca9739fc7e2fba"],["/quran/071-62cf279e82ecff35.json","62cf279e82ecff35"],["/quran/072-6bf0d2a77cd7aec2.json","6bf0d2a77cd7aec2"],["/quran/073-68fd6d293f8b8439.json","68fd6d293f8b8439"],["/quran/074-0466838df2e00a8d.json","0466838df2e00a8d"],["/quran/075-9b8246d78dff4082.json","9b8246d78dff4082"],["/quran/076-d321692b02756556.json","d321692b02756556"],["/quran/077-f07da99171b15d1c.json","f07da99171b15d1c"],["/quran/078-56f9b72addb65624.json","56f9b72addb65624"],["/quran/079-8fd38f99bde44a81.json","8fd38f99bde44a81"],["/quran/080-4d7c7f3108226d3c.json","4d7c7f3108226d3c"],["/quran/081-2847f0f4ee1ecc33.json","2847f0f4ee1ecc33"],["/quran/082-640d7d3abd30e8fc.json","640d7d3abd30e8fc"],["/quran/083-4032168d93d87c2f.json","4032168d93d87c2f"],["/quran/084-e0f9485c81a90d3e.json","e0f9485c81a90d3e"],["/quran/085-287b2c830bb98b0e.json","287b2c830bb98b0e"],["/quran/086-a452962a6b79ff6f.json","a452962a6b79ff6f"],["/quran/087-e79cf634a1ff2749.json","e79cf634a1ff2749"],["/quran/088-6a85e84face3ed21.json","6a85e84face3ed21"],["/quran/089-ed92c0d695072137.json","ed92c0d695072137"],["/quran/090-cdaf946165a1f1d2.json","cdaf946165a1f1d2"],["/quran/091-28a21743a3298a9e.json","28a21743a3298a9e"],["/quran/092-11a5104c7b3e01e3.json","11a5104c7b3e01e3"],["/quran/093-a0f5be018023fda6.json","a0f5be018023fda6"],["/quran/094-8188e052bfa46f2f.json","8188e052bfa46f2f"],["/quran/095-487ff34349105b52.json","487ff34349105b52"],["/quran/096-ccbbf55f3c806aee.json","ccbbf55f3c806aee"],["/quran/097-71366d8a4f739ad0.json","71366d8a4f739ad0"],["/quran/098-1acd87b0faec7848.json","1acd87b0faec7848"],["/quran/099-bffb43303136ba5b.json","bffb43303136ba5b"],["/quran/100-55100b88afcce3be.json","55100b88afcce3be"],["/quran/101-d0a019baefa031a9.json","d0a019baefa031a9"],["/quran/102-3a4186e56c61f118.json","3a4186e56c61f118"],["/quran/103-9d0585d22da701ef.json","9d0585d22da701ef"],["/quran/104-2a7c9e5aed90f1ce.json","2a7c9e5aed90f1ce"],["/quran/105-13c2df967751fe5c.json","13c2df967751fe5c"],["/quran/106-a45b3ca079336a9a.json","a45b3ca079336a9a"],["/quran/107-58ac53984e341855.json","58ac53984e341855"],["/quran/108-d34a26b64e7060b8.json","d34a26b64e7060b8"],["/quran/109-a7d2387c92810a6e.json","a7d2387c92810a6e"],["/quran/110-fdd3fb0e30869663.json","fdd3fb0e30869663"],["/quran/111-6764e656e1af54c5.json","6764e656e1af54c5"],["/quran/112-71b4cfe122303d4b.json","71b4cfe122303d4b"],["/quran/113-acf80af93f457f50.json","acf80af93f457f50"],["/quran/114-6bf699419a3834c3.json","6bf699419a3834c3"]]); // Generated from Quran index at build time.
const quranRevisions = new Map(QURAN_ASSETS);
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
async function safeQuranMatch(path){
 try{const hit=await (await caches.open(QURAN_CACHE)).match(path);return await verified(hit,quranRevisions.get(path))?hit:null}catch{return null}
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
 const shellHash=revisions.get(path),quranHash=quranRevisions.get(path);
 if(!shellHash&&!quranHash)return; // A newer release's hashed asset may be network-fetched.
 event.respondWith((async()=>{
  const cached=shellHash?await safeMatch(path):await safeQuranMatch(path);
  if(cached)return cached;
  try{
   const response=await fetchVerified(path,shellHash||quranHash);
   try{await (await caches.open(shellHash?CACHE:QURAN_CACHE)).put(path,response.clone())}catch{}
   return response;
  }catch{return unavailable()}
 })());
});
