import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MUSHAF_INDEX as index} from '../public/assets/mushaf-index.js';
import {makeSteps,MushafReader,bookIcon} from '../public/assets/mushaf.js';
const config=(surah,mode='verse',dir=1)=>({surah,from:1,to:Math.max(...index.verses.filter(v=>v[0]===surah).map(v=>v[1])),mode,dir});
test('all modes cover every printable word exactly once in all 114 surahs',()=>{
 for(let s=1;s<=114;s++)for(const mode of ['verse','word','phrase']){
  const expected=index.verses.filter(v=>v[0]===s).flatMap(v=>Array.from({length:v[3]-v[2]},(_,i)=>v[2]+i));
  const steps=makeSteps(index,config(s,mode));const actual=steps.flatMap(u=>Array.from({length:u.hi-u.lo+1},(_,i)=>u.lo+i));
  assert.deepEqual(actual,expected,`${s}/${mode}`);
  for(const step of steps){const p=index.pages[step.page-1];assert.ok(step.lo>=p.first&&step.hi<=p.last)}
  assert.deepEqual(makeSteps(index,config(s,mode,-1)),steps.toReversed());
 }
});
test('Al-Qalam matches reference pages and no reveal crosses a page',()=>{
 const steps=makeSteps(index,config(68));assert.equal(steps.length,52);
 assert.equal(steps[14].page,564);assert.equal(steps[15].page,565);assert.equal(steps[41].page,565);assert.equal(steps[42].page,566);
});
function reader(){
 const r=Object.create(MushafReader.prototype);Object.assign(r,{index,position:0,visible:new Set(),history:[],steps:[],active:true,busy:false});
 r.render=()=>{};r.configure(config(68));return r;
}
test('view all and page browsing preserve practice position',()=>{
 const r=reader();for(let n=0;n<5;n++)r.next();const visible=new Set(r.visible);
 r.toggleAll();r.next();assert.equal(r.page,565);r.next();assert.equal(r.page,566);
 r.toggleAll();assert.equal(r.position,5);assert.equal(r.page,564);assert.deepEqual(r.visible,visible);
 r.back();assert.equal(r.position,4);r.reset();assert.equal(r.position,0);assert.equal(r.visible.size,0);
});
test('previous restores previous page and reset preserves configured range/direction',()=>{
 const r=reader();for(let n=0;n<16;n++)r.next();assert.equal(r.page,565);r.back();assert.equal(r.page,564);
 r.configure({surah:68,from:15,to:17,mode:'verse',dir:-1});r.next();assert.equal(r.verse,17);r.reset();assert.equal(r.steps[0].verse,17);assert.equal(r.page,565);
});
test('busy page load blocks repeated navigation; toggling display does not reset position',()=>{
 const r=reader();r.next();r.busy=true;r.next();r.back();r.toggleAll();assert.equal(r.position,1);assert.equal(r.all,false);
 r.busy=false;r.configure(config(68));assert.equal(r.position,1);
});
test('the book asset emphasizes the matching side without a border',()=>{
 assert.match(bookIcon(true),/i-book book-right/);assert.match(bookIcon(false),/i-book book-left/);
});
test('resume reconstructs exact visible words and previous-page history',()=>{
 for(const mode of ['verse','phrase','word']){
  const original=reader();original.configure(config(68,mode));
  for(let i=0;i<Math.min(80,original.steps.length);i++)original.next();
  const resumed=reader();resumed.configure(config(68,mode));resumed.restore(original.position,original.page);
  assert.deepEqual(resumed.visible,original.visible);assert.deepEqual(resumed.history,original.history);assert.equal(resumed.page,original.page);
  resumed.back();original.back();assert.deepEqual(resumed.visible,original.visible);assert.equal(resumed.page,original.page);
 }
});
test('invalid saved position is clamped and view-all does not become permanent',()=>{
 const r=reader();r.restore(999999);assert.equal(r.position,r.steps.length);assert.equal(r.all,false);
 r.restore(-4,999);assert.equal(r.position,0);assert.equal(r.page,564);
});
