import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const pub=resolve(dirname(fileURLToPath(import.meta.url)),'../public');
const index=JSON.parse(await readFile(join(pub,'mushaf/index.json'),'utf8'));
assert.equal(index.format,1);assert.equal(index.pages.length,604);assert.equal(index.verses.length,6236);
const verses=new Map(index.verses.map(v=>[`${v[0]}:${v[1]}`,v]));assert.equal(verses.size,6236);
const seen=new Set(),markers=new Set();let previous=0;
for(const [path,hash] of index.assets){
 assert.match(path,/^\/mushaf\/[a-z0-9-]+-[a-f0-9]{16}\.(woff2|json|png)$/);
 const b=await readFile(join(pub,path.slice(1)));assert.equal(createHash('sha256').update(b).digest('hex').slice(0,16),hash,path);
 if(path.endsWith('.woff2')){assert.equal(b.toString('ascii',0,4),'wOF2');assert.equal(b.readUInt32BE(8),b.length)}
}
for(const [i,record] of index.pages.entries()){
 const p=JSON.parse(await readFile(join(pub,record.path.slice(1)),'utf8'));
 assert.equal(p.page,i+1);assert.equal(record.page,p.page);assert.equal(p.font,record.font);
 assert.ok(p.widthEm>0);const lines=new Set();let pageFirst=Infinity,pageLast=0;
 for(const l of p.lines){
  assert.ok(l.number>=1&&l.number<=15&&!lines.has(l.number));lines.add(l.number);
  assert.ok(['ayah','surah_name','basmallah'].includes(l.type));
  if(l.type==='surah_name')assert.ok(l.surah>=1&&l.surah<=114);
  for(const w of l.words){
   const [id,s,a,word,text,width,marker]=w;const v=verses.get(`${s}:${a}`);
   assert.ok(v&&id>=v[2]&&id<=v[3]&&p.page>=v[4]&&p.page<=v[5]);
   assert.equal(id,++previous);assert.ok(!seen.has(id));seen.add(id);assert.ok(word>0&&text.length>0&&width>0);
   assert.equal(marker,id===v[3]);if(marker)markers.add(`${s}:${a}`);
   pageFirst=Math.min(pageFirst,id);pageLast=Math.max(pageLast,id);
  }
 }
 assert.equal(pageFirst,record.first);assert.equal(pageLast,record.last);
}
assert.equal(seen.size,83668);assert.equal(markers.size,6236);
const qalam=index.verses.filter(v=>v[0]===68);
assert.equal(qalam[0][4],564);assert.equal(qalam[14][5],564);assert.equal(qalam[15][4],565);assert.equal(qalam[41][5],565);assert.equal(qalam[42][4],566);
console.log('PASS: 604 fonts/pages, 83,668 unique glyph entries, 6,236 ayah markers, reference boundaries 564–566, immutable SHA-256 assets.');
