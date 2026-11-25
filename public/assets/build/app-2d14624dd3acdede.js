import {VERSES,NOTE_REFS,FOOTNOTES} from '/assets/build/data-7e9386ee5baaa0df.js';
'use strict';
const $=id=>document.getElementById(id), $$=s=>[...document.querySelectorAll(s)];
const MAX=VERSES.length;
const storeKey='al-qalam-murojaah-v1'; // Preserve existing user preferences.
const stored=(()=>{try{const value=JSON.parse(localStorage.getItem(storeKey)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return {}}})();
const safeNum=(value,fallback)=>Number.isInteger(Number(value))&&Number(value)>=1&&Number(value)<=MAX?Number(value):fallback;
const state={from:safeNum(stored.from,1),to:safeNum(stored.to,MAX),mode:['word','phrase','verse'].includes(stored.mode)?stored.mode:'verse',dir:stored.dir===-1?-1:1,meaning:stored.meaning===true,cursor:0,units:[],previousKeys:new Set()};
if(state.from>state.to){state.from=1;state.to=MAX;}
const save=()=>{try{localStorage.setItem(storeKey,JSON.stringify({from:state.from,to:state.to,mode:state.mode,dir:state.dir,meaning:state.meaning}))}catch{}};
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
 const panel=$(kind),backdrop=$(kind+'Backdrop'),trigger=$(kind==='settings'?'settingsToggle':'sourcesToggle');
 if(open&&activeDialog&&activeDialog!==kind)toggleDialog(activeDialog,false);
 const wasOpen=!panel.hidden;
 panel.hidden=!open;backdrop.hidden=!open;
 trigger.setAttribute('aria-expanded',String(open));
 activeDialog=open?kind:(activeDialog===kind?null:activeDialog);
 document.body.classList.toggle('sheet-open',!!activeDialog);
 if(open&&!wasOpen)$(kind+'Close').focus();
 if(!open&&wasOpen&&panel.contains(document.activeElement))trigger.focus();
}
function settingsOpen(open){toggleDialog('settings',open)}
$('settingsToggle').addEventListener('click',()=>settingsOpen($('settings').hidden));
$('settingsClose').addEventListener('click',()=>settingsOpen(false));
$('settingsBackdrop').addEventListener('click',()=>settingsOpen(false));
$('sourcesToggle').addEventListener('click',()=>toggleDialog('sources',$('sources').hidden));
$('sourcesClose').addEventListener('click',()=>toggleDialog('sources',false));
$('sourcesBackdrop').addEventListener('click',()=>toggleDialog('sources',false));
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
function makeMeaning(){
 const holder=$('meaning');holder.replaceChildren();
 const verse=state.units[state.cursor].verse;
 const wrapper=document.createElement('div');wrapper.className='translation-group';
 const top=document.createElement('div');top.className='translation-source';
 top.textContent=`68:${verse}`;
 wrapper.append(top);
 const p=document.createElement('p'),txt=VERSES[verse-1][1],ref=NOTE_REFS[verse];
 const refNode=()=>{const sup=document.createElement('sup');sup.className='note-ref';sup.textContent=`[${ref}]`;return sup};
 if(verse===1&&ref){p.append('Nūn.',refNode(),txt.slice(4))}
 else if(ref===1731||ref===1732){const cut=ref===1731?'Or do they have partners?':'The Day the shin will be uncovered';if(txt.startsWith(cut))p.append(cut,refNode(),txt.slice(cut.length));else p.append(txt,refNode());}
 else{p.append(txt);if(ref)p.append(refNode())}
 wrapper.append(p);
 if(ref){
  const details=document.createElement('details');details.className='footnote';
  const summary=document.createElement('summary');summary.textContent=`Footnote [${ref}]`;
  const note=document.createElement('p');note.textContent=FOOTNOTES[ref];
  details.append(summary,note);wrapper.append(details);
 }
 holder.append(wrapper);
 holder.hidden=!state.meaning;
 $('meaningToggle').setAttribute('aria-checked',String(state.meaning));
 $('meaningStatus').textContent=state.meaning?'On':'Off';
}
function render(opts={}){
 const n=state.units.length,u=state.units[state.cursor];
 if(!u)throw Error('Invalid practice position');
 $('contextMeta').textContent=`68:${u.verse}`;
 $('taskLabel').textContent=`${state.mode[0].toUpperCase()+state.mode.slice(1)} practice`;
 $('modeHelp').textContent={verse:'Recall a complete verse at a time.',phrase:'Recall natural reading segments (not formal sentence divisions).',word:'Recall the following or preceding word.'}[state.mode];
 $('directionHelp').textContent=state.dir===1?'After: continue with the following text.':'Before: recall the preceding text.';
 $$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode)));
 $$('[data-dir]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.dir)===state.dir)));
 const progress=state.dir===1?state.cursor:n-1-state.cursor;
 $('stepLabel').textContent=`${progress+1} / ${n}`;
 $('fill').style.width=`${(progress+1)/n*100}%`;
 $('back').disabled=progress===0;$('primary').disabled=progress===n-1;
 renderArabic({animate:!!opts.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches});
 makeMeaning();
}
function reset(){buildUnits();save();render()}
function configure(settings){Object.assign(state,settings);reset()}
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
 $('from').value=String(from);$('to').value=String(to);configure({from,to});settingsOpen(false);
});
function move(step){const idx=state.cursor+step;if(idx<0||idx>=state.units.length)return;state.cursor=idx;$('contextText').scrollTop=0;render({animate:true})}
$('primary').addEventListener('click',()=>move(state.dir));
$('back').addEventListener('click',()=>move(-state.dir));
$('shuffle').addEventListener('click',()=>{
 const n=state.units.length;if(n<=1)return;
 state.cursor=(state.cursor+1+Math.floor(Math.random()*(n-1)))%n;
 state.previousKeys.clear();render({animate:true});
});
$('meaningToggle').addEventListener('click',()=>{state.meaning=!state.meaning;save();makeMeaning()});
document.addEventListener('keydown',e=>{
 if(activeDialog||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
 if(document.activeElement?.isContentEditable||['BUTTON','INPUT','TEXTAREA','SELECT','A'].includes(document.activeElement?.tagName))return;
 if(e.key==='ArrowLeft'){e.preventDefault();$('back').click()}
 if(e.key==='ArrowRight'){e.preventDefault();$('primary').click()}
});
$('from').value=String(state.from);$('to').value=String(state.to);
if(MAX!==52||VERSES.some(([arabic,english])=>!arabic?.trim()||!english?.trim()))throw Error('Al-Qalam data incomplete');
reset();
window.addEventListener('resize',()=>{if(state.mode!=='verse')render()},{passive:true});
if(document.fonts?.ready)document.fonts.ready.then(()=>render()).catch(()=>{});
// The worker activates only after its complete release has been cached.
// No automatic page reload: preserve the user's current practice position.
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 window.addEventListener('load',async()=>{
  try{
   const registration=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
   // Also release a waiting 1.15.7 worker left by the previous deployment.
   registration.waiting?.postMessage({type:'ACTIVATE_UPDATE'});
  }catch{/* Online use remains available without offline storage. */}
 },{once:true});
}
