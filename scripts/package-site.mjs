import {cp,mkdir,rm,readFile,access} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const out=join(root,'dist');
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
// Only production assets enter the deployment directory.
for(const path of ['index.html','404.html','_headers','_redirects','robots.txt','manifest.webmanifest','favicon.png','sw.js','quran','mushaf','assets/build','assets/icons','assets/meta','assets/404.js']){
 await mkdir(dirname(join(out,path)),{recursive:true});
 await cp(join(root,'public',path),join(out,path),{recursive:true});
}
const sw=await readFile(join(out,'sw.js'),'utf8');
for(const name of ['PRECACHE','QURAN_ASSETS']){
 const entries=JSON.parse(sw.match(new RegExp('const '+name+' = Object\\.freeze\\((\\[[\\s\\S]*?\\])\\);'))[1]);
 for(const [path] of entries)await access(join(out,path==='/'?'index.html':path.slice(1)));
}
for(const name of ['index.html','404.html']){
 const html=await readFile(join(out,name),'utf8');
 for(const match of html.matchAll(/(?:src|href)="(\/[^"#?]+)"/g))await access(join(out,match[1].slice(1)));
}
for(const path of ['assets/app.js','assets/app.css','assets/data.js','assets/fonts/Hafs_20.woff2','scripts','tests','.env']){
 await assert.rejects(access(join(out,path)),{code:'ENOENT'});
}
console.log('PASS: deployment files and all offline assets resolve; source/test files excluded.');
