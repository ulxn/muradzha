/**
 * Offline-first authoring utility. Fetches the official, matching KFGQPC Hafs v20
 * font + Unicode text bundle recommended by QuranEnc, then replaces *only*
 * Surah 68 Arabic data while retaining this application's English translations.
 * No runtime API requests are added to the deployed site.
 *
 * Usage: npm run import:hafs20 (optional; normal build imports automatically)
 *        node scripts/import-hafs20.mjs --archive /path/to/Hafs_20.zip
 */
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {dirname, resolve, join} from 'node:path';
import {inflateRawSync} from 'node:zlib';
import {createHash} from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const canonicalUrl = 'https://quranenc.com/downloads/assets/Hafs_20.zip';
const archiveFlag = process.argv.indexOf('--archive');
if (archiveFlag >= 0 && !process.argv[archiveFlag + 1]) throw Error('Missing path after --archive');
const archivePath = archiveFlag >= 0 ? resolve(process.argv[archiveFlag + 1]) : process.env.MURADZHA_HAFS_ARCHIVE ? resolve(process.env.MURADZHA_HAFS_ARCHIVE) : null;
const oldDataPath = join(root, 'public/assets/data.js');
const cssPath = join(root, 'public/assets/app.css');
const pagePath = join(root, 'public/index.html');

