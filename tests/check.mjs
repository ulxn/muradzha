import assert from 'node:assert/strict';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {VERSES,NOTE_REFS,FOOTNOTES} from '../public/assets/data.js';

const read = file => readFileSync('public/'+file,'utf8');
const html=read('index.html'),js=read('assets/app.js'),css=read('assets/app.css'),sw=read('sw.js');
const pkg=JSON.parse(readFileSync('package.json','utf8'));
const manifest=JSON.parse(read('manifest.webmanifest'));

assert.equal(VERSES.length,52,'Al-Qalam should still have 52 complete verses');
for (const [i,v] of VERSES.entries()){
  assert.ok(v[0]?.trim()&&v[1]?.trim(),`Missing Arabic/English at 68:${i+1}`);
  assert.match(v[0],/[\u0600-\u06ff]/u);
}
for(const [verse,id] of Object.entries(NOTE_REFS)){
  assert.ok(+verse>=1&&+verse<=52);
  assert.ok(FOOTNOTES[id]?.trim(),`Missing QuranEnc footnote ${id}`);
}

// Page title, social metadata and external OG image are unchanged.
for(const value of [
  '<title>МУРАДЖА</title>',
  '<meta name="description" content="Qur\'an muraja\'ah corner">',
  '<meta property="og:title" content="МУРАДЖА">',
  '<meta property="og:description" content="Qur\'an muraja\'ah corner">',
  '<meta property="og:image" content="https://muradzha.pages.dev/assets/meta/og-preview.jpg">',
  '<meta property="og:image:type" content="image/jpeg">',
  '<meta name="twitter:card" content="summary_large_image">',
  '<h1 class="site-title">Al-Qalam</h1>',
  'id="contextText" class="arabic-stage arabic" lang="ar" dir="rtl"',
  '>Translation</span>',
  'id="sourcesToggle"',
  'МУРАДЖА • v1.15.4'
]) assert.ok(html.includes(value),`Missing expected markup: ${value}`);
assert.ok(statSync('public/assets/meta/og-preview.jpg').size < 600_000);
assert.ok(html.includes('QuranEnc · english_saheeh'));
assert.ok(html.includes('KFGQPC Hafs v20 · planned source') || html.includes('KFGQPC Uthmanic Hafs v20'));
assert.ok(html.includes('uses Arabic fonts available on your device') || html.includes('self-hosted KFGQPC'));
assert.ok(!html.includes('answerWrap')&&!js.includes('answerWrap'));
assert.ok(js.includes("$('contextMeta').textContent=`68:${u.verse}`"));
assert.ok(js.includes('top.textContent=`68:${verse}`'));

