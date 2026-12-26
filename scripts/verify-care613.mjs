import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=['nursery','experience'].map(name=>readFileSync(new URL('../src/modules/'+name+'.js',import.meta.url),'utf8')).join('\n');
function node(){
  const styles=new Set();
  return {dataset:{},value:'',textContent:'',disabled:false,children:[],
    classList:{toggle(k,b){if(b)styles.add(k);else styles.delete(k);},contains:k=>styles.has(k)},
    add(opt){if(!this.value)this.value=opt.value;},append(...ns){this.children.push(...ns);},
    appendChild(n){this.append(n);},replaceChildren(){this.children=[];this.value='';}};
}
const records=(n=80)=>Array.from({length:n},(_,i)=>({id:'p'+i,recordDate:i<20?'2026-12-20':'2026-12-19',
  title:'[육아] 기저귀',body:'08:00 · 소변',authorId:'A'}));
const page=(rows,args,revision)=>({posts:rows.slice(args.offset,args.offset+args.limit),revision,total:rows.length,
  nextOffset:Math.min(rows.length,args.offset+args.limit),hasMore:rows.length>args.offset+args.limit});
function world(){
  const nodes={},el=id=>nodes[id]||=node(),memory=new Map(),requests=[];
  const care={type:'수유',seq:0,owner:'fake',drafts:{},posts:[]};
  const state={session:{token:'fake'},nursery:care};
  let id=0;
  const c=vm.createContext({el,state,currentUserId:()=>'A',storageGet:k=>memory.get(k),
    storageSet(k,v){memory.set(k,v);return true;},removeDeviceDraft(k){memory.delete(k);return true;},
    text:(n,t)=>n.textContent=t,hide:n=>n.classList.toggle('hidden',true),show:n=>n.classList.toggle('hidden',false),
    document:{createElement:node,querySelectorAll:()=>[]},Option:function(k,v){this.value=v;},
    reactionButton:(cls,textContent,click)=>({textContent,click}),toast(){},loadHome:async()=>{},
    today:()=>'2026-12-26',calendarDay:Date.parse,uuid:()=>'test-'+(++id),navigator:{onLine:false},clearTimeout,
    async pagedRequest(op,args){requests.push(args);return c.getPage(args);},unwrap:x=>x,callApi:async()=>({postId:'posted'})});
  vm.runInContext(source,c);
  c.careNow=()=>'12:30';c.renderFamilyActions=()=>{};c.renderCareQueue=()=>{};
  c.getPage=args=>page([],args,'one');
  const sheet={scrollTop:0,querySelector:()=>({getBoundingClientRect:()=>({bottom:68})}),
    getBoundingClientRect:()=>({bottom:720})};
  el('nursery').querySelector=()=>sheet;
  el('careList').getBoundingClientRect=()=>({top:100});
  el('careFilter').value='기저귀';
  c.fillCare(care,null);
  return {c,state,care,el,sheet,requests};
}
test('two consecutive diaper saves keep the choice and only clear the submitted fields',async()=>{
  const {c,care,el}=world();
  c.switchCare(care,'기저귀');
  el('careDate').value='2026-12-18';el('careTime').value='09:30';
  el('careChoice').value='대변';el('careMemo').value='one';c.rememberCare();
  await c.saveCare();
  assert.equal(care.type,'기저귀');assert.equal(care.dirty,false);
  assert.equal(el('careChoice').value,'대변');assert.equal(el('careMemo').value,'');
  assert.equal(el('careDate').value,c.today());assert.equal(el('careTime').value,c.careNow());
  care.savedAt=0;await c.saveCare();
  const queue=Array.from(c.readCareQueue());
  assert.deepEqual(queue.map(r=>r.type),['기저귀','기저귀']);
  assert.deepEqual(queue.map(r=>r.payload.body),['09:30 · 대변\none','12:30 · 대변']);
  assert.notEqual(queue[0].id,queue[1].id);
});
test('another unsent draft only opens on its own tab and a reconnect keeps the list filter',async()=>{
  const {c,care,el,requests}=world();
  el('careValue').value='120';c.rememberCare();
  c.switchCare(care,'기저귀');await c.saveCare();
  assert.equal(care.type,'기저귀');assert.equal(el('careValue').value,'');
  assert.equal(c.readNursery().drafts['수유'].amount,'120');
  c.navigator.onLine=true;await c.flushCareQueue();
  assert.equal(c.readCareQueue().length,0);
  assert.equal(requests.at(-1).filters.query,'[육아] 기저귀');
  assert.equal(care.type,'기저귀');c.switchCare(care,'수유');
  assert.equal(el('careValue').value,'120');
});
test('a puree entry stays in grams after sharing, with no amount or hidden milk value copied',async()=>{
  const {c,care,el}=world();
  el('careValue').value='120';c.rememberCare();
  el('careChoice').value='이유식';c.rememberCare();
  el('careValue').value='40';c.rememberCare();await c.saveCare();
  assert.equal(care.feedUnit,'g');assert.equal(el('careValue').value,'');
  el('careChoice').value='분유';c.rememberCare();
  assert.equal(el('careValue').value,'');
});
for(const change of ['none','delete','insert','edit'])test('40 + 40 care page boundary with '+change,async()=>{
  const {c,care,requests}=world();
  const rows=records();let revision='a';
  c.getPage=args=>page(rows,args,revision);
  assert(await c.loadCare(care,false));
  if(change!=='none')revision='b';
  if(change==='delete')rows.shift();
  if(change==='insert')rows.unshift({...rows[0],id:'new'});
  if(change==='edit')rows[1]={...rows[1],body:'10:15 · 교체'};
  assert(await c.loadCare(care,true));
  assert.deepEqual(requests.map(r=>r.offset),change==='none'?[0,40]:[0,40,0,40]);
  const expected=rows.slice(0,80).sort((a,b)=>b.body.slice(0,5).localeCompare(a.body.slice(0,5)));
  assert.deepEqual(Array.from(care.posts),expected);
});
test('a constantly changing range leaves the last complete list and can be retried at its full depth',async()=>{
  const {c,care,requests,el}=world(),rows=records();
  c.getPage=args=>page(rows,args,String(requests.length));
  await c.loadCare(care,false);const first=care.posts;
  assert.equal(await c.loadCare(care,true),false);
  assert.equal(care.posts,first);assert.equal(care.retryCount,80);assert.equal(requests.length,6);
  assert.match(el('careMore').textContent,/다시 불러오기/);
  c.getPage=args=>page(rows,args,'stable');
  assert(await c.loadCare(care,true));assert.equal(care.posts.length,80);
  assert.equal(care.retryCount,0);assert.equal(el('careMore').classList.contains('hidden'),true);
});
test('late care results never overwrite another filter or account',async()=>{
  const {c,care,state,el}=world();
  let resolve;
  c.getPage=args=>new Promise(r=>{resolve=()=>r(page(records(),args,'a'));});
  const old=c.loadCare(care,false);
  el('careFilter').value='수면';c.getPage=args=>page([],args,'b');
  await c.loadCare(care,false);resolve();await old;
  assert.equal(care.posts.length,0);assert.equal(care.filter,'수면');
  c.getPage=args=>new Promise(r=>{resolve=()=>r(page(records(),args,'c'));});
  el('careFilter').value='기저귀';const pending=c.loadCare(care,false);
  state.session=null;resolve();await pending;assert.equal(care.posts.length,0);
});
test('same-day later clock beyond the first 40 is reflected without appending a partial page',async()=>{
  const {c,care,el}=world(),rows=records();
  rows.forEach(p=>p.recordDate='2026-12-19');rows[59].body='11:42 · 대변';
  c.getPage=args=>page(rows,args,'a');
  await c.loadCare(care,false);await new Promise(setImmediate);
  assert.match(el('careSummary').textContent,/11:42/);assert.equal(care.posts.length,40);
});
test('a home check only skips the extra scan for the same owner, revision and latest row',async()=>{
  for(const mismatch of ['none','owner','revision','id']){
    const {c,care,requests,state,el}=world(),rows=records();
    rows.forEach(p=>p.recordDate='2026-12-19');
    c.getPage=args=>page(rows,args,'a');
    state.careHome={token:mismatch==='owner'?'other':'fake',checked:{'기저귀':{
      revision:mismatch==='revision'?'old':'a',id:mismatch==='id'?'other':'p0'}}};
    await c.loadCare(care,false);
    assert.equal(requests.length,mismatch==='none'?1:2);
    assert.match(el('careSummary').textContent,/08:00 · 소변/);
  }
});
test('care list restores the next visible anchor if the first visible row was removed',()=>{
  const {c,el,sheet}=world();
  const row=(carePost,top)=>({dataset:{carePost},getBoundingClientRect:()=>({top,bottom:top+96})});
  const list=el('careList');sheet.scrollTop=600;
  list.getBoundingClientRect=()=>({top:-200});
  list.children=[row('a',45),row('b',141),row('c',237)];
  const restore=c.careListAnchor();
  list.children=[row('b',45),row('c',141)];restore();
  assert.equal(sheet.scrollTop,504);
});
