import {isMobileView,pageHizbLabels,keepScreenAwake,librarySwipe,animateView,leaveFullscreen} from './mobile.js';
import {QURAN_INDEX} from './quran-index.js';
import {MUSHAF_INDEX} from './mushaf-index.js';
import {OfflineDownload} from './offline.js';
import {MushafReader,eyeIcon} from './mushaf.js';
'use strict';
const $=id=>document.getElementById(id), $$=s=>[...document.querySelectorAll(s)];
let VERSES=[];
let MAX=52; // Real ayah count is assigned after verifying each selected surah.
const SURAH_BY_ID=new Map(QURAN_INDEX.surahs.map(s=>[s.number,s]));
if(QURAN_INDEX.surahs.length!==114||QURAN_INDEX.totalAyahs!==6236)throw Error('Qur’an index is incomplete');
// A separate key keeps the original v1.15.10 settings untouched for rollback.
const storeKey='muradzha-practice-v2';
const viewKey='muradzha-view-v1';
let restoringView=false,pendingScroll=null;
const lastView=readStored(viewKey);
const libraryScroll={surahs:0,bookmarks:0,...(lastView.libraryScroll||{})};
function saveView(){if(restoringView)return;if(libraryOpen)libraryScroll[libraryTab]=Math.max(0,window.scrollY||0);writeStored(viewKey,{library:libraryOpen,tab:libraryTab,query:$('librarySearch')?.value||'',libraryScroll,scroll:Math.max(0,window.scrollY||0)});}
function restoreScroll(){if(pendingScroll===null)return;const top=pendingScroll;pendingScroll=null;setTimeout(()=>{window.scrollTo({top,behavior:'instant'});restoringView=false;saveView()},0);}
function readStored(key){try{const value=JSON.parse(localStorage.getItem(key)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return {}}}
const legacy=readStored('al-qalam-murojaah-v1');
const stored=readStored(storeKey);
const configKey='muradzha-config-v1',config=readStored(configKey);
const preferred={...(Object.keys(stored).length?stored:legacy),...config};
const ranges=config.ranges&&typeof config.ranges==='object'?config.ranges:{};
let libraryOpen=true,libraryTab=lastView.tab==='bookmarks'?'bookmarks':'surahs',practiceAnchor=preferred.practiceAnchor||null;
const libraryKey='muradzha-library-v1',libraryData=readStored(libraryKey);
let recent=Array.isArray(libraryData.recent)?libraryData.recent.filter(e=>e.page>=1&&e.page<=604&&SURAH_BY_ID.has(e.surah)).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).slice(0,3):[];
let bookmarks=Array.isArray(libraryData.bookmarks)?libraryData.bookmarks.filter(p=>Number.isInteger(p)&&p>=1&&p<=604):[];
const bookmarkSessions=libraryData.bookmarkSessions&&typeof libraryData.bookmarkSessions==='object'?libraryData.bookmarkSessions:{};
const bookmarkAdded=libraryData.bookmarkAdded&&typeof libraryData.bookmarkAdded==='object'?libraryData.bookmarkAdded:{};
bookmarks=[...new Set(bookmarks)].sort((a,b)=>(bookmarkAdded[b]||0)-(bookmarkAdded[a]||0));
const safeNum=(value,fallback)=>Number.isInteger(Number(value))&&Number(value)>=1&&Number(value)<=MAX?Number(value):fallback;
const state={display:preferred.display==='ayah'?'ayah':'mushaf',surah:68,juz:null,from:safeNum(preferred.from,1),to:safeNum(preferred.to,MAX),mode:['word','phrase','verse'].includes(preferred.mode)?preferred.mode:'verse',dir:preferred.dir===-1?-1:1,meaning:preferred.meaning===true,cursor:0,units:[],previousKeys:new Set()};
if(state.from>state.to){state.from=1;state.to=MAX;}
function writeStored(key,value){try{const text=JSON.stringify(value);if(localStorage.getItem(key)!==text)localStorage.setItem(key,text)}catch{}}
function save(){
 saveView();
 const prefs={display:state.display,mode:state.mode,dir:state.dir,meaning:state.meaning,showAll:VERSES.length?mushaf.all:preferred.showAll===true,practiceAnchor,ranges};
 writeStored(configKey,prefs);
 if(libraryOpen||!VERSES.length)return;
 Object.assign(stored,snapshot());writeStored(storeKey,stored);
}
const themeKey='al-qalam-theme';
function setTheme(theme){
 document.documentElement.dataset.theme=theme;
 const themeIcon=$('themeIconImg');
 themeIcon.src=theme==='dark'?themeIcon.dataset.darkIcon:themeIcon.dataset.lightIcon;
 $('theme').setAttribute('aria-label',theme==='dark'?'Switch to light theme':'Switch to dark theme');
 document.querySelector('meta[name="theme-color"]').content=theme==='dark'?'#10151b':'#f7f6f3';
 try{localStorage.setItem(themeKey,theme)}catch{}
}
const savedTheme=(()=>{try{return localStorage.getItem(themeKey)}catch{return null}})();
setTheme(['light','dark'].includes(savedTheme)?savedTheme:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));
$('theme').addEventListener('click',()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'));

// Mutually exclusive, keyboard-accessible floating dialogs.
let activeDialog=null;
function toggleDialog(kind,open){
 const panel=$(kind),backdrop=$(kind+'Backdrop'),trigger=$(kind==='sources'&&libraryOpen?'infoToggle':{settings:'settingsToggle',sources:'sourcesToggle',selector:'surahToggle'}[kind]);
 if(open&&activeDialog&&activeDialog!==kind)toggleDialog(activeDialog,false);
 const wasOpen=!panel.hidden;
 panel.hidden=!open;backdrop.hidden=!open;
 trigger.setAttribute('aria-expanded',String(open));
 if(kind==='sources')for(const id of ['infoToggle','sourcesToggle'])$(id).setAttribute('aria-expanded',String(open));
 activeDialog=open?kind:(activeDialog===kind?null:activeDialog);
 document.body.classList.toggle('sheet-open',!!activeDialog);
 if(open&&(kind==='selector'||kind==='sources'))updateCacheStatus();
 if(open&&!wasOpen)(kind==='selector'?$('surahSearch'):$(kind+'Close')).focus();
 if(!open&&wasOpen&&panel.contains(document.activeElement))trigger.focus();
}
function settingsOpen(open){toggleDialog('settings',open)}
$('settingsToggle').addEventListener('click',()=>settingsOpen($('settings').hidden));
$('settingsClose').addEventListener('click',()=>settingsOpen(false));
$('settingsBackdrop').addEventListener('click',()=>settingsOpen(false));
$('sourcesToggle').addEventListener('click',()=>toggleDialog('sources',$('sources').hidden));
$('infoToggle').addEventListener('click',()=>toggleDialog('sources',$('sources').hidden));
$('sourcesClose').addEventListener('click',()=>toggleDialog('sources',false));
$('sourcesBackdrop').addEventListener('click',()=>toggleDialog('sources',false));
$('surahToggle').addEventListener('click',()=>{if(!libraryOpen&&history.state?.reader)history.back();else showLibrary();});
$('selectorClose').addEventListener('click',()=>toggleDialog('selector',false));
$('selectorBackdrop').addEventListener('click',()=>toggleDialog('selector',false));
document.addEventListener('keydown',e=>{
 if(!activeDialog)return;
 if(e.key==='Escape'){e.preventDefault();toggleDialog(activeDialog,false);return;}
 if(e.key!=='Tab')return;
 const controls=[...$(activeDialog).querySelectorAll('a[href],button:not(:disabled),input:not(:disabled)')];
 const first=controls[0],last=controls[controls.length-1];
 if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
 else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
});

// Only waqf marks are omitted in word/phrase segmentation; verse mode is verbatim.
const clean=s=>s.replace(/[ۖۚۗۘۙۛ]/gu,' ').replace(/\s+/g,' ').trim();
const words=s=>clean(s).split(' ').filter(Boolean);
function phrases(text){
 const clauses=text.split(/(?<=[ۖۚۗۘۙۛ])/u).map(clean).filter(Boolean), result=[];
 for(const clause of clauses){
  const a=words(clause), n=Math.ceil(a.length/5);
  for(let i=0;i<n;i++){const lo=Math.round(i*a.length/n),hi=Math.round((i+1)*a.length/n);if(hi>lo)result.push(a.slice(lo,hi).join(' '));}
 }
 return result;
}
function buildUnits(){
 state.units=[];
 for(let verse=state.from;verse<=state.to;verse++){
  const text=VERSES[verse-1][0];
  const parts=state.mode==='verse'?[text]:state.mode==='word'?words(text):phrases(text);
  parts.forEach((part,index)=>state.units.push({text:part,verse,part:index,key:`${verse}:${index}`}));
 }
 state.cursor=state.dir===1?0:state.units.length-1;
 state.previousKeys.clear();
}
function currentBounds(){
 const verse=state.units[state.cursor].verse;
 let lo=state.cursor,hi=state.cursor;
 while(lo>0&&state.units[lo-1].verse===verse)lo--;
 while(hi<state.units.length-1&&state.units[hi+1].verse===verse)hi++;
 return [lo,hi];
}
const canvas=document.createElement('canvas');const measure=canvas.getContext('2d');
function fits(tokens,lo,hi,verseStart,verseEnd,maxLines){
 const node=$('contextText'),style=getComputedStyle(node);
 measure.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
 measure.direction='rtl';
 const visible=tokens.slice(lo,hi+1).map(u=>u.text).join(' ');
 const display=(lo>verseStart?'… ':'')+visible+(hi<verseEnd?' …':'');
 // Reserve a full em for the CSS-drawn ayah badge (including the separator).
 const badgeWidth=hi===verseEnd?parseFloat(style.fontSize)*1.16:0;
 const available=Math.max(160,(node.clientWidth||320)-8)*maxLines;
 return measure.measureText(display).width+badgeWidth<=available;
}
function visibleUnits(){
 const u=state.units[state.cursor];
 if(state.mode==='verse')return {tokens:[u],start:state.cursor,end:state.cursor,verseStart:state.cursor,verseEnd:state.cursor};
 const [vstart,vend]=currentBounds();
 let start=state.dir===1?vstart:state.cursor,end=state.dir===1?state.cursor:vend;
 const maxLines=state.mode==='word'?1:3;
 while(start<end&&!fits(state.units,start,end,vstart,vend,maxLines)){
  if(state.dir===1)start++;else end--;
 }
 return {tokens:state.units.slice(start,end+1),start,end,verseStart:vstart,verseEnd:vend};
}
function appendToken(parent,text,cls,animate){
 const span=document.createElement('span');span.className=cls+(animate?' enter-word':'');span.textContent=text;parent.append(span);return span;
}
function renderArabic({animate=false}={}){
 const node=$('contextText'),list=visibleUnits(),verse=state.units[state.cursor].verse;
 node.replaceChildren();node.classList.toggle('word-mode',state.mode==='word');node.classList.toggle('verse-mode',state.mode==='verse');
 const freshKeys=new Set(list.tokens.map(u=>u.key));
 // Preserve already-visible units: animate only the word or phrase that enters.
 const newTokens=list.tokens.filter(u=>!state.previousKeys.has(u.key));
 if(list.start>list.verseStart){const ell=appendToken(node,'…','arabic-ellipsis',false);if(animate)ell.classList.add('enter-ellipsis');node.append(document.createTextNode(' '));}
 for(let i=0;i<list.tokens.length;i++){
  const unit=list.tokens[i];
  if(i)node.append(document.createTextNode(' '));
  appendToken(node,unit.text,'arabic-word',animate&&!state.previousKeys.has(unit.key));
 }
 if(list.end===list.verseEnd){
  node.append(document.createTextNode(' '));
  const marker=document.createElement('span');marker.className='verse-number';marker.lang='ar';marker.dir='rtl';
  marker.setAttribute('aria-label',`End of verse ${verse}`);
  marker.textContent=String(verse).replace(/\d/g,d=>String.fromCharCode(0x0660+Number(d)));
  marker.dataset.digits=String(verse).length;
  if(animate&&newTokens.length)marker.classList.add('enter-ellipsis');node.append(marker);
 }else{
  node.append(document.createTextNode(' '));
  const ell=appendToken(node,'…','arabic-ellipsis',false);
  if(animate)ell.classList.add('enter-ellipsis');
 }
 state.previousKeys=freshKeys;
}
const pageHizbs=pageHizbLabels(MUSHAF_INDEX.verses);
function makeMeaning(selectedVerse=null){
 const holder=$('meaning');holder.replaceChildren();
 const verse=selectedVerse||state.units[state.cursor].verse;
 const wrapper=document.createElement('div');wrapper.className='translation-group';
 const top=document.createElement('div');top.className='translation-source';
 top.textContent=`${state.surah}:${verse}`;
 wrapper.append(top);
 const p=document.createElement('p'),txt=VERSES[verse-1][1],notes=VERSES[verse-1][2];
 // Source translation and its footnote symbols are displayed verbatim.
 p.textContent=txt;wrapper.append(p);
 if(typeof notes==='string'&&notes.trim()){
  const details=document.createElement('details');details.className='footnote';
  const summary=document.createElement('summary');summary.textContent='Explanatory footnotes';
  const note=document.createElement('p');note.textContent=notes;
  details.append(summary,note);wrapper.append(details);
 }
 holder.append(wrapper);
 holder.hidden=!state.meaning;
 $('meaningToggle').setAttribute('aria-checked',String(state.meaning));
 $('meaningStatus').textContent=state.meaning?'On':'Off';
}
const mushaf=new MushafReader({index:MUSHAF_INDEX,viewport:$('mushafViewport'),page:$('mushafText'),footer:$('mushafPage'),status:$('mushafStatus'),names:n=>SURAH_BY_ID.get(n)?.arabic||'',onChange:reader=>{
 if(state.display!=='mushaf')return;
 const meta=SURAH_BY_ID.get(state.surah),pageVerse=reader.all?(MUSHAF_INDEX.verses.find(v=>v[0]===state.surah&&v[4]<=reader.page&&v[5]>=reader.page)?.[1]||reader.verse):reader.verse,currentJuz=meta.juz.find(j=>pageVerse>=j.from&&pageVerse<=j.to)?.juz;
 $('contextRef').textContent=`Surah ${state.surah} • ${meta.name}`;
 $('surahSubline').textContent=`Juz ${currentJuz||state.juz||1} • ${pageHizbs[reader.page-1]}`;
 $('back').disabled=reader.busy||(!reader.canBack&&state.surah===1);$('primary').disabled=reader.busy||(!reader.canNext&&state.surah===114);$('clearAll').disabled=reader.busy;$('viewAll').disabled=reader.busy;
 $('viewAll').innerHTML=eyeIcon(reader.all);$('viewAll').setAttribute('aria-pressed',String(reader.all));$('viewAll').setAttribute('aria-label',reader.all?'Hide all and resume practice':'View all');
 makeMeaning(reader.verse);if(!reader.busy){syncLocation();save();if(reader.node.dataset.page===String(reader.page)){recordRecent();syncBookmark();}prefetchNext();restoreScroll();window.finishMuradzhaBoot?.();}
}});
function syncDisplay(){
 const isMushaf=state.display==='mushaf';document.body.dataset.display=state.display;
 if(!isMushaf)leaveFullscreen();
 $('directionHelp').closest('.setting-block').hidden=isMushaf;
 $('rangeHelp').closest('.setting-block').hidden=isMushaf;
 $('contextText').hidden=isMushaf;$('shuffle').hidden=isMushaf;$('clearAll').hidden=!isMushaf;$('viewAll').hidden=!isMushaf;
 mushaf.setActive(isMushaf);
 $$('[data-display]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.display===state.display)));
}
$$('[data-display]').forEach(b=>b.addEventListener('click',()=>{const ayah=state.display==='mushaf'?mushaf.verse:state.units[state.cursor]?.verse||1;state.display=b.dataset.display;openSurah(state.surah,{ayah}).catch(showLoadError);settingsOpen(false)}));
$('clearAll').addEventListener('click',()=>{practiceAnchor=null;mushaf.reset()});
function localPracticeAnchor(anchor,current){
 return anchor&&anchor.surah===current.surah&&anchor.display===current.display&&anchor.from===current.from&&anchor.to===current.to?{...anchor,showAll:false,practiceAnchor:null}:{...current,showAll:false,practiceAnchor:null};
}
$('viewAll').addEventListener('click',async()=>{
 if(mushaf.busy)return;
 if(!mushaf.all){practiceAnchor=snapshot();mushaf.toggleAll();}
 else {const anchor=localPracticeAnchor(practiceAnchor,snapshot());practiceAnchor=null;try{await resumeEntry(anchor)}catch(e){practiceAnchor=anchor;showLoadError(e)}}
});
function render(opts={}){
 syncDisplay();
 if(state.display==='mushaf'){
  $$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode)));
  $$('[data-dir]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.dir)===state.dir)));
  $('modeHelp').textContent={verse:'Reveal one ayah, continuing on the next page when needed.',word:'Reveal one word in its printed position.',phrase:'Reveal up to five words within the current ayah and page.'}[state.mode];
  $('directionHelp').textContent=state.dir===1?'After: reveal forward.':'Before: reveal backward.';
  mushaf.configure({surah:state.surah,from:state.from,to:state.to,mode:state.mode,dir:1});mushaf.render();return;
 }
 const n=state.units.length,u=state.units[state.cursor];
 if(!u)throw Error('Invalid practice position');
 $('contextRef').textContent=`${state.surah}:${u.verse}`;
 $('surahSubline').textContent=state.juz?`Juz ${state.juz} · ${state.from}–${state.to}`:'';

 $('modeHelp').textContent={verse:'Recall a complete verse at a time.',phrase:'Recall natural reading segments (not formal sentence divisions).',word:'Recall the following or preceding word.'}[state.mode];
 $('directionHelp').textContent=state.dir===1?'After: continue with the following text.':'Before: recall the preceding text.';
 $$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode)));
 $$('[data-dir]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.dir)===state.dir)));
 const progress=state.dir===1?state.cursor:n-1-state.cursor;

 $('back').disabled=progress===0&&(state.dir===1?state.surah===1:state.surah===114);$('primary').disabled=progress===n-1&&(state.dir===1?state.surah===114:state.surah===1);
 renderArabic({animate:!!opts.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches});
 makeMeaning();syncLocation();save();recordRecent();restoreScroll();
 Promise.resolve(document.fonts?.ready).then(()=>window.finishMuradzhaBoot?.());
}
function reset(){if(!VERSES.length)return;buildUnits();mushaf.key=null;render()}
function configure(settings){
 if(!VERSES.length)return;
 const ayah=state.display==='mushaf'?snapshot().ayah:state.units[state.cursor]?.verse||state.from;
 const page=mushaf.page,all=mushaf.all;
 Object.assign(state,settings);
 if('from' in settings||'to' in settings){ranges[state.surah]={from:state.from,to:state.to};practiceAnchor=null;reset();save();return;}
 buildUnits();
 const target=Math.min(state.to,Math.max(state.from,ayah));
 state.cursor=Math.max(0,state.units.findIndex(u=>u.verse===target));
 mushaf.configure({surah:state.surah,from:state.from,to:state.to,mode:state.mode,dir:1});
 // Match the current ayah and physical page, rather than a mode-specific step index.
 const step=mushaf.steps.findIndex(v=>v.verse===target&&v.page>=page);
 mushaf.restore((step<0?mushaf.steps.findIndex(v=>v.verse===target):step)+1,page);mushaf.all=all;
 if(practiceAnchor){practiceAnchor={...practiceAnchor,mode:state.mode,dir:state.dir,remapAyah:true};}
 render();save();
}
$$('[data-mode]').forEach(b=>b.addEventListener('click',()=>configure({mode:b.dataset.mode})));
$$('[data-dir]').forEach(b=>b.addEventListener('click',()=>configure({dir:Number(b.dataset.dir)})));
function clampRange(field,fallback){const value=field.value.trim();const raw=value===''?fallback:Number(value);const num=Math.min(MAX,Math.max(1,Number.isFinite(raw)?Math.trunc(raw):fallback));field.value=String(num);return num}
['from','to'].forEach(id=>{
 const field=$(id);
 field.addEventListener('input',()=>{if(field.value==='')return;const n=Number(field.value);if(Number.isFinite(n)&&(n>MAX||n<1))clampRange(field,id==='from'?state.from:state.to)});
 field.addEventListener('blur',()=>clampRange(field,id==='from'?state.from:state.to));
});
$('apply').addEventListener('click',()=>{
 let from=clampRange($('from'),state.from),to=clampRange($('to'),state.to);if(from>to)[from,to]=[to,from];
 $('from').value=String(from);$('to').value=String(to);
 const scoped=SURAH_BY_ID.get(state.surah)?.juz.find(x=>x.juz===state.juz);
 if(scoped&&(from<scoped.from||to>scoped.to)){state.juz=null;$('surahSubline').textContent='';}
 else if(scoped)$('surahSubline').textContent=`Juz ${state.juz} · ${from}–${to}`;
 configure({from,to});settingsOpen(false);
});
async function move(step){
 if(navigating||mushaf.busy&&state.display==='mushaf')return;
 const forward=step===state.dir;
 if(state.display==='mushaf'&&!mushaf.all&&forward){
  const next=mushaf.steps[mushaf.position];
  if(next&&next.page!==mushaf.page&&mushaf.page!==mushaf.steps[Math.max(0,mushaf.position-1)]?.page){
   const first=mushaf.steps.findIndex(s=>s.page===mushaf.page);
   if(first>=0)mushaf.restore(first,mushaf.page);
  }
 }
 if(state.display==='mushaf'){
  if(forward?mushaf.canNext:mushaf.canBack){forward?mushaf.next():mushaf.back();return}
 }else{const idx=state.cursor+step;if(idx>=0&&idx<state.units.length){state.cursor=idx;render({animate:true});return}}
 const delta=state.display==='mushaf'?(forward?1:-1):step,target=state.surah+delta;
 if(target<1||target>114)return;
 navigating=true;try{await openSurah(target,{end:delta<0})}catch(e){showLoadError(e)}finally{navigating=false}
}
$('primary').addEventListener('click',()=>move(state.dir));
$('back').addEventListener('click',()=>move(-state.dir));
$('shuffle').addEventListener('click',()=>{
 const n=state.units.length;if(n<=1)return;
 state.cursor=(state.cursor+1+Math.floor(Math.random()*(n-1)))%n;
 state.previousKeys.clear();render({animate:true});
});
$('meaningToggle').addEventListener('click',()=>{state.meaning=!state.meaning;save();makeMeaning(state.display==='mushaf'?mushaf.verse:null)});
document.addEventListener('keydown',e=>{
 if(libraryOpen||activeDialog||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
 if(document.activeElement?.isContentEditable||['BUTTON','INPUT','TEXTAREA','SELECT','A'].includes(document.activeElement?.tagName))return;
 if(e.key==='ArrowLeft'){e.preventDefault();$('back').click()}
 if(e.key==='ArrowRight'){e.preventDefault();$('primary').click()}
});
// Compact, accessible, searchable Surah/Juz selector.
let selectorTab='juz',expandedJuz=29;
let selectionGeneration=0;
const fold=s=>String(s).normalize('NFKD').replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[\p{M}\p{P}\p{Z}\p{S}_]+/gu,'').toLowerCase();
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
function selectorRow(s,section){
 const button=make('button','surah-row');button.type='button';
 const num=make('span','surah-num',String(s.number).padStart(3,'0'));
 const core=make('span','surah-caption');core.append(make('strong','',s.name));
 const sub=make('small','',section?`${section.from}–${section.to} · ${s.ayahs} ayat`:`${s.ayahs} ayat`);core.append(sub);
 button.append(num,core,make('span','surah-ar',s.arabic));
 const active=state.surah===s.number&&(!section?!state.juz:state.juz===section.juz);
 if(active){button.classList.add('active');button.setAttribute('aria-current','true');}
 button.addEventListener('click',()=>{
  button.disabled=true;openSurah(s.number,section?{juz:section.juz,from:section.from,to:section.to}:{}).catch(showLoadError).finally(()=>button.disabled=false);
 });
 return button;
}
function drawSelector(){
 const list=$('surahResults');list.replaceChildren();
 const query=fold($('surahSearch').value.trim());
 $('selectorTabJuz').setAttribute('aria-pressed',String(selectorTab==='juz'));
 $('selectorTabAll').setAttribute('aria-pressed',String(selectorTab==='all'));
 if(query){
  const found=QURAN_INDEX.surahs.filter(s=>fold(`${s.number} ${String(s.number).padStart(3,'0')} ${s.name} ${s.arabic}`).includes(query));
  found.forEach(s=>list.append(selectorRow(s,null)));
  if(!found.length)list.append(make('p','selector-empty','No matching surah.'));
  return;
 }
 if(selectorTab==='all'){QURAN_INDEX.surahs.forEach(s=>list.append(selectorRow(s,null)));return;}
 for(const juz of QURAN_INDEX.juz){
  const group=make('section','juz-group');
  const heading=make('button','juz-heading',`Juz ${juz.number}`);heading.type='button';
  heading.setAttribute('aria-expanded',String(expandedJuz===juz.number));
  const detail=make('span','juz-desc',`${juz.items.length} surah · ${juz.start[0]}:${juz.start[1]}`);heading.append(detail);
  heading.addEventListener('click',()=>{expandedJuz=expandedJuz===juz.number?0:juz.number;drawSelector();});
  group.append(heading);
  if(expandedJuz===juz.number)for(const item of juz.items){
   const s=SURAH_BY_ID.get(item.surah);
   group.append(selectorRow(s,{...item,juz:juz.number}));
  }
  list.append(group);
 }
}
$('selectorTabAll').addEventListener('click',()=>{selectorTab='all';drawSelector()});
$('selectorTabJuz').addEventListener('click',()=>{selectorTab='juz';drawSelector()});
$('surahSearch').addEventListener('input',drawSelector);
function showLoadError(error){
 if(libraryOpen)leaveFullscreen();
 if(document.documentElement.hasAttribute('data-boot'))showLibrary(false);
 const notice=$('libraryError');if(notice){notice.hidden=false;notice.textContent=String(error?.message||error);}
 $('surahToggle').removeAttribute('aria-busy');
 if(!VERSES.length){$('contextRef').textContent='Unable to load Qur’an';$('contextText').textContent='Open the Surah selector and try again when connected.';}
 $('surahError').textContent=String(error?.message||error||'Surah unavailable. Please retry when connected.');
 $('surahError').hidden=false;
}
async function openSurah(number,opts={}){
 closeLibrarySearch();
 const s=SURAH_BY_ID.get(Number(number));if(!s)throw Error('Unknown surah');
 const token=++selectionGeneration;
 const freshPractice=libraryOpen||state.surah!==s.number;
 if($('libraryError'))$('libraryError').hidden=true;
 const keepAll=(mushaf.all||preferred.showAll===true)&&!opts.restore;preferred.showAll=false;
 $('surahError').hidden=true;
 $('surahToggle').setAttribute('aria-busy','true');
 let verses=VERSES;
 if(state.surah!==s.number||!verses.length){
  const response=await fetch(s.path,{signal:AbortSignal.timeout(12000)}); // Hash-named: SW verifies SHA-256, then caches on demand.
  if(!response.ok)throw Error(`Cannot load Surah ${s.number} (${response.status}). Check your connection or offline downloads.`);
  const data=await response.json();
  if(data.surah!==s.number||!Array.isArray(data.verses)||data.verses.length!==s.ayahs||
    data.verses.some(r=>!Array.isArray(r)||r.length!==3||r.some(x=>typeof x!=='string')||!r[0].trim()||!r[1].trim()))
    throw Error('Surah data failed its integrity/structure check');
  verses=data.verses;
 }
 if(token!==selectionGeneration)return;
 const scoped=s.juz.find(j=>j.juz===opts.juz);
 if(scoped&&!opts.restore&&!opts.resume&&!opts.ayah&&!opts.page)opts={...opts,ayah:scoped.from};
 if(state.display==='ayah'&&!opts.restore&&!opts.resume&&!opts.ayah&&!opts.page&&ranges[s.number])opts={...opts,...ranges[s.number]};
 let from=state.display==='mushaf'?1:scoped?scoped.from:1,to=state.display==='mushaf'?s.ayahs:scoped?scoped.to:s.ayahs;
 if(state.display==='ayah'&&Number.isInteger(opts.from)&&Number.isInteger(opts.to)&&opts.from>=from&&opts.to<=to&&opts.from<=opts.to){from=opts.from;to=opts.to;}
 VERSES=verses;MAX=verses.length;
 state.surah=s.number;state.juz=scoped?scoped.juz:null;state.from=from;state.to=to;
 $('surahLabel').textContent=s.name.replace(/\s+/g,' ').replace(/^Al Qalam$/i,'Al-Qalam');
 $('from').max=String(MAX);$('to').max=String(MAX);
 $('from').value=String(from);$('to').value=String(to);
 $('rangeHelp').textContent=`Valid range: 1–${MAX}.`;
 $('surahSubline').textContent=state.juz?`Juz ${state.juz} · ${from}–${to}`:'';
 $('surahToggle').removeAttribute('aria-busy');
 $('contextText').scrollTop=0;
 buildUnits();
 mushaf.configure({surah:state.surah,from:state.from,to:state.to,mode:state.mode,dir:1});
 if(opts.restore||opts.resume){const entry=opts.restore||stored;state.cursor=Math.max(0,Math.min(state.units.length-1,Number(entry.cursor)||0));mushaf.restore(entry.mushafPosition,entry.mushafPage);if(entry.remapAyah){state.cursor=Math.max(0,state.units.findIndex(u=>u.verse===entry.ayah));mushaf.restore(mushaf.steps.findIndex(v=>v.verse===entry.ayah&&v.page>=entry.page)+1,entry.page)}}
 else if(opts.ayah){state.cursor=Math.max(0,state.units.findIndex(u=>u.verse===opts.ayah));mushaf.restore(mushaf.steps.findIndex(s=>s.verse===opts.ayah)+1)}
 else if(opts.end){state.cursor=state.units.length-1;mushaf.restore(mushaf.steps.length)}
 else mushaf.reset(false);
 if(opts.page)mushaf.page=opts.page;
 if(keepAll){practiceAnchor=localPracticeAnchor(freshPractice?null:practiceAnchor,snapshot());mushaf.all=true;}
 else practiceAnchor=null;
 if(opts.restore||opts.resume){const entry=opts.restore||stored;mushaf.all=entry.showAll===true;practiceAnchor=mushaf.all?localPracticeAnchor(entry.practiceAnchor,snapshot()):null;}

 document.title=`${s.name} • МУРАДЖА`;
 if(libraryOpen){saveView();history.replaceState({libraryTab},'','/');history.pushState({reader:true,libraryTab},'',`/${state.display==='mushaf'?'mushaf':'ayat'}/${s.number}/${opts.ayah||1}`);}
 libraryOpen=false;document.body.classList.remove('library-open');$('library').hidden=true;
 document.querySelector('.brand-label').textContent='';
 animateView($('mushafViewport'));animateView($('contextText'));
 render();drawSelector();
 toggleDialog('selector',false);
}
// Explicit opt-in is durable; reopening resumes only unfinished downloads.
let downloadRunning=false;
const downloadKey='muradzha-offline-request-v1';
const pageSurahs=Array.from({length:604},()=>new Set());
for(const v of MUSHAF_INDEX.verses)for(let page=v[4];page<=v[5];page++)pageSurahs[page-1].add(v[0]);
const offlineGroups=MUSHAF_INDEX.pages.map((p,i)=>[p.path,p.font,MUSHAF_INDEX.ornament,...[...pageSurahs[i]].map(n=>SURAH_BY_ID.get(n).path)]);
const downloader=new OfflineDownload({groups:offlineGroups,assets:[...QURAN_INDEX.surahs.map(s=>[s.path,s.hash]),...MUSHAF_INDEX.assets],onProgress:({done,total,pages,running,failed,error,phase})=>{
 downloadRunning=running;$('downloadAll').disabled=false;$('downloadAll').hidden=false;
 $('downloadProgress').hidden=false;$('downloadProgress').max=604;$('downloadProgress').value=pages;
 $('cacheStatus').hidden=true;
 $('downloadStatus').textContent=`${pages}/604 mushaf pages saved`+(running?` · ${phase}`:'')+(!running&&(failed||error)?` · ${error||'Paused. Retry to continue.'}`:'');
 $('downloadAll').textContent=running?'Pause download':failed||error?'Resume download':'Save full Qur’an for offline use';
 if(!running&&done===total&&!failed&&!error){showOfflineAvailability();writeStored(downloadKey,{pending:false});updateCacheStatus();}
}});
async function startDownload(){
 if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
 writeStored(downloadKey,{pending:true});
 await downloader.start();
}
$('downloadAll').addEventListener('click',()=>{if(downloadRunning){writeStored(downloadKey,{pending:false});downloader.pause();$('downloadAll').textContent='Pausing…';}else startDownload()});
window.addEventListener('online',()=>{if(readStored(downloadKey).pending)startDownload()});
window.addEventListener('load',()=>{if(readStored(downloadKey).pending)startDownload()},{once:true});

