import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto,createHash} from 'node:crypto';
import {OfflineDownload} from '../public/assets/offline.js';
const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,16);
function setup(fetcher,putError=false){
 const saved=new Map();let puts=0;
 const cache={match:async p=>saved.get(p)?.clone(),put:async(p,r)=>{if(putError)throw Error('QuotaExceeded');saved.set(p,r.clone());puts++}};
 const reports=[];
 const dl=new OfflineDownload({assets:[['/a',hash('a')],['/b',hash('b')]],cacheStorage:{open:async()=>cache,keys:async()=>[]},crypto:webcrypto,fetcher,delay:async()=>{},onProgress:p=>reports.push(p)});
 return {dl,saved,reports,get puts(){return puts}};
}
test('retry only failed files, verify cache, and deduplicate concurrent starts',async()=>{
 let attempts=0;const t=setup(async p=>{attempts++;if(p.startsWith('/b?')&&attempts<3)throw Error('network');return new Response(p.split('?')[0].slice(1))});
 const first=t.dl.start();assert.equal(t.dl.start(),first);assert.equal((await first).done,2);assert.equal(t.puts,2);
 const before=attempts;await t.dl.start();assert.equal(attempts,before);assert.equal(t.reports.at(-1).running,false);
});
test('corrupt bytes never count as downloaded and a later retry completes',async()=>{
 let corrupt=true;const t=setup(async p=>new Response(corrupt?'wrong':p.split('?')[0].slice(1)));
 assert.equal((await t.dl.start()).failed,2);assert.equal(t.puts,0);corrupt=false;assert.equal((await t.dl.start()).done,2);
});
test('storage failure is reported, never a false success',async()=>{
 const t=setup(async p=>new Response(p.split('?')[0].slice(1)),true);const result=await t.dl.start();assert.equal(result.done,0);assert.match(result.error,/Storage full/);assert.equal(t.reports.at(-1).running,false);
});
test('page counter requires every dependency to be stored and verified',async()=>{
 const t=setup(async p=>new Response(p.split('?')[0].slice(1)));
 t.dl.groups=[['/a','/b']];await t.dl.start();
 assert.equal(t.reports.find(r=>r.done===1).pages,0);
 assert.equal(t.reports.at(-1).pages,1);
});
test('default fetch keeps its browser global receiver',async()=>{
 const original=globalThis.fetch;
 try{
  globalThis.fetch=function(){assert.equal(this,globalThis);return Promise.resolve(new Response('a'))};
  const dl=new OfflineDownload({assets:[],onProgress(){}});
  assert.equal(await (await dl.fetcher('/a')).text(),'a');
 }finally{globalThis.fetch=original;}
});
test('downloads complete page dependencies before unrelated assets',()=>{
 const d=new OfflineDownload({assets:[['/unrelated','x'],['/font','y'],['/page','z']],groups:[['/page','/font']],onProgress(){}});
 assert.deepEqual(d.assets.map(a=>a[0]),['/page','/font','/unrelated']);
});
test('pause aborts an in-flight request and returns a resumable state',async()=>{
 let entered;const ready=new Promise(r=>entered=r);
 const t=setup((_p,{signal})=>new Promise((_resolve,reject)=>{entered();signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')))}));
 const task=t.dl.start();await ready;t.dl.pause();const result=await task;
 assert.match(result.error,/Paused/);assert.equal(t.reports.at(-1).running,false);
});
