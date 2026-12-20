import test from 'node:test';
import assert from 'node:assert/strict';
import {paintBands,MushafReader} from '../public/assets/mushaf.js';
import {ayahPreview,bookmarkGestures,withoutPicked} from '../public/assets/reading.js';
test('preview keeps marks and whole words, respecting the beginning of a rub',()=>{
 assert.equal(ayahPreview('نٓۚ وَٱلۡقَلَمِ وَمَا يَسۡطُرُونَ'), 'نٓۚ وَٱلۡقَلَمِ وَمَا يَسۡطُرُونَ');
 assert.equal(ayahPreview('۞ وَهِيَ تَجْرِي بِهِمْ فِي مَوْجٍ'), '۞ وَهِيَ تَجْرِي بِهِمْ فِي…');
 assert.equal(ayahPreview('وَٱلْعَصْرِ ۝١'), 'وَٱلْعَصْرِ');
 assert.equal(ayahPreview(null),'');
});
test('selection preserves unselected pages, other ayat on the page, recents, order and additional fields',()=>{
 const recent=[{page:565,ayah:35}],library={bookmarks:[565,564],bookmarkSessions:{565:{ayah:35},564:{ayah:7}},bookmarkAdded:{565:27,564:24},recent,extra:'retained'};
 const marks=[{page:565,surah:68,ayah:35},{page:565,surah:68,ayah:32},{page:564,surah:68,ayah:7}];
 const result=withoutPicked(library,marks,new Set(['a:68:7','a:68:35','p:565']));
 assert.deepEqual(result.ayahs,[marks[1]]);assert.deepEqual(result.library,{bookmarks:[564],bookmarkSessions:{564:{ayah:7}},bookmarkAdded:{564:24},recent,extra:'retained'});
 assert.equal(library.bookmarks.length,2);assert.equal(marks.length,3);
 assert.deepEqual(withoutPicked(library,marks,new Set()),{library,ayahs:marks});
});
test('bands stop on the final visible word on each line and never join two ayat',t=>{
 globalThis.document={createElement:()=>({style:{},dataset:{},setAttribute(){}})};
 t.after(()=>delete globalThis.document);
 const items=[],line=()=>({prepend(x){items.push([x.dataset.ref,x.style.left,x.style.width]);}});
 const word=(line,ayah,x,width)=>({parentElement:line,dataset:{surah:67,ayah},offsetLeft:x,offsetWidth:width});
 const a=line(),b=line(),c=line();
 const words=[word(a,5,60,15),word(a,5,5,38),word(b,5,40,60),word(b,6,0,37),word(c,6,90,10)];
 paintBands({querySelectorAll:()=>[]},words,'saved-wash');
 assert.deepEqual(items,[['67:5','5px','70px'],['67:5','40px','60px'],['67:6','0px','37px'],['67:6','90px','10px']]);
});
test('a previously hidden facing page drops obsolete highlights on rotation',()=>{
 let removed=0;
 const companion={hidden:true,dataset:{page:'566'},querySelectorAll(selector){
  return selector==='.saved-wash'?[{remove(){removed++;}}]:[];
 }};
 const r=Object.assign(Object.create(MushafReader.prototype),{node:{querySelectorAll:()=>[]},companion});
 r.markBookmarks();
 assert.equal(removed,0);
 companion.hidden=false;
 r.drawPage(companion,566);
 assert.equal(removed,1);
 r.drawPage(companion,566);
 assert.equal(removed,1);
});
test('long press consumes the synthetic tap and swiping or scrolling cancels selection',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 globalThis.document=new EventTarget();globalThis.window=new EventTarget();
 t.after(()=>{delete globalThis.document;delete globalThis.window;});
 const events=[],root=new EventTarget(),rows=[{isConnected:true},{isConnected:true}];
 let index=0;root.closest=()=>rows[index];
 bookmarkGestures(root,{select:r=>events.push(rows.indexOf(r)),blocked:()=>false,selecting:()=>events.length>0});
 const emit=(type,x=50)=>root.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{button:0,pointerId:1,isPrimary:true,clientX:x,clientY:200}));
 emit('pointerdown');emit('pointermove',62);t.mock.timers.tick(510);
 emit('pointerdown');window.dispatchEvent(new Event('scroll'));t.mock.timers.tick(510);
 assert.equal(events.length,0);
 emit('pointerdown');t.mock.timers.tick(510);assert.equal(emit('click'),false);assert.deepEqual(events,[0]);
 index=1;emit('pointerdown');window.dispatchEvent(new Event('pointerup'));assert.equal(emit('click'),false);assert.deepEqual(events,[0,1]);
});
