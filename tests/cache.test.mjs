import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
const origin='https://muradzha.pages.dev';
const raw=readFileSync('public/sw.js','utf8');
const shell=JSON.parse(raw.match(/const PRECACHE = Object\.freeze\((\[[^;]+\])\);/)[1]);
const quran=JSON.parse(raw.match(/const QURAN_ASSETS = Object\.freeze\((\[[^;]+\])\);/)[1]);
const cacheKey=raw.match(/const CACHE = '([^']+)';/)[1];
const lookup=new Map([...shell,...quran]);
const fixture=new Map(lookup.keys().map(p=>[p,readFileSync(p==='/'?'public/index.html':'public'+p)]));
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
 const handlers={},calls=[],net={offline:false,badPath:null,newHome:null,status:200};let activations=0;
 const self={location:{origin},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>activations++,clients:{claim:async()=>{}}};
 const fetch=async(request,options={})=>{
  const p=new URL(absolute(request)).pathname;calls.push({path:p,cache:options.cache||request.cache});
  if(net.offline)throw Error('Offline');
  const body=net.badPath===p?'corrupted':p==='/'&&net.newHome?net.newHome:fixture.get(p)||'not found';
  return new Response(body,{status:net.status});
 };
 vm.runInNewContext(raw,{self,caches:store,crypto:webcrypto,Response,Request,fetch,URL,Map,Uint8Array,Array,AbortSignal,Error,Promise});
 async function cycle(name){let p;handlers[name]({waitUntil:x=>p=x});return await p}
 async function get(path,mode='navigate'){
  let result;handlers.fetch({request:{url:origin+path,mode,method:'GET'},respondWith:x=>result=x});
  return result?await result:null;
 }
 return {store,calls,net,get,install:()=>cycle('install'),activate:()=>cycle('activate'),activations:()=>activations};
}
test('shell installation requests only default surah, not 114',async()=>{
 const w=makeWorker();await w.install();await w.activate();
 assert.equal(w.activations(),1);
 assert.deepEqual(w.calls.map(c=>c.path),shell.map(s=>s[0]));
 assert.equal(w.calls.filter(c=>c.path.startsWith('/quran/')).length,1);
});
test('online HTML loads fresh, offline uses verified shell',async()=>{
 const w=makeWorker();await w.install();
 w.net.newHome='<html>new version</html>';assert.equal(await (await w.get('/')).text(),w.net.newHome);
 w.net.offline=true;assert.deepEqual(Buffer.from(await (await w.get('/')).arrayBuffer()),fixture.get('/'));
});
test('new surah requires one fetch, offline repeat needs zero requests',async()=>{
 const w=makeWorker();await w.install();const path=quran[0][0];
 const n=w.calls.length;
 assert.equal((await w.get(path,'cors')).status,200);
 assert.equal(w.calls.length,n+1);
 w.net.offline=true;
 assert.deepEqual(Buffer.from(await (await w.get(path,'cors')).arrayBuffer()),fixture.get(path));
 assert.equal(w.calls.length,n+1);
});
test('uncached surah returns 503 offline, never incomplete Quran',async()=>{
 const w=makeWorker();await w.install();w.net.offline=true;
 assert.equal((await w.get(quran[1][0],'cors')).status,503);
});
test('corrupt cached surah is rejected offline and repaired online',async()=>{
 const w=makeWorker();await w.install();const path=quran[2][0];
 await w.get(path,'cors');
 await (await w.store.open('muradzha-quran-v2')).put(path,new Response('corrupt'));
 w.net.offline=true;assert.equal((await w.get(path,'cors')).status,503);
 w.net.offline=false;assert.deepEqual(Buffer.from(await (await w.get(path,'cors')).arrayBuffer()),fixture.get(path));
});
test('changed or corrupt shell bytes fail atomic installation',async()=>{
 const w=makeWorker();w.net.badPath=shell[1][0];
 await assert.rejects(w.install(),/integrity mismatch/);assert.equal(w.activations(),0);
 assert.deepEqual(await w.store.keys(),[]);
});
test('corrupt font is never served from cache when offline',async()=>{
 const w=makeWorker();await w.install();const font=shell.find(([path])=>path.endsWith('.woff2'))[0];
 await (await w.store.open(cacheKey)).put(font,new Response('wrong'));w.net.offline=true;
 assert.equal((await w.get(font,'cors')).status,503);
});
test('PWA icons are SHA-verified and available offline after install',async()=>{
 const w=makeWorker();await w.install();w.net.offline=true;
 for(const [path] of shell.filter(([p])=>p.startsWith('/assets/icons/'))){
  assert.deepEqual(Buffer.from(await (await w.get(path,'no-cors')).arrayBuffer()),fixture.get(path));
 }
});
test('storage blocked does not break online navigation',async()=>{
 const w=makeWorker(new Store({blocked:true}));assert.equal((await w.get('/')).status,200);
 w.net.offline=true;assert.equal((await w.get('/')).status,503);
});
test('unknown route and newer hashed files are not served stale',async()=>{
 const w=makeWorker();assert.equal(await w.get('/new/path'),null);
 assert.equal(await w.get('/assets/build/future-1234.js','cors'),null);
});

