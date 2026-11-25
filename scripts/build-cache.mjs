/** Build a self-contained release. Font/text must already be bundled locally. */
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,dirname,join} from 'node:path';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const publicDir=join(root,'public');
const version=JSON.parse(await readFile(join(root,'package.json'),'utf8')).version;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex').slice(0,16);
const font=await readFile(join(publicDir,'assets/fonts/Hafs_20.woff2'));
if(font.toString('ascii',0,4)!=='wOF2'||font.readUInt32BE(8)!==font.length)throw Error('Bundled Hafs WOFF2 is missing or invalid. Restore it from the complete font patch.');
const data=await readFile(join(publicDir,'assets/data.js'),'utf8');
if(!data.includes('Arabic text: KFGQPC Uthmanic Hafs v20'))throw Error('Expected the matching bundled Hafs text.');
// Only this generator owns assets/build; source files remain editable in assets/.
const buildDir=join(publicDir,'assets/build');
await rm(buildDir,{recursive:true,force:true});await mkdir(buildDir,{recursive:true});
const assets=[];
async function emit(name,extension,bytes){
 const file=`${name}-${digest(bytes)}.${extension}`;
 await writeFile(join(buildDir,file),bytes);
 assets.push(['/assets/build/'+file,digest(bytes)]);
 return '/assets/build/'+file;
}
const fontUrl=await emit('Hafs_20','woff2',font);
const dataUrl=await emit('data','js',data);
const sourceCss=await readFile(join(publicDir,'assets/app.css'),'utf8');
if(!sourceCss.includes('url("/assets/fonts/Hafs_20.woff2")'))throw Error('Missing source font-face URL');
const cssUrl=await emit('app','css',sourceCss.replaceAll('/assets/fonts/Hafs_20.woff2',fontUrl));
const sourceJs=await readFile(join(publicDir,'assets/app.js'),'utf8');
if(!sourceJs.includes("from './data.js'"))throw Error('Missing data module import');
const jsUrl=await emit('app','js',sourceJs.replace("from './data.js'",`from '${dataUrl}'`));
let html=await readFile(join(publicDir,'index.html'),'utf8');
html=html.replace(/МУРАДЖА • v\d+\.\d+\.\d+/g,'МУРАДЖА • v'+version);
const replacements=[
 [/href="\/assets\/(?:fonts\/Hafs_20|build\/Hafs_20-[0-9a-f]+)\.woff2"/,`href="${fontUrl}"`],
 [/href="\/assets\/(?:app|build\/app-[0-9a-f]+)\.css"/,`href="${cssUrl}"`],
 [/src="\/assets\/(?:app|build\/app-[0-9a-f]+)\.js"/,`src="${jsUrl}"`]
];
for(const [pattern,value] of replacements){if(!pattern.test(html))throw Error('Missing build reference: '+pattern);html=html.replace(pattern,value)}
await writeFile(join(publicDir,'index.html'),html);
const errorPage=join(publicDir,'404.html');
await writeFile(errorPage,(await readFile(errorPage,'utf8')).replace(/МУРАДЖА • v\d+\.\d+\.\d+/g,'МУРАДЖА • v'+version));
const manifest=await readFile(join(publicDir,'manifest.webmanifest'));
// Manifest icon files are also offline assets. Include their actual bytes in
// the verified cache so browsers can resolve installed-PWA icons without DNS.
const iconPaths=['/assets/icons/app-192.webp','/assets/icons/app-512.webp'];
const icons=await Promise.all(iconPaths.map(async path=>[path,digest(await readFile(join(publicDir,path.slice(1))))]));
const files=[['/',digest(html)],...assets,...icons,['/manifest.webmanifest',digest(manifest)]];
const target=join(publicDir,'sw.js');let worker=await readFile(target,'utf8');
const template=worker.replace(/const CACHE = '[^']*';/,"const CACHE = '';" )
 .replace(/const PRECACHE = Object\.freeze\(\[[\s\S]*?\]\);/,'const PRECACHE = Object.freeze([]);');
const id=`muradzha-shell-v${version}-${digest(JSON.stringify(files)+template).slice(0,12)}`;
worker=worker.replace(/const CACHE = '[^']*';/,`const CACHE = '${id}';`)
 .replace(/const PRECACHE = Object\.freeze\(\[[\s\S]*?\]\);/,`const PRECACHE = Object.freeze(${JSON.stringify(files)});`);
await writeFile(target,worker);
console.log('Verified release: '+id+'\n'+files.map(([p,h])=>p+' '+h).join('\n'));
