import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('complete cache shows availability; missing asset restores download without network',async()=>{
 const code=readFileSync(new URL('../public/assets/app.js',import.meta.url),'utf8');
 const a=code.indexOf('function showOfflineAvailability()'),b=code.indexOf('let scrollTimer;',a);
 const nodes={};let paths=['/','/page','/font','/id'];
 const env={edition:{path:'/id'},$:id=>nodes[id]??={},downloadRunning:false,downloader:{assets:[['/page','a'],['/font','b']]},offlineGroups:[['/page','/font']],libraryOpen:true,URL,caches:{keys:async()=>['muradzha-quran-v2'],open:async()=>({keys:async()=>paths.map(p=>({url:'https://example.com'+p}))})}};
 vm.createContext(env);vm.runInContext(code.slice(a,b),env);
 await vm.runInContext('updateCacheStatus()',env);
 assert.equal(nodes.downloadAll.hidden,true);assert.match(nodes.downloadStatus.textContent,/Available offline/);
 paths.pop();await vm.runInContext('updateCacheStatus()',env);
 assert.doesNotMatch(nodes.downloadStatus.textContent,/Available offline/);
 assert.match(nodes.downloadStatus.textContent,/Waiting/);
 paths.pop();await vm.runInContext('updateCacheStatus()',env);
 assert.equal(nodes.downloadAll.hidden,false);assert.doesNotMatch(nodes.downloadStatus.textContent,/Available offline/);
});
