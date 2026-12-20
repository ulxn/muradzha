import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MushafReader} from '../public/assets/mushaf.js';
test('ayah marker follows final word, and view all includes markers',()=>{
 const source=readFileSync(new URL('../public/assets/mushaf.js',import.meta.url),'utf8');
 const expression=source.match(/const shown=([^;]+);/)[1];
 const shown=Function('outside','marker','id',`return ${expression}`);
 const r={all:false,visible:new Set()};
 assert.equal(shown.call(r,false,true,11),false);
 r.visible.add(9);assert.equal(shown.call(r,false,true,11),false);
 r.visible.add(10);assert.equal(shown.call(r,false,true,11),true);
 r.visible.delete(10);assert.equal(shown.call(r,false,true,11),false);
 r.all=true;assert.equal(shown.call(r,false,true,11),true);
});
import {makeSteps} from '../public/assets/mushaf.js';
import {restoredPosition,activity,readerGestures,normalizeMode} from '../public/assets/reading.js';
const index={pages:[{first:31,last:35}],verses:[[1,1,31,34,1,1]]};
const config={surah:1,from:1,to:1,mode:'word',dir:1};
test('one full word per step with the same QPC IDs throughout',()=>{
 const steps=makeSteps(index,config);
 assert.deepEqual(steps.map(s=>[s.lo,s.hi]),[[31,31],[32,32],[33,33]]);
 assert.ok(steps.every(s=>!('partial' in s)));
});
test('step backwards, hide all, and resume keep whole-word progress',()=>{
 const r=Object.assign(Object.create(MushafReader.prototype),{index,visible:new Set(),active:false,render(){}});
 r.configure(config);r.next();assert.deepEqual([...r.visible],[31]);
 r.restore(2,1);assert.deepEqual([...r.visible],[31,32]);
 r.next();assert.deepEqual([...r.visible],[31,32,33]);r.back();assert.equal(r.visible.has(33),false);
 r.toggleAll();r.toggleAll();assert.equal(r.position,2);assert.deepEqual([...r.visible],[31,32]);
});
test('migrate v3.5 letter positions using the word ID, retain old word positions unchanged',()=>{
 const steps=makeSteps(index,config);
 assert.equal(normalizeMode('letter'),'word');assert.equal(normalizeMode('word'),'word');
 for(const n of [0,1,2,3]){
  const old={mode:'word',display:'mushaf',page:1,ayah:1,mushafPosition:n};
  assert.equal(restoredPosition(steps,old),n);
  assert.equal(restoredPosition(steps,{...old,mode:'letter',lastWord:n?30+n:null,mushafPosition:n*15}),n);
 }
 assert.equal(restoredPosition(steps,{mode:'letter',page:1,ayah:1,mushafPosition:3,lastWord:31}),1);
});
test('taps, holds, vertical scrolling, drags and page swipes are mutually exclusive',()=>{
 assert.equal(activity(1,1,50,false,false),'tap');
 assert.equal(activity(88,5,250,false,true),'next');
 assert.equal(activity(-88,5,100,false,true),'previous');
 assert.equal(activity(70,110,500,false,true),null);
 assert.equal(activity(1,1,200,false,true),null);
 assert.equal(activity(66,0,550,true,true),'hold');
});
test('real pointer sequence cancels threshold on a drag or background and never taps after a hold',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const surface=new EventTarget(),word={isConnected:true},log=[];
 globalThis.document=new EventTarget();globalThis.window=new EventTarget();
 t.after(()=>{delete globalThis.document;delete globalThis.window;});
 surface.closest=s=>s==='.qpc-word.revealed'?word:null;
 const trigger=(name,x)=>surface.dispatchEvent(Object.assign(new Event('pointer'+name),{pointerId:1,clientX:x,clientY:120,isPrimary:true,button:0}));
 readerGestures(surface,{blocked:()=>false,select:w=>{assert.equal(w,word);log.push('hold');},toggle:()=>log.push('tap'),turn:n=>log.push(n)});
 trigger('down',0);t.mock.timers.tick(480);trigger('up',0);
 trigger('down',0);trigger('move',20);t.mock.timers.tick(520);trigger('up',110);
 trigger('down',0);document.dispatchEvent(new Event('visibilitychange'));t.mock.timers.tick(500);trigger('up',0);
 trigger('down',0);trigger('up',1);
 assert.deepEqual(log,['hold',1,'tap']);
});
