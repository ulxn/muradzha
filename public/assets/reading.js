// Pure helpers use the old storage field names so installs can resume in place.
export const modes=['word','phrase','verse'];
export function normalizeMode(mode){
 return modes.includes(mode)?mode:mode==='letter'?'word':'verse';
}
export const languageFor=value=>['en','id','both'].includes(value)?value:'en';

export function buildLookup(index){
 const verses=new Map(),pages=index.pages.map(()=>[]);
 for(const v of index.verses){
  verses.set(v[0]+':'+v[1],v);
  for(let p=v[4];p<=v[5];p++)pages[p-1].push(v);
 }
 return {verses,pages};
}

export function restoredPosition(steps,entry){
 const page=entry.mushafPage||entry.page;
 const original=entry.mushafPosition;
 if(entry.display!=='ayah'&&!entry.remapAyah&&normalizeMode(entry.mode)===entry.mode&&Number.isInteger(original)&&original>=0&&original<=steps.length)
  return original;
 // Letter positions are indices into a different (much longer) list.
 // The old lastWord points to the printed word even for a partial reveal.
 if(entry.mode==='letter'&&entry.display!=='ayah'&&Number.isInteger(entry.lastWord)&&original!==0){
  const word=steps.findIndex(step=>step.lo<=entry.lastWord&&step.hi>=entry.lastWord);
  if(word>=0)return word+1;
 }
 const at=steps.findIndex(s=>s.verse===entry.ayah&&s.page===page);
 const start=at<0?steps.findIndex(s=>s.verse===entry.ayah):at;
 if(start<0)return 0;
 if(entry.display!=='ayah'&&original===0)return 0;
 if(entry.lastWord!=null){
  const k=steps.findIndex(s=>s.hi>=entry.lastWord);
  if(k>=0)return k+1;
 }
 let end=start;
 while(end+1<steps.length&&steps[end+1].verse===steps[start].verse&&steps[end+1].page===steps[start].page)end++;
 return end+1;
}

export function validEntry(entry,lookup){
 if(!entry||!Number.isInteger(entry.surah)||!Number.isInteger(entry.ayah))return false;
 const v=lookup.verses.get(entry.surah+':'+entry.ayah);
 return !!v&&Number.isInteger(entry.page)&&entry.page>=v[4]&&entry.page<=v[5];
}

export function normalizeBookmarks(items,lookup){
 const unique=new Map();
 for(const b of Array.isArray(items)?items:[]){
  if(!validEntry(b,lookup))continue;
  const key=b.surah+':'+b.ayah;
  if(!unique.has(key)||b.addedAt>unique.get(key).addedAt)unique.set(key,b);
 }
 return [...unique.values()].sort((a,b)=>(b.addedAt||0)-(a.addedAt||0));
}

export function readerHistory(history,libraryTab,path){
 // A reload, Forward, or a step within the reader must not add another root.
 if(history.state?.reader){
  history.replaceState({reader:true,libraryTab},'',path);
  return;
 }
 history.replaceState({libraryTab},'','/');
 history.pushState({reader:true,libraryTab},'',path);
}

export function activity(dx,dy,elapsed,held,moved){
 if(held)return 'hold';
 if(Math.abs(dx)>=55&&Math.abs(dx)>1.45*Math.abs(dy))return dx>0?'next':'previous';
 if(!moved&&Math.hypot(dx,dy)<10&&elapsed<470)return 'tap';
 return null;
}

