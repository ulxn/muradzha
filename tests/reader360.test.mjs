import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {basmalahArt} from '../scripts/basmalah.mjs';
import {SURAH_NAMES_AR} from '../scripts/surah-names.mjs';
import {surahLabel,ayahMarker} from '../public/assets/mushaf.js';
import {createHash} from 'node:crypto';
const source=readFileSync('public/assets/boot.js','utf8');
function palette(keys={},dark=false){
 const dataset={};
 const env={window:{},document:{documentElement:{dataset}},matchMedia:()=>({matches:dark}),
  localStorage:{getItem:k=>keys[k]??null},setTimeout(){}};
 vm.runInNewContext(source,env);
 return [dataset.appearance,dataset.theme,dataset.quranTheme];
}
test('first visit uses dark chrome and paper regardless of system colors',()=>{
 for(const system of [true,false])assert.deepEqual(palette({},system),['dark','dark','paper']);
});
test('legacy colors are retained, app system follows device and manual page stays fixed',()=>{
 for(const t of ['light','dark'])assert.deepEqual(palette({'al-qalam-theme':t}),[t,t,t]);
 assert.deepEqual(palette({'al-qalam-theme':'paper'}),['light','light','paper']);
 assert.deepEqual(palette({'muradzha-config-v1':'{"appTheme":"paper","quranTheme":"dark"}'}),['light','light','dark']);
 assert.deepEqual(palette({'muradzha-config-v1':'{"appTheme":"dark","quranTheme":"paper"}'}),['dark','dark','paper']);
 const keys={'al-qalam-theme':'paper','muradzha-config-v1':'{"appTheme":"system","quranTheme":"light"}'};
 assert.deepEqual(palette(keys,true),['system','dark','light']);
 assert.deepEqual(palette(keys,false),['system','light','light']);
 assert.deepEqual(palette({'al-qalam-theme':'light','muradzha-config-v1':'invalid'}),['light','light','light']);
});
test('the device listener updates the app without changing the independent mushaf',()=>{
 const js=readFileSync('public/assets/app.js','utf8');
 const media={matches:true,addEventListener(_,fn){this.change=fn;}};
 const root={dataset:{}},config={appTheme:'system',quranTheme:'paper'};
 vm.runInNewContext(js.slice(js.indexOf('function applyThemes()'),js.indexOf('function applyFocus()'))+'applyThemes();',
  {deviceTheme:media,root,config,pressGroup(){},syncColors(){}});
 assert.equal(root.dataset.theme,'dark');media.matches=false;media.change();
 assert.equal(root.dataset.theme,'light');assert.equal(root.dataset.quranTheme,'paper');assert.equal(config.appTheme,'system');
 config.appTheme='light';media.matches=true;media.change();assert.equal(root.dataset.theme,'light');
});
test('unique SVG verse markers 1 to 286 reuse a single transparent master',()=>{
 const seen=new Set();
 for(let a=1;a<=286;a++){
  const svg=ayahMarker(a);assert.equal(svg.match(/#roundel/g).length,1);
  assert.doesNotMatch(svg,/NaN|undefined|<image|<path/);
  assert.equal(svg.match(/<text [^>]+>([^<]+)<\/text>/)[1],String(a).replace(/\d/g,c=>'٠١٢٣٤٥٦٧٨٩'[c]));
  seen.add(svg);
 }
 assert.equal(seen.size,286);
 for(const n of [0,287,-1,2.3,null])assert.throws(()=>ayahMarker(n));
});
test('all headings agree with the 114 bundled Arabic names',()=>{
 const strip=t=>t.normalize('NFD').replace(/\p{M}/gu,'');
 for(const [i,s] of SURAH_NAMES_AR.entries()){
  const title=surahLabel(i+1,s);
  assert.equal(strip(title),'سورة '+strip(s));
  if(!['طه','يس','ص','ق'].includes(s))assert.match(title.slice('سُورَةُ '.length),/\p{M}/u);
 }
});
test('the supplied Al-An’am basmalah is a single local, unmodified path',()=>{
 assert.equal(basmalahArt.viewBox,'0 0 176 36');
 assert.equal(basmalahArt.paths.length,1);
 assert.equal(createHash('sha256').update(basmalahArt.paths[0]).digest('hex'),'d6cb782dc2bcbbddb4187c4b622770706a9a8722b2c3995a7cbfae795ff00d3d');
 assert.match(basmalahArt.paths[0],/^[MmAaCcSsVvHhQqTtLlZzEe0-9.,+\s-]+$/);
});
const shell=JSON.parse(readFileSync('public/sw.js','utf8').match(/const PRECACHE = Object\.freeze\((\[[^;]+\])\);/)[1]);
const asset=prefix=>shell.find(([path])=>path.startsWith('/assets/build/'+prefix+'-')&&!path.includes('-index-'))?.[0];
test('offline reader uses local paths, Hafs digits, and the original roundel',async()=>{
 const reader=await import('../public'+asset('mushaf'));
 assert.equal(reader.basmalah(),`<svg viewBox="0 0 176 36" fill="currentColor" aria-hidden="true"><path d="${basmalahArt.paths[0]}"/></svg>`);
 const css=readFileSync('public/assets/app.css','utf8');
 assert.match(css,/\.ayah-number\{font-family:"KFGQPC Hafs 20"/);
 assert.match(readFileSync('public/index.html','utf8'),/id="roundel"/);
 assert.doesNotMatch(readFileSync('scripts/basmalah.mjs','utf8'),/fetch\(/);
});
test('a single small atlas is served with the shell in both palettes',()=>{
 const atlas=asset('controls'),css=readFileSync('public'+shell.find(([path])=>path.endsWith('.css'))[0],'utf8');
 assert.ok(atlas&&css.includes(atlas));assert.doesNotMatch(css,/revelation\.png|html\[data-theme="paper"\]/);
 const bytes=readFileSync('public'+atlas);
 assert.equal(bytes.toString('ascii',8,12),'WEBP');assert.ok(bytes.length<50000);
});
