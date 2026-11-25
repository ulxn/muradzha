import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {VERSES,NOTE_REFS,FOOTNOTES} from '../public/assets/data.js';
const html=readFileSync('public/index.html','utf8');
const js=readFileSync('public/assets/app.js','utf8');
const css=readFileSync('public/assets/app.css','utf8');
assert.equal(VERSES.length,52,'Al-Qalam must have exactly 52 verses');
for(const [i,v] of VERSES.entries()){assert.ok(v[0].trim()&&v[1].trim(),`Missing data in ${i+1}`);}
for(const [verse,id] of Object.entries(NOTE_REFS)){assert.ok(Number(verse)>=1&&Number(verse)<=52);assert.ok(FOOTNOTES[id]?.trim(),`Missing footnote ${id}`);}
assert.ok(!html.includes('answerWrap')&&!js.includes('answerWrap'),'Legacy answer wrapper must be removed');
assert.ok(!html.includes('Prompt ·'),'Prompt metadata must be removed');
assert.ok(html.includes('>Translation</span>'),'Translation label missing');
assert.ok(js.includes('aria-label'),'Navigation accessibility labels missing');
assert.ok(css.includes('Amiri Quran Offline'),'Embedded Arabic font missing');
assert.ok(css.includes('enter-word'),'Partial-word animation missing');
assert.ok(html.includes('<title>Al-Qalam • МУРАДЖА</title>'),'Document title must include the app brand');
assert.ok(html.includes('<h1 class="site-title">Al-Qalam</h1>'),'Visible heading should contain only the surah title');
assert.ok(html.includes('id="contextText" class="arabic-stage arabic" lang="ar" dir="rtl"'),'Arabic reading surface must explicitly be RTL');
assert.ok(css.includes('direction:rtl;unicode-bidi:normal'),'Arabic tokens must retain RTL paragraph ordering');
assert.ok(!css.includes('unicode-bidi:plaintext'),'Plaintext bidi handling reverses inline-block words');
assert.match(css,/\.verse-number\{[^}]*position:relative;top:-\.34em/,'Ayah marker vertical alignment regression');

assert.ok(existsSync('public/404.html')&&existsSync('public/_headers')&&existsSync('public/sw.js'),'Deployment essentials missing');
console.log('PASS: 52 Arabic verses, 52 English meanings, footnotes, static structure and deployment files');
