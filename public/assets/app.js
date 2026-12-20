import {pageHizbLabels,keepScreenAwake,librarySwipe,animateView} from './mobile.js';
import {QURAN_INDEX} from './quran-index.js';
import {MUSHAF_INDEX} from './mushaf-index.js';
import {OfflineDownload} from './offline.js';
import {MushafReader,eyeIcon} from './mushaf.js';
import {normalizeMode,languageFor,validEntry,buildLookup,restoredPosition,normalizeBookmarks,readerHistory,readerGestures} from './reading.js';

const $=id=>document.getElementById(id), $$=s=>[...document.querySelectorAll(s)];
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const fold=s=>String(s).replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).normalize('NFKD').replace(/[\p{M}\p{P}\p{Z}\p{S}_ـ]+/gu,'').toLowerCase();
const storeKey='muradzha-practice-v2',viewKey='muradzha-view-v1',configKey='muradzha-config-v1';
const libraryKey='muradzha-library-v1',ayahKey='muradzha-ayah-bookmarks-v1',themeKey='al-qalam-theme';
const edition={path:'__INDONESIAN_PATH__',version:'__INDONESIAN_VERSION__'};
const SURAH_BY_ID=new Map(QURAN_INDEX.surahs.map(s=>[s.number,s]));
const lookup=buildLookup(MUSHAF_INDEX);
const pageHizbs=pageHizbLabels(MUSHAF_INDEX.verses);
const versePage=(s,a=1)=>lookup.verses.get(s+':'+a)?.[4]||1;
const verseJuz=(s,a=1)=>SURAH_BY_ID.get(s)?.juz.find(j=>a>=j.from&&a<=j.to)?.juz||1;
if(SURAH_BY_ID.size!==114||lookup.verses.size!==6236||lookup.pages.length!==604)throw Error('Incomplete Qur’an index');
function readStored(key){
 try{const value=JSON.parse(localStorage.getItem(key)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return {}}
}
function writeStored(key,value){
 try{const text=JSON.stringify(value);if(localStorage.getItem(key)!==text)localStorage.setItem(key,text);return true;}catch{return false;}
}
const stored=readStored(storeKey),legacy=readStored('al-qalam-murojaah-v1');
const config=readStored(configKey),lastView=readStored(viewKey),libraryData=readStored(libraryKey);
const preferred={...(Object.keys(stored).length?stored:legacy),...config};
const libraryScroll={surahs:0,bookmarks:0,...lastView.libraryScroll};
let libraryOpen=true,libraryTab=history.state?.libraryTab||lastView.tab;
if(libraryTab!=='bookmarks')libraryTab='surahs';
let recent=(Array.isArray(libraryData.recent)?libraryData.recent:[]).filter(e=>validEntry(e,lookup)).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).slice(0,3);
const bookmarkSessions={...libraryData.bookmarkSessions},bookmarkAdded={...libraryData.bookmarkAdded};
let bookmarks=[...new Set(Array.isArray(libraryData.bookmarks)?libraryData.bookmarks:[])].filter(p=>Number.isInteger(p)&&p>=1&&p<=604).sort((a,b)=>(bookmarkAdded[b]||0)-(bookmarkAdded[a]||0));
let ayahBookmarks=normalizeBookmarks(readStored(ayahKey).items,lookup);
const state={surah:68,mode:normalizeMode(preferred.mode),language:languageFor(preferred.language),focus:preferred.focus===true};
let VERSES=[],practiceAnchor=null,activeDialog=null,selection=null,navigating=false,selectionGeneration=0;
let lastCommitted=null,loadingController=null,downloadRunning=false,libraryReady=false;
const session=document.querySelector('.session'),chromeBar=$('chrome');
const currentTheme=()=>document.documentElement.dataset.theme;
const preferredLight=()=>config.lightTheme==='paper'?'paper':'light';
const isBookmarked=(s,a)=>ayahBookmarks.some(e=>e.surah===s&&e.ayah===a);
function saveView(){
 if(!libraryReady||(!libraryOpen&&!lastCommitted))return;
 if(libraryOpen)libraryScroll[libraryTab]=Math.max(0,window.scrollY||0);
 writeStored(viewKey,{...lastView,library:libraryOpen,tab:libraryTab,query:$('librarySearch')?.value||'',libraryScroll,scroll:libraryOpen?libraryScroll[libraryTab]:0});
}
function save(){
 saveView();
 Object.assign(config,{display:'mushaf',mode:state.mode,language:state.language,focus:state.focus,dir:1,showAll:VERSES.length?mushaf.all:preferred.showAll===true,practiceAnchor});
 writeStored(configKey,config);
 if(libraryOpen||!VERSES.length||!lastCommitted)return;
 Object.assign(stored,lastCommitted);writeStored(storeKey,stored);
}
function pressGroup(attr,value){
 for(const b of $$('[data-'+attr+']'))b.setAttribute('aria-pressed',String(b.getAttribute('data-'+attr)===value));
}
function syncColors(){
 const t=currentTheme();
 document.querySelector('meta[name="theme-color"]').content=!libraryOpen&&!document.body.classList.contains('reading-focus')?'#212121':t==='dark'?'#10151b':t==='paper'?'#fff4cd':'#f7f6f3';
}
function setTheme(theme){
 document.documentElement.dataset.theme=theme;
 if(theme!=='dark')config.lightTheme=theme;
 const icon=$('themeIconImg');
 icon.src=theme==='dark'?icon.dataset.darkIcon:icon.dataset.lightIcon;
 $('theme').setAttribute('aria-label',theme==='dark'?'Switch to light theme':'Switch to dark theme');
 try{localStorage.setItem(themeKey,theme)}catch{}
 pressGroup('appearance',theme);syncColors();
}
function applyFocus(){
 const hidden=!libraryOpen&&state.focus&&!mushaf.failed;
 document.body.classList.toggle('reading-focus',hidden);
 chromeBar.inert=hidden;
 chromeBar.setAttribute('aria-hidden',String(hidden));
 syncColors();
}
function syncSettings(){
 pressGroup('mode',state.mode);pressGroup('language',state.language);
 $('modeHelp').textContent=({letter:'Reveal one Arabic letter with its marks at a time.',phrase:'Reveal up to five words within the ayah.',verse:'Reveal one ayah at a time.'})[state.mode];
}
setTheme(currentTheme()||'light');
$('theme').onclick=()=>{setTheme(currentTheme()==='dark'?preferredLight():'dark');save();};
for(const b of $$('[data-appearance]'))b.onclick=()=>{setTheme(b.dataset.appearance);save();};
for(const b of $$('[data-language]'))b.onclick=()=>{state.language=languageFor(b.dataset.language);syncSettings();save();};
$('editionInfo').textContent='Indonesian translation and notes · QuranEnc.com · indonesian_affairs v'+edition.version;
const triggers={settings:'settingsToggle',sources:'infoToggle',ayahSheet:'mushafViewport'};
let focusReturn=null,translationTicket=0;
function toggleDialog(kind,open){
 const panel=$(kind),backdrop=$(kind+'Backdrop'),trigger=$(triggers[kind]);
 if(open&&activeDialog&&activeDialog!==kind)toggleDialog(activeDialog,false);
 if(open===!panel.hidden)return;
 panel.hidden=!open;backdrop.hidden=!open;
 activeDialog=open?kind:null;
 if(kind!=='ayahSheet')trigger.setAttribute('aria-expanded',String(open));
 document.body.classList.toggle('sheet-open',open);
 for(const node of [chromeBar,session,$('library'),document.querySelector('.actions')])
  if(node)node.inert=open||(node===chromeBar&&!libraryOpen&&state.focus);
 if(open){
  focusReturn=kind==='ayahSheet'?document.activeElement:trigger;
  if(kind==='sources')updateCacheStatus();
  if(kind==='settings')syncSettings();
  panel.scrollTop=0;$(kind+'Close').focus({preventScroll:true});
 }else{
  if(kind==='ayahSheet'){
   ++translationTicket;selection=null;$('ayahMeaning').replaceChildren();
   for(const n of $$('.qpc-word.selected'))n.classList.remove('selected');
  }
  if(focusReturn?.isConnected)focusReturn.focus({preventScroll:true});
  focusReturn=null;
 }
}
for(const kind of Object.keys(triggers)){
 for(const suffix of ['Backdrop','Close'])$(kind+suffix).onclick=()=>toggleDialog(kind,false);
 if(kind!=='ayahSheet')$(triggers[kind]).onclick=()=>toggleDialog(kind,true);
}
document.addEventListener('keydown',e=>{
 if(!activeDialog)return;
 if(e.key==='Escape'){e.preventDefault();toggleDialog(activeDialog,false);return;}
 if(e.key!=='Tab')return;
 const buttons=[...$(activeDialog).querySelectorAll('a[href],button:not(:disabled),summary')].filter(b=>b.getClientRects().length);
 const first=buttons[0],last=buttons.at(-1);
 if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
 else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
});

