import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=(p)=>readFileSync('public/'+p);
const text=(p)=>read(p).toString('utf8');
const hash=(b)=>createHash('sha256').update(b).digest('hex').slice(0,16);
const version=JSON.parse(readFileSync('package.json','utf8')).version;
const index=JSON.parse(text('quran/index.json'));
const html=text('index.html'),css=text('assets/app.css'),js=text('assets/app.js'),sw=text('sw.js');
const pkg=JSON.parse(readFileSync('package.json','utf8'));
assert.match(version,/^\d+\.\d+\.\d+$/,'package.json must declare a release version');
assert.ok(sw.includes('muradzha-shell-v'+version+'-'),'Built service worker must match package.json version');
assert.equal(index.format,2);assert.equal(index.totalAyahs,6236);
assert.equal(index.surahs.length,114);assert.equal(index.juz.length,30);
assert.equal(index.source?.translation,'QuranEnc english_saheeh');
assert.equal(index.source?.translationVersion,'1.1.2');
assert.match(index.source?.arabicSha256||'',/^[a-f0-9]{64}$/);
assert.ok(index.surahs.every((s,i)=>s.number===i+1&&s.ayahs>0&&s.name&&s.arabic));
let total=0;const count=new Map();
for(const surah of index.surahs){
 const file=surah.path.replace(/^\//,'');
 assert.match(file,/^quran\/\d{3}-[a-f\d]{16}\.json$/);
 const bytes=read(file);assert.equal(hash(bytes),surah.hash);
 const d=JSON.parse(bytes);
 assert.equal(d.surah,surah.number);assert.equal(d.verses.length,surah.ayahs);
 for(const [arabic,translation,note] of d.verses){
  assert.ok(/\p{Script=Arabic}/u.test(arabic));assert.ok(translation?.trim());
  assert.equal(typeof note,'string');
 }
 count.set(surah.number,surah.ayahs);total+=surah.ayahs;
}
assert.equal(total,6236);
assert.equal(index.surahs[0].ayahs,7);
assert.equal(index.surahs[1].ayahs,286);
assert.equal(index.surahs[67].ayahs,52);
assert.equal(index.surahs[113].ayahs,6);
const boundaries=[[1,1],[2,142],[2,253],[3,93],[4,24],[4,148],[5,82],[6,111],[7,88],[8,41],[9,93],[11,6],[12,53],[15,1],[17,1],[18,75],[21,1],[23,1],[25,21],[27,56],[29,46],[33,31],[36,28],[39,32],[41,47],[46,1],[51,31],[58,1],[67,1],[78,1]];
const occ=new Map();
for(const [i,j] of index.juz.entries()){
 assert.equal(j.number,i+1);assert.deepEqual(j.start,boundaries[i]);
 for(const item of j.items){
  assert.ok(item.from>=1&&item.to>=item.from&&item.to<=count.get(item.surah));
  for(let a=item.from;a<=item.to;a++){
   const key=`${item.surah}:${a}`;
   assert.equal(occ.has(key),false,`Overlapping juz: ${key}`);
   occ.set(key,i+1);
  }
 }
}
assert.equal(occ.size,6236,'Juz mapping must cover every ayah exactly once');
assert.equal(occ.get('2:141'),1);assert.equal(occ.get('2:142'),2);assert.equal(occ.get('2:253'),3);
assert.equal(occ.get('68:1'),29);assert.equal(occ.get('78:1'),30);
for(const v of ['<title>Quran Мураджа</title>','<meta name="description" content="Qur\'an muraja\'ah corner">','<meta property="og:image" content="https://muradzha.pages.dev/assets/meta/og-preview.jpg">','id="surahToggle"','id="settingsToggle"','id="infoToggle"','id="ayahSheet"','id="downloadAll"','id="mushafViewport"','id="mushafPage"','id="viewAll"','id="translateAyah"','id="saveAyah"','id="clearAll"'])assert.ok(html.includes(v),'Missing '+v);
assert.ok(html.includes('Мураджа • v'+version));
for(const str of ['KFGQPC Uthmanic Hafs v20','114 surahs','6,236','QuranEnc english_saheeh','indonesian_affairs'])assert.ok(html.includes(str));
for(const str of ["from './quran-index.js'",'muradzha-practice-v2','al-qalam-murojaah-v1','function drawLibrary(','function openSurah(','function showTranslation(','fetch(s.path','readerHistory(history','readerGestures(session'])assert.ok(js.includes(str),'App regression '+str);
for(const old of ['data-display="ayah"','meaningToggle','translation-row','data-dir=','data-display="ayat"','id="selector"'])assert.ok(!html.includes(old),'Obsolete UI '+old);
assert.ok(css.includes('.surah-toggle')&&css.includes('.library-heading')&&css.includes('.reading-focus'));
assert.ok(css.includes('@media(prefers-reduced-motion:reduce)'));
assert.ok(!/url\(['"]?https?:\/\//.test(css));
const font=read('assets/fonts/Hafs_20.woff2');assert.equal(font.toString('ascii',0,4),'wOF2');
assert.ok(font.length>100_000&&font.length<250_000);
assert.ok(!js.includes('https://quranenc.com/api/v1'),'Runtime must not use external translation API');
assert.ok(!js.includes('setInterval('),'Avoid polling');
const precache=JSON.parse(sw.match(/const PRECACHE = Object\.freeze\((\[[^;]+\])\);/)[1]);
const onDemand=JSON.parse(sw.match(/const QURAN_ASSETS = Object\.freeze\((\[[^;]+\])\);/)[1]);
const mushaf=JSON.parse(text('mushaf/index.json'));
assert.equal(onDemand.length,114+mushaf.assets.length);assert.ok(precache.length>=8&&precache.length<=20);
const idFile=precache.find(([path])=>path.startsWith('/assets/build/indonesian-'))?.[0];
assert.ok(idFile,'Indonesian meanings are required in the offline shell');
const {verifyTranslation}=await import('../scripts/indonesian.mjs');
verifyTranslation(JSON.parse(text(idFile.slice(1))),index.surahs);
const app=text(precache.find(([url])=>/^\/assets\/build\/app-.*\.js$/.test(url))[0].slice(1));
assert.ok(!app.includes('__INDONESIAN_')&&app.includes(idFile));
for(const match of app.matchAll(/from '([^']+)'/g))assert.ok(precache.some(([path])=>path===match[1]),'Missing module '+match[1]);
for(const [url,h] of precache){assert.equal(hash(url==='/'?read('index.html'):read(url.slice(1))),h,`SW stale hash ${url}`);}
assert.ok(precache.some(([p])=>p===index.surahs[67].path),'Default surah must be available offline');
assert.ok(precache.every(([p])=>!p.startsWith('/quran/')||p===index.surahs[67].path),'Do not precache all 114 surahs');
assert.ok(sw.includes('async function safeQuranMatch')&&sw.includes('quranRevisions'));
assert.ok(sw.includes("const CACHE_PREFIX = 'muradzha-shell-'"));
assert.ok(sw.includes("const QURAN_CACHE = 'muradzha-quran-v2'"));
const expected=new Map([...index.surahs.map(s=>[s.path,s.hash]),...mushaf.assets]);
for(const [p,h] of onDemand)assert.equal(expected.get(p),h);
assert.ok(statSync('public/assets/meta/og-preview.jpg').size<600000);
console.log(`PASS v${version}: ${total} ayat, 114 hash-verified surahs, 30 complete juz, immutable assets, rollback-safe storage`);
