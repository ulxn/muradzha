/**
 * Keep offline cache revisions synchronized with the deployed bytes.
 * Incremental SW installs reuse unchanged responses from the prior cache.
 * No network or third-party dependencies are needed to run this script.
 */
import {readFile, writeFile, access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,dirname,join} from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root,'public/sw.js');
const version = JSON.parse(await readFile(join(root,'package.json'),'utf8')).version;
const paths = ['/index.html','/assets/app.css','/assets/app.js','/assets/data.js','/manifest.webmanifest'];
// Only download optional font assets when the active stylesheet actually uses them.
const cssSource=await readFile(join(root,'public/assets/app.css'),'utf8');
if(cssSource.includes('/assets/fonts/Hafs_20.woff2')){
  await access(join(root,'public/assets/fonts/Hafs_20.woff2')); // Fail early if declared font is missing.
  paths.push('/assets/fonts/Hafs_20.woff2');
}

const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0,16);
const files = await Promise.all(paths.map(async path => [path,digest(await readFile(join(root,'public',path)))]));
const cacheId = `muradzha-shell-v${version}-${digest(JSON.stringify(files)).slice(0,12)}`;
let source = await readFile(target,'utf8');
if (!/const CACHE = 'muradzha-shell-[^']*';/.test(source)) throw Error('Service worker cache marker missing');
if (!/const PRECACHE = Object\.freeze\(\[[\s\S]*?\]\);/.test(source)) throw Error('Service worker precache marker missing');
source = source.replace(/const CACHE = 'muradzha-shell-[^']*';/, `const CACHE = '${cacheId}';`);
source = source.replace(/const PRECACHE = Object\.freeze\(\[[\s\S]*?\]\);/,
  `const PRECACHE = Object.freeze(${JSON.stringify(files)});`);
await writeFile(target,source,'utf8');
console.log(`Offline shell: ${cacheId}\n${files.map(([name,sha])=>`${name}: ${sha}`).join('\n')}`);