assert.ok(css.length < 36_000,`CSS too large (${css.length} bytes)`);
assert.ok(!css.includes('data:font/ttf;base64,'),'Embedded font makes CSS unnecessarily heavy');
assert.ok(!/url\(['"]?https?:\/\//.test(css),'External font/CSS URL forbidden');
assert.ok(js.includes('marker.dataset.digits=String(verse).length'), 'Verse badge must support 1–3 digit numbers');
assert.ok(js.includes('marker.textContent=String(verse).replace('), 'Verse badge must contain only Arabic-Indic digits');
assert.ok(!js.includes('۝'), 'Do not rely on special end-of-ayah glyph shaping in system fonts');
assert.ok(css.includes('.verse-number::before') && css.includes('.verse-number::after'),
  'Verse badge frame must render independently of glyph support');
assert.ok(css.includes('.verse-number[data-digits="3"]'), 'Long verse numbers must still fit inside badge');
assert.ok(css.includes('direction:rtl;unicode-bidi:normal'));
// The official Hafs importer prepends KFGQPC to the font stack. Both the
// pre-import system-font stack and the post-import self-hosted font are valid.
const arabicRule = css.match(/\.arabic\{([^}]*)\}/)?.[1] ?? '';
assert.ok(arabicRule.includes('direction:rtl;unicode-bidi:normal') &&
  arabicRule.includes('font-weight:400;font-synthesis:none'),
  'Arabic reading surface must remain RTL with normal weight and no synthetic bold');
if (css.includes('/assets/fonts/Hafs_20.woff2')) {
  assert.ok(arabicRule.includes('font-family:"KFGQPC Hafs 20"'),
    'Imported Hafs font must be first in the Arabic font stack');
  assert.ok(css.includes('@font-face{font-family:"KFGQPC Hafs 20"'),
    'Imported Hafs font needs a self-hosted @font-face rule');
  assert.ok(existsSync('public/assets/fonts/Hafs_20.woff2'),
    'Imported Hafs WOFF2 font file missing');
} else {
  assert.ok(arabicRule.includes('font-family:"Amiri Quran"'),
    'Before import, use the system Arabic font stack');
}
assert.ok(html.includes('id="sourcesHeading">МУРАДЖА • v1.15.4</h2>'),'Source dialog must show current version');
assert.ok(css.includes('enter-word'),'Existing entry animations must survive');
assert.ok(css.includes('settings-in'),'Existing settings animation must survive');
assert.ok(css.includes('.arabic-stage:not(.word-mode) .arabic-word{display:inline;white-space:normal'));
assert.ok(css.includes('overflow-y:auto'),'Long ayat must remain scrollable');
assert.ok(css.includes('.nav-btn.primary:not(:disabled):active{background:var(--accent)'));
assert.ok(css.includes('@media (hover:hover) and (pointer:fine)'));

assert.ok(!/src="\/assets\/icons\/.*\.png"/.test(html),'UI icons must not fetch individual PNGs');
assert.equal((html.match(/data:image\/webp;base64,/g)||[]).length,12);
assert.ok(!js.includes("'/assets/icons/moon.png'"));
for (const icon of manifest.icons) {
  assert.ok(icon.src.endsWith('.webp')&&icon.type==='image/webp');
  assert.ok(existsSync('public'+icon.src));
  const maximum=icon.sizes==='192x192'?20_000:70_000;
  assert.ok(statSync('public'+icon.src).size < maximum,
    `PWA icon ${icon.src} was not reduced enough`);
}
const missing = read('404.html');
assert.ok(missing.includes('МУРАДЖА • v1.15.4'));
assert.ok(missing.includes('A pause between pages.'));
assert.ok(missing.includes('href="/"'), '404 must provide a safe return link');
assert.ok(missing.includes('prefers-reduced-motion:reduce'), '404 animations must respect reduced motion');
assert.ok(missing.includes('data-theme') && missing.includes('/assets/404.js'), '404 must follow saved theme');
assert.ok(!missing.includes('/assets/app.css') && !missing.includes('/assets/app.js'), '404 should not load full app');
assert.ok(!/https?:\/\//.test(missing), '404 should not load third-party resources');
const themeHelper = read('assets/404.js');
assert.ok(themeHelper.includes('al-qalam-theme'));
assert.ok(themeHelper.includes('prefers-color-scheme: dark'));
assert.ok(!themeHelper.includes('fetch('), '404 theme has no network dependency');

const matchCache=sw.match(/const CACHE = '([^']+)';/);
assert.match(matchCache[1],/^muradzha-shell-v1\.15\.4-[0-9a-f]{12}$/);
const raw=sw.match(/const PRECACHE = Object\.freeze\((\[[^;]+\])\);/);
assert.ok(raw,'Missing generated revisions');
const revisions=JSON.parse(raw[1]);
const expectedPaths=['/index.html','/assets/app.css','/assets/app.js','/assets/data.js','/manifest.webmanifest'];
if(css.includes('/assets/fonts/Hafs_20.woff2'))expectedPaths.push('/assets/fonts/Hafs_20.woff2');
assert.deepEqual(revisions.map(r=>r[0]),expectedPaths);
for (const [path,sha] of revisions) {
  const actual=createHash('sha256').update(readFileSync('public'+path)).digest('hex').slice(0,16);
  assert.equal(sha,actual,`Outdated offline revision for ${path}`);
}
assert.ok(sw.includes('prior.revisions[path] === hash'),'Unchanged files must be reused from old caches');
assert.ok(!sw.includes('cache.addAll'),'No full redeployment re-download of assets');
assert.ok(sw.includes("const cached = await safeMatch('/index.html')"),'Navigation should use fault-tolerant cache-first');
assert.ok(sw.includes("const cached = await safeMatch(request)"),'Assets should use fault-tolerant cache-first');
assert.ok(!sw.includes('setInterval'),'No polling');
assert.ok(!js.includes('fetch('),'Client app should have zero runtime API requests');
assert.ok(js.includes('updateViaCache'), 'Service worker updates must remain supported');

for(const file of ['404.html','_headers','sw.js','manifest.webmanifest','favicon.png','assets/meta/og-preview.jpg'])
  assert.ok(existsSync('public/'+file));
const headers=read('_headers');
assert.ok(headers.includes('Cache-Control: public, max-age=0, must-revalidate'));
assert.ok(headers.includes("img-src 'self' data:"));
assert.equal(pkg.version,'1.15.4');
assert.equal(pkg.scripts['build:cache'],'node scripts/build-cache.mjs');
console.log('PASS: metadata, Arabic and translations, UI animations, WebP, no external/CDN fonts, revisioned offline caching');
