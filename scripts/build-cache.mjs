/** Build verified hash-addressed shell + Quran index with same-origin translation assets. */
import {basmalahArt} from './basmalah.mjs';
import {loadIndonesian} from './indonesian.mjs';
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,dirname,join} from 'node:path';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),pub=join(root,'public');
const version=JSON.parse(await readFile(join(root,'package.json'),'utf8')).version;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex').slice(0,16);
const font=await readFile(join(pub,'assets/fonts/Hafs_20.woff2'));
if(font.toString('ascii',0,4)!=='wOF2'||font.readUInt32BE(8)!==font.length)throw Error('Bundled Hafs WOFF2 invalid.');
let index;
try{index=JSON.parse(await readFile(join(pub,'quran/index.json'),'utf8'));}
catch{throw Error('Full Quran dataset missing. Run npm run prepare:quran (internet required on first build).');}
if(index.format!==2||index.totalAyahs!==6236||index.surahs.length!==114||index.juz.length!==30)throw Error('Qur’an index incomplete');
let total=0;
const quranAssets=[];
for(let n=1;n<=114;n++){
 const s=index.surahs[n-1];
 if(s?.number!==n||s.ayahs<1||!/^\/quran\/\d{3}-[a-f0-9]{16}\.json$/.test(s.path))throw Error('Invalid Quran index at '+n);
 const bytes=await readFile(join(pub,s.path.slice(1)));
 if(digest(bytes)!==s.hash)throw Error('Quran content integrity mismatch: '+s.path);
 const doc=JSON.parse(bytes);
 if(doc.surah!==n||!Array.isArray(doc.verses)||doc.verses.length!==s.ayahs||doc.verses.some(r=>!Array.isArray(r)||r.length!==3||r.some(x=>typeof x!=='string')||!r[0].trim()||!r[1].trim()))throw Error('Incomplete Quran verses at '+n);
 total+=s.ayahs;quranAssets.push([s.path,s.hash]);
}
if(total!==6236)throw Error('Quran verification must cover exactly 6,236 ayat');
const mushafIndex=JSON.parse(await readFile(join(pub,'mushaf/index.json'),'utf8'));
if(mushafIndex.pages.length!==604||mushafIndex.verses.length!==6236)throw Error('Mushaf dataset incomplete');
for(const [path,hash] of mushafIndex.assets){
 const bytes=await readFile(join(pub,path.slice(1)));
 if(digest(bytes)!==hash)throw Error('Mushaf content integrity mismatch: '+path);
 quranAssets.push([path,hash]);
}
if(!index.juz.every((j,i)=>j.number===i+1&&j.items?.length))throw Error('Juz index invalid');
const idEdition=await loadIndonesian(root,index.surahs);
const build=join(pub,'assets/build');await rm(build,{recursive:true,force:true});await mkdir(build,{recursive:true});
const emitted=[];
async function emit(name,ext,bytes){
 const file=`${name}-${digest(bytes)}.${ext}`;
 await writeFile(join(build,file),bytes);
 const path='/assets/build/'+file;emitted.push([path,digest(bytes)]);return path;
}
const bootUrl=await emit('boot','js',await readFile(join(pub,'assets/boot.js')));
const fontUrl=await emit('Hafs_20','woff2',font);
const indexJs=await readFile(join(pub,'assets/quran-index.js'));
const expectedModule='// GENERATED from QuranEnc. Do not edit verse content.\nexport const QURAN_INDEX = '+JSON.stringify(index)+';\n';
if(indexJs.toString('utf8')!==expectedModule)throw Error('Generated Quran JS index differs from verified source index. Run npm run prepare:quran.');
const indexUrl=await emit('quran-index','js',indexJs);
const mushafIndexJs=await readFile(join(pub,'assets/mushaf-index.js'));
if(JSON.stringify(JSON.parse(mushafIndexJs.toString().replace(/^export const MUSHAF_INDEX = /,'').replace(/;\s*$/,'')))!==JSON.stringify(mushafIndex))throw Error('Mushaf index module mismatch');
const mushafIndexUrl=await emit('mushaf-index','js',mushafIndexJs);
const readingUrl=await emit('reading','js',await readFile(join(pub,'assets/reading.js')));
const idUrl=await emit('indonesian','json',JSON.stringify(idEdition));
const mobileUrl=await emit('mobile','js',await readFile(join(pub,'assets/mobile.js')));
const offlineUrl=await emit('offline','js',await readFile(join(pub,'assets/offline.js')));
const mushafSource=await readFile(join(pub,'assets/mushaf.js'),'utf8');
if(!mushafSource.includes('const basmalahArt=null;'))throw Error('Missing calligraphy slot');
const mushafUrl=await emit('mushaf','js',mushafSource.replace('const basmalahArt=null;','const basmalahArt='+JSON.stringify(basmalahArt)+';'));
const controls='/assets/icons/controls.webp';
const controlUrl=await emit('controls','webp',await readFile(join(pub,controls)));
const css=await readFile(join(pub,'assets/app.css'),'utf8');
if(!css.includes('/assets/fonts/Hafs_20.woff2'))throw Error('Missing source self-hosted font URL');
const cssUrl=await emit('app','css',css.replaceAll('/assets/fonts/Hafs_20.woff2',fontUrl).replaceAll(controls,controlUrl));
const js=(await readFile(join(pub,'assets/app.js'),'utf8'))
 .replace("from './reading.js'", "from '"+readingUrl+"'")
 .replace('__INDONESIAN_PATH__',idUrl).replace('__INDONESIAN_VERSION__',idEdition.version);
