import test from 'node:test';
import assert from 'node:assert/strict';
import {surahFrame} from '../public/assets/mushaf.js';
import {readFileSync} from 'node:fs';
test('surah ornament is a transparent theme-aware vector with no raster dependency',()=>{
 const svg=surahFrame();assert.match(svg,/viewBox="0 0 640 64"/);assert.match(svg,/stroke="currentColor"/);assert.match(svg,/fill="none"/);assert.ok(!svg.includes('<image'));
 const source=readFileSync('public/assets/mushaf.js','utf8');assert.ok(source.includes('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'));assert.ok(!source.includes("createElementNS"));
});