const books=new Map();
async function loadSurah(n,signal){
 const s=SURAH_BY_ID.get(n);
 if(!s)throw Error('Unknown surah');
 if(books.has(n))return books.get(n);
 const timeout=AbortSignal.timeout(15000);
 const response=await fetch(s.path,{signal:signal&&AbortSignal.any?AbortSignal.any([signal,timeout]):timeout});
 if(!response.ok)throw Error('Surah unavailable. Connect to the internet and try again.');
 const data=await response.json();
 if(data.surah!==n||!Array.isArray(data.verses)||data.verses.length!==s.ayahs||
  data.verses.some(r=>!Array.isArray(r)||r.length!==3||r.some(x=>typeof x!=='string')||!r[0].trim()||!r[1].trim()))
  throw Error('Surah data could not be verified.');
 books.set(n,data.verses);if(books.size>5)books.delete(books.keys().next().value);
 return data.verses;
}
let idText;
async function indonesian(){
 if(!idText)idText=fetch(edition.path,{signal:AbortSignal.timeout(18000)}).then(async r=>{
  if(!r.ok)throw Error('Translation unavailable');
  const body=await r.json();
  if(body.version!==edition.version||body.key!=='indonesian_affairs'||body.surahs?.length!==114)throw Error('Edition mismatch');
  return body.surahs;
 }).catch(error=>{idText=null;throw error;});
 return idText;
}
function selectAyah(word){
 const surah=Number(word.dataset.surah),ayah=Number(word.dataset.ayah),page=Number(word.closest('.qpc-page')?.dataset.page);
 if(!validEntry({surah,ayah,page},lookup))return;
 selection={surah,ayah,page};
 for(const el of $$('.qpc-word.revealed[data-surah="'+surah+'"][data-ayah="'+ayah+'"]'))el.classList.add('selected');
 $('ayahHeading').textContent='Surah '+SURAH_BY_ID.get(surah).name;
 $('ayahDetail').textContent=`Ayah ${ayah} · Page ${page} · Juz’ ${verseJuz(surah,ayah)}`;
 $('translateAyah').setAttribute('aria-expanded','false');$('ayahMeaning').hidden=true;
 syncAyahButton();toggleDialog('ayahSheet',true);
}
function syncAyahButton(){
 const saved=isBookmarked(selection.surah,selection.ayah);
 $('saveAyah').setAttribute('aria-pressed',String(saved));
 $('saveAyah').querySelector('span').textContent=saved?'Remove bookmark':'Bookmark ayah';
}
function updateAyahMarks(items){
 if(!writeStored(ayahKey,{items})){
  const n=activeDialog==='ayahSheet'?$('ayahMeaning'):$('libraryError');
  n.hidden=false;n.textContent='Could not save changes. Check available browser storage.';return false;
 }
 ayahBookmarks=items;mushaf.markBookmarks();return true;
}
$('saveAyah').onclick=()=>{
 if(!selection)return;
 const {surah,ayah}=selection;
 const remaining=ayahBookmarks.filter(b=>b.surah!==surah||b.ayah!==ayah);
 if(remaining.length===ayahBookmarks.length)remaining.unshift({...selection,addedAt:Date.now()});
 if(updateAyahMarks(remaining))syncAyahButton();
};
function meaningBlock(lang,text,notes){
 const section=make('section','translation-group');section.lang=lang;
 section.append(make('h3','translation-source',lang==='id'?'Indonesia · Kemenag':'English · Saheeh International'),make('p','',text));
 if(notes?.trim()){
  const details=make('details','footnote');
  details.append(make('summary','',lang==='id'?'Catatan kaki':'Explanatory footnotes'),make('p','',notes));section.append(details);
 }
 return section;
}
async function showTranslation(){
 if(!selection)return;
 const {surah,ayah}=selection,ticket=++translationTicket,holder=$('ayahMeaning');
 const langs=state.language==='both'?['en','id']:[state.language];
 holder.hidden=false;$('translateAyah').setAttribute('aria-expanded','true');
 const slots=langs.map(()=>make('div','translation-slot','Loading…'));holder.replaceChildren(...slots);
 await Promise.all(langs.map(async(lang,i)=>{
  try{
   const [text,notes]=lang==='en'?(await loadSurah(surah))[ayah-1].slice(1):(await indonesian())[surah-1][ayah-1];
   if(ticket!==translationTicket)return;
   if(!text?.trim())throw Error('Missing translation');
   slots[i].replaceChildren(meaningBlock(lang,text,notes));
  }catch{
   if(ticket!==translationTicket)return;
   const retry=make('button','retry','Retry');retry.onclick=showTranslation;
   slots[i].replaceChildren(make('p','',lang==='en'?'English translation unavailable.':'Terjemahan Indonesia belum tersedia.'),retry);
  }
 }));
}
$('translateAyah').onclick=showTranslation;


