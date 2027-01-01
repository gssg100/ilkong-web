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
    unwrap:r=>r,callApi:(op,args)=>new Promise((resolve,reject)=>calls.push({op,args,resolve,reject})),
    renderGrowth623:(_,rows,birth)=>shown.push({kind:'growth',rows,birth}),
    renderLife623:(_,rows,birth,end)=>shown.push({kind:'life',rows,birth,end})});
  vm.runInContext(code,ctx);
  ctx.bindCarePanel623();ctx.careSync623(true);
  return {c,ctx,calls,p,shown,state,el,root:el('carePanel623'),roll:v=>now=v};
}
const page=(mode,rows=[],revision='r1',birth='2024-01-01')=>({mode,rows,revision,total:rows.length,birth,asOf:'2024-03-10'});
const growth=(body='09:55 · 4kg\n[측정] 병원 · 누운 키 · 머리둘레 36cm')=>['2024-03-04',0,body];
const next=()=>new Promise(r=>setImmediate(r));
const changed=()=>Object.assign(Error('retry'),{code:'CONFLICT'});
test('no comparison requests without explicit opening and a valid birth date; clears when birth date goes away',async()=>{
  const f=fixture();
  assert.equal(f.calls.length,0);
  for(const p of [{phase:'PREGNANCY'},{phase:'BORN',birthDate:''},{phase:'BORN',birthDate:'2024-03-11'},{birthDate:'2024-01-01',valid:false}]){
    Object.assign(f.p,p);f.ctx.careSync623(false);f.el('openGrowth623').onclick();f.el('openLife623').onclick();
    assert.ok(f.el('careTools623').off);assert.ok(f.root.off);assert.equal(f.calls.length,0);
  }
});
test('one projection request for 0, 50, 51, 301 or 1000 growth rows and no association data',async()=>{
  for(const n of [0,50,51,301,1000]){
    const f=fixture(),work=f.ctx.careOpen623('growth');
    assert.equal(f.calls[0].op,'apiCareSeriesV648');
    assert.deepEqual(Array.from(f.calls[0].args),['mock','growth']);
    f.calls[0].resolve(page('growth',Array.from({length:n},()=>growth())));await work;
    assert.equal(f.calls.length,1);assert.equal(f.shown[0].rows.length,n);
    if(n)assert.deepEqual({...f.shown[0].rows[0]},{recordDate:growth()[0],title:'[육아] 성장',body:growth()[2]});
  }
});
test('KST life window includes leap day, wake-up today, and a placeholder for unreadable values',async()=>{
  const f=fixture(),job=f.ctx.careOpen623('life');
  assert.deepEqual(Array.from(f.calls[0].args),['mock','life']);
  f.calls[0].resolve(page('life',[['2024-03-10',3,'01:20 · 120분'],['2024-02-29',2,''],['2024-02-25',1,'09:00 · 분유']]));await job;
  assert.equal(f.shown[0].rows.length,3);
  assert.deepEqual(Array.from(f.shown[0].rows,r=>r.title),['[육아] 수면','[육아] 기저귀','[육아] 수유']);
  f.p.birthDate='2024-03-06';f.ctx.careSync623(false);assert.ok(f.root.off);
  const newer=f.ctx.careOpen623('life');f.calls[1].resolve(page('life',[['2024-03-05',1,'']],'r2',f.p.birthDate));await newer;
  assert.equal(f.shown.length,1);assert.equal(f.root.children[1].id,'cgRetry623');
});
test('switching reports, closing and logout ignore late results without reissuing',async()=>{
  const f=fixture(),a=f.ctx.careOpen623('growth'),b=f.ctx.careOpen623('life');
  f.calls[0].reject(changed());await a;
  f.calls[1].resolve(page('life'));await b;assert.deepEqual(f.shown.map(x=>x.kind),['life']);
  f.ctx.careOpen623('life');assert.equal(f.root.off,true);
  const late=f.ctx.careOpen623('growth');f.state.session=null;f.ctx.careHide623();f.calls[2].resolve(page('growth',[growth()]));await late;
  assert.equal(f.shown.length,1);assert.equal(f.root.children.length,0);
});
test('if records change, retry only once without mixing revisions',async()=>{
  for(const fail of [true,false]){
    const f=fixture(),work=f.ctx.careOpen623('growth');
    f.calls[0].reject(changed());await next();assert.equal(f.shown.length,0);
    if(fail)f.calls[1].reject(changed());
    else f.calls[1].resolve(page('growth',[growth()],'r2'));
    await work;assert.equal(f.calls.length,2);assert.equal(f.shown.length,fail?0:1);
    if(fail)assert.equal(f.root.children[1].id,'cgRetry623');
    else assert.equal(f.c.comparison.revision,'r2');
  }
});
test('failed, partial or inconsistent responses never become a chart or consent revision',async()=>{
  for(const bad of [null,{rows:[]},page('growth',[],''),page('life'),page('growth',[],'r2','2024-01-02'),
    {...page('growth'),asOf:'2024-03-11'},{...page('growth'),total:1},
    ...[null,[],['2024-02-25',0,3],['2023-01-01',0,''],['2024-03-11',0,''],['2024-3-04',0,''],
      ['2024-03-04',1,''],['2024-03-04','0',''],[...growth(),'memo'],growth('09:00 · 3kg\nmemo'),growth('x'.repeat(141))]
      .map(x=>page('growth',[growth(),x]))]){
    const f=fixture(),work=f.ctx.careOpen623('growth');
    f.calls[0].resolve(bad);await work;
    assert.equal(f.shown.length,0);assert.equal(f.root.children[1].id,'cgRetry623');
    assert.equal(f.c.comparison.revision,undefined);
    f.root.children[1].onclick();f.calls.at(-1).resolve(page('growth',[growth()]));await next();assert.equal(f.shown.length,1);
  }
});
test('offline, re-login, hiding the sheet and midnight cannot show stale results',async()=>{
  const f=fixture();f.ctx.navigator.onLine=false;
  f.ctx.careOpen623('life');assert.equal(f.calls.length,0);assert.equal(f.root.children[1].id,'cgRetry623');
  for(const edit of [ff=>ff.state.session.token='other',ff=>ff.el('nursery').off=true,ff=>ff.roll('2024-03-11'),ff=>ff.p.phase='PREGNANCY']){
    const g=fixture(),late=g.ctx.careOpen623('life');edit(g);g.calls[0].resolve(page('life'));await late;
    assert.equal(g.shown.length,0);
  }
});
