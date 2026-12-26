// Run the actual worker in a virtual clock. No browser profile, cache or network is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const code=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const version=code.match(/var CACHE = 'ilkong-shell-v([\d.]+)'/)[1];
const scope='https://local.invalid/ilkong-web/';
const next='99.1.0';
const html=v=>'<html><head><meta name="ilkong-release-version" content="'+v+'"></head><body>offline</body></html>';
const page=(v,body=html(v))=>({status:200,type:'basic',redirected:false,version:v,clone:()=>({text:()=>Promise.resolve(body)})});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){
  let resolve,reject;
  const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}
function device({empty=false,readFails=false,writeFails=false,readGate}={}){
  const timers=new Map(),events={},messages=[],writes=[],requests=[];
  let now=0,id=0,activated=false;
  let saved=empty?undefined:new Response(html(version),{headers:{'X-Ilkong-Release':version}});
  const cache={
    add:async()=>{},
    match:async key=>{
      assert.equal(key,scope+'index.html');
      if(readFails)throw Error('No local storage');
      if(readGate)await readGate.promise;
      return saved;
    },
    put:async(key,response)=>{
      assert.equal(key,scope+'index.html');
      if(writeFails)throw Error('Storage full');
      saved=response;
      writes.push(response.headers.get('X-Ilkong-Release'));
    }
  };
  const runtime={
    URL,Response,Promise,
    Request:class {constructor(url){this.url=new URL(url,scope).href;}},
    setTimeout(fn,ms){timers.set(++id,{fn,at:now+ms});return id;},
    clearTimeout(timer){timers.delete(timer);},
    self:{
      registration:{scope},location:{origin:new URL(scope).origin},
      skipWaiting(){activated=true;},
      addEventListener:(name,fn)=>events[name]=fn,
      clients:{
        matchAll:async()=>[scope+'?open=editor',scope+'index.html',scope+'../other/'].map((url,index)=>({
          url:new URL(url).href,
          navigate:()=>assert.fail('An update must not navigate a live editor'),
          postMessage:data=>messages.push([index,JSON.parse(JSON.stringify(data))])
        }))
      }
    },
    caches:{open:async()=>cache},
    fetch:request=>{
      assert.ok(request.url.startsWith(scope));
      const task=deferred();requests.push(task);return task.promise;
    }
  };
  vm.runInNewContext(code,runtime);
  async function tick(ms){
    await flush();
    const end=now+ms;
    while(true){
      const target=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];
      if(!target)break;
      const [key,timer]=target;timers.delete(key);now=timer.at;timer.fn();await flush();
    }
    now=end;
  }
  function open(path='',method='GET'){
    const pending=[],state={};
    const index=requests.length;
    events.fetch({
      request:{method,url:new URL(path,scope).href,mode:'navigate'},
      waitUntil:task=>pending.push(task),
      respondWith:task=>{state.job=task.then(value=>state.answer=value);}
    });
    return Object.assign(state,{network:requests[index],finish:async()=>{await state.job;await Promise.all(pending);}});
  }
  async function install(response){
    let job;events.install({waitUntil:p=>job=p});
    await flush();requests.at(-1).resolve(response);await job;
  }
  return {open,install,activated:()=>activated,tick,timers,messages,writes,saved:()=>saved,requests};
}