if(!js.includes("from './quran-index.js'"))throw Error('App source must import local Qur’an index');
const jsUrl=await emit('app','js',js.replace("from './mobile.js'",`from '${mobileUrl}'`).replace("from './offline.js'",`from '${offlineUrl}'`).replace("from './quran-index.js'",`from '${indexUrl}'`).replace("from './mushaf-index.js'",`from '${mushafIndexUrl}'`).replace("from './mushaf.js'",`from '${mushafUrl}'`));
const pagePath=join(pub,'index.html');
let html=await readFile(pagePath,'utf8');
html=html.replace(/Мураджа • v\d+\.\d+\.\d+/g,'Мураджа • v'+version);
const replacements=[
 [/src="\/assets\/(?:boot|build\/boot-[0-9a-f]+)\.js"/,`src="${bootUrl}"`],
 [/href="\/assets\/(?:fonts\/Hafs_20|build\/Hafs_20-[0-9a-f]+)\.woff2"/,`href="${fontUrl}"`],
 [/href="\/assets\/(?:app|build\/app-[0-9a-f]+)\.css"/,`href="${cssUrl}"`],
 [/src="\/assets\/(?:app|build\/app-[0-9a-f]+)\.js"/,`src="${jsUrl}"`]
];
for(const [re,val] of replacements){if(!re.test(html))throw Error('Missing build reference '+re);html=html.replace(re,val)}
await writeFile(pagePath,html);
const error=join(pub,'404.html');await writeFile(error,(await readFile(error,'utf8')).replace(/\/assets\/(?:icons\/controls|build\/controls-[0-9a-f]+)\.webp/g,controlUrl).replace(/Мураджа • v\d+\.\d+\.\d+/g,'Мураджа • v'+version));
const manifest=await readFile(join(pub,'manifest.webmanifest'));
const icons=await Promise.all(['/assets/icons/app-192.png','/assets/icons/app-512.png'].map(async p=>[p,digest(await readFile(join(pub,p.slice(1))))]));
// Default Al-Qalam is part of shell; other 113 surahs are fetched/cached on demand.
const defaultSurah=index.surahs[67];
const shell=[['/',digest(html)],...emitted,[defaultSurah.path,defaultSurah.hash],...icons,['/manifest.webmanifest',digest(manifest)]];
// Default page is ready offline; the remaining page/fonts are fetched on demand.
for(const path of [mushafIndex.pages[563].path,mushafIndex.pages[563].font,mushafIndex.ornament])shell.push(mushafIndex.assets.find(a=>a[0]===path));
const target=join(pub,'sw.js');let sw=await readFile(target,'utf8');
const template=sw.replace(/const CACHE = '[^']*';/,"const CACHE = '';" )
 .replace(/const PRECACHE = Object\.freeze\(\[[\s\S]*?\]\);/,'const PRECACHE = Object.freeze([]);')
 .replace(/const QURAN_ASSETS = Object\.freeze\(\[[\s\S]*?\]\);/,'const QURAN_ASSETS = Object.freeze([]);');
const cacheName=`muradzha-shell-v${version}-${digest(JSON.stringify(shell)+template).slice(0,12)}`;
sw=sw.replace(/const CACHE = '[^']*';/,`const CACHE = '${cacheName}';`)
 .replace(/const PRECACHE = Object\.freeze\(\[[\s\S]*?\]\);/,`const PRECACHE = Object.freeze(${JSON.stringify(shell)});`)
 .replace(/const QURAN_ASSETS = Object\.freeze\(\[[\s\S]*?\]\);/,`const QURAN_ASSETS = Object.freeze(${JSON.stringify(quranAssets)});`);
await writeFile(target,sw);
console.log(`Built ${cacheName} · 114 surahs · ${total} verses · ${shell.length} precached shell assets · ${quranAssets.length} verified on-demand files`);