function snapshot(){
 const page=mushaf.page,surah=state.surah;
 const pageVerses=lookup.pages[page-1],step=mushaf.steps[mushaf.position-1];
 const ayah=step?.page===page?step.verse:pageVerses.find(v=>v[0]===surah)?.[1]||1;
 return {display:'mushaf',mode:state.mode,dir:1,from:1,to:VERSES.length,showAll:mushaf.all,
  surah,ayah,page,juz:verseJuz(surah,ayah),mushafPage:page,mushafPosition:mushaf.position,
  lastWord:step?.hi??null,resumePath:`/mushaf/${surah}/${ayah}`,
  practiceAnchor:practiceAnchor?{...practiceAnchor,practiceAnchor:null}:null};
}
function saveLibrary(){writeStored(libraryKey,{...libraryData,recent,bookmarks,bookmarkSessions,bookmarkAdded});}
function recordRecent(){
 if(libraryOpen||!VERSES.length)return;
 const entry={...snapshot(),updatedAt:Date.now()};
 if(bookmarks.includes(entry.page))bookmarkSessions[entry.page]=entry;
 recent=[entry,...recent.filter(e=>e.page!==entry.page)].slice(0,3);saveLibrary();
}
function syncBookmark(){
 const active=bookmarks.includes(mushaf.page),b=$('bookmarkPage');
 b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',active?'Remove page bookmark':'Bookmark page');
}
const mushaf=new MushafReader({index:MUSHAF_INDEX,viewport:$('mushafViewport'),page:$('mushafText'),
 footer:$('mushafPage'),status:$('mushafStatus'),names:n=>SURAH_BY_ID.get(n)?.arabic||'',isBookmarked,
 onChange:reader=>{
  if(libraryOpen)return;
  const blocked=reader.busy||reader.failed;
  $('back').disabled=blocked||(!reader.canBack&&state.surah===1);
  $('primary').disabled=blocked||(!reader.canNext&&state.surah===114);
  for(const id of ['clearAll','viewAll','bookmarkPage'])$(id).disabled=blocked;
  if(blocked){if(reader.failed){applyFocus();window.finishMuradzhaBoot?.();}return;}
  if(reader.node.dataset.page!==String(reader.page))return;
  if(state.focus!==chromeBar.inert&&!activeDialog)applyFocus();
  const entry=snapshot(),name=SURAH_BY_ID.get(state.surah).name;
  const detail=`Juz’ ${entry.juz} · ${pageHizbs[entry.page-1]}`;
  $('contextRef').textContent=$('surahLabel').textContent='Surah '+name;
  $('readerDetail').textContent=`Page ${entry.page} · ${detail}`;
  $('surahSubline').textContent=detail;
  $('viewAll').innerHTML=eyeIcon(reader.all);$('viewAll').setAttribute('aria-pressed',String(reader.all));
  $('viewAll').setAttribute('aria-label',reader.all?'Hide all and resume practice':'View all');
  if(location.pathname!==entry.resumePath)history.replaceState({reader:true,libraryTab},'',entry.resumePath);
  lastCommitted=entry;recordRecent();syncBookmark();save();prefetchNext();
  window.finishMuradzhaBoot?.();
 }
});
function showLoadError(error){
 if(!libraryReady)showLibrary();
 const notice=$(libraryOpen?'libraryError':'mushafStatus');
 notice.hidden=false;notice.textContent=error?.message||'Unable to open this surah. Please retry online.';
}
async function resumeEntry(entry){
 if(!validEntry(entry,lookup))throw Error('Invalid saved page.');
 await openSurah(entry.surah,{restore:entry});
}
async function openSurah(number,opts={}){
 const s=SURAH_BY_ID.get(number);
 if(!s)throw Error('Unknown surah');
 const ticket=++selectionGeneration,entry=opts.restore;
 loadingController?.abort();
 const controller=loadingController=new AbortController();
 $('libraryError').hidden=true;
 const entering=libraryOpen,keepAll=entry?entry.showAll===true:VERSES.length?mushaf.all:preferred.showAll===true;
 // The current page stays mounted while the next chapter, page and font load together.
 const ayah=entry?.ayah||opts.ayah||(opts.end?s.ayahs:1);
 const page=entry?.page||opts.page||versePage(number,ayah);
 mushaf.warm(page);
 let verses;
 try{verses=await loadSurah(number,controller.signal);}
 catch(e){if(ticket!==selectionGeneration)return;throw e;}
 finally{if(ticket===selectionGeneration)loadingController=null;}
 if(ticket!==selectionGeneration)return;
 if(entering)saveView();
 VERSES=verses;state.surah=number;
 state.mode=normalizeMode(entry?.mode??state.mode);
 mushaf.configure({surah:number,from:1,to:s.ayahs,mode:state.mode,dir:1},verses);
 let position=0;
 if(entry)position=restoredPosition(mushaf.steps,{...entry,mushafPage:page});
 else if(opts.end)position=mushaf.steps.length;
 else if(opts.wholeAyah)position=restoredPosition(mushaf.steps,{ayah,page,remapAyah:true});
 else if(opts.ayah)position=mushaf.steps.findIndex(t=>t.verse===ayah&&t.page===page)+1;
 else if(opts.page)position=Math.max(0,mushaf.steps.findIndex(t=>t.page===page));
 mushaf.restore(position,page);
 practiceAnchor=null;
 if(keepAll){
  practiceAnchor=localPracticeAnchor(entry?.practiceAnchor,snapshot());
  mushaf.all=true;
 }
 if(entering){
  lastCommitted=null;
  readerHistory(history,libraryTab,snapshot().resumePath);
  closeLibrarySearch();
  libraryOpen=false;library.hidden=true;session.hidden=false;
  document.body.classList.remove('library-open');window.scrollTo(0,0);
  mushaf.setActive(true);applyFocus();
 }
 libraryReady=true;document.title=s.name;syncSettings();
 $('surahLabel').textContent='Surah '+s.name;
 await mushaf.render();
}
function showLibrary(){
 ++selectionGeneration;loadingController?.abort();loadingController=null;
 if(activeDialog)toggleDialog(activeDialog,false);
 mushaf.setActive(false);session.hidden=true;libraryOpen=true;library.hidden=false;
 document.body.classList.add('library-open');applyFocus();document.title='Quran Мураджа';
 history.replaceState({libraryTab},'','/');
 drawLibrary();animateView(results);
 if(libraryTab==='surahs'&&search.value)openSearch(false);
 libraryReady=true;
 window.scrollTo({top:Number(libraryScroll[libraryTab])||0,behavior:'instant'});
 saveView();window.finishMuradzhaBoot?.();
}
$('surahToggle').onclick=()=>{if(history.state?.reader)history.back();else showLibrary();};
document.querySelector('.library-back').innerHTML=backArrow();
$('clearAll').addEventListener('click',()=>{practiceAnchor=null;mushaf.reset()});
function localPracticeAnchor(anchor,current){
 return anchor&&anchor.surah===current.surah&&anchor.display===current.display&&anchor.from===current.from&&anchor.to===current.to?{...anchor,showAll:false,practiceAnchor:null}:{...current,showAll:false,practiceAnchor:null};
}
$('viewAll').addEventListener('click',async()=>{
 if(mushaf.busy)return;
 if(!mushaf.all){practiceAnchor=snapshot();mushaf.toggleAll();}
 else {const anchor=localPracticeAnchor(practiceAnchor,snapshot());practiceAnchor=null;try{await resumeEntry(anchor)}catch(e){practiceAnchor=anchor;showLoadError(e)}}
});
function changeMode(mode){
 if(mode===state.mode)return;
 const entry=snapshot();
 if(entry.practiceAnchor)entry.practiceAnchor={...entry.practiceAnchor,mode,remapAyah:true};
 resumeEntry({...entry,mode,remapAyah:true}).catch(showLoadError);
}
for(const b of $$('[data-mode]'))b.onclick=()=>changeMode(b.dataset.mode);
const blocked=()=>libraryOpen||!!activeDialog||mushaf.busy||mushaf.failed||navigating||!!loadingController;
async function step(delta){
 if(blocked())return;
 if(delta>0?mushaf.canNext:mushaf.canBack){
  if(delta>0)mushaf.next();else mushaf.back();
 }else if(SURAH_BY_ID.has(state.surah+delta)){
  try{await openSurah(state.surah+delta,{end:delta<0});}catch(e){showLoadError(e);}
 }
}
$('back').onclick=()=>step(-1);$('primary').onclick=()=>step(1);
document.addEventListener('keydown',e=>{
 if(blocked()||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowRight'?1:-1);}
 if(e.key===' '&&e.target===document.body){e.preventDefault();step(1);}
});
async function turnPage(delta){
 if(blocked()||!delta)return;
 const page=mushaf.page+delta,v=lookup.pages[page-1]?.[0];if(!v)return;
 navigating=true;
 try{
  if(page>=mushaf.firstPage&&page<=mushaf.lastPage){
   if(!mushaf.all){
    const first=mushaf.steps.findIndex(t=>t.page===page);
    if(first>=0)mushaf.restore(first,page);
   }
   mushaf.page=page;await mushaf.render();
  }else await openSurah(v[0],{page});
 }catch(e){showLoadError(e);}finally{navigating=false;}
}
$('mushafViewport').addEventListener('mushafselect',e=>{if(Number.isInteger(e.detail))turnPage(e.detail-mushaf.page)});
readerGestures(session,{blocked,select:selectAyah,turn:turnPage,toggle(){
 state.focus=!state.focus;applyFocus();save();
}});

// Explicit opt-in is durable; reopening resumes only unfinished downloads.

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
 if(!running&&done===total&&!failed&&!error){writeStored(downloadKey,{pending:false});updateCacheStatus();}
}});
async function startDownload(){
 if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
 writeStored(downloadKey,{pending:true});
 await downloader.start();
}
$('downloadAll').addEventListener('click',()=>{if(downloadRunning){writeStored(downloadKey,{pending:false});downloader.pause();$('downloadAll').textContent='Pausing…';}else startDownload()});
window.addEventListener('online',()=>{if(readStored(downloadKey).pending)startDownload()});
window.addEventListener('load',()=>{if(readStored(downloadKey).pending)startDownload()},{once:true});

