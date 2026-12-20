import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildLookup,normalizeBookmarks,normalizeMode,restoredPosition,validEntry,modes} from '../public/assets/reading.js';
import {makeSteps} from '../public/assets/mushaf.js';
import {MUSHAF_INDEX as index} from '../public/assets/mushaf-index.js';
import vm from 'node:vm';
const js=readFileSync('public/assets/app.js','utf8'),html=readFileSync('public/index.html','utf8');
const lookup=buildLookup(index);
test('independent palettes and practice settings, translation choices only on a held ayah',()=>{
 assert.deepEqual([...html.matchAll(/data-mode="(.*?)"/g)].map(m=>m[1]),modes);
 const panel=html.slice(html.indexOf('id="ayahSheet"'),html.indexOf('id="settingsBackdrop"'));
 const settings=html.slice(html.indexOf('id="settings"'),html.indexOf('id="sourcesBackdrop"'));
 assert.deepEqual([...panel.matchAll(/type="checkbox" value="(.*?)"/g)].map(m=>m[1]),['en','id']);
 assert.doesNotMatch(settings,/checkbox|data-language|translation language/i);
 assert.match(panel,/Kementerian Agama Republik Indonesia/);assert.match(panel,/Saheeh International · Noor International Center/);
 assert.match(panel,/id="arabicDisclosure"/);assert.doesNotMatch(html,/id="theme"|data-mode="letter"/);
 assert.deepEqual([...settings.matchAll(/data-appearance="(.*?)"/g)].map(m=>m[1]),['system','light','dark']);
 assert.deepEqual([...settings.matchAll(/data-page-theme="(.*?)"/g)].map(m=>m[1]),['light','paper','dark']);
 assert.doesNotMatch(html,/meaningToggle|translation-row|id="shuffle"|data-display="ayah"/);
 assert.match(html,/id="ayahSheet"/);assert.ok(js.includes("readStored('al-qalam-murojaah-v1')"));
 assert.ok(!js.includes("localStorage.setItem('al-qalam-murojaah-v1'"));
});
test('search supports numeric, Arabic and Latin input, including padded and Arabic numbers',()=>{
 const env={};
 vm.runInNewContext(js.slice(js.indexOf('const fold='),js.indexOf('const storeKey='))+'this.normalize=fold;',env);
 assert.equal(env.normalize('Al-Qalām'),'alqalam');assert.equal(env.normalize('الْقَلَمِ'),'القلم');
 assert.equal(env.normalize('٠٦٨'),'068');assert.equal(env.normalize('۶۸'),'68');
 assert.ok(js.includes("String(s.number).padStart(3,'0')"));
});
test('all juz starts resolve to printable ayat, including the second and third sections of Al-Baqarah',()=>{
 const quran=JSON.parse(readFileSync('public/quran/index.json'));
 for(const j of quran.juz){
  const s=j.items[0];assert.deepEqual(j.start,[s.surah,s.from]);
  const v=lookup.verses.get(j.start.join(':'));assert.ok(v);assert.ok(lookup.pages[v[4]-1].includes(v));
 }
 assert.equal(quran.juz[2].items[0].from,253);
});
test('ayah bookmarks are independently deduplicated, validated and newest first',()=>{
 const a={surah:68,ayah:35,page:565,addedAt:10},b={...a,ayah:36,addedAt:11},c={...a,addedAt:12};
 const saved=normalizeBookmarks([a,b,null,c,{...a,page:1},{...b,ayah:999}],lookup);
 assert.deepEqual(saved,[c,b]);assert.equal(validEntry({...a,page:566},lookup),false);
});
test('retired ayah display resumes Al-Qalam 35 on 565 and keeps 36 hidden',()=>{
 for(const mode of modes){
  const steps=makeSteps(index,{mode,surah:68,from:1,to:52,dir:1});
  const pos=restoredPosition(steps,{display:'ayah',ayah:35,mode,mushafPosition:0,page:565});
  assert.equal(steps[pos-1].verse,35);assert.equal(steps[pos-1].page,565);assert.equal(steps[pos].verse,36);
  assert.equal(restoredPosition(steps,{mode,display:'mushaf',ayah:35,mushafPosition:pos,page:565}),pos);
 }
 assert.equal(normalizeMode('invalid'),'verse');
});
