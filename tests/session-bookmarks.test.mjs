import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../public/assets/app.js',import.meta.url),'utf8');
test('bookmarked page and recent entry retain ayah 35 and show-all mode as progress changes',()=>{
 const env={libraryOpen:false,VERSES:[1],bookmarks:[565],bookmarkSessions:{},recent:[],entry:{surah:68,ayah:35,page:565,mode:'verse',showAll:false,mushafPosition:35},snapshot(){return {...this.entry}},saveLibrary(){}};
 // Keep snapshot independent from the VM function call receiver.
 env.snapshot=()=>({...env.entry});vm.createContext(env);
 const start=code.indexOf('function recordRecent(){'),end=code.indexOf('function syncBookmark()',start);
 vm.runInContext(code.slice(start,end)+';recordRecent()',env);
 assert.equal(env.bookmarkSessions[565].ayah,35);assert.equal(env.recent[0].showAll,false);
 env.entry={...env.entry,ayah:36,showAll:true};vm.runInContext('recordRecent()',env);
 assert.equal(env.bookmarkSessions[565].ayah,36);assert.equal(env.recent[0].showAll,true);assert.equal(env.recent.length,1);
});
test('offline page dependency indexing matches the original complete dataset',()=>{
 const index=JSON.parse(readFileSync(new URL('../public/mushaf/index.json',import.meta.url)));
 const fast=Array.from({length:604},()=>new Set());for(const v of index.verses)for(let p=v[4];p<=v[5];p++)fast[p-1].add(v[0]);
 for(let p=1;p<=604;p++)assert.deepEqual([...fast[p-1]],[...new Set(index.verses.filter(v=>v[4]<=p&&v[5]>=p).map(v=>v[0]))]);
});
test('revisiting an older recent page moves it first without duplicate entries',()=>{
 const env={libraryOpen:false,VERSES:[1],bookmarks:[],bookmarkSessions:{},recent:[{page:10},{page:20},{page:30}],snapshot:()=>({surah:2,ayah:1,page:30}),saveLibrary(){}};
 vm.createContext(env);const start=code.indexOf('function recordRecent(){'),end=code.indexOf('function syncBookmark()',start);
 vm.runInContext(code.slice(start,end)+';recordRecent()',env);
 assert.deepEqual(Array.from(env.recent,e=>e.page),[30,10,20]);assert.ok(env.recent[0].updatedAt>0);
});