async function sourceArchive() {
  if (archivePath) return await readFile(archivePath);
  const response = await fetch(canonicalUrl, {redirect:'follow', signal:AbortSignal.timeout(45000)});
  if (!response.ok) throw Error(`Could not download official Hafs_20.zip (HTTP ${response.status}).`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > 10_000_000) throw Error('The Hafs_20 archive exceeded the expected size.');
  return bytes;
}
function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let k=0;k<8;k++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (crc^0xffffffff)>>>0;
}
function unzipEntries(buf) {
  if (buf.length<22 || buf.readUInt32LE(0)!==0x04034b50) throw Error('Invalid ZIP header');
  let end=-1;
  for(let p=buf.length-22;p>=Math.max(0,buf.length-65557);p--){
    if(buf.readUInt32LE(p)===0x06054b50){end=p;break}
  }
  if(end<0)throw Error('Missing ZIP central directory');
  const count=buf.readUInt16LE(end+10), start=buf.readUInt32LE(end+16);
  if(count>100)throw Error('Unexpected number of ZIP entries');
  let ptr=start;const map=new Map();
  for(let i=0;i<count;i++){
    if(ptr+46>buf.length||buf.readUInt32LE(ptr)!==0x02014b50)throw Error('Corrupt central directory');
    const method=buf.readUInt16LE(ptr+10),checksum=buf.readUInt32LE(ptr+16),csize=buf.readUInt32LE(ptr+20),usize=buf.readUInt32LE(ptr+24);
    const n=buf.readUInt16LE(ptr+28),x=buf.readUInt16LE(ptr+30),c=buf.readUInt16LE(ptr+32),off=buf.readUInt32LE(ptr+42);
    const name=buf.subarray(ptr+46,ptr+46+n).toString('utf8');ptr+=46+n+x+c;
    const basename=name.split('/').at(-1);
    if(!['Hafs_20.woff2','Quran_text.csv'].includes(basename))continue;
    if(usize>6_000_000||csize>6_000_000)throw Error(`Unexpected size: ${basename}`);
    if(off+30>buf.length||buf.readUInt32LE(off)!==0x04034b50)throw Error(`Corrupt local header: ${basename}`);
    const dataOff=off+30+buf.readUInt16LE(off+26)+buf.readUInt16LE(off+28);
    if(dataOff+csize>buf.length)throw Error(`Truncated file: ${basename}`);
    const compressed=buf.subarray(dataOff,dataOff+csize);
    const data=method===0?compressed:method===8?inflateRawSync(compressed):null;
    if(!data)throw Error(`Unsupported compression method: ${method}`);
    if(data.length!==usize||crc32(data)!==checksum)throw Error(`Failed integrity check: ${basename}`);
    if(map.has(basename))throw Error(`Duplicate source filename: ${basename}`);
    map.set(basename,data);
  }
  for(const req of ['Hafs_20.woff2','Quran_text.csv'])if(!map.has(req))throw Error(`Missing ${req} in official ZIP`);
  return map;
}
function parseCSV(input) {
  const rows=[];let field='',row=[],quoted=false;
  const s=input.replace(/^\ufeff/,'');
  for(let i=0;i<s.length;i++){
    const ch=s[i];
    if(ch==='"'){
      if(quoted&&s[i+1]==='"'){field+='"';i++}
      else quoted=!quoted;
    }else if(ch===','&&!quoted){row.push(field);field=''}
    else if((ch==='\n'||ch==='\r')&&!quoted){
      if(ch==='\r'&&s[i+1]==='\n')i++;
      row.push(field);field='';
      if(row.some(s=>s.length))rows.push(row);
      row=[];
    }else field+=ch;
  }
  if(quoted)throw Error('Unclosed quoted field in Quran_text.csv');
  if(field.length||row.length){row.push(field);rows.push(row)}
  return rows;
}
function updateExact(text,from,to,label) {
  if(!text.includes(from))throw Error(`Current project structure differs: ${label}`);
  return text.replace(from,to);
}
const bytes=await sourceArchive();
const contents=unzipEntries(bytes);
const woff=contents.get('Hafs_20.woff2');
if(woff.subarray(0,4).toString('ascii')!=='wOF2'||woff.length<16_000)throw Error('Hafs_20.woff2 is missing or unexpectedly small');
const rows=parseCSV(contents.get('Quran_text.csv').toString('utf8'));
const header=rows.shift().map(s=>s.toLowerCase().trim());
for(const name of ['id','sura','aya','uthmani'])if(!header.includes(name))throw Error(`Missing CSV header: ${name}`);
const ix=Object.fromEntries(['id','sura','aya','uthmani'].map(k=>[k,header.indexOf(k)]));
if(rows.length!==6236)throw Error(`Expected 6236 Quran verses, received ${rows.length}`);
const expected68=new Map(); const seenIds=new Set();
for(const row of rows){
 const id=Number(row[ix.id]),sura=Number(row[ix.sura]),aya=Number(row[ix.aya]),arabic=row[ix.uthmani];
 if(!Number.isInteger(id)||!Number.isInteger(sura)||!Number.isInteger(aya)||!arabic||!/\p{Script=Arabic}/u.test(arabic))throw Error(`Invalid Quran entry id=${row[ix.id]}`);
 if(seenIds.has(id))throw Error(`Repeated id=${id}`);seenIds.add(id);
 if(sura===68){if(expected68.has(aya))throw Error(`Duplicate Surah 68 verse ${aya}`);expected68.set(aya,arabic)}
}
if(expected68.size!==52||Array.from({length:52},(_,i)=>i+1).some(i=>!expected68.has(i)))throw Error('Surah 68 is not exactly 52 contiguous ayat');

