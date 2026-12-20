// Authoring only. Never send reading activity to a third-party translation API.
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as wait} from 'node:timers/promises';

const key='indonesian_affairs', origin='https://quranenc.com', api=origin+'/api/v1';
export function verifyTranslation(data,surahs){
 if(data?.key!==key || !/^v?\d+(?:\.\d+)+$/i.test(data.version) || !Array.isArray(data.surahs) || data.surahs.length!==surahs.length)
  throw Error('Unexpected Indonesian edition or chapter count.');
 let count=0;
 for(const s of surahs){
  const rows=data.surahs[s.number-1];
  if(!Array.isArray(rows)||rows.length!==s.ayahs)throw Error('Missing Indonesian ayat for Surah '+s.number);
  for(const [i,row] of rows.entries()){
   if(!Array.isArray(row)||row.length!==2||typeof row[0]!=='string'||!row[0].trim()||typeof row[1]!=='string')
    throw Error('Invalid Indonesian text at '+s.number+':'+(i+1));
   count++;
  }
 }
 if(surahs.length===114&&count!==6236)throw Error('Expected exactly 6,236 Indonesian translations');
 return data;
}
export function alignRows(rows,surahs,version){
 const result=surahs.map(s=>Array(s.ayahs));
 for(const row of rows){
  const n=Number(row.sura),a=Number(row.aya);
  if(!Number.isInteger(n)||!Number.isInteger(a)||a<1||!result[n-1]||a>result[n-1].length||result[n-1][a-1])
   throw Error('Invalid or duplicate translation reference '+n+':'+a);
  result[n-1][a-1]=[row.translation,row.footnotes??''];
 }
 return verifyTranslation({key,version,surahs:result},surahs);
}
async function request(url,format='json',attempts=3){
 for(let i=0;i<attempts;i++){
  try{
   const r=await fetch(url,{signal:AbortSignal.timeout(25000)});
   if(!r.ok)throw Error('HTTP '+r.status);
   if(new URL(r.url).origin!==origin)throw Error('Unexpected translation source');
   return format==='json'?await r.json():Buffer.from(await r.arrayBuffer());
  }catch(error){if(i+1===attempts)throw error;await wait(800*2**i);}
 }
}
async function fromDatabase(url){
 const {DatabaseSync}=await import('node:sqlite');
 const bytes=await request(url,'sqlite',1);
 if(bytes.length>32000000||!bytes.subarray(0,16).equals(Buffer.from('SQLite format 3\0')))throw Error('Not a translation database');
 const temp=await mkdtemp(join(tmpdir(),'muradzha-id-'));
 let db;
 try{
  const path=join(temp,'translation.sqlite');
  await writeFile(path,bytes);
  db=new DatabaseSync(path,{readOnly:true,allowExtension:false});
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON');
  for(const {name} of db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND sql NOT LIKE 'CREATE VIRTUAL%'").all()){
   if(!/^\w+$/.test(name))continue;
   const cols=new Set(db.prepare('SELECT name FROM pragma_table_info(?)').all(name).map(r=>r.name.toLowerCase()));
   const sura=['sura','surah','sura_no'].find(c=>cols.has(c)),aya=['aya','ayah','aya_no'].find(c=>cols.has(c));
   if(sura&&aya&&cols.has('translation')&&cols.has('footnotes'))
    return db.prepare('SELECT '+sura+' AS sura, '+aya+' AS aya, translation AS translation, footnotes AS footnotes FROM "'+name+'" LIMIT 6237').all();
  }
  throw Error('Database layout not recognised');
 }finally{db?.close();await rm(temp,{recursive:true,force:true});}
}
async function fromApi(surahs){
 const rows=[];
 let cursor=0;
 await Promise.all(Array.from({length:2},async()=>{
  while(cursor<surahs.length){
   const s=surahs[cursor++];
   if(s.number>2)await wait(250);
   const {result}=await request(api+'/translation/sura/'+key+'/'+s.number);
   if(!Array.isArray(result)||result.length!==s.ayahs||result.some(r=>Number(r.sura)!==s.number))throw Error('Incomplete translation of Surah '+s.number);
   rows.push(...result);
  }
 }));
 return rows;
}
export async function loadIndonesian(root,surahs){
 const path=join(root,'node_modules','.cache','muradzha','indonesian.json');
 let cached;
 try{cached=verifyTranslation(JSON.parse(await readFile(path,'utf8')),surahs);}catch{}
 // Only accept a complete, previously validated edition if the source is offline.
 try{
  let item;
  for(const endpoint of ['/translations/list/id?localization=en','/translations/list']){
   try{
    const listing=await request(api+endpoint,'json',2);
    item=listing.translations?.find(t=>t.key===key);
    if(item?.version)break;
   }catch(error){if(endpoint==='/translations/list')throw error;}
  }
  if(!item?.version)throw Error('Translation metadata unavailable');
  if(cached?.version===item.version)return cached;
  let data;
  try{
   const url=new URL(item.database_uncompressed_url||origin+'/downloads/sqlite/'+key+'.sqlite');
   if(url.origin!==origin)throw Error('Unexpected download URL');
   data=alignRows(await fromDatabase(url),surahs,item.version);
  }catch{
   console.log('Using QuranEnc chapter API for the Indonesian edition.');
   data=alignRows(await fromApi(surahs),surahs,item.version);
  }
  await mkdir(join(root,'node_modules','.cache','muradzha'),{recursive:true});
  await writeFile(path,JSON.stringify(data));
  return data;
 }catch(error){
  if(cached){console.warn('Using previously verified Indonesian edition '+cached.version);return cached;}
  throw Error('Could not prepare Indonesian translation from QuranEnc: '+error.message,{cause:error});
 }
}
