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
test('desktop follows page changes and offscreen words; mobile does not scroll',()=>{
 const calls=[];let mobile=false;
 globalThis.matchMedia=q=>({matches:q.includes('767')&&mobile});
 globalThis.window={scrollY:500,scrollTo:o=>calls.push(o)};
 globalThis.document={querySelector:()=>({getBoundingClientRect:()=>({top:700})})};
 const r=Object.create(MushafReader.prototype);
 Object.assign(r,{page:565,position:16,lastRenderedPosition:15,steps:Array.from({length:20},()=>({hi:5})),viewport:{getBoundingClientRect:()=>({top:-300})},node:{querySelector:()=>({getBoundingClientRect:()=>({top:750,bottom:790})})}});
 r.followReading('564');assert.equal(calls[0].top,180);
 r.position++;r.followReading('565');assert.equal(calls[1].top,1210);
 mobile=true;r.position++;r.followReading('565');assert.equal(calls.length,2);
 delete globalThis.window;delete globalThis.document;delete globalThis.matchMedia;
});
