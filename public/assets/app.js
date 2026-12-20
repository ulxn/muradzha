import {pageHizbLabels,keepScreenAwake,librarySwipe,animateView} from './mobile.js';
import {QURAN_INDEX} from './quran-index.js';
import {MUSHAF_INDEX} from './mushaf-index.js';
import {OfflineDownload} from './offline.js';
import {MushafReader,paintBands} from './mushaf.js';
import {normalizeMode,languageFor,validEntry,buildLookup,restoredPosition,normalizeBookmarks,readerHistory,readerGestures,ayahPreview,bookmarkGestures,withoutPicked} from './reading.js';

const $=id=>document.getElementById(id), $$=s=>[...document.querySelectorAll(s)];
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
function glyph(name){const node=make('span','glyph i-'+name);node.setAttribute('aria-hidden','true');return node;}
const fold=s=>String(s).replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).normalize('NFKD').replace(/[\p{M}\p{P}\p{Z}\p{S}_ـ]+/gu,'').toLowerCase();
const storeKey='muradzha-practice-v2',viewKey='muradzha-view-v1',configKey='muradzha-config-v1';
const libraryKey='muradzha-library-v1',ayahKey='muradzha-ayah-bookmarks-v1';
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
let bookmarkSessions={...libraryData.bookmarkSessions},bookmarkAdded={...libraryData.bookmarkAdded};
let bookmarks=[...new Set(Array.isArray(libraryData.bookmarks)?libraryData.bookmarks:[])].filter(p=>Number.isInteger(p)&&p>=1&&p<=604).sort((a,b)=>(bookmarkAdded[b]||0)-(bookmarkAdded[a]||0));
let ayahBookmarks=normalizeBookmarks(readStored(ayahKey).items,lookup);
const state={surah:68,mode:normalizeMode(preferred.mode),language:languageFor(preferred.language),focus:preferred.focus===true};
let VERSES=[],practiceAnchor=null,activeDialog=null,selection=null,navigating=false,selectionGeneration=0;
let lastCommitted=null,loadingController=null,downloadRunning=false,libraryReady=false;
const session=document.querySelector('.session'),chromeBar=$('chrome');
const root=document.documentElement;
const deviceTheme=matchMedia('(prefers-color-scheme: dark)');
// boot.js resolves the legacy preferences before first paint. Keep the device
// choice distinct from the currently resolved color, including on reload.
config.appTheme=root.dataset.appearance;
config.quranTheme=root.dataset.quranTheme;
writeStored(configKey,config);
const bookKey=({surah,ayah})=>surah+':'+ayah;
let savedRefs=new Set(ayahBookmarks.map(bookKey));
const isBookmarked=(s,a)=>savedRefs.has(s+':'+a);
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
 for(const b of $$('button[data-'+attr+']'))b.setAttribute('aria-pressed',String(b.getAttribute('data-'+attr)===value));
}
function syncColors(){
 document.querySelector('meta[name="theme-color"]').content=root.dataset.theme==='dark'?'#10151b':'#f7f6f3';
}
function applyThemes(){
 const {appTheme,quranTheme}=config;
 root.dataset.appearance=appTheme;
 root.dataset.theme=appTheme==='system'?(deviceTheme.matches?'dark':'light'):appTheme;
 root.dataset.quranTheme=quranTheme;
 pressGroup('appearance',appTheme);pressGroup('page-theme',quranTheme);syncColors();
}
deviceTheme.addEventListener('change',()=>{if(config.appTheme==='system')applyThemes();});
function applyFocus(){
 const hidden=!libraryOpen&&state.focus&&!mushaf.failed;
 document.body.classList.toggle('reading-focus',hidden);
 chromeBar.inert=hidden||!!activeDialog;
 chromeBar.setAttribute('aria-hidden',String(hidden));
}
function syncSettings(){
 pressGroup('mode',state.mode);
 $('modeHelp').textContent=({word:'Reveal one word at a time.',phrase:'Reveal up to five words within the ayah.',verse:'Reveal one ayah at a time.'})[state.mode];
}
applyThemes();
for(const b of $$('button[data-appearance],button[data-page-theme]')){
 b.onclick=()=>{
  if(b.dataset.appearance)config.appTheme=b.dataset.appearance;
  else config.quranTheme=b.dataset.pageTheme;
  applyThemes();save();
 };
}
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
  panel.scrollTop=0;
  const initial=kind==='ayahSheet'?$('saveAyah'):$(kind+'Heading');
  if(kind!=='ayahSheet')initial.tabIndex=-1;
  initial.focus({preventScroll:true});
 }else{
  if(kind==='ayahSheet'){
   ++translationTicket;selection=null;
   panel.classList.remove('translation-open','below');
   $('ayahSheetClose').hidden=true;$('translationPanel').hidden=true;
   $('translateAyah').setAttribute('aria-expanded','false');
   $('editionPicker').open=false;$('arabicDisclosure').open=false;
   $('ayahMeaning').replaceChildren();$('ayahArabic').replaceChildren();$('ayahError').hidden=true;
   clearHighlight();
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
 if(e.key==='Escape'){
  e.preventDefault();
  if(activeDialog==='ayahSheet'&&$('editionPicker').open){$('editionPicker').open=false;$('editionPicker').querySelector('summary').focus();}
  else toggleDialog(activeDialog,false);
  return;
 }
 if(e.key!=='Tab')return;
 const buttons=[...$(activeDialog).querySelectorAll('a[href],button:not(:disabled),summary,input:not(:disabled)')].filter(b=>b.getClientRects().length);
 const first=buttons[0],last=buttons.at(-1);
 if(e.shiftKey&&(document.activeElement===first||document.activeElement===$(activeDialog+'Heading'))){e.preventDefault();last.focus()}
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
const ayahSheet=$('ayahSheet'),editionPicker=$('editionPicker'),arabic=$('arabicDisclosure');
const editionBoxes=[...editionPicker.querySelectorAll('input')];
function clearHighlight(){
 for(const strip of $$('.ayah-wash'))strip.remove();
}
function highlightedWords(){
 return [...$('mushafViewport').querySelectorAll('.qpc-page:not([hidden]) .qpc-word.revealed')].filter(w=>!w.closest('.swipe-layer'));
}
function highlight(){
 const {surah,ayah}=selection;
 const words=highlightedWords().filter(el=>+el.dataset.surah===surah&&+el.dataset.ayah===ayah);
 paintBands($('mushafViewport'),words,'ayah-wash');
}
function positionActions(){
 if(!selection||!$('translationPanel').hidden)return;
 const target=selection.word;
 if(!target?.isConnected||!target.getClientRects().length){toggleDialog('ayahSheet',false);return;}
 const box=target.getBoundingClientRect(),mid=box.left+box.width/2;
 const width=ayahSheet.offsetWidth,height=ayahSheet.offsetHeight;
 const left=Math.min(innerWidth-width-8,Math.max(8,mid-width/2));
 const topLimit=state.focus?0:chromeBar.getBoundingClientRect().bottom;
 const bottomLimit=document.querySelector('.actions').getBoundingClientRect().top;
 const above=box.top-height-10,below=above<topLimit&&box.bottom+height+10<=bottomLimit;
 const top=below?box.bottom+10:Math.max(2,above);
 ayahSheet.classList.toggle('below',below);
 ayahSheet.style.setProperty('--popover-x',left+'px');
 ayahSheet.style.setProperty('--popover-y',top+'px');
 ayahSheet.style.setProperty('--arrow-x',Math.max(13,Math.min(width-13,mid-left))+'px');
}
window.addEventListener('resize',()=>{if(selection)requestAnimationFrame(positionActions);},{passive:true});
function selectAyah(word){
 const surah=Number(word.dataset.surah),ayah=Number(word.dataset.ayah),page=Number(word.closest('.qpc-page')?.dataset.page);
 if(!validEntry({surah,ayah,page},lookup))return;
 mushaf.finishSlide();
 selection={surah,ayah,page,word};
 const label=`${SURAH_BY_ID.get(surah).name} ${surah}:${ayah}`;
 $('ayahHeading').textContent=label;
 ayahSheet.setAttribute('aria-label',label);
 syncAyahButton();highlight();
 toggleDialog('ayahSheet',true);positionActions();
}
function syncAyahButton(){
 const saved=isBookmarked(selection.surah,selection.ayah);
 const button=$('saveAyah');
 button.setAttribute('aria-pressed',String(saved));
 button.title=saved?'Remove ayah bookmark':'Bookmark ayah';
 button.setAttribute('aria-label',button.title);
}
function updateAyahMarks(items){
 if(!writeStored(ayahKey,{...readStored(ayahKey),items})){
  const n=activeDialog==='ayahSheet'?$('ayahError'):$('libraryError');
  n.hidden=false;n.textContent='Could not save changes. Check available browser storage.';return false;
 }
 ayahBookmarks=items;savedRefs=new Set(items.map(bookKey));mushaf.markBookmarks();return true;
}
$('saveAyah').onclick=()=>{
 if(!selection)return;
 const {surah,ayah}=selection;
 const remaining=ayahBookmarks.filter(b=>b.surah!==surah||b.ayah!==ayah);
 if(remaining.length===ayahBookmarks.length){
  const mark={surah,ayah,page:selection.page,addedAt:Date.now()};
  rememberPreview(mark,surah===state.surah?VERSES:books.get(surah));remaining.unshift(mark);
 }
 if(updateAyahMarks(remaining)){
  $('ayahError').hidden=true;syncAyahButton();
  if($('translationPanel').hidden)toggleDialog('ayahSheet',false);
 }
};
function meaningBlock(lang,text,notes){
 const section=make('section','translation-group');section.lang=lang;
 section.append(make('h3','translation-source',lang==='id'?'Kementerian Agama Republik Indonesia':'Saheeh International · Noor International Center'),make('p','',text));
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
$('translateAyah').onclick=()=>{
 if(!selection)return;
 if(!$('translationPanel').hidden){toggleDialog('ayahSheet',false);return;}
 $('translateAyah').setAttribute('aria-expanded','true');
 ayahSheet.classList.add('translation-open');
 $('translationPanel').hidden=false;$('ayahSheetClose').hidden=false;
 $('ayahSheetClose').focus({preventScroll:true});
 syncEditions();
 updateTranslation();
};
function syncEditions(){
 for(const box of editionBoxes){
  box.checked=state.language==='both'||box.value===state.language;
  // Each combination must show at least one source.
  box.disabled=box.checked&&state.language!=='both';
 }
}
editionPicker.addEventListener('change',()=>{
 const checked=editionBoxes.filter(b=>b.checked);
 if(!checked.length){syncEditions();return;}
 state.language=checked.length===2?'both':checked[0].value;
 syncEditions();save();showTranslation();
});
ayahSheet.addEventListener('click',e=>{
 if(editionPicker.open&&!editionPicker.contains(e.target))editionPicker.open=false;
});
async function originalText(){
 if(!selection||!arabic.open)return;
 const current=selection,holder=$('ayahArabic');
 holder.textContent='…';
 try{
  const data=await loadSurah(current.surah);
  if(selection===current)holder.textContent=data[current.ayah-1][0];
 }catch{
  if(selection!==current)return;
  const retry=make('button','retry','Retry');retry.type='button';retry.lang='en';retry.onclick=originalText;
  holder.replaceChildren(retry);
 }
}
arabic.addEventListener('toggle',originalText);
function updateTranslation(){
 editionPicker.open=false;$('translationScroll').scrollTop=0;
 const words=new Map();
 for(const w of highlightedWords()){
  const id=Number(w.dataset.word);
  const key=w.dataset.surah+':'+w.dataset.ayah;
  if(!words.has(key)||id<+words.get(key).dataset.word)words.set(key,w);
 }
 const ordered=[...words.values()].sort((a,b)=>+a.dataset.word-+b.dataset.word);
 const i=ordered.findIndex(w=>+w.dataset.surah===selection.surah&&+w.dataset.ayah===selection.ayah);
 for(const [id,delta] of [['nextTranslation',1],['prevTranslation',-1]]){
  const b=$(id),target=i<0?null:ordered[i+delta];
  b.disabled=!target;
  b.onclick=target?()=>{if(selection&&target.isConnected){selectAyah(target);updateTranslation();}}:null;
 }
 // These arrows browse only visible ayat. They never change memorisation progress.
 showTranslation();originalText();
}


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
  if(selection){
   const current=highlightedWords().find(w=>+w.dataset.word===+selection.word.dataset.word);
   if(!current)toggleDialog('ayahSheet',false);
   else {selection.word=current;highlight();positionActions();if(!$('translationPanel').hidden)updateTranslation();}
  }
  const entry=snapshot(),name=SURAH_BY_ID.get(state.surah).name;
  const detail=`Juz’ ${entry.juz} · ${pageHizbs[entry.page-1]}`;
  $('contextRef').textContent=$('surahLabel').textContent='Surah '+name;
  $('readerDetail').textContent=`Page ${entry.page} · ${detail}`;
  $('surahSubline').textContent=detail;
  $('viewAll').setAttribute('aria-pressed',String(reader.all));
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
 mushaf.configure({surah:number,from:1,to:s.ayahs,mode:state.mode,dir:1});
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
  closeLibrarySearch();observer?.disconnect();cancelPickHold();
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
document.querySelector('.library-back').append(glyph('back'));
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
 if(libraryOpen){
  state.mode=mode;syncSettings();save();return;
 }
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
 const sub=make('span','library-subtitle'),icon=revelationIcon(s.number);
 sub.append(icon,make('span','',`${s.ayahs} verses`));
 if(section&&section.from>1)sub.append(make('span','',` · from ayah ${section.from}`));
 caption.append(sub);b.append(make('span','library-number',s.number),caption,make('span','library-page',page));return b;
}
function revelationIcon(surah){
 const madani=medinanSurahs.has(surah);
 const icon=make('span','revelation-icon glyph '+(madani?'madani':'makki'));
 icon.setAttribute('role','img');icon.title=madani?'Madani':'Makki';icon.setAttribute('aria-label',icon.title);
 return icon;
}

// Use already loaded local surah data first. Hydrate older bookmarks on
// demand, deduplicating work per chapter and leaving offscreen entries alone.
const previewJobs=new Map();
const hints=new WeakMap();
const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const e of entries)if(e.isIntersecting){
  observer.unobserve(e.target);fillPreview(e.target);
 }
},{rootMargin:'140px 0px'}):null;
function rememberPreview(mark,rows){
 const preview=ayahPreview(rows?.[mark.ayah-1]?.[0]);
 if(preview){mark.preview=preview;mark.edition=SURAH_BY_ID.get(mark.surah).hash;}
 return preview;
}
function cachedPreview(mark){
 const {surah,edition,preview}=mark;
 if(edition===SURAH_BY_ID.get(surah).hash&&typeof preview==='string'&&preview.length<512)return preview;
 return rememberPreview(mark,books.get(surah));
}
async function fillPreview(element){
 const mark=hints.get(element);
 if(!mark||!element.isConnected||!libraryOpen||libraryTab!=='bookmarks')return;
 const {surah}=mark;
 if(!previewJobs.has(surah))previewJobs.set(surah,loadSurah(surah).finally(()=>previewJobs.delete(surah)));
 try{
  const rows=await previewJobs.get(surah);
  if(hints.get(element)!==mark||!element.isConnected)return;
  const preview=rememberPreview(mark,rows);
  if(preview){element.textContent=preview;element.removeAttribute('data-missing');}
 }catch{ /* The ayah reference remains usable offline. Retry on reconnect. */ }
}
function watchPreview(element,mark){
 hints.set(element,mark);element.dataset.missing='';
 if(observer)observer.observe(element);else queueMicrotask(()=>fillPreview(element));
}
window.addEventListener('online',()=>{
 if(libraryOpen&&libraryTab==='bookmarks'){
  for(const node of $$('#libraryResults [data-missing]'))observer?observer.observe(node):fillPreview(node);
 }
});

