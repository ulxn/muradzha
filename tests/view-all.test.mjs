import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../public/assets/app.js',import.meta.url),'utf8');
const segment=code.slice(code.indexOf('function localPracticeAnchor('),code.indexOf('function render(opts='));
function harness(anchor,all=true){
 const current={surah:68,display:'mushaf',from:1,to:52,ayah:35,page:565,mushafPage:565,mushafPosition:35,showAll:all};
 const env={practiceAnchor:anchor,mushaf:{busy:false,all,toggleAll(){this.all=!this.all}},snapshot:()=>({...current}),$:()=>({addEventListener:(type,fn)=>env.click=fn}),resumeEntry:async entry=>{env.resumed=entry},showLoadError:e=>{throw e}};
 vm.createContext(env);vm.runInContext(segment,env);return env;
}
test('hide all rejects stale Al-Baqarah anchor and stays in current Al-Qalam session',async()=>{
 const e=harness({surah:2,display:'mushaf',from:1,to:286,mushafPosition:3});await e.click();assert.equal(e.resumed.surah,68);assert.equal(e.resumed.mushafPosition,35);assert.equal(e.resumed.mushafPage,565);assert.equal(e.resumed.showAll,false);assert.equal(e.resumed.practiceAnchor,null);
});
test('same-surah hide all restores exact word progress before preview',async()=>{
 const e=harness({surah:68,display:'mushaf',from:1,to:52,mushafPosition:174,mushafPage:564,showAll:false});await e.click();assert.equal(e.resumed.mushafPosition,174);assert.equal(e.resumed.mushafPage,564);
});
test('missing anchor, changed range, or changed display never restores another session',async()=>{
 for(const anchor of [null,{surah:68,display:'ayah',from:1,to:52},{surah:68,display:'mushaf',from:15,to:52}]){const e=harness(anchor);await e.click();assert.equal(e.resumed.mushafPosition,35);assert.equal(e.resumed.display,'mushaf');}
});
test('show all captures current session and busy clicks leave it untouched',async()=>{
 const e=harness(null,false);await e.click();assert.equal(e.practiceAnchor.surah,68);assert.equal(e.practiceAnchor.mushafPosition,35);assert.equal(e.mushaf.all,true);e.mushaf.busy=true;await e.click();assert.equal(e.resumed,undefined);
});
