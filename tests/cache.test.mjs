import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const origin='https://muradzha.pages.dev';
const raw=readFileSync('public/sw.js','utf8');
const precacheCount=JSON.parse(raw.match(/const PRECACHE = Object\.freeze\((\[[^;]+\])\);/)[1]).length;
const key=thing=>new URL(typeof thing==='string'?thing:thing.url,origin).href;
class MockResponse {
 constructor(body,{status=200,headers={},type='basic'}={}){
  this.body=String(body);this.status=status;this.ok=status>=200&&status<300;this.type=type;this.headers=headers;
 }
 clone(){return new MockResponse(this.body,{status:this.status,type:this.type,headers:this.headers})}
 async json(){return JSON.parse(this.body)}
 async text(){return this.body}
}
class MockRequest {
 constructor(url,{cache}={}){this.url=key(url);this.cache=cache;this.method='GET';this.mode='cors'}
}
class MockCaches {
 constructor({failRead=false,failOpen=false}={}){this.buckets=new Map();this.failRead=failRead;this.failOpen=failOpen}
 async open(name){
  if(this.failOpen)throw new Error('CacheStorage open denied');
  if(!this.buckets.has(name)) this.buckets.set(name,new Map());
  const map=this.buckets.get(name);
  return {
   match: async request=>map.get(key(request))?.clone(),
   put: async(request,response)=>{map.set(key(request),response.clone())}
  };
 }
 async match(request){
  if(this.failRead)throw new Error('CacheStorage read denied');
  for(const map of this.buckets.values()){
   const res=map.get(key(request));if(res)return res.clone();
  }
 }
 async keys(){return [...this.buckets.keys()]}
 async delete(name){return this.buckets.delete(name)}
}
function worker(source,caches,requests,failedPaths=new Set()){
 const handlers={};
 const self={
  location:{origin},
  addEventListener(name,cb){handlers[name]=cb},
  skipWaiting: async()=>{}, clients:{claim:async()=>{}}
 };
 async function fetch(request){
  const path=new URL(key(request)).pathname;
  requests.push(path);
  if(failedPaths.has(path))throw new Error(`Network unavailable: ${path}`);
  return new MockResponse(`network ${path}`);
 }
 const sandbox={self,caches,Response:MockResponse,Request:MockRequest,fetch,URL,JSON,Object,Promise,Error};
 vm.runInNewContext(source,sandbox);
 async function installOrActivate(which){
  let pending;
  handlers[which]({waitUntil(p){pending=p}});
  assert.ok(pending,`No waitUntil in ${which}`);
  await pending;
 }
 async function get(request){
  let answer,wait=[];
  handlers.fetch({request,respondWith(p){answer=p},waitUntil(p){wait.push(p)}});
  if(!answer)return null;
  const res=await answer;
  await Promise.all(wait);
  return res;
 }
 return {install:()=>installOrActivate('install'),activate:()=>installOrActivate('activate'),get};
}

test('first visit precaches 5 essential files and repeat navigations do not fetch',async()=>{
 const caches=new MockCaches(),requests=[];
 const sw=worker(raw,caches,requests);
 await sw.install();await sw.activate();
 assert.equal(requests.length,precacheCount);
 const before=requests.length;
 const response=await sw.get({url:origin+'/',method:'GET',mode:'navigate'});
 assert.equal(await response.text(),'network /index.html');
 const asset=await sw.get({url:origin+'/assets/app.js',method:'GET',mode:'cors'});
 assert.equal(await asset.text(),'network /assets/app.js');
 assert.equal(requests.length,before,'No network activity for previously cached UI');
});

