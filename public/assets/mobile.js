// Browser capabilities are best-effort: never block reading on an OS refusal.
// Quarter boundaries: Tanzil metadata v1.0, CC-BY, https://tanzil.net/docs/quran_metadata
// Numerical pairs extracted from the published quran-data.xml; no Quran text changed.
export const HIZB_QUARTERS=[[1,1],[2,26],[2,44],[2,60],[2,75],[2,92],[2,106],[2,124],[2,142],[2,158],[2,177],[2,189],[2,203],[2,219],[2,233],[2,243],[2,253],[2,263],[2,272],[2,283],[3,15],[3,33],[3,52],[3,75],[3,93],[3,113],[3,133],[3,153],[3,171],[3,186],[4,1],[4,12],[4,24],[4,36],[4,58],[4,74],[4,88],[4,100],[4,114],[4,135],[4,148],[4,163],[5,1],[5,12],[5,27],[5,41],[5,51],[5,67],[5,82],[5,97],[5,109],[6,13],[6,36],[6,59],[6,74],[6,95],[6,111],[6,127],[6,141],[6,151],[7,1],[7,31],[7,47],[7,65],[7,88],[7,117],[7,142],[7,156],[7,171],[7,189],[8,1],[8,22],[8,41],[8,61],[9,1],[9,19],[9,34],[9,46],[9,60],[9,75],[9,93],[9,111],[9,122],[10,11],[10,26],[10,53],[10,71],[10,90],[11,6],[11,24],[11,41],[11,61],[11,84],[11,108],[12,7],[12,30],[12,53],[12,77],[12,101],[13,5],[13,19],[13,35],[14,10],[14,28],[15,1],[15,50],[16,1],[16,30],[16,51],[16,75],[16,90],[16,111],[17,1],[17,23],[17,50],[17,70],[17,99],[18,17],[18,32],[18,51],[18,75],[18,99],[19,22],[19,59],[20,1],[20,55],[20,83],[20,111],[21,1],[21,29],[21,51],[21,83],[22,1],[22,19],[22,38],[22,60],[23,1],[23,36],[23,75],[24,1],[24,21],[24,35],[24,53],[25,1],[25,21],[25,53],[26,1],[26,52],[26,111],[26,181],[27,1],[27,27],[27,56],[27,82],[28,12],[28,29],[28,51],[28,76],[29,1],[29,26],[29,46],[30,1],[30,31],[30,54],[31,22],[32,11],[33,1],[33,18],[33,31],[33,51],[33,60],[34,10],[34,24],[34,46],[35,15],[35,41],[36,28],[36,60],[37,22],[37,83],[37,145],[38,21],[38,52],[39,8],[39,32],[39,53],[40,1],[40,21],[40,41],[40,66],[41,9],[41,25],[41,47],[42,13],[42,27],[42,51],[43,24],[43,57],[44,17],[45,12],[46,1],[46,21],[47,10],[47,33],[48,18],[49,1],[49,14],[50,27],[51,31],[52,24],[53,26],[54,9],[55,1],[56,1],[56,75],[57,16],[58,1],[58,14],[59,11],[60,7],[62,1],[63,4],[65,1],[66,1],[67,1],[68,1],[69,1],[70,19],[72,1],[73,20],[75,1],[76,19],[78,1],[80,1],[82,1],[84,1],[87,1],[90,1],[94,1],[100,9]];
export function hizbLabel(surah,ayah){
 let quarter=0;
 for(let i=0;i<HIZB_QUARTERS.length;i++){const [s,a]=HIZB_QUARTERS[i];if(s>surah||(s===surah&&a>ayah))break;quarter=i;}
 return `${['','¼ ','½ ','¾ '][quarter%4]}Hizb ${Math.floor(quarter/4)+1}`;
}
export function keepScreenAwake(nav=navigator,doc=document){
 let lock=null,pending=false;
 async function acquire(){
  if(doc.hidden||lock||pending||!nav.wakeLock)return;
  pending=true;
  try{const next=await nav.wakeLock.request('screen');
   if(doc.hidden){await next.release();return;}
   lock=next;next.addEventListener('release',()=>{if(lock===next)lock=null;});
  }catch{}finally{pending=false;}
 }
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden){const old=lock;lock=null;old?.release().catch(()=>{});}else acquire();});
 doc.addEventListener('pointerdown',acquire,{passive:true});
 acquire();return acquire;
}
export function librarySwipe(dx,dy,tab){
 if(Math.abs(dx)<60||Math.abs(dx)<Math.abs(dy)*1.5)return tab;
 return dx>0?'bookmarks':'surahs';
}
export function animateView(node,direction=1){
 if(!node||matchMedia('(prefers-reduced-motion: reduce)').matches||!node.animate)return;
 node.animate([{opacity:.45,transform:`translateX(${direction*16}px)`},{opacity:1,transform:'translateX(0)'}],{duration:220,easing:'ease-out'});
}
export async function enterFullscreen(doc=document){
 if(doc.fullscreenElement||!doc.fullscreenEnabled)return false;
 try{await doc.documentElement.requestFullscreen({navigationUI:'hide'});return true;}catch{return false;}
}
export async function leaveFullscreen(doc=document){
 if(doc.fullscreenElement)try{await doc.exitFullscreen();}catch{}
}

export function pageHizbLabels(verses){
 const starts=HIZB_QUARTERS.map(([s,a])=>{const v=verses.find(v=>v[0]===s&&v[1]===a);if(!v)throw Error('Missing hizb boundary');return v[4];});
 return Array.from({length:604},(_,i)=>{let q=0;while(q+1<starts.length&&starts[q+1]<=i+1)q++;return `${['','¼ ','½ ','¾ '][q%4]}Hizb ${Math.floor(q/4)+1}`;});
}
