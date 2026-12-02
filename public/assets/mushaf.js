// QPC V1 glyphs are edition-specific. Never render them with a fallback font.
export function makeSteps(index,{surah,from,to,mode,dir}){
 const steps=[];
 for(const v of index.verses){
  if(v[0]!==surah||v[1]<from||v[1]>to)continue;
  // Split at physical page boundaries so an ayah spanning pages is not skipped.
  for(let p=v[4];p<=v[5];p++){
   const page=index.pages[p-1],lo=Math.max(v[2],page.first),hi=Math.min(v[3]-1,page.last);
   if(lo>hi)continue; // An isolated ayah marker is shown with its page, not a recall step.
   const size=mode==='verse'?hi-lo+1:mode==='word'?1:5;
   for(let id=lo;id<=hi;id+=size)steps.push({lo:id,hi:Math.min(hi,id+size-1),verse:v[1],page:p});
  }
 }
 return dir===-1?steps.reverse():steps;
}
export function spreadPages(page){const right=page%2===1?page:page-1;return {right,left:right+1};}
export class MushafReader{
 constructor({index,viewport,page,footer,status,onChange,names}){
  Object.assign(this,{index,viewport,node:page,footer,status,onChange,names});
  this.steps=[];this.position=0;this.visible=new Set();this.pages=new Map();this.fonts=new Map();this.generation=0;this.active=false;this.busy=false;this.page=564;this.all=false;this.history=[];
  this.companion=document.createElement('div');this.companion.className='qpc-page qpc-companion';this.companion.lang='ar';this.companion.dir='rtl';this.companion.hidden=true;viewport.append(this.companion);
  this.landscape=matchMedia('(orientation: landscape)');
  this.landscape.addEventListener('change',()=>{if(this.active)this.render()});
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
 setActive(value){this.active=value;if(!value){this.generation++;this.busy=false;this.viewport.hidden=true;this.footer.hidden=true;this.status.hidden=true}else{this.viewport.hidden=false;this.footer.hidden=false}}
 next(){if(this.busy)return;if(this.all){if(this.page<this.lastPage){this.page++;this.render()}return}if(this.position>=this.steps.length)return;this.history.push(this.page);const s=this.steps[this.position++];for(let i=s.lo;i<=s.hi;i++)this.visible.add(i);this.page=s.page;this.render()}
 back(){if(this.busy)return;if(this.all){if(this.page>this.firstPage){this.page--;this.render()}return}if(!this.position)return;const s=this.steps[--this.position];for(let i=s.lo;i<=s.hi;i++)this.visible.delete(i);this.page=this.history.pop()??this.page;this.render()}
 toggleAll(){if(this.busy)return;if(!this.all){this.savedPage=this.page;this.all=true}else{this.all=false;this.page=this.savedPage}this.render()}
 get firstPage(){return Math.min(...this.steps.map(s=>s.page))}
 get lastPage(){return Math.max(...this.steps.map(s=>s.page))}
 get verse(){return (this.steps[Math.max(0,this.position-1)]||this.steps[0])?.verse||1}
 get canBack(){return !this.busy&&(this.all?this.page>this.firstPage:this.position>0)}
 get canNext(){return !this.busy&&(this.all?this.page<this.lastPage:this.position<this.steps.length)}
 async loadPage(p){
  const info=this.index.pages[p-1];let data=this.pages.get(p);
  if(!data){const r=await fetch(info.path,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Page unavailable');data=await r.json();if(data.page!==p||data.font!==info.font)throw Error('Page data mismatch');this.pages.set(p,data);if(this.pages.size>8)this.pages.delete(this.pages.keys().next().value)}
  let face=this.fonts.get(p);
  if(!face){face=new FontFace('QPCv1_'+p+'_'+info.font.split('-').at(-1).split('.')[0],`url("${info.font}")`,{style:'normal',weight:'400'});await face.load();document.fonts.add(face);this.fonts.set(p,face)}
  return {data,face};
 }
 drawPage(node,page,data,face){
 const previousPage=node.dataset.page;const previous=new Set([...node.querySelectorAll('.qpc-word.revealed')].map(n=>Number(n.dataset.word)));
   const fragment=document.createDocumentFragment();const fontSize=640/data.widthEm;
   for(let n=1;n<=15;n++){
    const l=data.lines.find(l=>l.number===n),line=document.createElement('div');line.className='qpc-line';
    if(!l){fragment.append(line);continue}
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
      const outside=surah!==this.config.surah||ayah<this.config.from||ayah>this.config.to;
      // Adjacent surahs remain visible for spatial context; only selected practice is concealed.
      const shown=outside||this.all||(marker?this.visible.has(id-1):this.visible.has(id));
      span.className='qpc-word'+(marker?' qpc-marker':'')+(shown?' revealed':'');span.dataset.word=id;span.textContent=glyph;span.style.width=width*fontSize+'px';
      span.setAttribute('aria-hidden',String(!shown));if(shown)span.setAttribute('aria-label',marker?`End of verse ${surah}:${ayah}`:`${surah}:${ayah}, word ${word}`);
      if(shown&&!marker&&!outside&&!previous.has(id)&&String(page)===previousPage)span.classList.add('enter-word');line.append(span);
     }
    }
    fragment.append(line);
   }
   node.replaceChildren(fragment);node.dataset.page=String(page);node.style.setProperty('--ornament',`url("${this.index.ornament}")`);

 }
 async render(){
  if(!this.active)return;const generation=++this.generation;this.busy=true;this.node.style.opacity='0';this.companion.style.opacity='0';this.node.setAttribute('aria-busy','true');this.status.hidden=false;this.status.textContent='Loading page…';this.onChange(this);
  try{
   const spread=this.landscape.matches,{right,left}=spreadPages(this.page),other=this.page===right?left:right;
   const [primary,adjacent]=await Promise.all([this.loadPage(this.page),spread?this.loadPage(other):Promise.resolve(null)]);
   const {data,face}=primary;if(generation!==this.generation||!this.active)return;
   const previousPage=this.node.dataset.page;const previous=new Set([...this.node.querySelectorAll('.qpc-word.revealed')].map(n=>Number(n.dataset.word)));
   this.drawPage(this.node,this.page,data,face);
   this.companion.hidden=!spread;
   if(spread)this.drawPage(this.companion,other,adjacent.data,adjacent.face);
   const isRight=this.page%2===1;this.footer.innerHTML=`<span class="page-side">${isRight?'':bookIcon(false)}</span><span>${this.page}</span><span class="page-side">${isRight?bookIcon(true):''}</span>`;this.footer.setAttribute('aria-label',`Page ${this.page}, ${isRight?'right':'left'}`);
   if(spread){
    this.footer.replaceChildren();this.footer.classList.add('spread-footer');
    for(const p of [left,right]){const b=document.createElement('button');b.type='button';b.textContent=String(p);b.setAttribute('aria-label',`Select page ${p}`);b.setAttribute('aria-current',String(p===this.page));b.onclick=()=>this.viewport.dispatchEvent(new CustomEvent('mushafselect',{detail:p}));this.footer.append(b)}
   }else this.footer.classList.remove('spread-footer');
   this.companion.style.opacity='1';
   this.status.hidden=true;this.busy=false;this.node.style.opacity='1';this.node.setAttribute('aria-busy','false');this.fit();this.onChange(this);
   if(previousPage!==String(this.page)&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&this.viewport.animate)this.viewport.animate([{opacity:.5},{opacity:1}],{duration:220,easing:'ease-out'});
   this.followReading(previousPage);
   // Bound decoded-font memory; HTTP/SW cache retains the downloaded bytes.
   while(this.fonts.size>6){const k=[...this.fonts.keys()].find(k=>k!==this.page&&(!spread||k!==other));document.fonts.delete(this.fonts.get(k));this.fonts.delete(k)}
  }catch(error){
   if(generation!==this.generation||!this.active)return;this.busy=false;this.companion.replaceChildren();this.node.replaceChildren();this.footer.replaceChildren();this.status.replaceChildren();
   const label=document.createElement('span');label.textContent='The page or its font could not be loaded. Connect and retry. ';
   const retry=document.createElement('button');retry.type='button';retry.textContent='Retry';retry.onclick=()=>this.render();this.status.append(label,retry);this.onChange(this);
  }
 }
 followReading(previousPage){
  const changed=previousPage&&String(this.page)!==previousPage;
  if(this.landscape?.matches){this.lastRenderedPosition=this.position;return;}
  const moved=this.lastRenderedPosition!==undefined&&this.lastRenderedPosition!==this.position;
  this.lastRenderedPosition=this.position;
  if(matchMedia('(max-width:767px)').matches||(!changed&&!moved))return;
  const behavior=matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
  if(changed){window.scrollTo({top:Math.max(0,this.viewport.getBoundingClientRect().top+window.scrollY-20),behavior});return}
  if(this.all)return;
  const step=this.steps[Math.max(0,this.position-1)];
  const target=step&&this.node.querySelector(`[data-word="${step.hi}"]`);
  if(!target)return;
  const rect=target.getBoundingClientRect();
  const bottom=document.querySelector('.actions').getBoundingClientRect().top-20;
  if(rect.top<20||rect.bottom>bottom)window.scrollTo({top:Math.max(0,window.scrollY+rect.top-40),behavior});
 }
 fit(){
  if(!this.active)return;const width=this.viewport.clientWidth;let scale=width/640,available=0;
  const mobile=matchMedia('(pointer: coarse)').matches;
  const viewHeight=window.visualViewport?.height||innerHeight;
  if(this.landscape?.matches){
   const gap=24,half=(width-gap)/2,top=this.viewport.getBoundingClientRect().top;
   const nav=document.querySelector('.actions').getBoundingClientRect().height;
   const height=Math.max(180,viewHeight-Math.max(0,top)-nav-64);
   scale=Math.min(half/640,height/1110);
   for(const node of [this.node,this.companion]){
    const right=Number(node.dataset.page)%2===1;
    node.style.transform=`scale(${scale})`;node.style.left=((right?half+gap:0)+(half-640*scale)/2)+'px';
   }
   this.viewport.classList.add('mushaf-spread');this.viewport.style.height=1110*scale+'px';return;
  }
  this.viewport.classList.remove('mushaf-spread');
  if(mobile||matchMedia('(max-width:767px)').matches){const top=this.viewport.getBoundingClientRect().top+window.scrollY;const vh=viewHeight;const nav=document.querySelector('.actions').getBoundingClientRect().height;available=Math.max(120,vh-top-nav-66);scale=Math.min(scale,available/1110)}
  this.node.style.transform=`scale(${scale})`;this.node.style.left=(width-640*scale)/2+'px';this.viewport.style.height=Math.max(1110*scale,available)+'px';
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
