import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
const origin='https://muradzha.pages.dev';
const raw=readFileSync('public/sw.js','utf8');
const revisions=JSON.parse(raw.match(/const PRECACHE = Object\.freeze\((\[[^;]+\])\);/)[1]);
const cacheKey=raw.match(/const CACHE = '([^']+)';/)[1];
const fontPath=revisions.find(([p])=>p.endsWith('.woff2'))[0];
const iconPaths=revisions.filter(([p])=>p.startsWith('/assets/icons/')).map(([p])=>p);
assert.equal(iconPaths.length,2);
const cssPath=revisions.find(([p])=>p.endsWith('.css'))[0];
const dataPath=revisions.find(([p])=>p.includes('/data-'))[0];
const fixture=new Map(revisions.map(([p])=>[p,readFileSync(p==='/'?'public/index.html':'public'+p)]));
const absolute=x=>new URL(typeof x==='string'?x:x.url,origin).href;
class Store{
 constructor({blocked=false}={}){this.buckets=new Map();this.blocked=blocked}
 async open(name){
  if(this.blocked)throw Error('Storage blocked');
  if(!this.buckets.has(name))this.buckets.set(name,new Map());
  const bucket=this.buckets.get(name);
  return {match:async x=>bucket.get(absolute(x))?.clone(),put:async(x,r)=>bucket.set(absolute(x),r.clone())};
 }
 async keys(){return [...this.buckets.keys()]}
 async delete(name){return this.buckets.delete(name)}
}
function makeWorker(store=new Store()){
 const handlers={},calls=[];let activations=0;
 const network={offline:false,badPath:null,newHome:null,status:200};
 const self={location:{origin},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>activations++,clients:{claim:async()=>{}}};
 const fetch=async(request,options={})=>{
  const p=new URL(absolute(request)).pathname;calls.push({path:p,cache:options.cache||request.cache});
  if(network.offline)throw Error('Offline');
  const body=network.badPath===p?'wrong bytes':p==='/'&&network.newHome?network.newHome:fixture.get(p)||'not found';
  return new Response(body,{status:network.status});
 };
 vm.runInNewContext(raw,{self,caches:store,crypto:webcrypto,Response,Request,fetch,URL,Map,Uint8Array,Array,AbortSignal,Error,Promise});
 async function lifecycle(name){let p;handlers[name]({waitUntil:x=>p=x});return await p}
 async function get(path,mode='navigate'){
  let response;handlers.fetch({request:{url:origin+path,mode,method:'GET'},respondWith:x=>response=x});
  return response?await response:null;
 }
 return {store,network,calls,get,install:()=>lifecycle('install'),activate:()=>lifecycle('activate'),activations:()=>activations};
}
test('complete install checks real release bytes before automatic activation',async()=>{
 const w=makeWorker();await w.install();assert.equal(w.activations(),1);await w.activate();
 assert.deepEqual(w.calls.map(x=>x.path),revisions.map(x=>x[0]));assert.ok(w.calls.every(x=>x.cache==='no-store'));
});
test('ordinary refresh serves the same latest HTML as a direct network load',async()=>{
 const w=makeWorker();await w.install();w.network.newHome='<html>next deployment</html>';
 assert.equal(await (await w.get('/')).text(),w.network.newHome);
 assert.equal(w.calls.at(-1).cache,'no-store');
});
test('offline refresh retains complete verified HTML, CSS, text and font',async()=>{
 const w=makeWorker();await w.install();w.network.offline=true;
 for(const [p] of revisions){const r=await w.get(p,p==='/'?'navigate':'cors');assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),fixture.get(p))}
});
test('poisoned old cache with matching claimed metadata is rejected',async()=>{
 const store=new Store(),old=await store.open('muradzha-shell-v1.15.8-poisoned');
 for(const [p] of revisions)await old.put(p,new Response('stale bytes'));
 await old.put('/__muradzha_cache_revisions__',new Response(JSON.stringify(Object.fromEntries(revisions))));
 const w=makeWorker(store);await w.install();await w.activate();
 assert.ok(w.calls.some(x=>x.path===cssPath));assert.ok(w.calls.some(x=>x.path===dataPath));
 assert.deepEqual(Buffer.from(await (await w.get(cssPath,'cors')).arrayBuffer()),fixture.get(cssPath));
 assert.deepEqual(await store.keys(),[cacheKey]);
});
test('corrupt current cache is repaired from verified network bytes',async()=>{
 const w=makeWorker();await w.install();await (await w.store.open(cacheKey)).put(cssPath,new Response('old font CSS'));
 assert.deepEqual(Buffer.from(await (await w.get(cssPath,'cors')).arrayBuffer()),fixture.get(cssPath));
});
test('corrupt font is never silently returned offline',async()=>{
 const w=makeWorker();await w.install();await (await w.store.open(cacheKey)).put(fontPath,new Response('not a font'));w.network.offline=true;
 assert.equal((await w.get(fontPath,'cors')).status,503);
});
test('bad deployment bytes prevent activation and preserve previous cache',async()=>{
 const store=new Store();await (await store.open('muradzha-shell-previous')).put('/',new Response('previous'));
 const w=makeWorker(store);w.network.badPath=fontPath;
 await assert.rejects(w.install(),/integrity mismatch/);assert.equal(w.activations(),0);
 assert.deepEqual(await store.keys(),['muradzha-shell-previous']);
});
test('actual unchanged asset bytes are reused, independent of metadata labels',async()=>{
 const store=new Store(),old=await store.open('muradzha-shell-old');
 for(const [p] of revisions)if(p.startsWith('/assets/build/')||p.startsWith('/assets/icons/'))await old.put(p,new Response(fixture.get(p)));
 const w=makeWorker(store);await w.install();assert.deepEqual(w.calls.map(x=>x.path),['/','/manifest.webmanifest']);
});
test('blocked storage still serves online navigation',async()=>{
 const w=makeWorker(new Store({blocked:true}));assert.equal((await w.get('/')).status,200);
 w.network.offline=true;assert.equal((await w.get('/')).status,503);
});
test('new release asset URLs and non-root navigations pass through',async()=>{
 const w=makeWorker();assert.equal(await w.get('/assets/build/app-new.css','cors'),null);
 assert.equal(await w.get('/index.html'),null);assert.equal(await w.get('/unknown'),null);
});
test('server errors fall back to verified offline home',async()=>{
 const w=makeWorker();await w.install();w.network.status=503;
 assert.deepEqual(Buffer.from(await (await w.get('/')).arrayBuffer()),fixture.get('/'));
});
test('font response bytes equal the original bundled WOFF2',async()=>{
 const w=makeWorker();await w.install();w.network.offline=true;
 assert.deepEqual(Buffer.from(await (await w.get(fontPath,'cors')).arrayBuffer()),readFileSync('public/assets/fonts/Hafs_20.woff2'));
});

test('PWA manifest icons are valid WebP assets served from verified cache while offline',async()=>{
 const w=makeWorker();await w.install();w.network.offline=true;
 for(const icon of iconPaths){
  const response=await w.get(icon,'no-cors');
  assert.equal(response.status,200);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),fixture.get(icon));
  assert.equal(fixture.get(icon).toString('ascii',0,4),'RIFF');
  assert.equal(fixture.get(icon).toString('ascii',8,12),'WEBP');
 }
});
test('a corrupt cached PWA icon is never returned when offline and is repaired when online',async()=>{
 const w=makeWorker();await w.install();const icon=iconPaths[0];
 await (await w.store.open(cacheKey)).put(icon,new Response('corrupted icon'));
 w.network.offline=true;assert.equal((await w.get(icon,'no-cors')).status,503);
 w.network.offline=false;
 assert.deepEqual(Buffer.from(await (await w.get(icon,'no-cors')).arrayBuffer()),fixture.get(icon));
 w.network.offline=true;
 assert.deepEqual(Buffer.from(await (await w.get(icon,'no-cors')).arrayBuffer()),fixture.get(icon));
});
