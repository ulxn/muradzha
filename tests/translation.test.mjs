import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {alignRows,verifyTranslation} from '../scripts/indonesian.mjs';
const js=readFileSync('public/assets/app.js','utf8');
const source=js.slice(js.indexOf('function meaningBlock('),js.indexOf("$('translateAyah').onclick="));
function setup(language){
 const make=(tag,cls,textContent)=>({tag,cls,textContent,children:[],attributes:{},hidden:false,
  append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},setAttribute(n,v){this.attributes[n]=v}});
 const nodes={ayahMeaning:make('div'),translateAyah:make('button')},calls=[];
 const env=vm.createContext({make,selection:{surah:2,ayah:2},state:{language},translationTicket:0,$:id=>nodes[id],
  loadSurah:async n=>{calls.push(n);return [['','other',''],['','English sample','English note']];},
  indonesian:async()=>{calls.push('id');return [[],[['other',''],['Indonesian sample','Indonesian note']]];}});
 vm.runInContext(source,env);return {env,nodes,calls,show:()=>vm.runInContext('showTranslation()',env)};
}
test('a held ayah selects the correct surah and language, including both sets of notes',async()=>{
 for(const mode of ['en','id','both']){
  const h=setup(mode);await h.show();
  assert.deepEqual(h.calls,mode==='en'?[2]:mode==='id'?['id']:[2,'id']);
  const rows=h.nodes.ayahMeaning.children.map(s=>s.children[0]);
  assert.equal(rows.length,h.calls.length);
  for(const r of rows){
   const name=r.lang==='id'?'Indonesian':'English';
   assert.equal(r.children[1].textContent,name+' sample');
   assert.equal(r.children[2].children[1].textContent,name+' note');
  }
 }
});
test('if one translation is unavailable its retry cannot mask the other or leak late data',async()=>{
 const h=setup('both');h.env.indonesian=async()=>{throw Error('offline')};await h.show();
 const slots=h.nodes.ayahMeaning.children;
 assert.equal(slots[0].children[0].lang,'en');assert.equal(slots[1].children[1].textContent,'Retry');
 h.env.indonesian=async()=>{h.env.translationTicket++;return [[],[[],['late','']]];};
 await h.show();assert.equal(h.nodes.ayahMeaning.children[1].children.length,0);
});
test('Indonesian edition aligns by surah and ayah and rejects missing, duplicate and invalid references',()=>{
 const chapters=[{number:1,ayahs:2}],a={sura:'1',aya:'1',translation:'one',footnotes:'note'},b={...a,aya:'2',translation:'two'};
 const edition=alignRows([b,a],chapters,'1.0.1');
 assert.deepEqual(edition.surahs[0],[['one','note'],['two','note']]);
 for(const rows of [[a],[a,b,b],[a,{...b,translation:' '}],[b,{...a,sura:'0'}]])assert.throws(()=>alignRows(rows,chapters,'1.0.1'));
 assert.throws(()=>verifyTranslation({...edition,key:'unknown'},chapters));
});

import {loadIndonesian} from '../scripts/indonesian.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('chapter API fallback is validated, cached once and reused across app versions',async t=>{
 const root=await mkdtemp(join(tmpdir(),'translation-test-')),original=globalThis.fetch;
 t.after(async()=>{globalThis.fetch=original;await rm(root,{recursive:true,force:true});});
 const chapters=[{number:1,ayahs:2},{number:2,ayahs:1}];
 const calls=[];
 globalThis.fetch=async input=>{
  const url=new URL(input);calls.push(url.pathname);
  let response;
  if(url.pathname.endsWith('/list/id'))response=Response.json({translations:[]});
  else if(url.pathname.endsWith('/list'))response=Response.json({translations:[{key:'indonesian_affairs',version:'1.0.1'}]});
  else if(url.pathname.endsWith('.sqlite'))response=new Response('no database present');
  else {
   const n=Number(url.pathname.split('/').at(-1));
   response=Response.json({result:Array.from({length:chapters[n-1].ayahs},(_,i)=>({sura:String(n),aya:String(i+1),translation:'sample '+n+'-'+(i+1),footnotes:null}))});
  }
  Object.defineProperty(response,'url',{value:url.href});return response;
 };
 const edition=await loadIndonesian(root,chapters);
 assert.deepEqual(edition.surahs,[[['sample 1-1',''],['sample 1-2','']],[['sample 2-1','']]]);
 assert.equal(calls.filter(x=>x.includes('/translation/sura/')).length,2);
 calls.length=0;assert.deepEqual(await loadIndonesian(root,chapters),edition);
 assert.ok(calls.every(c=>c.includes('/translations/list')));
});
