import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MushafReader,spreadPages} from '../public/assets/mushaf.js';
test('all 604 pages pair odd right and next even left, including boundaries',()=>{
 for(let p=1;p<=604;p++){const {right,left}=spreadPages(p);assert.equal(right%2,1);assert.equal(left,right+1);assert.ok(right>=1&&left<=604);assert.ok([right,left].includes(p));}
 assert.deepEqual(spreadPages(543),{right:543,left:544});assert.deepEqual(spreadPages(544),{right:543,left:544});
});
test('rotation fits both pages without changing practice state',()=>{
 globalThis.window={visualViewport:{height:900},scrollY:0};globalThis.document={querySelector:()=>({getBoundingClientRect:()=>({height:60})})};globalThis.matchMedia=()=>({matches:false});
 const classes=new Set();const node=p=>({dataset:{page:String(p)},style:{}});
 const r=Object.create(MushafReader.prototype);Object.assign(r,{active:true,page:544,position:15,all:true,visible:new Set([1,2]),landscape:{matches:true},node:node(544),companion:node(543),viewport:{clientWidth:1400,style:{},classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)},getBoundingClientRect:()=>({top:100})}});
 r.fit();assert.ok(parseFloat(r.node.style.left)<700);assert.ok(parseFloat(r.companion.style.left)>700);assert.ok(parseFloat(r.viewport.style.height)<=676);assert.ok(classes.has('mushaf-spread'));
 r.landscape.matches=false;r.fit();assert.equal(r.node.style.left,'0px');assert.ok(!classes.has('mushaf-spread'));assert.equal(r.position,15);assert.equal(r.page,544);assert.equal(r.all,true);assert.deepEqual([...r.visible],[1,2]);
 delete globalThis.window;delete globalThis.document;delete globalThis.matchMedia;
});
test('mobile reader refits available height after fullscreen removal',()=>{
 globalThis.window={innerWidth:390,visualViewport:{height:800},scrollY:0};globalThis.document={querySelector:()=>({getBoundingClientRect:()=>({height:60})})};globalThis.matchMedia=()=>({matches:true});
 const r=Object.create(MushafReader.prototype);Object.assign(r,{active:true,landscape:{matches:false},node:{style:{}},viewport:{clientWidth:370,style:{},classList:{remove(){}},getBoundingClientRect:()=>({top:100})},windowedFrame:{width:390,height:800}});
 r.fit();const before=r.node.style.transform;
 window.visualViewport.height=900;r.fit();assert.notEqual(r.node.style.transform,before);
 window.visualViewport.height=800;r.fit();assert.equal(r.node.style.transform,before);
 r.viewport.clientWidth=300;r.fit();assert.notEqual(r.node.style.transform,before);
 delete globalThis.window;delete globalThis.document;delete globalThis.matchMedia;
});
