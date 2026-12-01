import test from 'node:test';
import assert from 'node:assert/strict';
import {keepScreenAwake,librarySwipe,enterFullscreen,leaveFullscreen,hizbLabel,HIZB_QUARTERS} from '../public/assets/mobile.js';
import {readFileSync} from 'node:fs';
const tick=()=>new Promise(r=>setImmediate(r));
test('wake lock acquired once, released hidden and reacquired visible',async()=>{
 const doc=new EventTarget();doc.hidden=false;let requests=0,releases=0;
 const nav={wakeLock:{request:async()=>{requests++;const lock=new EventTarget();lock.release=async()=>{releases++;lock.dispatchEvent(new Event('release'));};return lock;}}};
 const acquire=keepScreenAwake(nav,doc);await tick();await acquire();assert.equal(requests,1);
 doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));await tick();assert.equal(releases,1);
 doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));await tick();assert.equal(requests,2);
});
test('wake lock unsupported or rejected does not block app',async()=>{
 const doc=new EventTarget();doc.hidden=false;
 await keepScreenAwake({},doc)();await keepScreenAwake({wakeLock:{request:async()=>{throw Error('Low battery');}}},doc)();
});
test('fullscreen denied gracefully and navigationUI requested',async()=>{
 assert.equal(await enterFullscreen({fullscreenEnabled:false}),false);
 assert.equal(await enterFullscreen({fullscreenEnabled:true,documentElement:{requestFullscreen:async()=>{throw Error('No activation');}}}),false);
 let options;assert.equal(await enterFullscreen({fullscreenEnabled:true,documentElement:{requestFullscreen:async o=>{options=o;}}}),true);assert.equal(options.navigationUI,'hide');
 let exited=false;await leaveFullscreen({fullscreenElement:{},exitFullscreen:async()=>{exited=true;}});assert.equal(exited,true);
});
test('library swipe respects direction and vertical scrolling',()=>{
 assert.equal(librarySwipe(90,5,'surahs'),'bookmarks');assert.equal(librarySwipe(-90,5,'bookmarks'),'surahs');assert.equal(librarySwipe(40,2,'surahs'),'surahs');assert.equal(librarySwipe(80,120,'surahs'),'surahs');
});
test('240 ordered valid quarter boundaries cover all 60 hizbs',()=>{
 const index=JSON.parse(readFileSync('public/quran/index.json'));
 assert.equal(HIZB_QUARTERS.length,240);let previous=0;
 for(const [s,a] of HIZB_QUARTERS){assert.ok(a>=1&&a<=index.surahs[s-1].ayahs);const key=s*1000+a;assert.ok(key>previous);previous=key;}
 assert.equal(hizbLabel(1,1),'Hizb 1');assert.equal(hizbLabel(2,26),'¼ Hizb 1');assert.equal(hizbLabel(68,1),'¼ Hizb 57');assert.equal(hizbLabel(69,1),'½ Hizb 57');assert.equal(hizbLabel(114,6),'¾ Hizb 60');
});
test('page metadata includes boundaries beginning partway down a page',async()=>{
 const {pageHizbLabels}=await import('../public/assets/mobile.js');
 const index=JSON.parse(readFileSync('public/mushaf/index.json'));
 const labels=pageHizbLabels(index.verses);assert.equal(labels.length,604);
 assert.equal(labels[563],'¼ Hizb 57');assert.equal(labels[564],'¼ Hizb 57');assert.equal(labels[565],'½ Hizb 57');
});
test('reader history replaces ayah changes and keeps a root origin for deep links',()=>{
 const app=readFileSync('public/assets/app.js','utf8');
 assert.ok(app.includes("history.replaceState({libraryTab},'','/');history.pushState({reader:true,libraryTab}"));
 assert.ok(app.includes("history.replaceState({reader:true,libraryTab},'',path)"));
 assert.ok(app.includes("if(!libraryOpen&&history.state?.reader)history.back()"));
 const manifest=JSON.parse(readFileSync('public/manifest.webmanifest'));
 assert.equal(manifest.name,'Quran Мураджа');assert.equal(manifest.display,'standalone');
});
