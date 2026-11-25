import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync('public/assets/app.js','utf8');
const setup=source.slice(source.indexOf("'use strict';"),source.indexOf('const themeKey='));
function loadPreferences(value){
 const context={VERSES:Array.from({length:52},()=>['text','meaning']),localStorage:{getItem:()=>value}};
 return vm.runInNewContext(setup+';JSON.stringify({from:state.from,to:state.to,mode:state.mode,dir:state.dir})',context);
}
test('missing, null, malformed and scalar preferences cannot crash startup',()=>{
 for(const value of [null,'null','[]','42','true','"text"','{']){
  assert.deepEqual(JSON.parse(loadPreferences(value)),{from:1,to:52,mode:'verse',dir:1});
 }
});
test('valid preferences survive, invalid ranges reset',()=>{
 assert.deepEqual(JSON.parse(loadPreferences('{"from":51,"to":52,"mode":"phrase","dir":-1}')),{from:51,to:52,mode:'phrase',dir:-1});
 assert.deepEqual(JSON.parse(loadPreferences('{"from":52,"to":1}')),{from:1,to:52,mode:'verse',dir:1});
});
test('word segmentation preserves Quran reading marks, strips only waqf separators',()=>{
 const start=source.indexOf('const clean='),end=source.indexOf('function buildUnits()');
 const clean=vm.runInNewContext(source.slice(start,end)+';clean');
 assert.equal(clean('ا۟ بۜ جࣖ'),'ا۟ بۜ جࣖ');
 assert.equal(clean('كلمةۖ كلمةۚ كلمة'),'كلمة كلمة كلمة');
});