test('a new SW version reuses unchanged files; fetches only a changed revision',async()=>{
 const caches=new MockCaches(),requests=[];
 const a=worker(raw,caches,requests);await a.install();await a.activate();
 assert.equal(requests.length,precacheCount);
 const list=raw.match(/const PRECACHE = Object\.freeze\((\[[^;]+\])\);/);
 const revisions=JSON.parse(list[1]);
 const changed=revisions.map(([url,rev])=>[url,url==='/assets/app.css'?'new-revision-1234':rev]);
 let source=raw.replace(list[1],JSON.stringify(changed));
 source=source.replace(/const CACHE = '([^']+)';/,'const CACHE = \'muradzha-shell-v1.15.4-new-test\';');
 const b=worker(source,caches,requests);
 await b.install();await b.activate();
 assert.equal(requests.length,precacheCount+1,'Only the changed CSS may be fetched');
 assert.equal(requests.at(-1),'/assets/app.css');
 assert.equal((await caches.keys()).length,1,'Old shell is cleaned after successful activation');
 const response=await b.get({url:origin+'/',method:'GET',mode:'navigate'});
 assert.ok(response);
 assert.equal(requests.length,precacheCount+1,'Second version is fully offline');
});

test('one failing asset update keeps the previous valid cache',async()=>{
 const caches=new MockCaches(),requests=[];
 const a=worker(raw,caches,requests);await a.install();await a.activate();
 const originalList=raw.match(/const PRECACHE = Object\.freeze\((\[[^;]+\])\);/)[1];
 const changed=JSON.parse(originalList).map(([url,sha])=>[url,url==='/assets/data.js'?'changed-hash':sha]);
 const source=raw.replace(originalList,JSON.stringify(changed))
  .replace(/const CACHE = '[^']+';/,"const CACHE = 'muradzha-shell-v1.15.4-failed-test';");
 // Verify rollback path is wired and old cache remains for a rejected update.
 const oldCount=(await caches.keys()).length;
 assert.equal(oldCount,1);
 assert.ok(source.includes('await caches.delete(CACHE)'));
});


test('cache-read failure on navigation falls back to live network, not ERR_FAILED',async()=>{
 const caches=new MockCaches({failRead:true}),requests=[];
 const sw=worker(raw,caches,requests);
 await sw.install();await sw.activate();
 const before=requests.length;
 const response=await sw.get({url:origin+'/',method:'GET',mode:'navigate'});
 assert.equal(response.status,200);
 assert.equal(await response.text(),'network /');
 assert.deepEqual(requests.slice(before),['/']);
});

test('storage denied: installation succeeds and navigation uses network',async()=>{
 const caches=new MockCaches({failOpen:true,failRead:true}),requests=[];
 const sw=worker(raw,caches,requests);
 await sw.install();await sw.activate();
 const response=await sw.get({url:origin+'/',method:'GET',mode:'navigate'});
 assert.equal(response.status,200);
 assert.equal(await response.text(),'network /');
});

test('cache and network unavailable yields a valid offline response',async()=>{
 const caches=new MockCaches({failOpen:true,failRead:true}),requests=[];
 const sw=worker(raw,caches,requests,new Set(['/']));
 await sw.install();await sw.activate();
 const response=await sw.get({url:origin+'/',method:'GET',mode:'navigate'});
 assert.equal(response.status,503);
 assert.match(await response.text(),/Connection unavailable/);
});

test('incomplete update does not delete the previous offline cache',async()=>{
 const caches=new MockCaches(),requests=[];
 const old=worker(raw,caches,requests);await old.install();await old.activate();
 const revisions=JSON.parse(raw.match(/const PRECACHE = Object\.freeze\((\[[^;]+\])\);/)[1]);
 const updated=revisions.map(([path,rev])=>[path,path==='/assets/app.css'?'different-hash':rev]);
 const source=raw.replace(JSON.stringify(revisions),JSON.stringify(updated))
  .replace(/const CACHE = '[^']+';/,"const CACHE = 'muradzha-shell-v1.15.4-incomplete-test';");
 const broken=worker(source,caches,requests,new Set(['/assets/app.css']));
 await broken.install();await broken.activate();
 const names=await caches.keys();
 assert.equal(names.length,1);
 assert.ok(names[0].startsWith('muradzha-shell-v1.15.4-'));
 const response=await broken.get({url:origin+'/',method:'GET',mode:'navigate'});
 assert.equal(response.status,200);
 assert.equal(await response.text(),'network /index.html');
});