const prefetched=new Set();
function parseRoute(){
 const m=location.pathname.match(/^\/(mushaf|ayat)\/(\d+)\/(\d+)\/?$/);
 if(!m)return null;
 const surah=Number(m[2]),ayah=Number(m[3]);
 if(!SURAH_BY_ID.has(surah)||ayah<1||ayah>SURAH_BY_ID.get(surah).ayahs)return null;
 return {surah,ayah};
}
function prefetchNext(){
 if(downloadRunning||!navigator.onLine||navigator.connection?.saveData||!navigator.serviceWorker?.controller)return;
 const p=mushaf.page+(mushaf.landscape.matches&&mushaf.page%2===1?2:1);
 if(p>604||prefetched.has(p)||mushaf.pending.has(p)||mushaf.pages.has(p))return;
 prefetched.add(p);
 const run=()=>{
  if(downloadRunning||libraryOpen||document.hidden||Math.abs(p-mushaf.page)>2){prefetched.delete(p);return;}
  mushaf.loadPage(p).catch(()=>prefetched.delete(p));
 };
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
  const allPages=downloader.assets.every(([path])=>paths.has(path));
  const complete=paths.has('/')&&paths.has(edition.path)&&allPages;
  if(complete){showOfflineAvailability();return;}
  if(allPages){
   $('downloadAll').hidden=true;$('cacheStatus').hidden=true;$('downloadProgress').hidden=true;
   $('downloadStatus').textContent='604/604 pages saved · Waiting for the current offline app and translations.';
   return;
  }
  $('downloadAll').hidden=false;
  $('cacheStatus').hidden=false;
  const count=offlineGroups.filter(group=>group.every(path=>paths.has(path))).length;
  $('downloadStatus').textContent=count?'Offline download incomplete. Resume to save missing pages.':'Surahs and pages you open are cached automatically.';
  $('downloadAll').textContent=count?'Resume download':'Save full Qur’an for offline use';
  if(libraryOpen){$('cacheStatus').textContent=`${count}/604 mushaf pages saved on this device`;return;}
  const ready=paths.has('/')&&paths.has(edition.path)&&offlineGroups[mushaf.page-1].every(path=>paths.has(path));
  $('cacheStatus').textContent=`${ready?'Current view ready offline':'Current view not fully saved'} · ${count}/604 pages saved`;
 }catch{$('cacheStatus').textContent='Offline storage unavailable'}
}
let scrollTimer;window.addEventListener('scroll',()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(saveView,150)},{passive:true});
window.addEventListener('pagehide',save);
document.addEventListener('visibilitychange',()=>{if(document.hidden)save()});
// Revelation classification: Tanzil, https://tanzil.net/docs/revelation_order.
const medinanSurahs=new Set([2,3,4,5,8,9,13,22,24,33,47,48,49,55,57,58,59,60,61,62,63,64,65,66,76,98,99,110]);
function librarySurahRow(s,section){
 const b=make('button','library-surah-row');b.type='button';
 b.onclick=()=>openSurah(s.number,section&&section.from>1?{ayah:section.from}:{}).catch(showLoadError);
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
  const found=QURAN_INDEX.surahs.filter(s=>fold(`${s.number} ${String(s.number).padStart(3,'0')} ${s.name} ${s.arabic}`).includes(query));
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
  const a=make('a','library-entry');a.href='/mushaf/'+entry.surah+'/'+entry.ayah;
  bookmarkContent(a,{name:`Surah ${SURAH_BY_ID.get(entry.surah).name}`,page:entry.page,juz:verseJuz(entry.surah,entry.ayah),detail:`Ayah ${entry.ayah} · ${entry.mode} · ${a.pathname}`,recent:true});
  a.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();resumeEntry(entry).catch(showLoadError)});panel.append(a);
 }
 panel.append(make('h2','library-heading','Page bookmarks'));
 if(!bookmarks.length)panel.append(make('p','library-empty','Tap the bookmark icon in the mushaf to save a page.'));
 for(const page of bookmarks){
  const verses=lookup.pages[page-1],v=verses[0];
  const names=[...new Set(verses.map(v=>SURAH_BY_ID.get(v[0]).name))].join(' / ');
  const row=make('div','bookmark-entry'),b=make('button','library-entry');
  bookmarkContent(b,{name:'Surah '+names,page,juz:verseJuz(v[0],v[1])});
  b.onclick=()=>{const entry=bookmarkSessions[page];if(validEntry(entry,lookup))resumeEntry(entry).catch(showLoadError);else{openSurah(v[0],{page}).catch(showLoadError)}};
  const remove=make('button','icon-btn','×');remove.setAttribute('aria-label',`Remove page ${page} bookmark`);
  remove.onclick=()=>{bookmarks=bookmarks.filter(p=>p!==page);delete bookmarkSessions[page];delete bookmarkAdded[page];saveLibrary();drawLibrary()};
  row.append(b,remove);panel.append(row);
 }
 panel.append(make('h2','library-heading','Ayah bookmarks'));
 if(!ayahBookmarks.length)panel.append(make('p','library-empty','Press and hold a revealed ayah to bookmark it.'));
 for(const mark of ayahBookmarks){
  const {surah,ayah,page}=mark;
  const row=make('div','bookmark-entry ayah-entry'),b=make('button','library-entry');
  bookmarkContent(b,{name:'Surah '+SURAH_BY_ID.get(surah).name+' · Ayah '+ayah,page,juz:verseJuz(surah,ayah)});
  b.onclick=()=>openSurah(surah,{ayah,page,wholeAyah:true}).catch(showLoadError);
  const remove=make('button','icon-btn','×');remove.setAttribute('aria-label','Remove bookmark for ayah '+surah+':'+ayah);
  remove.onclick=()=>{if(updateAyahMarks(ayahBookmarks.filter(item=>item!==mark)))drawLibrary();};
  row.append(b,remove);panel.append(row);
 }
}
const library=make('section','library');library.id='library';
const tabs=make('div','library-tabs');
for(const [value,label] of [['surahs','Surahs'],['bookmarks','Bookmarks']]){
 const b=make('button','',label);b.dataset.libraryTab=value;b.onclick=()=>switchLibraryTab(value);tabs.append(b);
}
const search=make('input','surah-search');search.id='librarySearch';search.type='search';search.placeholder='Search the Quran';search.setAttribute('aria-label','Search surahs');search.oninput=()=>{drawLibrary();saveView()};
const results=make('div','');results.id='libraryResults';const libraryError=make('p','selector-error');libraryError.id='libraryError';libraryError.hidden=true;libraryError.setAttribute('role','alert');chromeBar.append(tabs);library.append(libraryError,results);chromeBar.after(library);
const searchToggle=make('button','icon-btn');searchToggle.id='librarySearchToggle';searchToggle.type='button';searchToggle.setAttribute('aria-label','Search the Quran');searchToggle.setAttribute('aria-expanded','false');
searchToggle.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>';
$('infoToggle').before(searchToggle);
const searchHeader=make('div','library-search-header');searchHeader.hidden=true;
const searchBack=make('button','icon-btn');searchBack.innerHTML=backArrow();searchBack.setAttribute('aria-label','Close search');searchBack.onclick=()=>{closeLibrarySearch();search.value='';drawLibrary();saveView();searchToggle.focus();};
searchHeader.append(searchBack,search);document.querySelector('.top').append(searchHeader);
searchToggle.onclick=()=>openSearch(true);
function openSearch(focus){searchHeader.hidden=false;document.body.classList.add('library-search-open');searchToggle.setAttribute('aria-expanded','true');if(focus){animateView(searchHeader);search.focus();}}
function closeLibrarySearch(){const h=document.querySelector('.library-search-header');if(h)h.hidden=true;document.body.classList.remove('library-search-open');$('librarySearchToggle')?.setAttribute('aria-expanded','false');}
search.addEventListener('keydown',e=>{if(e.key==='Escape'){searchBack.click();}});
function switchLibraryTab(value,animate=true){
 if(value===libraryTab)return;
 if(animate){startLibrarySlide(value);finishLibrarySlide(true);return;}
 saveView();libraryTab=value;history.replaceState({libraryTab},'','/');drawLibrary();if(libraryTab==='surahs'&&search.value)openSearch(false);window.scrollTo({top:libraryScroll[value]||0,behavior:'instant'});saveView();
}
let libraryTouch=null,librarySlide=null,suppressLibraryClickUntil=0;
function startLibrarySlide(target){
 if(librarySlide||target===libraryTab||!libraryOpen)return;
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
 const done=()=>{s.preview.remove();results.style.transform='';tabs.style.setProperty('--tab-position',libraryTab==='bookmarks'?'1':'0');librarySlide=null;if(commit&&libraryOpen)switchLibraryTab(s.target,false);};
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
const bookmarkButton=make('button','nav-btn');bookmarkButton.id='bookmarkPage';bookmarkButton.type='button';
bookmarkButton.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4Z"/></svg>';
bookmarkButton.onclick=()=>{const entry=snapshot(),p=entry.page;if(bookmarks.includes(p)){bookmarks=bookmarks.filter(x=>x!==p);delete bookmarkSessions[p];delete bookmarkAdded[p];}else{bookmarks=[p,...bookmarks];bookmarkSessions[p]=entry;bookmarkAdded[p]=Date.now();}saveLibrary();syncBookmark()};
$('viewAll').before(bookmarkButton);
function backArrow(){return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>';}

if('scrollRestoration' in history)history.scrollRestoration='manual';
search.value=typeof lastView.query==='string'?lastView.query.slice(0,240):'';
function openRoute(r){
 const resume=stored.surah===r.surah&&stored.ayah===r.ayah;
 const page=stored.page||stored.mushafPage||versePage(r.surah,r.ayah);
 return resume&&validEntry({...stored,page},lookup)?resumeEntry({...stored,page}):openSurah(r.surah,{ayah:r.ayah});
}
window.addEventListener('popstate',e=>{
 if(activeDialog)toggleDialog(activeDialog,false);
 if(e.state?.libraryTab)libraryTab=e.state.libraryTab==='bookmarks'?'bookmarks':'surahs';
 const route=parseRoute();
 if(route)openRoute(route).catch(showLoadError);
 else showLibrary();
});
const route=parseRoute();
if(route)openRoute(route).catch(showLoadError);
else if(lastView.library===false&&lookup.verses.has(stored.surah+':'+stored.ayah)&&!history.state?.libraryTab)
 openRoute(stored).catch(showLoadError);
else showLibrary();

// A verified new worker claims the client. Never invalidate stored sessions or downloaded pages.
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 const sw=navigator.serviceWorker;
 let controlled=!!sw.controller,pending=false,lastInput=0;
 for(const event of ['pointerdown','input','keydown'])
  document.addEventListener(event,()=>{lastInput=Date.now();},{passive:true});
 function reloadUpdated(){
  if(!pending)return;
  if(document.hidden)return;
  if(!libraryReady||downloadRunning||activeDialog||loadingController||navigating||mushaf.busy||Date.now()-lastInput<1500){
   setTimeout(reloadUpdated,1000);return;
  }
  pending=false;save();location.reload();
 }
 sw.addEventListener('controllerchange',()=>{
  if(activeDialog==='sources')updateCacheStatus();
  if(!controlled){controlled=true;return;}
  if(pending)return;
  pending=true;reloadUpdated();
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&pending)reloadUpdated();});
 async function register(){
  try{
   const registration=await sw.register('/sw.js',{updateViaCache:'none'});
   registration.waiting?.postMessage({type:'ACTIVATE_UPDATE'});
   let checked=0;
   const check=()=>{
    if(!navigator.onLine||document.hidden||Date.now()-checked<30000)return;
    checked=Date.now();registration.update().catch(()=>{checked=0;});
   };
   window.addEventListener('online',check);
   document.addEventListener('visibilitychange',check);
   window.addEventListener('pageshow',e=>{if(e.persisted)check()});
  }catch{
   window.addEventListener('online',register,{once:true});
  }
 }
 if(document.readyState==='complete')register();else window.addEventListener('load',register,{once:true});
}

