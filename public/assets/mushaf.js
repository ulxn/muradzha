// QPC V1 uses one shaped glyph per word. Keep its exact printed advance.
// A partial word uses the bundled Unicode Hafs face until the final letter.
// If editions disagree on word boundaries, retain intact QPC words for that ayah.
export function letterPrefixes(text,count){
 const words=(text||'').trim().split(/\s+/u).filter(w=>/[\u0621-\u063a\u0641-\u064a\u0671\u0670\u0672-\u06d3]/u.test(w));
 if(words.length!==count)return [];
 return words.map(word=>{
  const parts=[];
  let value='';
  for(const c of word){
   if(/[\u0621-\u063a\u0641-\u064a\u0671-\u06d3]/u.test(c)&&value&&/[\u0621-\u063a\u0641-\u064a\u0671-\u06d3]/u.test(value))parts.push(value);
   value+=c;
  }
  return parts;
 });
}
export function makeSteps(index,{surah,from,to,mode,dir},verses=[]){
 const steps=[];
 for(const v of index.verses){
  if(v[0]!==surah||v[1]<from||v[1]>to)continue;
  const partials=mode==='letter'?letterPrefixes(verses[v[1]-1]?.[0],v[3]-v[2]):[];
  for(let p=v[4];p<=v[5];p++){
   const page=index.pages[p-1],lo=Math.max(v[2],page.first),hi=Math.min(v[3]-1,page.last);
   if(lo>hi)continue;
   const size=mode==='verse'?hi-lo+1:mode==='phrase'?5:1;
   for(let id=lo;id<=hi;id+=size){
    const step={lo:id,hi:Math.min(hi,id+size-1),verse:v[1],page:p};
    for(const partial of partials[id-v[2]]||[])steps.push({...step,partial});
    steps.push(step);
   }
  }
 }
 return dir===-1?steps.reverse():steps;
}
export function spreadPages(page){const right=page%2===1?page:page-1;return {right,left:right+1};}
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
 configure(config,verses=[]){
  const key=JSON.stringify(config);if(key===this.key)return;
  this.config={...config};this.key=key;this.steps=makeSteps(this.index,config,verses);this.reset(false);
 }
 reset(render=true){this.position=0;this.visible.clear();this.history=[];this.all=false;this.page=this.steps[0]?.page||1;this.savedPage=this.page;if(render&&this.active)this.render()}
 restore(position,page){
  this.reset(false);this.position=Math.max(0,Math.min(this.steps.length,Number.isInteger(position)?position:0));
  for(const s of this.steps.slice(0,this.position)){this.history.push(this.page);if(!s.partial)for(let i=s.lo;i<=s.hi;i++)this.visible.add(i);this.page=s.page}
  if(Number.isInteger(page)&&page>=this.firstPage&&page<=this.lastPage)this.page=page;
  this.savedPage=this.page;
 }
 setActive(value){this.active=value;if(!value){this.generation++;this.busy=false;
  this.finishSlide();this.missingNeighbour=null;this.node.replaceChildren();this.companion.replaceChildren();
  delete this.node.dataset.page;delete this.companion.dataset.page;this.footer.replaceChildren();
  this.viewport.hidden=true;this.footer.hidden=true;this.status.hidden=true}else{this.viewport.hidden=false;this.footer.hidden=false}}
 next(){if(this.busy)return;if(this.all){if(this.page<this.lastPage){this.page++;this.render()}return}if(this.position>=this.steps.length)return;this.history.push(this.page);const s=this.steps[this.position++];if(!s.partial)for(let i=s.lo;i<=s.hi;i++)this.visible.add(i);this.page=s.page;this.render()}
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
     const name=document.createElement('span');name.className='surah-calligraphy';name.lang='ar';name.textContent='سُورَةُ '+this.names(l.surah);
     line.append(frame,name);
    }else if(l.type==='basmallah'){
     line.classList.add('qpc-basmallah');
     const text=document.createElement('span');text.className='basmalah-calligraphy';text.lang='ar';text.dir='rtl';text.textContent='بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';line.append(text);
    }else{
     line.classList.add('qpc-ayah');if(l.centered)line.classList.add('centered');
     line.style.fontFamily='"'+face.family+'"';line.style.fontSize=fontSize+'px';
     for(const w of l.words){
      const span=document.createElement('span'),[id,surah,ayah,word,glyph,width,marker]=w;
      span.className='qpc-word'+(marker?' qpc-marker':'');span.printed=w;
      span.dataset.word=id;span.dataset.surah=surah;span.dataset.ayah=ayah;
      span.textContent=glyph;span.style.width=width*fontSize+'px';span.setAttribute('aria-hidden','true');
      line.append(span);
     }
    }
    fragment.append(line);
   }
   node.replaceChildren(fragment);node.dataset.page=String(page);
  }
  const step=this.steps[this.position-1];
  let previous='';
  for(const span of node.querySelectorAll('.qpc-word')){
   const [id,surah,ayah,,glyph,,marker]=span.printed;
   const outside=surah!==this.config.surah||ayah<this.config.from||ayah>this.config.to;
   const shown=outside||this.all||(marker?this.visible.has(id-1):this.visible.has(id));
   const partial=!shown&&!marker&&step?.lo===id?step.partial:null;
   const visible=shown||!!partial,was=span.classList.contains('revealed');
   if(span.textContent!==(partial||glyph))span.textContent=partial||glyph;
   span.classList.toggle('partial',!!partial);
   if(was!==visible){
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
   if(marker)span.classList.toggle('ayah-marked',!!this.isBookmarked?.(surah,ayah));
  }
 }
 markBookmarks(){
  for(const node of [this.node,this.companion])for(const span of node.querySelectorAll('.qpc-marker')){
   span.classList.toggle('ayah-marked',this.isBookmarked(+span.dataset.surah,+span.dataset.ayah));
  }
 }
 finishSlide(){
  if(!this.slide)return;
  const slide=this.slide;this.slide=null;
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
  Promise.allSettled(animations.map(a=>a.finished)).then(()=>{if(this.slide===slide)this.finishSlide();});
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
     const copy=n.cloneNode(true);copy.removeAttribute('id');outgoing.append(copy);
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
export function bookIcon(right){return `<svg viewBox="0 0 40 28" aria-hidden="true"><path d="M2 2h36v24H2zM20 2v24M4 2v24M6 2v24M34 2v24M36 2v24" fill="none" stroke="currentColor"/><path d="${right?'M21 3h12v22H21z':'M7 3h12v22H7z'}" fill="currentColor"/></svg>`}
export function eyeIcon(all){return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>${all?'<path d="m3 3 18 18"/>':''}</svg>`}

// Resolution-independent ornament; no painted background or raster color inversion.
export function surahFrame(){
 const flower=(x,y)=>`<g transform="translate(${x} ${y})">${Array.from({length:8},(_,i)=>`<path transform="rotate(${i*45})" d="M0 0C-11-9-7-19 0-23C7-19 11-9 0 0Z"/>`).join('')}<circle r="4"/></g>`;
 const wing=`<path d="M12 12H122Q104 32 122 52H12Z M18 18Q48 8 68 32Q88 56 114 46 M18 46Q48 56 68 32Q88 8 114 18"/>${flower(42,32)}${flower(94,32)}`;
 return `<svg viewBox="0 0 640 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path stroke-width="2" d="M2 2H638V62H2Z"/><path d="M7 7H633V57H7Z"/><g>${wing}</g><g transform="translate(640 0) scale(-1 1)">${wing}</g><path d="M145 8H495Q511 8 511 24V40Q511 56 495 56H145Q129 56 129 40V24Q129 8 145 8Z"/><path d="M150 12H490M150 52H490"/></svg>`;
}