test('installed app upgrades preserve downloaded pages, fonts, bookmarks storage and unrelated caches',async()=>{
 const store=new Store(),w=makeWorker(store);
 const prior='muradzha-shell-v3.4.5-previous';
 const old=await store.open(prior),data=await store.open('muradzha-quran-v2');
 await old.put('/',new Response('old app'));
 const local=await store.open('other-site');
 await local.put('/unrelated',new Response('unrelated'));
 const assets=quran.filter(([p])=>!shell.some(([s])=>s===p));
 const samples=[assets.find(([p])=>p.startsWith('/quran/')),assets.find(([p])=>p.endsWith('.woff2')),assets.find(([p])=>p.startsWith('/mushaf/')&&p.endsWith('.json'))];
 for(const [path] of samples)await data.put(path,new Response(fixture.get(path)));
 const reuse=shell.find(([path])=>path.includes('/build/')&&path.endsWith('.woff2'))[0];
 await old.put(reuse,new Response(fixture.get(reuse)));
 await w.install();
 assert.ok((await store.keys()).includes(prior));
 assert.ok(!w.calls.some(c=>c.path===reuse));
 await w.activate();
 assert.deepEqual((await store.keys()).sort(),['other-site','muradzha-quran-v2',cacheKey].sort());
 w.net.offline=true;
 const before=w.calls.length;
 for(const [path] of samples)assert.deepEqual(Buffer.from(await (await w.get(path,'cors')).arrayBuffer()),fixture.get(path));
 const id=shell.find(([p])=>p.includes('/indonesian-'))[0];
 assert.deepEqual(Buffer.from(await (await w.get(id,'cors')).arrayBuffer()),fixture.get(id));
 assert.equal(w.calls.length,before);
 assert.deepEqual(Buffer.from(await (await w.get('/mushaf/68/35')).arrayBuffer()),fixture.get('/'));
 assert.deepEqual(Buffer.from(await (await w.get('/ayat/68/35')).arrayBuffer()),fixture.get('/'));
 assert.doesNotMatch(raw,/localStorage|indexedDB\.deleteDatabase/);
});
test('incomplete update never replaces an installed shell or removes earlier data',async()=>{
 const store=new Store(),w=makeWorker(store),prior='muradzha-shell-v3.4.5-previous';
 await (await store.open(prior)).put('/',new Response('previous release'));
 await (await store.open('muradzha-quran-v2')).put('/saved',new Response('saved page'));
 w.net.badPath=shell.find(([path])=>path.includes('/indonesian-'))[0];
 await assert.rejects(w.install(),/integrity mismatch/);
 assert.equal(w.activations(),0);
 assert.deepEqual(await store.keys(),[prior,'muradzha-quran-v2']);
 assert.equal(await (await (await store.open(prior)).match('/')).text(),'previous release');
 assert.equal(await (await (await store.open('muradzha-quran-v2')).match('/saved')).text(),'saved page');
});
