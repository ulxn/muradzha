/**
 * One-time OFFLINE AUTHORING step, never executed in the deployed browser.
 * Produces 114 immutable, verse-aligned Qur'an JSON assets from the official
 * QuranEnc Hafs_20.zip (font-compatible Arabic) and english_saheeh API.
 * A partial, incomplete or unverified Qur'an is NEVER published.
 *
 * Usage: npm run prepare:quran
 * Optional local fixtures for offline testing:
 *  MURADZHA_HAFS_ARCHIVE=/path/Hafs_20.zip
 *  MURADZHA_TRANSLATIONS_DIR=/path/to/json/   (001.json ... 114.json)
 */
import {readFile, writeFile, mkdir, rename, rm, stat} from 'node:fs/promises';
import {resolve, join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inflateRawSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {SURAH_NAMES_EN,SURAH_NAMES_AR} from './surah-names.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const PUB=join(root,'public');
const output=join(PUB,'quran');
const arabicArchive='https://quranenc.com/downloads/assets/Hafs_20.zip';
const api='https://quranenc.com/api/v1';
const pinnedArabicSha='ecec1701c36c9dfb488e3e710d3f759c06c7347559c2527e7b6721a2bebba387';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const pin=bytes=>sha(bytes).slice(0,16);
const count=114;
const JUZ_START=[[1,1],[2,142],[2,253],[3,93],[4,24],[4,148],[5,82],[6,111],[7,88],[8,41],[9,93],[11,6],[12,53],[15,1],[17,1],[18,75],[21,1],[23,1],[25,21],[27,56],[29,46],[33,31],[36,28],[39,32],[41,47],[46,1],[51,31],[58,1],[67,1],[78,1]];
if(JUZ_START.length!==30)throw Error('Juz boundary table is malformed.');
if(SURAH_NAMES_EN.length!==count||SURAH_NAMES_AR.length!==count||SURAH_NAMES_EN.some(s=>!s)||SURAH_NAMES_AR.some(s=>!s))throw Error('Surah name metadata incomplete.');
const offlineTranslations=process.env.MURADZHA_TRANSLATIONS_DIR;
const offlineArchive=process.env.MURADZHA_HAFS_ARCHIVE||join(root,'source-assets/Hafs_20.zip');
async function getJson(url,localName){
 if(offlineTranslations){return JSON.parse(await readFile(join(resolve(offlineTranslations),localName),'utf8'));}
 let error;
 for(let attempt=0;attempt<5;attempt++){
  try{
   const response=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(30000)});
   if(!response.ok){
    if(response.status===429){const retry=Number(response.headers.get('retry-after'));if(Number.isFinite(retry)&&retry>0&&retry<120)await new Promise(r=>setTimeout(r,retry*1000));}
    throw Error(`HTTP ${response.status}`);
   }
   return await response.json();
  }catch(e){error=e;if(attempt<4)await new Promise(r=>setTimeout(r,1200*(2**attempt)));}
 }
 throw Error(`Unable to fetch ${url}: ${error?.message}. No files were published.`);
}
async function getArchive(){
 if(offlineArchive)return readFile(resolve(offlineArchive));
 let error;
 for(let attempt=0;attempt<3;attempt++){
  try{
   const response=await fetch(arabicArchive,{signal:AbortSignal.timeout(60000)});
   if(!response.ok){
    if(response.status===429){const retry=Number(response.headers.get('retry-after'));if(Number.isFinite(retry)&&retry>0&&retry<120)await new Promise(r=>setTimeout(r,retry*1000));}
    throw Error(`HTTP ${response.status}`);
   }
   const bytes=Buffer.from(await response.arrayBuffer());
   if(bytes.length>10_000_000)throw Error('Hafs archive unexpectedly large');
   return bytes;
  }catch(e){error=e;if(attempt<2)await new Promise(r=>setTimeout(r,1200*(attempt+1)));}
 }
 throw Error(`Cannot retrieve the official Hafs archive: ${error?.message}`);
}
function zipEntries(buf){
 if(buf.readUInt32LE(0)!==0x04034b50)throw Error('Hafs archive is not a ZIP');
 let end=-1;
 for(let p=buf.length-22;p>=Math.max(0,buf.length-65557);p--)if(buf.readUInt32LE(p)===0x06054b50){end=p;break}
 if(end<0)throw Error('Missing ZIP directory');
 const total=buf.readUInt16LE(end+10),start=buf.readUInt32LE(end+16),files=new Map();
 if(total>100)throw Error('Unexpected Hafs ZIP entry count');
 let pos=start;
 for(let i=0;i<total;i++){
  if(buf.readUInt32LE(pos)!==0x02014b50)throw Error('Corrupt ZIP central directory');
  const method=buf.readUInt16LE(pos+10), compressed=buf.readUInt32LE(pos+20), expanded=buf.readUInt32LE(pos+24);
  const n=buf.readUInt16LE(pos+28),x=buf.readUInt16LE(pos+30),c=buf.readUInt16LE(pos+32),offset=buf.readUInt32LE(pos+42);
  const name=buf.subarray(pos+46,pos+46+n).toString('utf8').split('/').at(-1);pos+=46+n+x+c;
  if(!['Hafs_20.woff2','Quran_text.csv'].includes(name))continue;
  if(compressed>8e6||expanded>8e6)throw Error('Oversized source entry');
  if(buf.readUInt32LE(offset)!==0x04034b50)throw Error('Corrupt ZIP local entry');
  const startData=offset+30+buf.readUInt16LE(offset+26)+buf.readUInt16LE(offset+28);
  const bytes=buf.subarray(startData,startData+compressed);
  const decoded=method===0?bytes:method===8?inflateRawSync(bytes):null;
  if(!decoded||decoded.length!==expanded||files.has(name))throw Error('Invalid Hafs source file '+name);
  files.set(name,decoded);
 }
 for(const name of ['Hafs_20.woff2','Quran_text.csv'])if(!files.has(name))throw Error('Missing '+name);
 return files;
}
function csvRows(s){
 let out=[],row=[],f='',quoted=false;
 s=s.replace(/^\ufeff/,'');
 for(let i=0;i<s.length;i++){
  const ch=s[i];
  if(ch==='"'){if(quoted&&s[i+1]==='"'){f+='"';i++}else quoted=!quoted;}
  else if(ch===','&&!quoted){row.push(f);f='';}
  else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&s[i+1]==='\n')i++;row.push(f);f='';if(row.some(Boolean))out.push(row);row=[];}
  else f+=ch;
 }
 if(quoted)throw Error('Unclosed CSV quote');
 if(f||row.length){row.push(f);out.push(row)}
 return out;
}
function parseArabic(archive){
 if(sha(archive)!==pinnedArabicSha)throw Error('Hafs source SHA-256 has changed. Refusing to replace the v1.15.10-approved Arabic edition.');
 const files=zipEntries(archive),woff=files.get('Hafs_20.woff2');
 if(!woff.subarray(0,4).equals(Buffer.from('wOF2')))throw Error('Font signature invalid');
 const headerFont=awaitlessReadFontSha;
 // The font must be byte-for-byte identical to our already-approved v1.15.10 WOFF2.
 if(sha(woff)!==headerFont)throw Error('Official archive and bundled font do not match');
 const rows=csvRows(files.get('Quran_text.csv').toString('utf8'));
 const head=rows.shift().map(h=>h.toLowerCase().trim());
 const positions=['id','sura','aya','uthmani'].map(k=>head.indexOf(k));
 if(positions.includes(-1)||rows.length!==6236)throw Error('Arabic text does not contain 6,236 correctly structured verses');
 const verses=Array.from({length:114},()=>[]);let lastId=0;
 for(const r of rows){
  const [id,s,a,t]=positions.map(i=>r[i]);const surah=Number(s),ayah=Number(a);
  if(Number(id)!==++lastId||surah<1||surah>114||ayah!==verses[surah-1].length+1||!t||!/\p{Script=Arabic}/u.test(t))throw Error(`Malformed Hafs source at line ${lastId}`);
  verses[surah-1].push(t);
 }
 if(verses.some(s=>!s.length)||verses[0].length!==7||verses[1].length!==286||verses[67].length!==52||verses[113].length!==6)throw Error('Qur’an ayat-count sanity checks failed');
 return verses;
}
const awaitlessReadFontSha=sha(await readFile(join(PUB,'assets/fonts/Hafs_20.woff2')));
async function alreadyPrepared(){
 try{
  const index=JSON.parse(await readFile(join(output,'index.json'),'utf8'));
  if(index.surahs?.length!==114||index.totalAyahs!==6236||index.source?.arabicSha256!==pinnedArabicSha)return false;
  let seen=0;
  for(const s of index.surahs){
   const data=await readFile(join(PUB,s.path.slice(1)));
   if(pin(data)!==s.hash)return false;
   const doc=JSON.parse(data);
   if(doc.surah!==s.number||doc.verses.length!==s.ayahs)return false;
   seen+=s.ayahs;
  }
  return seen===6236;
 }catch{return false}
}
if(await alreadyPrepared()){
 const existing=JSON.parse(await readFile(join(output,'index.json'),'utf8'));
 await writeFile(join(PUB,'assets/quran-index.js'),'// GENERATED from QuranEnc. Do not edit verse content.\nexport const QURAN_INDEX = '+JSON.stringify(existing)+';\n');
 console.log('Complete verified 114-surah Qur’an already bundled; no download required.');
 process.exit(0);
}
console.log('Preparing all 6,236 verses (first build requires QuranEnc network access)...');
const archive=await getArchive();
const ar= parseArabic(archive);
// Display names are bundled so a metadata endpoint failure never blocks a valid Quran build.
const enNames=SURAH_NAMES_EN, arNames=SURAH_NAMES_AR;
function nameOf(array,n){return array[n-1];}
const translation=Array(114);
let next=1;
await Promise.all(Array.from({length:2},async()=>{
 while(true){const n=next++;if(n>114)break;
  // Be considerate of the source API: avoid 114 simultaneous requests.
  if(n>2)await new Promise(r=>setTimeout(r,220));
  const body=await getJson(`${api}/translation/sura/english_saheeh/${n}`,String(n).padStart(3,'0')+'.json');
  const arr=body.result;
  if(!Array.isArray(arr)||arr.length!==ar[n-1].length)throw Error(`Translation incomplete for Surah ${n}`);
  let seen=new Set();
  translation[n-1]=arr.map((item,i)=>{
   const surah=Number(item.sura),ayah=Number(item.aya),english=item.translation;
   if(surah!==n||ayah!==i+1||seen.has(ayah)||typeof english!=='string'||!english.trim())throw Error(`Translation mismatch: ${n}:${i+1}`);
   seen.add(ayah);
   return [ar[n-1][i],english,typeof item.footnotes==='string'?item.footnotes:''];
  });
  if(n%15===0||n===114)console.log('Validated translation through Surah '+n);
 }
}));
const records=translation.flat();
if(records.length!==6236||records.some(r=>r.some(s=>typeof s!=='string')||!r[0]||!r[1]))throw Error('Final 6,236-verse consistency check failed');
const prefix=[0];for(const s of ar)prefix.push(prefix.at(-1)+s.length);
const position=(s,a)=>prefix[s-1]+a;
const starts=JUZ_START.map(([s,a])=>position(s,a));
if(starts.some((p,i)=>!Number.isInteger(p)||p<1||p>6236||(i&&p<=starts[i-1])))throw Error('Juz boundaries are invalid');
const juz=JUZ_START.map((entry,i)=>({number:i+1,start:entry,items:[]}));
const rangePerSurah=Array.from({length:114},()=>[]);
for(let j=0;j<30;j++){
 const start=starts[j],end=j===29?6236:starts[j+1]-1;
 for(let s=1;s<=114;s++){
  const a=Math.max(1,start-prefix[s-1]),b=Math.min(ar[s-1].length,end-prefix[s-1]);
  if(a>b)continue;
  const row={surah:s,from:a,to:b};juz[j].items.push(row);rangePerSurah[s-1].push({juz:j+1,from:a,to:b});
 }
}
if(juz.some(j=>!j.items.length)||rangePerSurah.some(r=>!r.length))throw Error('Juz mapping incomplete');
const stage=join(root,'.quran-staging');
await rm(stage,{recursive:true,force:true});await mkdir(stage,{recursive:true});
const surahs=[];
try{
 for(let s=1;s<=114;s++){
  const json=JSON.stringify({surah:s,verses:translation[s-1]});
  const name=String(s).padStart(3,'0')+'-'+pin(json)+'.json';
  await writeFile(join(stage,name),json);
  surahs.push({number:s,name:nameOf(enNames,s),arabic:nameOf(arNames,s),ayahs:ar[s-1].length,path:'/quran/'+name,hash:pin(json),juz:rangePerSurah[s-1]});
 }
 const index={format:2,totalAyahs:6236,surahs,juz,source:{arabic:'KFGQPC Uthmanic Hafs v20',arabicSha256:pinnedArabicSha,translation:'QuranEnc english_saheeh',translationVersion:'1.1.2',conditions:'https://quranenc.com/en/home/about/conditions'}};
 await writeFile(join(stage,'index.json'),JSON.stringify(index));
 const moduleText='// GENERATED from QuranEnc. Do not edit verse content.\nexport const QURAN_INDEX = '+JSON.stringify(index)+';\n';
 // Write the index module only after all 114 files have been validated and staged.
 await rm(output,{recursive:true,force:true});await rename(stage,output);
 await writeFile(join(PUB,'assets/quran-index.js'),moduleText);
 console.log(`Complete Qur’an generated: ${surahs.length} surahs, ${records.length} ayat, 30 juz. SHA-256 verified.`);
}catch(e){await rm(stage,{recursive:true,force:true});throw e;}
