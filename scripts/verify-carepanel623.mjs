import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync(new URL('../src/modules/carepanel.js',import.meta.url),'utf8');
function fixture(){
  const nodes={},calls=[],shown=[],c={owner:'mock'},p={phase:'BORN',birthDate:'2024-01-01'};
  const state={nursery:c,session:{token:'mock'},home:{app:{pregnancy:p}}};
  function el(id){
    return nodes[id]??={children:[],attrs:{},off:false,replaceChildren(...kids){this.children=kids;},append(child){this.children.push(child);},
      setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},classList:{contains:()=>nodes[id].off,toggle:(_,v)=>{nodes[id].off=v;}}};
  }
  let now='2024-03-10';
  const ctx=vm.createContext({el,state,navigator:{onLine:true},today:()=>now,calendarDay:v=>Date.parse(v+'T00:00Z')/86400000,
    hide:x=>{x.off=true;},show:x=>{x.off=false;},careWaiting:()=>0,careCurrent:n=>n===state.nursery&&n.owner===state.session?.token,
    duoNode:(tag,text)=>({tag,text,setAttribute(){}}),duoButton:(text,onclick)=>({text,onclick}),
    pagedRequest:(op,args)=>new Promise((resolve,reject)=>calls.push({op,args,resolve,reject})),
    renderGrowth623:(_,rows,birth)=>shown.push({kind:'growth',rows,birth}),
    renderLife623:(_,rows,birth,end)=>shown.push({kind:'life',rows,birth,end})});
  vm.runInContext(code,ctx);
  ctx.bindCarePanel623();ctx.careSync623(true);
  return {c,ctx,calls,p,shown,state,el,root:el('carePanel623'),roll:v=>now=v};
}
const page=(posts,total=posts.length,revision='r1',offset=0)=>({total,revision,posts,hasMore:offset+posts.length<total,nextOffset:offset+posts.length});
const growth=(id='mock')=>({id,recordDate:'2024-03-04',title:'[육아] 성장',body:'09:55 · 4kg\n[측정] 병원 · 누운 키 · 머리둘레 36cm\nNOT-FOR-COMPARISON',authorId:'NOT-FOR-COMPARISON'});
const next=()=>new Promise(r=>setImmediate(r));
test('no comparison requests without explicit opening and a valid birth date; clears when birth date goes away',async()=>{
  const f=fixture();
  assert.equal(f.calls.length,0);
  for(const p of [{phase:'PREGNANCY'},{phase:'BORN',birthDate:''},{phase:'BORN',birthDate:'2024-03-11'},{birthDate:'2024-01-01',valid:false}]){
    Object.assign(f.p,p);f.ctx.careSync623(false);f.el('openGrowth623').onclick();f.el('openLife623').onclick();
    assert.ok(f.el('careTools623').off);assert.ok(f.root.off);assert.equal(f.calls.length,0);
  }
});
test('all pages collected with absolute offsets, single series, discard notes and other content',async()=>{
  const f=fixture(),job=f.ctx.careOpen623('growth');
  const first=Array.from({length:50},(_,i)=>growth('f'+i));
  assert.equal(f.calls[0].op,'search_posts');
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[0].args)),{filters:{query:'[육아] 성장',from:'2024-01-01',to:'2024-03-10'},offset:0,limit:50});
  f.calls[0].resolve(page(first,54));await next();
  assert.equal(f.shown.length,0);assert.equal(f.calls[1].args.offset,50);
  f.calls[1].resolve(page([{...growth('a'),title:'임의의 글'},{...growth('b'),status:'삭제'},{...growth('c'),recordDate:'2023-02-01'},
    {...growth('d'),body:'10:23 · 3kg\nNOT-FOR-COMPARISON'}],54,'r1',50));await job;
  assert.equal(f.shown[0].rows.length,51);
  assert.equal(f.shown[0].rows[0].body,'09:55 · 4kg\n[측정] 병원 · 누운 키 · 머리둘레 36cm');
  assert.ok(!JSON.stringify(f.shown).includes('NOT-FOR-COMPARISON'));
});
test('KST date window includes leap day and today for sleep, clips at birth, excludes care memo',async()=>{
  const f=fixture(),job=f.ctx.careOpen623('life');
  assert.equal(f.calls[0].args.filters.from,'2024-02-25');
  assert.equal(f.calls[0].args.filters.to,'2024-03-10');
  f.calls[0].resolve(page([{...growth('s'),title:'[육아] 수면',body:'01:20 · 120분\nNOTE'},growth()]));await job;
  assert.equal(f.shown[0].rows.length,1);assert.equal(f.shown[0].rows[0].body,'01:20 · 120분');
  f.p.birthDate='2024-03-06';f.ctx.careSync623(false);assert.ok(f.root.off);
  const newer=f.ctx.careOpen623('life');assert.equal(f.calls[1].args.filters.from,'2024-03-06');f.calls[1].resolve(page([]));await newer;
});
test('switching reports, closing and logout ignore late paged responses',async()=>{
  const f=fixture(),a=f.ctx.careOpen623('growth'),b=f.ctx.careOpen623('life');
  f.calls[0].resolve(page([growth()],2));await a;
  f.calls[1].resolve(page([]));await b;assert.deepEqual(f.shown.map(x=>x.kind),['life']);
  f.ctx.careOpen623('life');assert.equal(f.root.off,true);
  const late=f.ctx.careOpen623('growth');f.state.session=null;f.ctx.careHide623();f.calls[2].resolve(page([growth()]));await late;
  assert.equal(f.shown.length,1);assert.equal(f.root.children.length,0);
});
test('if records change, restart once without mixing two revisions',async()=>{
  const f=fixture(),work=f.ctx.careOpen623('growth');
  f.calls[0].resolve(page([growth('old')],2));await next();
  f.calls[1].resolve(page([growth('x')],2,'r2',1));await next();
  assert.equal(f.calls[2].args.offset,0);f.calls[2].resolve(page([growth('latest')],1,'r2'));await work;
  assert.equal(f.shown[0].rows.length,1);assert.equal(f.shown[0].rows[0].id,'latest');
});
test('failed or malformed pages show retry and never a partial summary',async()=>{
  for(const bad of [page([growth(),growth()]),page([],1),{posts:[]},{...page([growth()],2),nextOffset:4}]){
    const f=fixture(),work=f.ctx.careOpen623('growth');
    f.calls[0].resolve(bad);await next();if(f.calls[1])f.calls[1].resolve(bad);await work;
    assert.equal(f.shown.length,0);assert.equal(f.root.children[1].id,'cgRetry623');
    f.root.children[1].onclick();f.calls.at(-1).resolve(page([growth()]));await next();assert.equal(f.shown.length,1);
  }
});
test('offline, re-login, hiding the sheet and midnight cannot show stale results',async()=>{
  const f=fixture();f.ctx.navigator.onLine=false;
  f.ctx.careOpen623('life');assert.equal(f.calls.length,0);assert.equal(f.root.children[1].id,'cgRetry623');
  for(const edit of [ff=>ff.state.session.token='other',ff=>ff.el('nursery').off=true,ff=>ff.roll('2024-03-11'),ff=>ff.p.phase='PREGNANCY']){
    const g=fixture(),late=g.ctx.careOpen623('life');edit(g);g.calls[0].resolve(page([]));await late;
    assert.equal(g.shown.length,0);
  }
});
