import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import vm from 'node:vm';
import {MUSHAF_INDEX as index} from '../public/assets/mushaf-index.js';
const hash=b=>createHash('sha256').update(b).digest('hex').slice(0,16);
const raw=readFileSync('public/sw.js','utf8');
const selected=[index.pages[563].font,index.pages[563].path,index.pages[564].font,index.pages[564].path];
const bytes=new Map(selected.map(p=>[p,readFileSync('public'+p)]));
bytes.set('/',Buffer.from('test shell'));
const shell=[['/',hash(bytes.get('/'))]];
const demand=selected.map(p=>[p,hash(bytes.get(p))]);
const source=raw.replace(/const CACHE = '[^']*';/,"const CACHE = 'muradzha-shell-test';")
 .replace(/const PRECACHE = Object\.freeze\(\[[\s\S]*?\]\);/,`const PRECACHE = Object.freeze(${JSON.stringify(shell)});`)
 .replace(/const QURAN_ASSETS = Object\.freeze\(\[[\s\S]*?\]\);/,`const QURAN_ASSETS = Object.freeze(${JSON.stringify(demand)});`);
function harness(){
 const handlers={},stores=new Map(),calls=[];const network={offline:false,corrupt:false};
 const key=x=>new URL(typeof x==='string'?x:x.url,'https://test.local').pathname;
 const caches={keys:async()=>[...stores.keys()],delete:async n=>stores.delete(n),open:async n=>{if(!stores.has(n))stores.set(n,new Map());const store=stores.get(n);return {match:async p=>store.get(key(p))?.clone(),put:async(p,r)=>store.set(key(p),r.clone())}}};
 const self={location:{origin:'https://test.local'},addEventListener:(n,f)=>handlers[n]=f,skipWaiting:async()=>{},clients:{claim:async()=>{}}};
 const fetch=async req=>{calls.push(key(req));if(network.offline)throw Error('Offline');return new Response(network.corrupt?'bad':bytes.get(key(req)))};
 vm.runInNewContext(source,{self,caches,fetch,crypto:webcrypto,URL,Response,Request,AbortSignal,Uint8Array,Array,Map,Promise,Error});
 const get=async path=>{let value;handlers.fetch({request:{url:'https://test.local'+path,method:'GET',mode:'cors'},respondWith:p=>value=p});return value};
 return {get,caches,calls,network};
}
test('page and matched font load once, then survive ordinary refresh offline',async()=>{
 const h=harness();for(const p of selected)assert.equal((await h.get(p)).status,200);
 const count=h.calls.length;h.network.offline=true;
 for(const p of selected)assert.deepEqual(Buffer.from(await (await h.get(p)).arrayBuffer()),bytes.get(p));
 assert.equal(h.calls.length,count);
});
test('wrong cached QPC font is rejected and repaired from matching immutable URL',async()=>{
 const h=harness(),path=selected[0];await h.get(path);
 await (await h.caches.open('muradzha-quran-v2')).put(path,new Response('old font'));
 h.network.offline=true;assert.equal((await h.get(path)).status,503);
 h.network.offline=false;assert.deepEqual(Buffer.from(await (await h.get(path)).arrayBuffer()),bytes.get(path));
});
test('corrupt network page cannot be cached as valid Qur’an data',async()=>{
 const h=harness();h.network.corrupt=true;assert.equal((await h.get(selected[1])).status,503);
 assert.equal(await (await h.caches.open('muradzha-quran-v2')).match(selected[1]),undefined);
});