test('install accepts a complete matching screen and rejects a truncated page, a portal and the wrong build',async()=>{
  for(const candidate of [page(version,html(version).slice(0,-7)),page(version,'portal'),page(next),{...page(version),redirected:true}]){
    const d=device(),original=d.saved();
    await assert.rejects(d.install(candidate),/Incomplete application/);
    assert.equal(d.activated(),false);assert.equal(d.saved(),original);
  }
  const d=device({empty:true});await d.install(page(version));
  assert.equal(d.activated(),true);assert.deepEqual(d.writes,[version]);
  assert.equal(await d.saved().text(),html(version));
});
test('root and index share the 550ms grace period and a timely response still wins',async()=>{
  for(const path of ['?updated='+version,'index.html?from=app']){
    const d=device(),view=d.open(path);
    await d.tick(549);assert.equal(view.answer,undefined);
    view.network.resolve(page(next));await view.finish();
    assert.equal(view.answer.version,next);assert.equal(d.timers.size,0);
    assert.deepEqual(d.messages,[]);assert.deepEqual(d.writes,[next]);
    const slow=d.open(path);
    await d.tick(549);assert.equal(slow.answer,undefined);
    await d.tick(1);assert.equal(slow.answer,d.saved());
    slow.network.resolve(page(next));await slow.finish();
    assert.deepEqual(d.writes,[next]);assert.equal(d.messages.length,0);
  }
});
test('a stalled HTML body yields the saved page, then a valid update sends only a version inside this app',async()=>{
  const d=device(),draft=d.open('index.html?open=editor'),body=deferred(),original=d.saved();
  draft.network.resolve(page(next,body.promise));await d.tick(550);
  assert.equal(draft.answer,original);assert.equal(d.timers.size,0);assert.deepEqual(d.messages,[]);
  body.resolve(html(next));await draft.finish();
  assert.deepEqual(d.messages,[0,1].map(index=>[index,{kind:'ilkong-shell',version:next}]));
  assert.equal(draft.answer,original);
  const restart=d.open();restart.network.reject(Error('offline'));await restart.finish();
  assert.equal(await restart.answer.text(),html(next));
});
test('no saved copy or disabled storage preserves the full first-load deadline',async()=>{
  for(const opts of [{empty:true},{readFails:true}]){
    const d=device(opts),view=d.open();
    await d.tick(19999);assert.equal(view.answer,undefined);
    view.network.resolve(page(version));await view.finish();
    assert.equal(view.answer.version,version);assert.equal(d.timers.size,0);
  }
  const d=device({empty:true}),view=d.open();
  await d.tick(20000);assert.equal(view.answer.status,503);
  assert.match(await view.answer.text(),/다시 열기/);
  view.network.reject(Error('offline'));await view.finish();
});
test('refresh retains its own deadline, other origins and writes are never intercepted',async()=>{
  const d=device(),view=d.open('refresh.html');
  await d.tick(7999);assert.equal(view.answer,undefined);
  await d.tick(1);assert.equal(view.answer,d.saved());
  view.network.resolve(page(next));await view.finish();
  assert.deepEqual(d.writes,[]);assert.deepEqual(d.messages,[]);
  assert.equal(d.open('https://api.invalid/path').job,undefined);
  assert.equal(d.open('','POST').job,undefined);assert.equal(d.requests.length,1);
});
test('late failures and partial HTML leave the original cache and active window untouched',async()=>{
  for(const response of [page(next,html(next).slice(0,-20)),page(next,'login'),{...page(next),redirected:true},{status:503},page(next)]){
    const d=device({writeFails:response.version===next&&response.clone&&await response.clone().text()===html(next)}),view=d.open(),original=d.saved();
    await d.tick(550);view.network.resolve(response);await view.finish();
    assert.equal(view.answer,original);assert.equal(d.saved(),original);assert.deepEqual(d.messages,[]);
  }
});
test('an older late response cannot replace a newer copy or post a stale update',async()=>{
  const d=device(),first=d.open(),second=d.open('index.html');
  await d.tick(550);second.network.resolve(page('99.10.0'));await second.finish();
  first.network.resolve(page('99.9.0'));await first.finish();
  assert.deepEqual(d.writes,['99.10.0']);assert.equal(d.messages.length,2);
  assert.equal(await d.saved().text(),html('99.10.0'));
});
test('a fast but stale index never replaces the installed screen after an update',async()=>{
  for(const path of ['', '?updated='+version,'index.html?from=app']){
    const d=device(),saved=d.saved(),view=d.open(path);
    await d.tick(150);view.network.resolve(page('6.13.0'));await view.finish();
    assert.equal(view.answer,saved);assert.equal(d.timers.size,0);
    assert.deepEqual(d.writes,[]);assert.deepEqual(d.messages,[]);
  }
});
test('selection compares numeric major, minor and patch, and keeps an equal network result',async()=>{
  const d=device();
  for(const [from,to] of [['99.10.11','99.10.9'],['99.10.11','99.9.22'],['100.0.0','99.10.11']]){
    const newer=d.open();newer.network.resolve(page(from));await newer.finish();
    assert.equal(newer.answer.version,from);
    const saved=d.saved(),stale=d.open('index.html');
    stale.network.resolve(page(to));await stale.finish();
    assert.equal(stale.answer,saved);assert.equal(d.saved(),saved);
  }
  assert.deepEqual(d.writes,['99.10.11','100.0.0']);
  assert.deepEqual(d.messages,[]);
});
test('missing or unreadable storage never delays even a valid earlier screen',async()=>{
  for(const opts of [{empty:true},{readFails:true}]){
    const d=device(opts),view=d.open();
    view.network.resolve(page('6.13.0'));await d.tick(0);
    assert.equal(view.answer.version,'6.13.0');assert.equal(d.timers.size,0);await view.finish();
  }
});
test('a blocked storage read does not delay a current or newer network screen',async()=>{
  for(const v of [version,next]){
    const gate=deferred(),d=device({readGate:gate}),view=d.open();
    view.network.resolve(page(v));await d.tick(0);
    assert.equal(view.answer.version,v);assert.equal(d.timers.size,0);
    gate.resolve();await view.finish();
  }
});
test('a known older screen waits only for the remainder of the 550ms grace period',async()=>{
  for(const recovered of [true,false]){
    const gate=deferred(),d=device({readGate:gate}),view=d.open('?updated='+version);
    await d.tick(150);view.network.resolve(page('6.13.0'));
    await d.tick(399);assert.equal(view.answer,undefined);
    if(recovered){gate.resolve();await d.tick(0);assert.equal(view.answer,d.saved());}
    else{await d.tick(1);assert.equal(view.answer.version,'6.13.0');gate.resolve();}
    await view.finish();assert.deepEqual(d.writes,[]);assert.deepEqual(d.messages,[]);
    assert.equal(d.timers.size,0);
  }
});
