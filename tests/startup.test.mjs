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
 const bootTag=html.match(/<script src="(\/assets\/(?:boot|build\/boot-[a-f0-9]+)\.js)"><\/script>/);
 assert.ok(bootTag,'Startup script must be present');
 assert.ok(html.indexOf(bootTag[0])<html.indexOf('type="module"'));
 assert.ok(readFileSync(new URL('../public'+bootTag[1],import.meta.url)).length>0);
 assert.match(html,/id="surahLabel"><\/span>/);assert.match(html,/id="contextRef"><\/span>/);
});
test('saved theme applies before rendering; ready releases only after queued restoration',()=>{
 const b=boot('dark');assert.equal(b.root.dataset.theme,'dark');
 b.env.window.finishMuradzhaBoot();assert.equal(b.root.dataset.boot,'loading');
 [...b.tasks.values()].find(t=>t.ms===0).fn();
 assert.equal(b.root.dataset.boot,undefined);assert.equal(b.nodes.bootStatus.hidden,true);
 assert.ok(![...b.tasks.values()].some(t=>t.ms===20000));
});
test('blocked storage and stalled module offer retry without exposing default reader',()=>{
 const b=boot(null,true);assert.equal(b.root.dataset.theme,'dark');
 [...b.tasks.values()].find(t=>t.ms===20000).fn();
 assert.equal(b.nodes.bootRetry.hidden,false);assert.equal(b.root.dataset.boot,'loading');
 b.env.window.finishMuradzhaBoot();[...b.tasks.values()].find(t=>t.ms===0).fn();
 assert.equal(b.nodes.bootStatus.hidden,true);
});