let navigating=false;
const prefetched=new Set();
function parseRoute(){
 const m=location.pathname.match(/^\/(mushaf|ayat)\/(\d+)\/(\d+)\/?$/);
 if(!m)return null;
 const surah=Number(m[2]),ayah=Number(m[3]);
 if(!SURAH_BY_ID.has(surah)||ayah<1||ayah>SURAH_BY_ID.get(surah).ayahs)return null;
 return {display:m[1]==='mushaf'?'mushaf':'ayah',surah,ayah};
}
function syncLocation(){
 if(libraryOpen)return;
 const verse=state.display==='mushaf'?(MUSHAF_INDEX.verses.find(v=>v[0]===state.surah&&v[1]===mushaf.verse&&v[4]<=mushaf.page&&v[5]>=mushaf.page)?.[1]||MUSHAF_INDEX.verses.find(v=>v[0]===state.surah&&v[4]<=mushaf.page&&v[5]>=mushaf.page)?.[1]||mushaf.verse):state.units[state.cursor]?.verse;
 if(!verse)return;
 const path=`/${state.display==='mushaf'?'mushaf':'ayat'}/${state.surah}/${verse}`;
 if(location.pathname!==path)history.replaceState({reader:true,libraryTab},'',path);
}
function prefetchNext(){
 if(downloadRunning||!navigator.onLine||navigator.connection?.saveData||!navigator.serviceWorker?.controller)return;
 const p=mushaf.page+1,info=MUSHAF_INDEX.pages[p-1];
 if(!info||prefetched.has(p))return;
 prefetched.add(p);
 const run=()=>downloadRunning?Promise.resolve():Promise.all([info.path,info.font].map(path=>fetch(path).then(r=>{if(!r.ok)throw Error('Prefetch failed');return r.arrayBuffer()}))).catch(()=>prefetched.delete(p));
 if(window.requestIdleCallback)requestIdleCallback(run,{timeout:2000});else setTimeout(run,300);
}
function showOfflineAvailability(){
 $('downloadAll').hidden=true;
 $('downloadProgress').hidden=true;
 $('cacheStatus').hidden=true;
 $('downloadStatus').textContent='Available offline · 604/604 pages saved';
}
async function updateCacheStatus(){
 try{
  const names=(await caches.keys()).filter(n=>n.startsWith('muradzha-'));
  const paths=new Set((await Promise.all(names.map(async n=>(await (await caches.open(n)).keys()).map(r=>new URL(r.url).pathname)))).flat());
  if(downloadRunning)return;
  const complete=paths.has('/')&&downloader.assets.every(([path])=>paths.has(path));
  if(complete){showOfflineAvailability();return;}
  $('downloadAll').hidden=false;
  $('cacheStatus').hidden=false;
  const count=offlineGroups.filter(group=>group.every(path=>paths.has(path))).length;
  $('downloadStatus').textContent=count?'Offline download incomplete. Resume to save missing pages.':'Surahs and pages you open are cached automatically.';
  $('downloadAll').textContent=count?'Resume download':'Save full Qur’an for offline use';
  if(libraryOpen){$('cacheStatus').textContent=`${count}/604 mushaf pages saved on this device`;return;}
  const current=MUSHAF_INDEX.pages[mushaf.page-1];
  const ready=paths.has('/')&&paths.has(SURAH_BY_ID.get(state.surah).path)&&(state.display!=='mushaf'||paths.has(current.path)&&paths.has(current.font));
  $('cacheStatus').textContent=`${ready?'Current view ready offline':'Current view not fully saved'} · ${count}/604 pages saved`;
 }catch{$('cacheStatus').textContent='Offline storage unavailable'}
}
let scrollTimer;window.addEventListener('scroll',()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(saveView,150)},{passive:true});
window.addEventListener('pagehide',save);
document.addEventListener('visibilitychange',()=>{if(document.hidden)save()});
window.addEventListener('popstate',()=>{if(activeDialog)toggleDialog(activeDialog,false);closeLibrarySearch();const r=parseRoute();if(r){state.display=r.display;openSurah(r.surah,{ayah:r.ayah}).catch(showLoadError)}else showLibrary(false)});
let touchStart=null;
for(const surface of [$('mushafViewport'),$('contextText')]){
 surface.addEventListener('touchstart',e=>{touchStart=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null},{passive:true});
 surface.addEventListener('touchend',e=>{
  if(!touchStart||activeDialog)return;const dx=e.changedTouches[0].clientX-touchStart.x,dy=e.changedTouches[0].clientY-touchStart.y;touchStart=null;
  if(Math.abs(dx)<60||Math.abs(dx)<Math.abs(dy)*1.5)return;
  // Mushaf reading order: swipe right to advance, left to return.
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)surface.animate([{opacity:.55,translate:`${dx>0?-18:18}px 0`},{opacity:1,translate:'0 0'}],{duration:220});
  if(state.display==='mushaf')turnPage(dx>0?1:-1);
 },{passive:true});
 surface.addEventListener('touchcancel',()=>{touchStart=null},{passive:true});
}
$('mushafViewport').addEventListener('mushafselect',e=>{if(Number.isInteger(e.detail))turnPage(e.detail-mushaf.page)});
let reloading=false,controlledAtStart=!!navigator.serviceWorker?.controller,lastInteraction=0;
for(const event of ['pointerdown','keydown','input'])document.addEventListener(event,()=>{lastInteraction=Date.now()},{passive:true});
navigator.serviceWorker?.addEventListener('controllerchange',()=>{
 if(!controlledAtStart){controlledAtStart=true;return}
 if(reloading)return;reloading=true;
 const reload=()=>{if(downloadRunning||navigating||mushaf.busy||Date.now()-lastInteraction<1500){setTimeout(reload,500);return}save();location.reload()};reload();
});
function snapshot(){
 const current=MUSHAF_INDEX.verses.find(v=>v[0]===state.surah&&v[1]===mushaf.verse);
 const ayah=state.display==='mushaf'?(current&&current[4]<=mushaf.page&&current[5]>=mushaf.page?mushaf.verse:MUSHAF_INDEX.verses.find(v=>v[0]===state.surah&&v[4]<=mushaf.page&&v[5]>=mushaf.page)?.[1]||1):state.units[state.cursor]?.verse||1;
 const page=state.display==='mushaf'?mushaf.page:MUSHAF_INDEX.verses.find(v=>v[0]===state.surah&&v[1]===ayah)?.[4]||1;
 return {showAll:mushaf.all,practiceAnchor:practiceAnchor?{...practiceAnchor,practiceAnchor:null}:null,display:state.display,surah:state.surah,ayah,page,juz:state.juz,from:state.from,to:state.to,mode:state.mode,dir:state.dir,meaning:state.meaning,cursor:state.cursor,mushafPosition:mushaf.position,mushafPage:page,resumePath:`/${state.display==='mushaf'?'mushaf':'ayat'}/${state.surah}/${ayah}`};
}
function saveLibrary(){writeStored(libraryKey,{recent,bookmarks,bookmarkSessions,bookmarkAdded})}
function recordRecent(){
 if(libraryOpen||!VERSES.length)return;
 const entry={...snapshot(),updatedAt:Date.now()};if(bookmarks.includes(entry.page))bookmarkSessions[entry.page]=entry;recent=[entry,...recent.filter(e=>e.page!==entry.page)].slice(0,3);saveLibrary();
}
function syncBookmark(){
 const active=bookmarks.includes(mushaf.page),b=$('bookmarkPage');
 b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',active?'Remove page bookmark':'Bookmark page');
}
async function resumeEntry(entry){
 state.display=entry.display==='ayah'?'ayah':'mushaf';state.mode=['word','phrase','verse'].includes(entry.mode)?entry.mode:'verse';state.dir=entry.dir===-1?-1:1;state.meaning=entry.meaning===true;
 await openSurah(entry.surah,{juz:entry.juz,from:entry.from,to:entry.to,restore:entry});
}
function showLibrary(push=true){
 leaveFullscreen();closeLibrarySearch();
 recordRecent();save();libraryOpen=true;++selectionGeneration;mushaf.setActive(false);
 if(activeDialog)toggleDialog(activeDialog,false);
 if(push&&location.pathname!=='/')history.replaceState({libraryTab},'','/');
 document.body.classList.add('library-open');$('library').hidden=false;
 document.querySelector('.brand-label').textContent='Quran Мураджа';document.title='Quran Мураджа';
 animateView($('library'));
 drawLibrary();window.scrollTo({top:libraryScroll[libraryTab]||0,behavior:'instant'});saveView();window.finishMuradzhaBoot?.();
}
// Revelation classification: Tanzil, https://tanzil.net/docs/revelation_order.
const medinanSurahs=new Set([2,3,4,5,8,9,13,22,24,33,47,48,49,55,57,58,59,60,61,62,63,64,65,66,76,98,99,110]);
const versePage=(surah,ayah=1)=>MUSHAF_INDEX.verses.find(v=>v[0]===surah&&v[1]===ayah)?.[4]||1;
const verseJuz=(surah,ayah=1)=>SURAH_BY_ID.get(surah)?.juz.find(j=>ayah>=j.from&&ayah<=j.to)?.juz||1;
function librarySurahRow(s,section){
 const b=selectorRow(s,section);b.className='library-surah-row';b.replaceChildren();
 const page=versePage(s.number,section?.from||1),caption=make('span','library-caption');
 caption.append(make('strong','',`Surah ${s.name}`));
 const sub=make('span','library-subtitle'),icon=make('span','revelation-icon '+(medinanSurahs.has(s.number)?'madani':'makki'));
 icon.setAttribute('role','img');icon.setAttribute('aria-label',medinanSurahs.has(s.number)?'Madani':'Makki');icon.title=medinanSurahs.has(s.number)?'Madani':'Makki';
 sub.append(icon,make('span','',`${s.ayahs} verses`));
 if(section&&section.from>1)sub.append(make('span','',` · from ayah ${section.from}`));
 caption.append(sub);b.append(make('span','library-number',s.number),caption,make('span','library-page',page));return b;
}
function bookmarkContent(node,{name,page,juz,detail,recent=false}){
 const icon=make('span','bookmark-symbol');icon.setAttribute('aria-hidden','true');
 icon.innerHTML=recent?'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 2h14v20H5z"/><path d="M9 2h6v10l-3-2-3 2Z" fill="var(--surface)"/></svg>':'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 2h12v20l-6-4-6 4Z"/></svg>';
 const caption=make('span','library-caption');caption.append(make('strong','',name),make('span','library-subtitle',`Page ${page}, Juz’ ${juz}`));
 if(detail)caption.append(make('small','recent-detail',detail));
 node.append(icon,caption,make('span','library-page',page));
}
function drawLibrary(tab=libraryTab,panel=$('libraryResults')){
 panel.replaceChildren();
 if(panel===$('libraryResults')){
 tabs.style.setProperty('--tab-position',libraryTab==='bookmarks'?'1':'0');
 $$('[data-library-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.libraryTab===libraryTab)));
 $('librarySearchToggle').hidden=libraryTab!=='surahs';
 if(libraryTab!=='surahs')closeLibrarySearch();
 }
 if(tab==='surahs'){
  const query=fold($('librarySearch').value);
  const found=QURAN_INDEX.surahs.filter(s=>fold(`${s.number} ${s.name} ${s.arabic}`).includes(query));
  if(query){for(const s of found)panel.append(librarySurahRow(s,null));}
  else for(const juz of QURAN_INDEX.juz){
   const heading=make('button','library-heading',`Juz’ ${juz.number}`);heading.type='button';heading.setAttribute('aria-label',`Open Juz ${juz.number}`);heading.onclick=()=>openSurah(juz.start[0],{juz:juz.number,ayah:juz.start[1]}).catch(showLoadError);heading.append(make('span','',versePage(juz.start[0],juz.start[1])));panel.append(heading);
   for(const item of juz.items){const s=SURAH_BY_ID.get(item.surah);panel.append(librarySurahRow(s,{...item,juz:juz.number}));}
  }
  if(!found.length)panel.append(make('p','selector-empty','No matching surah.'));
  return;
 }
 panel.append(make('h2','library-heading','Recent pages'));
 if(!recent.length)panel.append(make('p','library-empty','Your last three pages will appear here.'));
 for(const entry of recent){
  const a=make('a','library-entry');a.href=entry.resumePath;
  bookmarkContent(a,{name:`Surah ${SURAH_BY_ID.get(entry.surah).name}`,page:entry.page,juz:verseJuz(entry.surah,entry.ayah),detail:`Ayah ${entry.ayah} · ${entry.mode} · ${entry.resumePath}`,recent:true});
  a.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();resumeEntry(entry).catch(showLoadError)});panel.append(a);
 }
 panel.append(make('h2','library-heading','Page bookmarks'));
 if(!bookmarks.length)panel.append(make('p','library-empty','Tap the bookmark icon in the mushaf to save a page.'));
 for(const page of bookmarks){
  const verses=MUSHAF_INDEX.verses.filter(v=>v[4]<=page&&v[5]>=page),v=verses[0];
  const names=[...new Set(verses.map(v=>SURAH_BY_ID.get(v[0]).name))].join(' / ');
  const row=make('div','bookmark-entry'),b=make('button','library-entry');
  bookmarkContent(b,{name:'Surah '+names,page,juz:verseJuz(v[0],v[1])});
  b.onclick=()=>{const entry=bookmarkSessions[page];if(entry)resumeEntry(entry).catch(showLoadError);else{state.display='mushaf';openSurah(v[0],{page}).catch(showLoadError)}};
  const remove=make('button','icon-btn','×');remove.setAttribute('aria-label',`Remove page ${page} bookmark`);
  remove.onclick=()=>{bookmarks=bookmarks.filter(p=>p!==page);delete bookmarkSessions[page];delete bookmarkAdded[page];saveLibrary();drawLibrary()};
  row.append(b,remove);panel.append(row);
 }
}
async function turnPage(delta){
 if(navigating||mushaf.busy)return;
 const page=mushaf.page+delta;if(page<1||page>604)return;
 const v=MUSHAF_INDEX.verses.find(v=>v[4]<=page&&v[5]>=page);if(!v)return;
 navigating=true;
 try{
  if(page>=mushaf.firstPage&&page<=mushaf.lastPage){mushaf.page=page;await mushaf.render();}
  else await openSurah(v[0],{page});
 }catch(e){showLoadError(e)}finally{navigating=false}
}
const library=make('section','library');library.id='library';
const tabs=make('div','library-tabs');
for(const [value,label] of [['surahs','Surahs'],['bookmarks','Bookmarks']]){
 const b=make('button','',label);b.dataset.libraryTab=value;b.onclick=()=>switchLibraryTab(value);tabs.append(b);
}
const search=make('input','surah-search');search.id='librarySearch';search.type='search';search.placeholder='Search the Quran';search.setAttribute('aria-label','Search surahs');search.oninput=()=>{drawLibrary();saveView()};
const results=make('div','');results.id='libraryResults';const libraryError=make('p','selector-error');libraryError.id='libraryError';libraryError.hidden=true;libraryError.setAttribute('role','alert');library.append(tabs,libraryError,results);document.querySelector('.top').after(library);
const searchToggle=make('button','icon-btn');searchToggle.id='librarySearchToggle';searchToggle.type='button';searchToggle.setAttribute('aria-label','Search the Quran');searchToggle.setAttribute('aria-expanded','false');
searchToggle.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>';
$('infoToggle').before(searchToggle);
const searchHeader=make('div','library-search-header');searchHeader.hidden=true;
const searchBack=make('button','icon-btn');searchBack.innerHTML=backArrow();searchBack.setAttribute('aria-label','Close search');searchBack.onclick=()=>{closeLibrarySearch();search.value='';drawLibrary();saveView();searchToggle.focus();};
searchHeader.append(searchBack,search);document.querySelector('.top').append(searchHeader);
searchToggle.onclick=()=>{searchHeader.hidden=false;document.body.classList.add('library-search-open');searchToggle.setAttribute('aria-expanded','true');animateView(searchHeader);search.focus();};
function closeLibrarySearch(){const h=document.querySelector('.library-search-header');if(h)h.hidden=true;document.body.classList.remove('library-search-open');$('librarySearchToggle')?.setAttribute('aria-expanded','false');}
search.addEventListener('keydown',e=>{if(e.key==='Escape'){closeLibrarySearch();searchToggle.focus();}});
function switchLibraryTab(value,animate=true){
 if(value===libraryTab)return;
 if(animate){startLibrarySlide(value);finishLibrarySlide(true);return;}
 saveView();libraryTab=value;drawLibrary();window.scrollTo({top:libraryScroll[value]||0,behavior:'instant'});saveView();
}
let libraryTouch=null,librarySlide=null,suppressLibraryClickUntil=0;
function startLibrarySlide(target){
 if(librarySlide||target===libraryTab)return;
 const width=library.clientWidth,direction=target==='bookmarks'?1:-1;
 const preview=make('div','library-preview');preview.inert=true;preview.setAttribute('aria-hidden','true');drawLibrary(target,preview);
 const top=results.offsetTop+(window.scrollY||0)-(libraryScroll[target]||0);
 preview.style.top=top+'px';preview.style.maxHeight=((libraryScroll[target]||0)+window.innerHeight)+'px';library.append(preview);
 librarySlide={target,width,direction,preview,offset:0};moveLibrarySlide(0);
}
function moveLibrarySlide(dx){
 if(!librarySlide)return;const s=librarySlide;
 s.offset=Math.max(-s.width,Math.min(s.width,dx));
 results.style.transform=`translateX(${s.offset}px)`;
 s.preview.style.transform=`translateX(${s.direction*s.width+s.offset}px)`;
 tabs.style.setProperty('--tab-position',String((libraryTab==='bookmarks'?1:0)-s.offset/s.width));
}
function finishLibrarySlide(commit){
 if(!librarySlide)return;const s=librarySlide;if(s.finishing)return;s.finishing=true;
 const end=commit?-s.direction*s.width:0;
 tabs.style.setProperty('--tab-position',(commit?s.target:libraryTab)==='bookmarks'?'1':'0');
 const done=()=>{s.preview.remove();results.style.transform='';tabs.style.setProperty('--tab-position',libraryTab==='bookmarks'?'1':'0');librarySlide=null;if(commit)switchLibraryTab(s.target,false);};
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||!results.animate){done();return;}
 const options={duration:240,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'};
 const outgoing=results.animate([{transform:`translateX(${s.offset}px)`},{transform:`translateX(${end}px)`}],options);
 const incoming=s.preview.animate([{transform:`translateX(${s.direction*s.width+s.offset}px)`},{transform:`translateX(${s.direction*s.width+end}px)`}],options);
 Promise.all([outgoing.finished,incoming.finished]).catch(()=>{}).then(()=>{outgoing.cancel();incoming.cancel();done();});
}
library.addEventListener('click',e=>{if(performance.now()<suppressLibraryClickUntil){e.preventDefault();e.stopPropagation();}},{capture:true});
library.addEventListener('touchstart',e=>{if(librarySlide)return;libraryTouch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY,axis:null}:null;},{passive:true});
library.addEventListener('touchmove',e=>{
 if(!libraryTouch||activeDialog)return;
 if(e.touches.length!==1){libraryTouch=null;finishLibrarySlide(false);return;}
 const dx=e.touches[0].clientX-libraryTouch.x,dy=e.touches[0].clientY-libraryTouch.y;
 if(!libraryTouch.axis&&Math.max(Math.abs(dx),Math.abs(dy))>10)libraryTouch.axis=Math.abs(dx)>Math.abs(dy)*1.3?'x':'y';
 if(libraryTouch.axis!=='x')return;
 const target=dx<0?'bookmarks':'surahs';if(!librarySlide&&target===libraryTab)return;
 e.preventDefault();startLibrarySlide(target);moveLibrarySlide(dx);
},{passive:false});
library.addEventListener('touchcancel',()=>{libraryTouch=null;finishLibrarySlide(false);},{passive:true});
library.addEventListener('touchend',e=>{
 const start=libraryTouch;libraryTouch=null;if(!start||!librarySlide)return;
 suppressLibraryClickUntil=performance.now()+400;
 const dx=e.changedTouches[0].clientX-start.x,dy=e.changedTouches[0].clientY-start.y;
 finishLibrarySlide(librarySwipe(dx,dy,libraryTab)!==libraryTab);
},{passive:true});
keepScreenAwake();
for(const event of ['contextmenu','selectstart','dragstart'])$('mushafViewport').addEventListener(event,e=>{if(isMobileView()&&!libraryOpen&&state.display==='mushaf')e.preventDefault();});
const bookmarkButton=make('button','nav-btn');bookmarkButton.id='bookmarkPage';bookmarkButton.type='button';
bookmarkButton.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4Z"/></svg>';
bookmarkButton.onclick=()=>{const entry=snapshot(),p=entry.page;if(bookmarks.includes(p)){bookmarks=bookmarks.filter(x=>x!==p);delete bookmarkSessions[p];delete bookmarkAdded[p];}else{bookmarks=[p,...bookmarks];bookmarkSessions[p]=entry;bookmarkAdded[p]=Date.now();}saveLibrary();syncBookmark()};
$('viewAll').before(bookmarkButton);
$('surahToggle').removeAttribute('aria-haspopup');$('surahToggle').removeAttribute('aria-controls');$('surahToggle').title='Back to library';
const arrow=make('span','library-back');arrow.innerHTML=backArrow();arrow.setAttribute('aria-hidden','true');$('surahToggle').prepend(arrow);
$('from').value=String(state.from);$('to').value=String(state.to);
const requestedSurah=Number(stored.surah)||68;
const requestedJuz=Number(stored.juz)||null;
const requestedFrom=Number(preferred.from);
const requestedTo=Number(preferred.to);
const route=parseRoute();
if(route)state.display=route.display;
const resume=route&&stored.resumePath===location.pathname;
if(route)openSurah(route.surah,resume?{juz:requestedJuz,from:requestedFrom,to:requestedTo,resume:true}:{ayah:route.ayah}).catch(showLoadError);
else if(lastView.library===false&&SURAH_BY_ID.has(stored.surah)){restoringView=true;pendingScroll=Number(lastView.scroll)||0;resumeEntry(stored).catch(e=>{restoringView=false;pendingScroll=null;showLibrary(false);showLoadError(e)})}
else {restoringView=true;libraryTab=lastView.tab==='bookmarks'?'bookmarks':'surahs';$('librarySearch').value=typeof lastView.query==='string'?lastView.query:'';showLibrary(false);restoringView=false;saveView();}
window.addEventListener('resize',()=>{if(!libraryOpen&&VERSES.length&&state.display==='ayah'&&state.mode!=='verse')render()},{passive:true});
if(document.fonts?.ready)document.fonts.ready.then(()=>{if(!libraryOpen&&VERSES.length&&state.display==='ayah')render()}).catch(()=>{});
// The worker activates only after its complete release has been cached.
// Check for updates on browser lifecycle events, never by polling.
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 window.addEventListener('load',async()=>{
  try{
   const registration=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
   // Activate only after complete verified install, including the default surah.
   registration.waiting?.postMessage({type:'ACTIVATE_UPDATE'});
   let lastCheck=Date.now();
   document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastCheck>300000){lastCheck=Date.now();registration.update().catch(()=>{})}});
  }catch{/* Online use remains available without offline storage. */}
 },{once:true});
}

function backArrow(){return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>';}
