// Each non-marker QPC glyph is a complete word, with a fixed printed advance.
export function makeSteps(index,{surah,from,to,mode,dir}){
 const steps=[];
 for(const v of index.verses){
  if(v[0]!==surah||v[1]<from||v[1]>to)continue;
  for(let p=v[4];p<=v[5];p++){
   const page=index.pages[p-1],lo=Math.max(v[2],page.first),hi=Math.min(v[3]-1,page.last);
   if(lo>hi)continue;
   const size=mode==='verse'?hi-lo+1:mode==='phrase'?5:1;
   for(let id=lo;id<=hi;id+=size){
    const step={lo:id,hi:Math.min(hi,id+size-1),verse:v[1],page:p};
    steps.push(step);
   }
  }
 }
 return dir===-1?steps.reverse():steps;
}
export function spreadPages(page){const right=page%2===1?page:page-1;return {right,left:right+1};}
// Each band is limited to the revealed words of one ayah on one printed
// line. Read coordinates in page units before modifying the DOM, so zoom,
// the facing page and animations do not change their measurements.
export function paintBands(root,words,cls){
 const rows=[];
 let group;
 for(const word of words){
  const line=word.parentElement,ref=word.dataset.surah+':'+word.dataset.ayah;
  if(!group||line!==group.line||ref!==group.ref){
   group={line,ref,first:word};rows.push(group);
  }
  group.last=word;
 }
 for(const g of rows){
  g.x=g.last.offsetLeft;
  g.width=g.first.offsetLeft+g.first.offsetWidth-g.x;
 }
 for(const strip of root.querySelectorAll('.'+cls))strip.remove();
 for(const {line,x,width,ref} of rows){
  if(width<=0)continue;
  const strip=document.createElement('span');
  strip.className=cls;strip.dataset.ref=ref;strip.setAttribute('aria-hidden','true');
  strip.style.left=x+'px';strip.style.width=width+'px';line.prepend(strip);
 }
}
export class MushafReader{
 constructor({index,viewport,page,footer,status,onChange,names,isBookmarked}){
  Object.assign(this,{index,viewport,node:page,footer,status,onChange,names,isBookmarked});
  this.steps=[];this.position=0;this.visible=new Set();this.pending=new Map();this.pages=new Map();this.fonts=new Map();this.generation=0;this.active=false;this.busy=false;this.page=564;this.all=false;this.history=[];
  this.companion=document.createElement('div');this.companion.className='qpc-page qpc-companion';this.companion.lang='ar';this.companion.dir='rtl';this.companion.hidden=true;viewport.append(this.companion);
  this.landscape=matchMedia('(orientation: landscape)');
  this.landscape.addEventListener('change',()=>{if(this.active)this.render()});
  window.addEventListener('online',()=>{this.missingNeighbour=null;if(this.active&&!this.busy&&(this.singleFallback||this.failed))this.render();});
  new ResizeObserver(()=>this.fit()).observe(viewport);
  window.addEventListener('resize',()=>this.fit(),{passive:true});window.visualViewport?.addEventListener('resize',()=>this.fit(),{passive:true});
 }
 configure(config){
  const key=JSON.stringify(config);if(key===this.key)return;
  this.config={...config};this.key=key;this.steps=makeSteps(this.index,config);this.reset(false);
 }
 reset(render=true){this.position=0;this.visible.clear();this.history=[];this.all=false;this.page=this.steps[0]?.page||1;this.savedPage=this.page;if(render&&this.active)this.render()}
 restore(position,page){
  this.reset(false);this.position=Math.max(0,Math.min(this.steps.length,Number.isInteger(position)?position:0));
  for(const s of this.steps.slice(0,this.position)){this.history.push(this.page);for(let i=s.lo;i<=s.hi;i++)this.visible.add(i);this.page=s.page}
  if(Number.isInteger(page)&&page>=this.firstPage&&page<=this.lastPage)this.page=page;
  this.savedPage=this.page;
 }
 setActive(value){this.active=value;if(!value){this.generation++;this.busy=false;
  this.finishSlide();this.missingNeighbour=null;this.node.replaceChildren();this.companion.replaceChildren();
  delete this.node.dataset.page;delete this.companion.dataset.page;this.footer.replaceChildren();
  this.viewport.hidden=true;this.footer.hidden=true;this.status.hidden=true}else{this.viewport.hidden=false;this.footer.hidden=false}}
 next(){if(this.busy)return;if(this.all){if(this.page<this.lastPage){this.page++;this.render()}return}if(this.position>=this.steps.length)return;this.history.push(this.page);const s=this.steps[this.position++];for(let i=s.lo;i<=s.hi;i++)this.visible.add(i);this.page=s.page;this.render()}
 back(){if(this.busy)return;if(this.all){if(this.page>this.firstPage){this.page--;this.render()}return}if(!this.position)return;const s=this.steps[--this.position];for(let i=s.lo;i<=s.hi;i++)this.visible.delete(i);this.page=this.history.pop()??this.page;this.render()}
 toggleAll(){if(this.busy)return;if(!this.all){this.savedPage=this.page;this.all=true}else{this.all=false;this.page=this.savedPage}this.render()}
 get firstPage(){return Math.min(this.steps[0]?.page,this.steps.at(-1)?.page)}
 get lastPage(){return Math.max(this.steps[0]?.page,this.steps.at(-1)?.page)}
 get verse(){return (this.steps[Math.max(0,this.position-1)]||this.steps[0])?.verse||1}
 get canBack(){return !this.busy&&(this.all?this.page>this.firstPage:this.position>0)}
 get canNext(){return !this.busy&&(this.all?this.page<this.lastPage:this.position<this.steps.length)}
 warm(p){
  this.loadPage(p).catch(()=>{});
  if(this.landscape.matches)this.loadPage(p%2?p+1:p-1).catch(()=>{});
 }
 loadPage(p){
  if(this.pending.has(p))return this.pending.get(p);
  if(this.pages.has(p)&&this.fonts.has(p))return Promise.resolve({data:this.pages.get(p),face:this.fonts.get(p)});
  const info=this.index.pages[p-1];
  const getPage=async()=>{
   if(this.pages.has(p))return this.pages.get(p);
   const response=await fetch(info.path,{signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error('Page unavailable');
   const data=await response.json();
   if(data.page!==p||data.font!==info.font||!Array.isArray(data.lines)||!(data.widthEm>0))throw Error('Page data mismatch');
   return data;
  };
  const getFace=async()=>{
   if(this.fonts.has(p))return this.fonts.get(p);
   const family='QPCv1_'+p+'_'+info.font.split('-').at(-1).split('.')[0];
   const face=new FontFace(family,`url("${info.font}")`,{style:'normal',weight:'400'});
   let timer;
   try{
    return await Promise.race([face.load(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Font timeout')),18000);})]);
   }finally{clearTimeout(timer);}
  };
  const job=Promise.all([getPage(),getFace()]).then(([data,face])=>{
   this.pages.set(p,data);
   if(!this.fonts.has(p)){document.fonts.add(face);this.fonts.set(p,face);}
   // Keep the current spread and a few neighbours only.
   for(const k of this.pages.keys()){
    if(this.pages.size<=8)break;
    if(k===p||Math.abs(k-this.page)<=1||k===Number(this.node.dataset.page)||k===Number(this.companion.dataset.page))continue;
    this.pages.delete(k);document.fonts.delete(this.fonts.get(k));this.fonts.delete(k);
   }
   return {data,face};
  }).finally(()=>this.pending.delete(p));
  this.pending.set(p,job);return job;
 }
 drawPage(node,page,data,face){
  const reuse=node.dataset.page===String(page);
  if(!reuse){
   const fragment=document.createDocumentFragment(),fontSize=640/data.widthEm;
   for(let n=1;n<=15;n++){
    const l=data.lines.find(l=>l.number===n),line=document.createElement('div');line.className='qpc-line';
    if(!l){fragment.append(line);continue;}
    if(l.type==='surah_name'){
     line.classList.add('qpc-heading');
     const frame=document.createElement('span');frame.className='surah-frame';frame.setAttribute('aria-hidden','true');
     frame.innerHTML=surahFrame();
     const name=document.createElement('span');name.className='surah-calligraphy';name.lang='ar';name.textContent=surahLabel(l.surah,this.names(l.surah));
     line.append(frame,name);
    }else if(l.type==='basmallah'){
     line.classList.add('qpc-basmallah');
     const text=document.createElement('span');text.className='basmalah-calligraphy';text.lang='ar';text.dir='rtl';text.setAttribute('role','img');text.setAttribute('aria-label','بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ');
     text.innerHTML=basmalah();line.append(text);
    }else{
     line.classList.add('qpc-ayah');if(l.centered)line.classList.add('centered');
     line.style.fontFamily='"'+face.family+'"';line.style.fontSize=fontSize+'px';
     for(const w of l.words){
      const span=document.createElement('span'),[id,surah,ayah,word,glyph,width,marker]=w;
      span.className='qpc-word'+(marker?' qpc-marker':'');span.printed=w;
      span.dataset.word=id;span.dataset.surah=surah;span.dataset.ayah=ayah;
      // The page font's marker is already framed. Replace its graphic, keeping
      // its original advance, ID, ayah and reveal boundary.
      if(marker)span.innerHTML=ayahMarker(ayah);else span.textContent=glyph;
      span.style.width=width*fontSize+'px';span.setAttribute('aria-hidden','true');
      line.append(span);
     }
    }
    fragment.append(line);
   }
   node.replaceChildren(fragment);node.dataset.page=String(page);
  }
  let previous='',repaint=!reuse||node===this.pendingMarks;
  for(const span of node.querySelectorAll('.qpc-word')){
   const [id,surah,ayah,,,,marker]=span.printed;
   const outside=surah!==this.config.surah||ayah<this.config.from||ayah>this.config.to;
   const shown=outside||this.all||(marker?this.visible.has(id-1):this.visible.has(id));
   const visible=shown,was=span.classList.contains('revealed');
   if(was!==visible){
    if(this.isBookmarked?.(surah,ayah))repaint=true;
    span.classList.toggle('revealed',visible);
    span.setAttribute('aria-hidden',String(!visible));
    span.classList.toggle('enter-word',reuse&&visible&&!marker&&!outside&&!this.all);
   }
   const key=surah+':'+ayah,first=visible&&key!==previous;
   if(first){
    previous=key;
    if(span.tabIndex!==0){
     span.tabIndex=0;span.setAttribute('role','button');span.setAttribute('aria-label',`Ayah ${key} · Bookmark or translate`);
     span.setAttribute('aria-haspopup','dialog');
    }
   }else if(span.hasAttribute('tabindex')){
    for(const a of ['tabindex','role','aria-label','aria-haspopup'])span.removeAttribute(a);
   }
  }
  if(repaint)this.markBookmarks(node);
 }
 markBookmarks(only){
  for(const page of only?[only]:[this.node,this.companion]){
   // In portrait the facing page has no layout. Repaint it when it is
   // visible again, even if it reuses the same words after rotation.
   if(page.hidden){this.pendingMarks=page;continue;}
   if(this.pendingMarks===page)this.pendingMarks=null;
   const words=[...page.querySelectorAll('.qpc-word.revealed')].filter(w=>this.isBookmarked?.(w.printed[1],w.printed[2]));
   paintBands(page,words,'saved-wash');
  }
 }
 finishSlide(){
  if(!this.slide)return;
  const slide=this.slide;this.slide=null;clearTimeout(slide.timer);
  for(const anim of slide.animations)anim.cancel();
  slide.outgoing.remove();
 }
 startSlide(outgoing,forward){
  const options={duration:245,easing:'cubic-bezier(.22,.67,.24,1)',fill:'both'};
  const dx=(forward?1:-1)*this.viewport.clientWidth;
  this.viewport.append(outgoing);
  const animations=[outgoing.animate([{transform:'translateX(0)'},{transform:`translateX(${dx}px)`}],options)];
  for(const n of [this.node,this.companion])if(!n.hidden){
   const final=n.style.transform;
   animations.push(n.animate([{transform:`translateX(${-dx}px) ${final}`},{transform:`translateX(0px) ${final}`}],options));
  }
  const slide=this.slide={outgoing,animations};
  const settle=()=>{if(this.slide===slide)this.finishSlide();};
  // Backgrounding and rotating during a transition can suspend the timeline.
  slide.timer=setTimeout(settle,options.duration+125);
  Promise.allSettled(animations.map(a=>a.finished)).then(settle);
 }
 async render(){
  if(!this.active)return;
  const generation=++this.generation;
  this.busy=true;this.failed=false;this.node.setAttribute('aria-busy','true');this.status.hidden=true;
  this.onChange(this);
  try{
   const wide=this.landscape.matches,other=this.page%2?this.page+1:this.page-1;
   // A valid downloaded page must stay readable when its neighbour is missing.
   const job=this.loadPage(this.page);
   const needOther=wide&&(this.missingNeighbour!==other||this.pages.has(other));
   const [primary,adjacent]=await Promise.all([job,needOther?this.loadPage(other).catch(()=>null):null]);
   const spread=wide&&!!adjacent;
   if(generation!==this.generation||!this.active)return;
   const before=Number(this.node.dataset.page),sameSpread=spread&&!this.companion.hidden&&Number(this.companion.dataset.page)===this.page;
   const moving=before&&this.page!==before&&!sameSpread&&spread===!this.companion.hidden;
   let outgoing;
   this.finishSlide();
   if(moving&&this.viewport.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    outgoing=document.createElement('div');outgoing.className='swipe-layer';outgoing.inert=true;outgoing.setAttribute('aria-hidden','true');
    for(const n of [this.node,this.companion])if(!n.hidden){
     // Move the previous rows as a unit. Never clone every glyph and SVG
     // on every turn. Only whole page changes animate.
     const copy=n.cloneNode(false);copy.removeAttribute('id');
     copy.append(...n.children);delete n.dataset.page;outgoing.append(copy);
    }
   }
   this.drawPage(this.node,this.page,primary.data,primary.face);
   this.singleFallback=wide&&!adjacent;this.missingNeighbour=this.singleFallback?other:null;
   this.companion.hidden=!spread;
   if(spread)this.drawPage(this.companion,other,adjacent.data,adjacent.face);
   if(before!==this.page||this.footer.classList.contains('spread-footer')!==spread)this.drawFooter(spread);
   this.fit();
   if(outgoing)this.startSlide(outgoing,this.page>before);
  }catch(error){
   if(generation!==this.generation||!this.active)return;
   this.failed=true;this.status.hidden=false;
   const label=document.createElement('span');label.textContent='Couldn’t load page '+this.page+' or its font. Check your connection. ';
   const retry=document.createElement('button');retry.type='button';retry.textContent='Retry';retry.onclick=()=>this.render();
   this.status.replaceChildren(label,retry);
  }
  this.busy=false;this.node.setAttribute('aria-busy','false');this.onChange(this);
 }
 drawFooter(spread){
  const isRight=this.page%2===1;
  this.footer.setAttribute('aria-label',`Page ${this.page}, ${isRight?'right':'left'}`);
  this.footer.classList.toggle('spread-footer',spread);
  if(!spread){
   this.footer.innerHTML=`<span class="page-side">${isRight?'':bookIcon(false)}</span><span>${this.page}</span><span class="page-side">${isRight?bookIcon(true):''}</span>`;
   return;
  }
  const {left,right}=spreadPages(this.page);
  this.footer.replaceChildren();
  for(const p of [left,right]){
   const b=document.createElement('button');b.type='button';b.textContent=String(p);
   b.setAttribute('aria-label',`Select page ${p}`);b.setAttribute('aria-current',String(p===this.page));
   b.onclick=()=>this.viewport.dispatchEvent(new CustomEvent('mushafselect',{detail:p}));this.footer.append(b);
  }
 }
 fit(){
  if(!this.active)return;
  const width=this.viewport.clientWidth,height=this.viewport.clientHeight;
  if(!width||!height)return;
  const spread=this.landscape.matches&&!this.singleFallback,gap=spread?Math.min(24,width*.034):0;
  const half=spread?(width-gap)/2:width,scale=Math.min(half/640,height/1110);
  this.viewport.classList.toggle('mushaf-spread',spread);
  for(const node of spread?[this.node,this.companion]:[this.node]){
   const right=spread&&Number(node.dataset.page)%2===1;
   node.style.transform=`scale(${scale})`;
   node.style.top=(height-1110*scale)/2+'px';
   node.style.left=((right?half+gap:0)+(half-640*scale)/2)+'px';
  }
 }
}
export function bookIcon(right){
 return `<span aria-hidden="true" class="glyph i-book ${right?'book-right':'book-left'}"></span>`;
}

// Use the same local Hafs digits as the text in the Arabic disclosure.
// Preserve the single roundel, and size to its inner diameter (66/100).
const markerCache=[];
export function ayahMarker(n){
 if(!Number.isInteger(n)||n<1||n>286)throw Error('Invalid ayah marker');
 if(markerCache[n])return markerCache[n];
 const digits=String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
 const size=[0,125,106,78][digits.length];
 const baseline=(50+size*.133).toFixed(1);
 return markerCache[n]=`<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><use href="#roundel"/><text class="ayah-number" x="50" y="${baseline}" text-anchor="middle" direction="ltr" font-size="${size}" fill="currentColor">${digits}</text></svg>`;
}

// Display titles only. Never change the page glyphs or canonical surah data.
const vocalised=(
 'الفَاتِحَة البَقَرَة آلِ_عِمْرَان النِّسَاء المَائِدَة الأَنْعَام الأَعْرَاف الأَنْفَال التَّوْبَة يُونُس هُود يُوسُف الرَّعْد إِبْرَاهِيم الحِجْر النَّحْل الإِسْرَاء الكَهْف مَرْيَم طه '+
 'الأَنْبِيَاء الحَجّ المُؤْمِنُون النُّور الفُرْقَان الشُّعَرَاء النَّمْل القَصَص العَنْكَبُوت الرُّوم لُقْمَان السَّجْدَة الأَحْزَاب سَبَأ فَاطِر يس الصَّافَّات ص الزُّمَر غَافِر '+
 'فُصِّلَت الشُّورَى الزُّخْرُف الدُّخَان الجَاثِيَة الأَحْقَاف مُحَمَّد الفَتْح الحُجُرَات ق الذَّارِيَات الطُّور النَّجْم القَمَر الرَّحْمَٰن الوَاقِعَة الحَدِيد المُجَادِلَة الحَشْر المُمْتَحَنَة '+
 'الصَّفّ الجُمُعَة المُنَافِقُون التَّغَابُن الطَّلَاق التَّحْرِيم المُلْك القَلَم الحَاقَّة المَعَارِج نُوح الجِنّ المُزَّمِّل المُدَّثِّر القِيَامَة الإِنْسَان المُرْسَلَات النَّبَأ النَّازِعَات عَبَسَ '+
 'التَّكْوِير الانْفِطَار المُطَفِّفِين الانْشِقَاق البُرُوج الطَّارِق الأَعْلَى الغَاشِيَة الفَجْر البَلَد الشَّمْس اللَّيْل الضُّحَى الشَّرْح التِّين العَلَق القَدْر البَيِّنَة الزَّلْزَلَة العَادِيَات '+
 'القَارِعَة التَّكَاثُر العَصْر الهُمَزَة الفِيل قُرَيْش المَاعُون الكَوْثَر الكَافِرُون النَّصْر المَسَد الإِخْلَاص الفَلَق النَّاس'
).split(' ').map(v=>v.replace('_',' '));
export function surahLabel(id,name){
 const title=vocalised[id-1];
 const plain=s=>s.normalize('NFD').replace(/\p{M}/gu,'');
 const label=title&&plain(title)===plain(name)?title:name;
 return 'سُورَةُ '+label.replace(/آ/g,'آ');
}

// Inject the supplied local calligraphy at build time. An unbuilt development
// copy still works with the self-hosted Hafs font.
const basmalahArt=null; // build:basmalah
export function basmalah(){
 if(basmalahArt){
  const {viewBox,paths}=basmalahArt;
  return `<svg viewBox="${viewBox}" fill="currentColor" aria-hidden="true">${paths.map(d=>`<path d="${d}"/>`).join('')}</svg>`;
 }
 return '<svg viewBox="0 0 392 70" aria-hidden="true" fill="currentColor"><text class="basmalah-type" x="196" y="46" text-anchor="middle" direction="rtl" textLength="380" lengthAdjust="spacingAndGlyphs">بِسْـــــــمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</text></svg>';
}

// Mirrored leaf scrolls, inked lozenges and an unpainted central cartouche.
let frameSvg;
export function surahFrame(){
 if(frameSvg)return frameSvg;
 const rosette=(x,y,r)=>`<g transform="translate(${x} ${y}) scale(${r})">${Array.from({length:8},(_,i)=>`<path transform="rotate(${i*45})" d="M0-4Q-7-12 0-20Q7-12 0-4Z"/>`).join('')}<circle r="4" fill="currentColor"/></g>`;
 const run=Array.from({length:11},(_,i)=>`<path transform="translate(${i*12+10} 8)" d="M0 2L5 0 10 2 5 4Z"/>`).join('');
 const top=`<path d="M7 32V7H170L163 14H141Q138 23 129 23Q121 23 120 32M12 32Q12 18 28 18C46 18 46 38 31 31C22 27 30 20 34 24M42 31Q67-5 83 29Q91 41 101 27Q106 20 115 25M57 14Q75 15 70 28Q68 32 65 28"/>${run}<path fill="currentColor" d="M16 14Q24 13 27 16Q22 16 15 23ZM38 16Q47 16 49 20Q48 24 44 24ZM76 17Q90 15 88 27Q85 20 76 17M111 15Q117 21 125 17Q122 21 113 22Z"/>`;
 const half=`${top}<g transform="translate(0 64) scale(1 -1)">${top}</g>${rosette(55,32,.72)}${rosette(100,32,.96)}<path stroke-width="1.65" d="M320 8H180C166 8 171 17 155 17H144Q142 24 133 26L127 32 133 38Q142 40 144 47H155C171 47 166 56 180 56H320"/><path class="gild" fill="currentColor" d="M136 32L145 27 158 32 145 37ZM170 32L175 29 180 32 175 35Z"/>`;
 return frameSvg=`<svg viewBox="0 0 640 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="2.6" d="M2 2H638V62H2Z"/><path d="M6 6H634V58H6Z"/>${half}<g transform="translate(640 0) scale(-1 1)">${half}</g></svg>`;
}
