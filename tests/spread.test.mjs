import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MushafReader,spreadPages} from '../public/assets/mushaf.js';
test('all 604 pages pair odd right and next even left, including boundaries',()=>{
 for(let p=1;p<=604;p++){const {right,left}=spreadPages(p);assert.equal(right%2,1);assert.equal(left,right+1);assert.ok(right>=1&&left<=604);assert.ok([right,left].includes(p));}
 assert.deepEqual(spreadPages(543),{right:543,left:544});assert.deepEqual(spreadPages(544),{right:543,left:544});
});
function setup(width,height,landscape){
 const classes=new Set(),node=page=>({dataset:{page},style:{}});
 return Object.assign(Object.create(MushafReader.prototype),{
  active:true,page:544,position:15,all:true,visible:new Set([1,2]),landscape:{matches:landscape},node:node('544'),companion:node('543'),
  viewport:{clientWidth:width,clientHeight:height,classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k);}},classes}
 });
}
const scale=node=>parseFloat(node.style.transform.slice(6));
test('rotation fits both pages in reserved space without changing progress or swapping sides',()=>{
 const r=setup(1400,676,true);r.fit();
 assert.ok(parseFloat(r.node.style.left)<700);assert.ok(parseFloat(r.companion.style.left)>700);
 assert.ok(scale(r.node)*1110<=676);assert.ok(r.viewport.classes.has('mushaf-spread'));
 r.landscape.matches=false;r.viewport.clientWidth=360;r.viewport.clientHeight=680;r.fit();
 assert.equal(r.node.style.left,'0px');assert.ok(!r.viewport.classes.has('mushaf-spread'));
 assert.equal(r.position,15);assert.equal(r.page,544);assert.equal(r.all,true);assert.deepEqual([...r.visible],[1,2]);
});
test('focus does not read moving header geometry or alter the printed rectangle',()=>{
 const r=setup(370,570,false);
 r.fit();const before={...r.node.style};
 r.viewport.getBoundingClientRect=()=>{throw Error('Header must not determine fit')};
 r.fit();assert.deepEqual(r.node.style,before);
 r.viewport.clientHeight=800;r.fit();assert.notEqual(r.node.style.transform,before.transform);
 r.viewport.clientHeight=570;r.fit();assert.deepEqual(r.node.style,before);
 r.viewport.clientWidth=300;r.fit();assert.notEqual(r.node.style.transform,before.transform);
});
test('no word falls offscreen in a range of mobile, tablet and desktop sizes',()=>{
 for(const [width,height] of [[315,398],[370,656],[830,249],[1430,689],[999,1330],[2480,1200]]){
  const r=setup(width,height,width>height);r.fit();
  for(const n of r.landscape.matches?[r.node,r.companion]:[r.node]){
   const k=scale(n);
   assert.ok(parseFloat(n.style.left)+k*640<=width+.001);
   assert.ok(parseFloat(n.style.top)+k*1110<=height+.001);
  }
 }
});
