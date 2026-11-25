import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync('public/assets/app.js','utf8');
test('three practice modes and original Qur’an Uthmani verse marker are preserved',()=>{
 for(const marker of ['word','phrase','verse'])assert.ok(js.includes(`'${marker}'`));
 assert.ok(js.includes('marker.dataset.digits=String(verse).length'));
 assert.ok(js.includes('font')===false||js.includes('document.fonts.ready'));
 assert.ok(js.includes('makeMeaning()')&&js.includes("$('meaningToggle')"));
});
test('search covers numeric Arabic and Latin, with correct selected juz ranges',()=>{
 assert.ok(js.includes("fold(`${s.number} ${String(s.number).padStart(3,'0')} ${s.name} ${s.arabic}`)"));
 assert.ok(js.includes('scoped?scoped.from:1'));
 assert.ok(js.includes('scoped?scoped.to:s.ayahs'));
});
test('revert to 1.15.10 never overwrites its local preference key',()=>{
 assert.ok(js.includes("const storeKey='muradzha-practice-v2'"));
 assert.ok(js.includes("readStored('al-qalam-murojaah-v1')"));
 assert.ok(!js.includes("localStorage.setItem('al-qalam-murojaah-v1'"));
});