function bookmarkContent(node,{surah,name,page,juz,detail,recent=false,mark,live}){
 const icon=make('span','bookmark-symbol');icon.setAttribute('aria-hidden','true');
 icon.append(glyph(recent?'clock':'saved'));
 const caption=make('span','library-caption');
 const sub=make('span','library-subtitle');
 sub.append(revelationIcon(surah),make('span','',mark?`Surah ${name} · Ayah ${mark.ayah}, Juz’ ${juz}`:`Page ${page}, Juz’ ${juz}`));
 if(mark){
  const text=cachedPreview(mark);
  const sample=make('strong','ayah-preview',text||'…');
  sample.dir='rtl';sample.lang='ar';caption.append(sample);
  if(!text&&live)watchPreview(sample,mark);
 }else caption.append(make('strong','',name));
 caption.append(sub);
 if(recent&&detail)caption.append(make('small','recent-detail',detail));
 node.append(icon,caption,make('span','library-page',page));
}
function savedRow(panel,key,props,open){
 const row=make('div','bookmark-entry'+(props.mark?' ayah-entry':''));
 const b=make('button','library-entry');b.type='button';b.dataset.key=key;
 b.title='Hold to select bookmarks';b.setAttribute('aria-keyshortcuts','Shift+Enter');
 bookmarkContent(b,{...props,live:panel===results});b.onclick=open;
 row.append(b);panel.append(row);
}

