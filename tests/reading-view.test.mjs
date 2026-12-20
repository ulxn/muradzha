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
import {makeSteps,letterPrefixes} from '../public/assets/mushaf.js';
import {restoredPosition,activity,readerGestures} from '../public/assets/reading.js';
const index={pages:[{first:1,last:5}],verses:[[1,1,1,4,1,1]]};
const config={surah:1,from:1,to:1,mode:'letter',dir:1};
const verses=[['بِسْمِ ٱللَّهِ مُوسَىٰ']];
test('letter prefixes retain marks and never manufacture a Qur’an word for a mismatched source',()=>{
 assert.deepEqual(letterPrefixes('بِسْمِ',1),[['بِ','بِسْ']]);
 assert.deepEqual(letterPrefixes('مُوسَىٰ',1),[['مُ','مُو','مُوسَ']]);
 assert.deepEqual(letterPrefixes('بِسْمِ',2),[]);
 assert.equal(makeSteps(index,config,[['بِسْمِ']]).length,3);
});
test('step backwards, hide all, and resume preserve the unfinished letter and conceal its marker',()=>{
 const r=Object.assign(Object.create(MushafReader.prototype),{index,visible:new Set(),active:false,render(){}});
 r.configure(config,verses);r.next();assert.equal(r.visible.size,0);
 r.restore(2,1);assert.equal(r.steps[1].partial,'بِسْ');assert.equal(r.visible.size,0);
 r.next();assert.deepEqual([...r.visible],[1]);r.back();assert.equal(r.visible.size,0);
 r.restore(r.steps.length-1,1);assert.equal(r.visible.has(3),false);r.next();assert.equal(r.visible.has(3),true);
 r.toggleAll();r.toggleAll();assert.equal(r.position,r.steps.length);
});
test('migrate old word position without opening the rest of the ayah',()=>{
 const steps=makeSteps(index,config,verses);
 for(const n of [0,1,2,3]){
  const pos=restoredPosition(steps,{mode:'word',display:'mushaf',page:1,ayah:1,mushafPosition:n});
  assert.equal(steps.slice(0,pos).filter(t=>!t.partial).length,n);
  if(n)assert.ok(!steps[pos-1].partial);
 }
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
