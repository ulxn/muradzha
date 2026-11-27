import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const js=readFileSync('public/assets/app.js','utf8');
const source=js.slice(js.indexOf('function makeMeaning('),js.indexOf('const mushaf=new MushafReader'));
assert.ok(source.startsWith('function makeMeaning('));
function setup(){
 const element=()=>({children:[],textContent:'',hidden:false,attributes:{},replaceChildren(){this.children=[]},append(...items){this.children.push(...items)},setAttribute(k,v){this.attributes[k]=v}});
 const nodes=Object.fromEntries(['meaning','meaningToggle','meaningStatus'].map(k=>[k,element()]));
 const state={surah:68,cursor:1,units:[{verse:1},{verse:2}],meaning:true};
 // Deliberately artificial translation fixtures; no scripture data is altered.
 const VERSES=[['','translation fixture one','note fixture one'],['','translation fixture two','']];
 const context=vm.createContext({state,VERSES,$:id=>nodes[id],document:{createElement:element}});
 vm.runInContext(source,context);
 return {nodes,state,run:expression=>vm.runInContext(expression,context)};
}
test('per-ayah translation follows current practice cursor',()=>{
 const h=setup();h.run('makeMeaning()');const row=h.nodes.meaning.children[0];
 assert.equal(row.children[0].textContent,'68:2');assert.equal(row.children[1].textContent,'translation fixture two');
});
test('mushaf selected ayah overrides per-ayah cursor including its notes',()=>{
 const h=setup();h.run('makeMeaning(1)');const row=h.nodes.meaning.children[0];
 assert.equal(row.children[0].textContent,'68:1');assert.equal(row.children[1].textContent,'translation fixture one');
 assert.equal(row.children[2].children[1].textContent,'note fixture one');
});
test('translation toggle remains synchronized in both modes',()=>{
 const h=setup();h.state.meaning=false;h.run('makeMeaning(1)');
 assert.equal(h.nodes.meaning.hidden,true);assert.equal(h.nodes.meaningToggle.attributes['aria-checked'],'false');
 h.state.meaning=true;h.run('makeMeaning()');assert.equal(h.nodes.meaning.hidden,false);assert.equal(h.nodes.meaningStatus.textContent,'On');
});