function drawLibrary(tab=libraryTab,panel=$('libraryResults')){
 if(panel===results)observer?.disconnect();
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
  bookmarkContent(a,{surah:entry.surah,name:`Surah ${SURAH_BY_ID.get(entry.surah).name}`,page:entry.page,juz:verseJuz(entry.surah,entry.ayah),detail:`Ayah ${entry.ayah} · ${normalizeMode(entry.mode)} · ${a.pathname}`,recent:true});
  a.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();resumeEntry(entry).catch(showLoadError)});panel.append(a);
 }
 panel.append(make('h2','library-heading','Page bookmarks'));
 if(!bookmarks.length)panel.append(make('p','library-empty','Tap the bookmark icon in the mushaf to save a page.'));
 for(const page of bookmarks){
  const verses=lookup.pages[page-1],v=verses[0];
  const names=[...new Set(verses.map(v=>SURAH_BY_ID.get(v[0]).name))].join(' / ');
  const entry=bookmarkSessions[page],resume=entry?.page===page&&validEntry(entry,lookup);
  const surah=resume?entry.surah:v[0],ayah=resume?entry.ayah:v[1];
  savedRow(panel,'p:'+page,{surah,name:'Surah '+(resume?SURAH_BY_ID.get(surah).name:names),page,juz:verseJuz(surah,ayah)},
   ()=>resume?resumeEntry(entry).catch(showLoadError):openSurah(surah,{page}).catch(showLoadError));
 }
 panel.append(make('h2','library-heading','Ayah bookmarks'));
 if(!ayahBookmarks.length)panel.append(make('p','library-empty','Press and hold a revealed ayah to bookmark it.'));
 for(const mark of ayahBookmarks){
  const {surah,ayah,page}=mark;
  savedRow(panel,'a:'+bookKey(mark),{surah,name:SURAH_BY_ID.get(surah).name,page,juz:verseJuz(surah,ayah),mark},
   ()=>openSurah(surah,{ayah,page,wholeAyah:true}).catch(showLoadError));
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
searchToggle.append(glyph('search'));
$('infoToggle').before(searchToggle);
const searchHeader=make('div','library-search-header');searchHeader.hidden=true;
const searchBack=make('button','icon-btn');searchBack.append(glyph('back'));searchBack.setAttribute('aria-label','Close search');searchBack.onclick=()=>{closeLibrarySearch();search.value='';drawLibrary();saveView();searchToggle.focus();};
searchHeader.append(searchBack,search);document.querySelector('.top').append(searchHeader);
searchToggle.onclick=()=>openSearch(true);
function openSearch(focus){searchHeader.hidden=false;document.body.classList.add('library-search-open');searchToggle.setAttribute('aria-expanded','true');if(focus){animateView(searchHeader);search.focus();}}
function closeLibrarySearch(){const h=document.querySelector('.library-search-header');if(h)h.hidden=true;document.body.classList.remove('library-search-open');$('librarySearchToggle')?.setAttribute('aria-expanded','false');}
search.addEventListener('keydown',e=>{if(e.key==='Escape'){searchBack.click();}});
function switchLibraryTab(value,animate=true){
 if(value===libraryTab||picked.size)return;
 if(animate){startLibrarySlide(value);finishLibrarySlide(true);return;}
 saveView();libraryTab=value;history.replaceState({libraryTab},'','/');drawLibrary();if(libraryTab==='surahs'&&search.value)openSearch(false);window.scrollTo({top:libraryScroll[value]||0,behavior:'instant'});saveView();
}
let libraryTouch=null,librarySlide=null,suppressLibraryClickUntil=0;
// The selection toolbar takes the place of the title without moving the list.
// A transient history entry makes Android Back cancel selection in the library.
const picked=new Set(),removeDialog=$('removeDialog');
const topBar=chromeBar.querySelector('.top'),tools=$('bookmarkTools');
function paintSelection(){
 const active=picked.size>0;
 document.body.classList.toggle('bookmark-picking',active);
 topBar.hidden=active;tools.hidden=!active;tabs.inert=active;
 $('pickedCount').textContent=active?`${picked.size} selected`:'';
 for(const row of results.querySelectorAll('[data-key]')){
  if(active)row.setAttribute('aria-pressed',String(picked.has(row.dataset.key)));
  else row.removeAttribute('aria-pressed');
 }
 for(const recent of results.querySelectorAll('a.library-entry'))recent.inert=active;
}
function endPicking(pop=true){
 picked.clear();paintSelection();
 if(pop&&history.state?.picking)history.back();
}
function pickRow(row){
 const id=row.dataset.key;
 if(!id)return;
 if(!picked.size){
  libraryTouch=null;
  history.pushState({libraryTab,picking:true},'','/');
 }
 if(!picked.delete(id))picked.add(id);
 if(!picked.size)endPicking();else paintSelection();
}
const cancelPickHold=bookmarkGestures(results,{
 blocked:()=>!!librarySlide||!!activeDialog||!libraryOpen||libraryTab!=='bookmarks'||removeDialog.open||!!loadingController,
 select:pickRow,selecting:()=>picked.size>0
});
$('cancelPicking').onclick=()=>endPicking();
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&picked.size&&!removeDialog.open){e.preventDefault();endPicking();}
});
$('removePicked').onclick=()=>{
 if(!picked.size||removeDialog.open)return;
 $('removeTitle').textContent=picked.size===1?'Remove this bookmark?':`Remove ${picked.size} bookmarks?`;
 removeDialog.returnValue='cancel';removeDialog.showModal();
};
removeDialog.addEventListener('close',()=>{
 if(removeDialog.returnValue!=='remove'||!picked.size)return;
 // The two collections are deliberately separate. Restore the first write
 // if storage refuses the second. Never delete practice or recent records.
 const current={...libraryData,recent,bookmarks,bookmarkSessions,bookmarkAdded};
 const next=withoutPicked(current,ayahBookmarks,picked);
 const pagesChanged=next.library.bookmarks.length!==bookmarks.length;
 const versesChanged=next.ayahs.length!==ayahBookmarks.length;
 if(pagesChanged&&!writeStored(libraryKey,next.library)){
  libraryError.hidden=false;libraryError.textContent='Could not remove bookmarks. Check browser storage.';return;
 }
 if(versesChanged&&!updateAyahMarks(next.ayahs)){
  if(pagesChanged)writeStored(libraryKey,current);
  return;
 }
 bookmarks=next.library.bookmarks;
 bookmarkSessions=next.library.bookmarkSessions;bookmarkAdded=next.library.bookmarkAdded;
 libraryError.hidden=true;endPicking();drawLibrary();saveView();
});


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
library.addEventListener('click',e=>{if(librarySlide||performance.now()<suppressLibraryClickUntil){e.preventDefault();e.stopPropagation();}},{capture:true});
library.addEventListener('touchstart',e=>{if(librarySlide||picked.size)return;libraryTouch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY,axis:null}:null;},{passive:true});
library.addEventListener('touchmove',e=>{
 if(!libraryTouch||activeDialog||picked.size)return;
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
bookmarkButton.append(glyph('ribbon'));
bookmarkButton.onclick=()=>{const entry=snapshot(),p=entry.page;if(bookmarks.includes(p)){bookmarks=bookmarks.filter(x=>x!==p);delete bookmarkSessions[p];delete bookmarkAdded[p];}else{bookmarks=[p,...bookmarks];bookmarkSessions[p]=entry;bookmarkAdded[p]=Date.now();}saveLibrary();syncBookmark()};
$('viewAll').before(bookmarkButton);

if('scrollRestoration' in history)history.scrollRestoration='manual';
search.value=typeof lastView.query==='string'?lastView.query.slice(0,240):'';
function openRoute(r){
 const resume=stored.surah===r.surah&&stored.ayah===r.ayah;
 const page=stored.page||stored.mushafPage||versePage(r.surah,r.ayah);
 return resume&&validEntry({...stored,page},lookup)?resumeEntry({...stored,page}):openSurah(r.surah,{ayah:r.ayah});
}
window.addEventListener('popstate',e=>{
 cancelPickHold();
 if(picked.size){
  if(removeDialog.open)removeDialog.close('cancel');
  endPicking(false);
  if(!e.state?.reader)return;
 }
 if(libraryOpen&&e.state?.picking){history.replaceState({libraryTab},'','/');return;}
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
 const docPicking=()=>document.body?.classList.contains('bookmark-picking');
 for(const event of ['pointerdown','input','keydown'])
  document.addEventListener(event,()=>{lastInput=Date.now();},{passive:true});
 function reloadUpdated(){
  if(!pending)return;
  if(document.hidden)return;
  if(!libraryReady||downloadRunning||activeDialog||docPicking()||loadingController||navigating||mushaf.busy||Date.now()-lastInput<1500){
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

