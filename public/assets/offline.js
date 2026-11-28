// A bounded queue, independent of the settings panel. Cache writes are awaited.
export class OfflineDownload {
 constructor({assets,groups=[],onProgress,cacheStorage=globalThis.caches,fetcher=globalThis.fetch?.bind(globalThis),crypto=globalThis.crypto,delay=ms=>new Promise(r=>setTimeout(r,ms))}){
  Object.assign(this,{assets:[...new Map(assets)],groups,onProgress,cacheStorage,fetcher,crypto,delay});this.task=null;
 }
 start(){if(this.task)return this.task;this.task=this.run().finally(()=>{this.task=null});return this.task;}
 async valid(response,hash){
  if(!response?.ok)return false;
  const bytes=await response.clone().arrayBuffer();
  const digest=Array.from(new Uint8Array(await this.crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  return digest.slice(0,hash.length)===hash;
 }
 async run(){
  let done=0,failed=0,error='';const total=this.assets.length;
  const savedPaths=new Set();
  const report=running=>this.onProgress({done,total,failed,error,running,pages:this.groups.filter(group=>group.every(p=>savedPaths.has(p))).length});report(true);
  try{
   const cache=await this.cacheStorage.open('muradzha-quran-v2');
   const names=(await this.cacheStorage.keys()).filter(n=>n.startsWith('muradzha-shell-'));
   const shells=await Promise.all(names.map(n=>this.cacheStorage.open(n)));
   let cursor=0,storageFailed=false,paused=false;
   const worker=async()=>{
    while(cursor<total&&!storageFailed&&!paused){
     const [path,hash]=this.assets[cursor++];let saved=false;
     try{
      for(const source of [cache,...shells]){
       const hit=await source.match(path);
       if(await this.valid(hit,hash)){if(source!==cache){try{await cache.put(path,hit.clone())}catch(e){storageFailed=true;throw e}}saved=true;break;}
      }
      for(let attempt=0;!saved&&attempt<5;attempt++){
       if(globalThis.navigator?.onLine===false){paused=true;error='Offline. Download resumes when connected.';break;}
       const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);
       try{
        const response=await this.fetcher(path+'?offline-download='+hash,{signal:controller.signal,cache:attempt?'reload':'default'});
        if(!response.ok)throw Error('Server returned HTTP '+response.status);
        if(!await this.valid(response,hash))throw Error('File verification failed');
        try{await cache.put(path,response);}catch(e){storageFailed=true;throw e;}
        saved=true;
       }catch(e){
        if(storageFailed)throw e;
        if(attempt===4)error=e?.name==='AbortError'?'Connection timed out. Retry to continue.':String(e?.message||'Download interrupted');
        if(attempt<4)await this.delay(500*2**attempt);
       }finally{clearTimeout(timer);}
      }
     }catch(e){error=storageFailed?'Storage full or unavailable. Free space, then retry.':'Storage could not be verified. Please retry.';}
     if(saved){done++;savedPaths.add(path)}else failed++;report(true);
    }
   };
   await Promise.all(Array.from({length:2},worker));
   failed=total-done;
  }catch{error='Offline storage unavailable. Allow site storage, then retry.';failed=total-done;}
  report(false);return {done,total,failed,error};
 }
}