// One owner for tap, long press and page swipe. Never dispatch a tap after a hold.
export function readerGestures(surface,{blocked,select,toggle,turn}){
 let gesture=null;
 const cancel=()=>{clearTimeout(gesture?.timer);gesture=null;};
 const point=e=>e.target.closest?.('.qpc-word.revealed');
 surface.addEventListener('pointerdown',e=>{
  cancel();
  if(!e.isPrimary||e.button!==0||blocked()||e.target.closest('button,a,input,summary,[role="dialog"]'))return;
  const word=point(e),g={id:e.pointerId,x:e.clientX,y:e.clientY,at:performance.now(),word};
  gesture=g;
  // Capture is optional. A recycled or already released pointer may be rejected.
  try{surface.setPointerCapture?.(e.pointerId);}catch{}
  if(word)g.timer=setTimeout(()=>{
   if(gesture!==g||blocked()||!word.isConnected||g.moved)return;
   g.held=true;select(word);
  },470);
 });
 surface.addEventListener('pointermove',e=>{
  const g=gesture;if(!g||e.pointerId!==g.id)return;
  if(Math.hypot(e.clientX-g.x,e.clientY-g.y)>9){g.moved=true;clearTimeout(g.timer);}
 },{passive:true});
 surface.addEventListener('pointerup',e=>{
  const g=gesture;if(!g||e.pointerId!==g.id)return;
  cancel();if(blocked())return;
  const result=activity(e.clientX-g.x,e.clientY-g.y,performance.now()-g.at,g.held,g.moved);
  if(result==='tap')toggle();
  if(result==='next'||result==='previous')turn(result==='next'?1:-1);
 });
 for(const name of ['pointercancel','lostpointercapture'])surface.addEventListener(name,cancel);
 document.addEventListener('visibilitychange',cancel);
 window.addEventListener('blur',cancel);
 surface.addEventListener('contextmenu',e=>{
  const word=point(e);
  if(word||matchMedia('(pointer:coarse)').matches)e.preventDefault();
  if(word&&!blocked()&&e.pointerType==='mouse'&&!gesture){select(word);}
 });
 surface.addEventListener('keydown',e=>{
  if(blocked()||!point(e)||!['Enter',' ','ContextMenu'].includes(e.key))return;
  e.preventDefault();select(point(e));
 });
 surface.addEventListener('click',e=>{
  if(e.detail===0&&point(e)&&!blocked())select(point(e));
 });
 return cancel;
}

// A short, unmodified opening from this edition. Only the library shortens it.
export function ayahPreview(text){
 if(typeof text!=='string')return '';
 const words=text.trim().replace(/[\s\u06dd]*[٠-٩۰-۹]+$/u,'').trim().split(/\s+/u);
 const end=words[0]==='۞'?5:4;
 return words.slice(0,end).join(' ')+(words.length>end?'…':'');
}

// Touch, pen, mouse and keyboard share the same selection semantics. Keep
// the click generated by a long press from opening the tapped bookmark.
export function bookmarkGestures(root,{blocked,select,selecting}){
 let hold,ignore;
 const button=e=>e.target.closest?.('.bookmark-entry .library-entry');
 const cancel=()=>{clearTimeout(hold?.timer);hold=null;};
 const begin=row=>{
  if(!row.isConnected||blocked())return;
  ignore=row;select(row);
 };
 root.addEventListener('pointerdown',e=>{
  cancel();ignore=null;
  const row=button(e);
  if(!row||blocked()||!e.isPrimary||e.button!==0)return;
  const g=hold={row,id:e.pointerId,x:e.clientX,y:e.clientY};
  g.timer=setTimeout(()=>{if(hold===g){cancel();begin(row);}},470);
 });
 root.addEventListener('pointermove',e=>{
  if(!hold||hold.id!==e.pointerId)return;
  if(Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>9)cancel();
 },{passive:true});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,cancel,{capture:true});
 window.addEventListener('scroll',cancel,{passive:true});
 window.addEventListener('blur',cancel);
 document.addEventListener('visibilitychange',cancel);
 root.addEventListener('contextmenu',e=>{
  const row=button(e);
  if(!row)return;
  e.preventDefault();
  if(e.pointerType==='mouse'&&row!==ignore&&!blocked()){cancel();select(row);}
 });
 root.addEventListener('keydown',e=>{
  ignore=null;
  const row=button(e);
  if(row&&!blocked()&&(e.key==='ContextMenu'||(e.shiftKey&&['F10','Enter',' '].includes(e.key)))){
   e.preventDefault();cancel();select(row);
  }
 });
 root.addEventListener('click',e=>{
  const row=button(e);
  // A new press or key clears this guard. A long hold has no time limit.
  const held=ignore&&row===ignore;
  ignore=null;
  if(!held&&!selecting())return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!held&&row&&!blocked())select(row);
 },true);
 return cancel;
}

export function withoutPicked(library,ayahs,keys){
 const pages=[],sessions={...library.bookmarkSessions},added={...library.bookmarkAdded};
 for(const p of library.bookmarks){
  if(keys.has('p:'+p)){delete sessions[p];delete added[p];}
  else pages.push(p);
 }
 return {
  library:{...library,bookmarks:pages,bookmarkSessions:sessions,bookmarkAdded:added},
  ayahs:ayahs.filter(b=>!keys.has('a:'+b.surah+':'+b.ayah))
 };
}