const existing=await import(pathToFileURL(oldDataPath).href+'?source-import');
const VERSES=existing.VERSES;
if(VERSES.length!==52 || VERSES.some(v=>!Array.isArray(v)||v.length!==2||!v[1]))throw Error('Existing translation array malformed');
const newVerses=VERSES.map(([_,english],i)=>[expected68.get(i+1),english]);
const zipSha=createHash('sha256').update(bytes).digest('hex');
let dataJs=await readFile(oldDataPath,'utf8');
const begin=dataJs.indexOf('export const VERSES = [');
const close=dataJs.indexOf('\n];',begin);
if(begin<0||close<0)throw Error('Missing VERSES array boundary');
const oldHeader=dataJs.slice(0,begin);
const newHeader=`// Arabic text: KFGQPC Uthmanic Hafs v20, QuranEnc Hafs_20.zip, Surah 68.\n// Source: ${canonicalUrl}\n// Source SHA-256: ${zipSha}\n// English meanings and explanatory notes: QuranEnc english_saheeh, Noor International Center, v1.1.2.\n// For copyright and corrections see: https://quranenc.com/en/home/about/conditions\n`;
dataJs=newHeader+`export const VERSES = ${JSON.stringify(newVerses, null, 2)};`+dataJs.slice(close+3);
let css=await readFile(cssPath,'utf8');
if(!css.includes('font-family:"KFGQPC Hafs 20"')){
 const nativeStack='font-family:"Amiri Quran","Traditional Arabic","Noto Naskh Arabic","Geeza Pro",serif';
 const importedStack='font-family:"KFGQPC Hafs 20","Amiri Quran","Traditional Arabic","Noto Naskh Arabic","Geeza Pro",serif';
 css=updateExact(css,nativeStack,importedStack,'Arabic font family');
 css=`@font-face{font-family:"KFGQPC Hafs 20";src:url("/assets/fonts/Hafs_20.woff2") format("woff2");font-style:normal;font-weight:400;font-display:swap}\n`+css;
}
let page=await readFile(pagePath,'utf8');
const fontPreload='<link rel="preload" href="/assets/fonts/Hafs_20.woff2" as="font" type="font/woff2" crossorigin>';
if(!page.includes(fontPreload)&&!(/href="\/assets\/build\/Hafs_20-[0-9a-f]+\.woff2"/.test(page)))page=updateExact(page,
  '<link rel="stylesheet" href="/assets/app.css">',
  fontPreload+'\n<link rel="stylesheet" href="/assets/app.css">','font preload');
if(page.includes('KFGQPC Hafs v20 · planned source'))page=updateExact(page,'KFGQPC Hafs v20 · planned source','KFGQPC Uthmanic Hafs v20','source heading');
else if(!page.includes('KFGQPC Uthmanic Hafs v20'))throw Error('Source heading not recognized');
const pendingSource='The intended canonical source is the QuranEnc Hafs_20 package with matching KFGQPC Uthmanic Hafs v20 text and font. The bundled Arabic text has not yet been imported from that archive. To complete the migration, run npm run import:hafs20 before deployment.';
const importedSource='The Arabic text for the current surah was imported from the QuranEnc Hafs_20 package and displayed with its matching KFGQPC v20 font. The original source data is preserved per verse.';
if(page.includes(pendingSource))page=updateExact(page,pendingSource,importedSource,'source description');
else if(!page.includes(importedSource))throw Error('Source description not recognized');
const pendingDisplay='The interface uses Arabic fonts available on your device, without a webfont download. Diacritics and waqf marks may appear different across devices. An exact KFGQPC Hafs v20 presentation requires the corresponding optional font installed locally or self-hosted with its matching text.';
const importedDisplay='The Arabic reading surface uses the self-hosted KFGQPC Uthmanic Hafs v20 WOFF2 font supplied in the matching QuranEnc package.';
if(page.includes(pendingDisplay))page=updateExact(page,pendingDisplay,importedDisplay,'font description');
else if(!page.includes(importedDisplay))throw Error('Font description not recognized');
// Do not modify the project until the archive has been fully parsed and verified.
await mkdir(join(root,'public/assets/fonts'),{recursive:true});
await writeFile(join(root,'public/assets/fonts/Hafs_20.woff2'),woff);
await writeFile(oldDataPath,dataJs,'utf8');
await writeFile(cssPath,css,'utf8');
await writeFile(pagePath,page,'utf8');
// The caller runs build:cache after the import; avoid cyclic module imports.
console.log(`IMPORTED KFGQPC Hafs v20: 52 verses (68:1–52), font ${(woff.length/1024).toFixed(1)} KiB, ZIP SHA-256 ${zipSha}`);
