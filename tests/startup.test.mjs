import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/assets/boot.js',import.meta.url),'utf8');
function boot(saved,blocked=false){
 const root={dataset:{boot:'loading'},removeAttribute(name){delete this.dataset[name.slice(5)]}};
 const nodes={bootStatus:{hidden:false},bootMessage:{textContent:''},bootRetry:{hidden:true}};
 const tasks=new Map();let id=0;
 const env={document:{documentElement:root,getElementById:id=>nodes[id]},localStorage:{getItem(){if(blocked)throw Error('blocked');return saved}},matchMedia:()=>({matches:true}),setTimeout(fn,ms){tasks.set(++id,{fn,ms});return id},clearTimeout(id){tasks.delete(id)},window:{}};
 vm.runInNewContext(source,env);return {env,root,nodes,tasks};
}
test('cold document conceals legacy controls before module execution',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/<html[^>]+data-boot="loading"/);
 assert.match(html,/html\[data-boot\] .shell,html\[data-boot\] .actions\{visibility:hidden!important/);
 assert.ok(html.indexOf('/assets/boot.js')<html.indexOf('type="module"'));
 assert.match(html,/id="surahLabel"><\/span>/);assert.match(html,/id="contextRef"><\/span>/);
});
test('saved theme applies before rendering; ready releases only after queued restoration',()=>{
 assert.equal(boot('paper').root.dataset.quranTheme,'paper');assert.equal(boot('paper').root.dataset.theme,'light');const b=boot('dark');assert.equal(b.root.dataset.theme,'dark');
 b.env.window.finishMuradzhaBoot();assert.equal(b.root.dataset.boot,'loading');
 [...b.tasks.values()].find(t=>t.ms===0).fn();
 assert.equal(b.root.dataset.boot,undefined);assert.equal(b.nodes.bootStatus.hidden,true);
 assert.ok(![...b.tasks.values()].some(t=>t.ms===10000));
});
test('blocked storage and stalled module offer retry without exposing default reader',()=>{
 const b=boot(null,true);assert.equal(b.root.dataset.theme,'dark');
 [...b.tasks.values()].find(t=>t.ms===10000).fn();
 assert.equal(b.nodes.bootRetry.hidden,false);assert.equal(b.root.dataset.boot,'loading');
 b.env.window.finishMuradzhaBoot();[...b.tasks.values()].find(t=>t.ms===0).fn();
 assert.equal(b.nodes.bootStatus.hidden,true);
});

function updateHarness(controlled=true){
 const body=readFileSync(new URL('../public/assets/app.js',import.meta.url),'utf8');
 const sw=new EventTarget(),doc=new EventTarget(),win=new EventTarget();
 doc.readyState='complete';doc.hidden=false;
 const log=[],queue=[];
 sw.controller=controlled?{}:null;
 sw.register=async(path,config)=>{
  log.push(path,config.updateViaCache);
  return {update:async()=>{log.push('check');}};
 };
 const env={navigator:{serviceWorker:sw,onLine:true},location:{protocol:'https:',reload(){log.push('reload');}},window:win,document:doc,
  save(){log.push('saved');},setTimeout(fn){queue.push(fn)},libraryReady:true,mushaf:{busy:false},downloadRunning:false,activeDialog:null,navigating:false,loadingController:null};
 vm.runInNewContext(body.slice(body.indexOf("if('serviceWorker' in navigator")),env);
 return {log,queue,env,doc,sw,win};
}
test('online update saves progress before a single reload, defers while downloading or reading a translation',async()=>{
 const {log,queue,env,doc,sw,win}=updateHarness();await new Promise(r=>setImmediate(r));
 win.dispatchEvent(new Event('online'));assert.deepEqual(log,['/sw.js','none','check']);
 env.downloadRunning=true;
 sw.dispatchEvent(new Event('controllerchange'));sw.dispatchEvent(new Event('controllerchange'));
 assert.equal(queue.length,1);env.downloadRunning=false;env.activeDialog='ayahSheet';
 queue.shift()();assert.equal(queue.length,1);assert.ok(!log.includes('reload'));
 doc.hidden=true;env.activeDialog=null;queue.shift()();assert.ok(!log.includes('reload'));
 doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
 assert.deepEqual(log.slice(-2),['saved','reload']);
});
test('initial worker claiming a page never creates a reload loop',()=>{
 const {log,sw}=updateHarness(false);
 sw.dispatchEvent(new Event('controllerchange'));
 assert.ok(!log.includes('reload'));
});
